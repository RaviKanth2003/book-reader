// One saved file under the v0.1b saved-data contract (F-023), on F-000's load and save.
//
//   patch({ a })  ──validate──► memory = { ...memory, a } (at once) ──► F-000 save(whole data)
//   patch({ b })  ──validate──► memory = { ...memory, b } (at once) ──► F-000 save(whole data)
//
// Memory changes synchronously and F-000 copies the data when `save` is called, so two patches to
// different fields, however close together, both reach the disk (F-000's per-file queue keeps
// the writes in order). Features send changes, never whole files.
import type { SavedResult } from '../../shared/ipc'
import type { Log } from '../log'
import { StorageReadOnlyError } from '../storage/errors'
import type { Migrations } from '../storage/migrate'
import type { Storage } from '../storage/storage'
import { checkPatch, mergeStored, type FieldSpecs } from './saved-fields'

export interface SavedFileOptions<D extends object> {
  storage: Pick<Storage, 'load' | 'save'>
  /** 'settings' → settings.json */
  name: string
  currentVersion: number
  migrations: Migrations
  fields: FieldSpecs<D>
  /** The fields the renderer may write; they are also all it can see. */
  rendererFields: readonly (keyof D & string)[]
  log: Pick<Log, 'warn'>
}

export interface PatchOptions {
  /**
   * F-007: a failed save puts this patch's fields back as they were and rejects with the save error
   * (F-000 has sent `save-failed`); a read-only file rejects with StorageReadOnlyError and memory
   * doesn't change. F-057: other fields, patched while this save was pending, keep their new
   * value; that patch's write carried the refused fields, so the file is then saved once more.
   * Strict patches of one field must run one at a time (the callers' queues).
   */
  rejectOnSaveFailure?: boolean
}

// Members use method syntax on purpose: a SavedFile<Settings & TestSettings> must be usable as a
// SavedFile<Settings> (method parameters are bivariant; plan risk R7).
export interface SavedFile<D extends object> {
  readonly name: string
  readonly fields: FieldSpecs<D>
  /** Plain strings here (the options are typed by D), so a file with more fields still fits
   *  where one with fewer is expected. */
  readonly rendererFields: readonly string[]
  load(): Promise<void>
  /** A copy of the data. Throws an Error before load(). */
  get(): SavedResult<D>
  /**
   * Every field of `changes` is checked first: a bad one rejects with a TypeError naming the
   * field (never the value) and nothing changes. Otherwise memory changes at once; a read-only
   * file resolves without saving; else the whole data (plus the unknown fields) is saved through
   * F-000 and the promise resolves after that. A failed save resolves too: memory keeps the
   * change, F-000 has sent `save-failed`, one log line is written, and the next patch saves all.
   * With `{ rejectOnSaveFailure: true }` (F-007), see PatchOptions.
   */
  patch(changes: Partial<D>, options?: PatchOptions): Promise<SavedResult<D>>
  /** Resolves when every save started so far has settled (used on quit). */
  flush(): Promise<void>
}

const errorName = (error: unknown): string => (error instanceof Error ? error.name : 'unknown')

export function createSavedFile<D extends object>(options: SavedFileOptions<D>): SavedFile<D> {
  const { storage, name, currentVersion, migrations, fields, rendererFields, log } = options
  const file = `${name}.json`
  let state: { data: D; unknown: Record<string, unknown>; readOnly: boolean } | null = null
  let saves: Promise<void> = Promise.resolve()

  const loaded = (): NonNullable<typeof state> => {
    if (state === null) throw new Error(`${file} isn't loaded yet.`)
    return state
  }
  const snapshot = (): SavedResult<D> => {
    const current = loaded()
    return { data: structuredClone(current.data), readOnly: current.readOnly }
  }

  async function save(current: NonNullable<typeof state>): Promise<void> {
    try {
      // F-000 takes its copy now, synchronously, so a later patch can't change this write.
      await storage.save(name, { ...current.unknown, ...current.data })
    } catch (error) {
      log.warn(`[saved] couldn't save ${file}: ${errorName(error)}`)
    }
  }

  return {
    name,
    fields,
    rendererFields,

    async load() {
      const result = await storage.load<Record<string, unknown>>(name, {
        defaults: {},
        currentVersion,
        migrations
      })
      const merged = mergeStored<D>(result.data, fields)
      for (const field of merged.invalid) {
        log.warn(`[saved] ${file}: "${field}" isn't valid; the default is used.`)
      }
      state = { data: merged.data, unknown: merged.unknown, readOnly: result.readOnly }
    },

    get: snapshot,

    async patch(changes, patchOptions) {
      const current = loaded()
      const check = checkPatch(changes, fields as FieldSpecs<object>, 'all')
      if (!check.ok) {
        throw new TypeError(`${file}: ${check.field === null ? 'the change' : `"${check.field}"`} was refused (${check.reason}).`)
      }
      if (Object.keys(check.changes).length === 0) return snapshot()

      if (patchOptions?.rejectOnSaveFailure === true) {
        if (current.readOnly) throw new StorageReadOnlyError(file)
        const before = current.data
        const changed = { ...current.data, ...structuredClone(check.changes) }
        current.data = changed
        // F-000 takes its copy now, synchronously, like save().
        const saving = storage.save(name, { ...current.unknown, ...changed }).catch(async (error: unknown) => {
          log.warn(`[saved] couldn't save ${file}: ${errorName(error)}`)
          if (current.data === changed) {
            current.data = before
          } else {
            // Another patch came in: put back only the fields that still hold this patch's value.
            const mine = (Object.keys(check.changes) as (keyof D)[]).filter((key) => current.data[key] === changed[key])
            const restored = { ...current.data }
            for (const key of mine) restored[key] = before[key]
            current.data = restored
            await save(current)
          }
          throw error
        })
        // The save after a failure counts too: a quit waits for it.
        saves = Promise.all([saves, saving.catch(() => undefined)]).then(() => undefined)
        await saving
        return snapshot()
      }

      current.data = { ...current.data, ...structuredClone(check.changes) }
      if (current.readOnly) return snapshot()

      const saving = save(current)
      saves = Promise.all([saves, saving]).then(() => undefined)
      await saving
      return snapshot()
    },

    flush: () => saves
  }
}
