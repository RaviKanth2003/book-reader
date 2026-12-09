import { join } from 'node:path'
import type { StorageNotice } from '../../shared/ipc'
import {
  InvalidStorageNameError,
  StorageNotLoadedError,
  StorageReadOnlyError,
  StorageSaveError
} from './errors'
import { runMigrations, type Migrations } from './migrate'
import { makeNotice } from './notices'
import { errorCode, nodeStorageFs, type StorageFs } from './storage-fs'
import {
  backupFileName,
  corruptFileName,
  isValidStorageName,
  keptAsideFileName,
  parseStoredFile,
  type StoredObject
} from './stored-file'

export interface LoadOptions<T> {
  defaults: T
  currentVersion: number
  migrations: Migrations
}

export interface LoadResult<T> {
  data: T
  readOnly: boolean
}

export interface Storage {
  load<T extends object>(name: string, options: LoadOptions<T>): Promise<LoadResult<T>>
  save<T extends object>(name: string, data: T): Promise<void>
  /**
   * F-007: renames `<name>.json` to `<name>.<label>-<YYYYMMDD-HHmmss>.json` (local time; `-2`,
   * `-3` on a clash; the rename retry of AC-2), in the name's queue, and forgets the name's state
   * as if it had never been loaded (the next `load` finds no file). Resolves with the new file
   * name. `label` must match `^[a-z]+$` (else TypeError). Rejects if there is no file (ENOENT) or
   * the rename fails; the file and the state are then unchanged.
   */
  keepAside(name: string, label: string): Promise<string>
  /**
   * A read-only look at `<name>.json` (batch-11: the Recent list draws a card without loading the
   * book's file): its fields (no `schemaVersion`) when it parses with `currentVersion` or newer, else
   * null (no file, unreadable, damaged, or older and needing a migration). Never renames, writes,
   * notifies or remembers anything: the file's first `load` still does all of that.
   */
  peek(name: string, currentVersion: number): Promise<StoredObject | null>
  /**
   * F-030: deletes `<name>.json` in the name's queue and forgets the name's state (the next `save`
   * needs a `load` again). Resolves when there is no file, also when there was none.
   */
  discard(name: string): Promise<void>
  /**
   * F-030: renames `keptAs` (a name `keepAside` returned for `name`) back to `<name>.json` in the
   * name's queue and forgets the name's state: the undo of `keepAside`. Rejects, changing nothing,
   * when `<name>.json` exists or `keptAs` isn't `<name>.<label>-<YYYYMMDD-HHmmss>[-n].json`.
   */
  restoreAside(name: string, keptAs: string): Promise<void>
}

export interface StorageOptions {
  dir: string
  notify?: (notice: StorageNotice) => void
  fs?: StorageFs
  sleep?: (ms: number) => Promise<void>
  now?: () => Date
}

/** Waits before retries 2–6 of a rename that failed with EPERM or EBUSY (6 attempts in all). */
export const RENAME_RETRY_DELAYS_MS = [50, 100, 200, 400, 800] as const

/** Windows reports a file briefly locked by antivirus, indexing or sync tools as EPERM or EBUSY. */
const RETRYABLE_RENAME_CODES = new Set(['EPERM', 'EBUSY'])

/** What storage remembers about a name after loading it. `save` needs both. */
interface FileState {
  currentVersion: number
  readOnly: boolean
}

/** A copy without `schemaVersion`: storage owns that field. */
function withoutVersion(data: StoredObject): StoredObject {
  const copy = { ...data }
  delete copy['schemaVersion']
  return copy
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

export function createStorage(options: StorageOptions): Storage {
  const { dir } = options
  const sink = options.notify ?? ((): void => {})
  /** A notice that can't be delivered never changes what `load` or `save` do (spec). */
  const notify = (notice: StorageNotice): void => {
    try {
      sink(notice)
    } catch (error) {
      console.warn(`[storage] Couldn't deliver the ${notice.kind} notice for ${notice.file}.`, error)
    }
  }
  const fs = options.fs ?? nodeStorageFs
  const sleep = options.sleep ?? defaultSleep
  const now = options.now ?? ((): Date => new Date())

  const states = new Map<string, FileState>()
  /** One promise chain per name: loads and saves of a file run one after another. */
  const chains = new Map<string, Promise<void>>()

  function enqueue<R>(name: string, operation: () => Promise<R>): Promise<R> {
    const previous = chains.get(name) ?? Promise.resolve()
    const result = previous.then(operation)
    // A failed operation must not block the next one.
    chains.set(
      name,
      result.then(
        () => undefined,
        () => undefined
      )
    )
    return result
  }

  const fileName = (name: string): string => `${name}.json`
  const pathOf = (file: string): string => join(dir, file)

  async function renameWithRetry(from: string, to: string): Promise<void> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        await fs.rename(from, to)
        return
      } catch (error) {
        const code = errorCode(error)
        const delay = RENAME_RETRY_DELAYS_MS[attempt]
        if (code === undefined || !RETRYABLE_RENAME_CODES.has(code) || delay === undefined) {
          throw error
        }
        await sleep(delay)
      }
    }
  }

  /** tmp + fsync + rename. On any failure: remove the tmp, send `save-failed`, reject. */
  async function writeAtomic(name: string, stored: StoredObject): Promise<void> {
    const file = fileName(name)
    const target = pathOf(file)
    const tmp = `${target}.tmp`
    try {
      await fs.mkdir(dir)
      await fs.writeFileDurable(tmp, JSON.stringify(stored, null, 2))
      await renameWithRetry(tmp, target)
    } catch (error) {
      await fs.unlink(tmp).catch(() => undefined)
      notify(makeNotice('save-failed', file))
      throw new StorageSaveError(file, error)
    }
  }

  /** The first name for which `exists` is false: n = 1, 2, 3, … */
  async function firstFreeName(nameFor: (n: number) => string): Promise<string> {
    for (let n = 1; ; n += 1) {
      const candidate = nameFor(n)
      if (!(await fs.exists(pathOf(candidate)))) return candidate
    }
  }

  /**
   * Makes sure a durable backup of `path` (whose content is `text`) exists before migrating.
   * Walks `<name>.v<old>.bak.json`, `…bak-2.json`, …: an existing backup with the same content
   * is reused, so a migration that keeps failing doesn't add a copy on every launch. Otherwise
   * the copy goes to the first free name. The copy refuses to replace a file (EEXIST), so an
   * existing backup is never overwritten even if the existence check raced; then the next name
   * is tried. Any other failure rejects: never migrate without a backup.
   */
  async function ensureBackup(name: string, version: number, path: string, text: string): Promise<void> {
    for (let n = 1; ; n += 1) {
      const candidate = pathOf(backupFileName(name, version, n))
      if (await fs.exists(candidate)) {
        if ((await fs.readFile(candidate)) === text) return
        continue
      }
      try {
        await fs.copyFile(path, candidate)
        return
      } catch (error) {
        if (errorCode(error) !== 'EEXIST') throw error
      }
    }
  }

  function validateName(name: unknown): asserts name is string {
    if (!isValidStorageName(name)) throw new InvalidStorageNameError(name)
  }

  async function load<T extends object>(
    name: string,
    loadOptions: LoadOptions<T>
  ): Promise<LoadResult<T>> {
    validateName(name)
    const { currentVersion, migrations } = loadOptions
    if (!Number.isInteger(currentVersion) || currentVersion < 1) {
      throw new TypeError(`currentVersion must be an integer of 1 or more, got ${currentVersion}`)
    }
    return enqueue(name, () => loadNow(name, loadOptions.defaults, currentVersion, migrations))
  }

  async function loadNow<T extends object>(
    name: string,
    defaults: T,
    currentVersion: number,
    migrations: Migrations
  ): Promise<LoadResult<T>> {
    const file = fileName(name)
    const path = pathOf(file)

    // Each outcome records the file's state first and only then sends its notice, so a notice
    // that can't be delivered never changes what `load` returns or what `save` allows.
    const useDefaults = (readOnly: boolean): LoadResult<T> => {
      states.set(name, { currentVersion, readOnly })
      return { data: structuredClone(defaults), readOnly }
    }
    const useData = (data: StoredObject, readOnly: boolean): LoadResult<T> => {
      states.set(name, { currentVersion, readOnly })
      // Storage checks only schemaVersion; each feature narrows its own fields.
      return { data: data as unknown as T, readOnly }
    }
    /** The file can't be read or kept aside: leave it unchanged and make it read-only (AC-3). */
    const unreadable = (what: string, error: unknown): LoadResult<T> => {
      const result = useDefaults(true)
      console.warn(`[storage] ${what} ${file} (${errorCode(error) ?? 'unknown error'}).`)
      notify(makeNotice('unreadable', file))
      return result
    }

    // A leftover temporary file is from an interrupted save; it is never read as data.
    await fs.unlink(`${path}.tmp`).catch(() => undefined)

    let text: string
    try {
      text = await fs.readFile(path)
    } catch (error) {
      if (errorCode(error) === 'ENOENT') return useDefaults(false)
      return unreadable("Couldn't read", error)
    }

    const parsed = parseStoredFile(text)
    if (!parsed.ok) {
      let keptAs: string
      try {
        // One timestamp for every candidate name, even if the clock ticks during the search.
        const at = now()
        keptAs = await firstFreeName((n) => corruptFileName(name, at, n))
        await renameWithRetry(path, pathOf(keptAs))
      } catch (error) {
        return unreadable("Couldn't keep aside the damaged file", error)
      }
      const result = useDefaults(false)
      notify(makeNotice('recovered', file, keptAs))
      return result
    }

    if (parsed.version === currentVersion) return useData(parsed.data, false)

    if (parsed.version > currentVersion) {
      const result = useData(parsed.data, true)
      notify(makeNotice('read-only', file))
      return result
    }

    // Older version: back up first, never migrate without a backup.
    const migrationFailed = (): LoadResult<T> => {
      const result = useDefaults(true)
      notify(makeNotice('migration-failed', file))
      return result
    }
    try {
      await ensureBackup(name, parsed.version, path, text)
    } catch {
      return migrationFailed()
    }
    const migrated = runMigrations(parsed.data, parsed.version, currentVersion, migrations)
    if (!migrated.ok) return migrationFailed()

    const fields = withoutVersion(migrated.data)
    const result = useData(fields, false)
    try {
      await writeAtomic(name, { schemaVersion: currentVersion, ...fields })
    } catch {
      // `save-failed` was sent; the migrated data is still used (readOnly: false) and the next
      // save tries again. The backup already exists.
    }
    return result
  }

  async function save<T extends object>(name: string, data: T): Promise<void> {
    validateName(name)
    // A deep copy taken now, so changes the caller makes later never reach the queued write.
    // Own enumerable fields only, like JSON.stringify.
    const fields = structuredClone(withoutVersion(Object.fromEntries(Object.entries(data))))
    return enqueue(name, async () => {
      const file = fileName(name)
      const state = states.get(name)
      if (state === undefined) throw new StorageNotLoadedError(file)
      if (state.readOnly) throw new StorageReadOnlyError(file)
      await writeAtomic(name, { schemaVersion: state.currentVersion, ...fields })
    })
  }

  async function keepAside(name: string, label: string): Promise<string> {
    validateName(name)
    if (typeof label !== 'string' || !/^[a-z]+$/.test(label)) {
      throw new TypeError('keepAside: the label must be lower-case letters only.')
    }
    return enqueue(name, async () => {
      const path = pathOf(fileName(name))
      if (!(await fs.exists(path))) {
        const error: NodeJS.ErrnoException = new Error(`${fileName(name)} doesn't exist.`)
        error.code = 'ENOENT'
        throw error
      }
      // One timestamp for every candidate name, even if the clock ticks during the search.
      const at = now()
      const keptAs = await firstFreeName((n) => keptAsideFileName(name, label, at, n))
      await renameWithRetry(path, pathOf(keptAs))
      states.delete(name)
      return keptAs
    })
  }

  async function peek(name: string, currentVersion: number): Promise<StoredObject | null> {
    validateName(name)
    return enqueue(name, async () => {
      let text: string
      try {
        text = await fs.readFile(pathOf(fileName(name)))
      } catch {
        return null
      }
      const parsed = parseStoredFile(text)
      return parsed.ok && parsed.version >= currentVersion ? parsed.data : null
    })
  }

  async function discard(name: string): Promise<void> {
    validateName(name)
    return enqueue(name, async () => {
      try {
        await fs.unlink(pathOf(fileName(name)))
      } catch (error) {
        if (errorCode(error) !== 'ENOENT') throw error
      }
      states.delete(name)
    })
  }

  async function restoreAside(name: string, keptAs: string): Promise<void> {
    validateName(name)
    // `name` is lower-case letters, digits and dashes: nothing in it needs escaping.
    const keptAsidePattern = new RegExp(`^${name}\\.[a-z]+-\\d{8}-\\d{6}(-\\d+)?\\.json$`)
    if (typeof keptAs !== 'string' || !keptAsidePattern.test(keptAs)) {
      throw new TypeError('restoreAside: not a kept-aside file of this name.')
    }
    return enqueue(name, async () => {
      const target = pathOf(fileName(name))
      if (await fs.exists(target)) {
        const error: NodeJS.ErrnoException = new Error(`${fileName(name)} already exists.`)
        error.code = 'EEXIST'
        throw error
      }
      await renameWithRetry(pathOf(keptAs), target)
      states.delete(name)
    })
  }

  return { load, save, keepAside, peek, discard, restoreAside }
}
