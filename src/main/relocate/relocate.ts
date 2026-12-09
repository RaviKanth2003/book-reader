// F-030: Relocate book. A Missing Recent book's saved data moves to the file the reader chose.
//
//   book:relocate-dialog(oldPath) -> checks -> main's dialog -> chosen path allowed + remembered
//   book:relocate(oldPath, identity) -> checks -> one relocate at a time:
//     1 forget both keys -> 2 load old files -> 3 same book? -> 4 targets (keep / refuse / aside)
//     -> 5 write new key files -> 6 session follows -> 7 old files kept aside as `relocated`
//
// Failures never leave zero copies: 4/5 undo what this attempt did (delete the new copies, put the
// `replaced` files back); after 6 fails the equal copies stay and the next try finds them in 4.
// Log lines (D10) hold key prefixes, channels, fields and reasons, never a path or a title.
import { win32 } from 'node:path'
import type { BookIdentity, RelocateResult } from '../../shared/ipc'
import type { RelocateFailStep } from '../../shared/e2e'
import type { BookAccess } from '../book-access'
import { BOOK_STATE_FILE, type BookStateFile, type BookStates } from '../book-state/book-state'
import { bookKey } from '../highlights/book-key'
import { checkBookIdentity } from '../highlights/highlight-rules'
import { HIGHLIGHTS_FILE, type Highlights, type HighlightsFile } from '../highlights/highlights'
import type { Log } from '../log'
import type { Session } from '../saved/app-files'
import type { FieldSpecs } from '../saved/saved-fields'
import { createSavedFile, type SavedFile } from '../saved/saved-file'
import { StorageSaveError } from '../storage/errors'
import { errorCode } from '../storage/storage-fs'
import type { Storage } from '../storage/storage'
import { checkOldPathText, equalApartFromPath, relocatedSession, sameBook, spellingOf } from './relocate-rules'

type RelocateStorage = Pick<Storage, 'load' | 'save' | 'keepAside' | 'peek' | 'discard' | 'restoreAside'>

export interface RelocateDeps {
  /** The highlights module's own storage (one storage per folder: same queues and state). */
  highlightsStorage: RelocateStorage
  /** The book-state module's own storage. */
  booksStorage: RelocateStorage
  highlights: Pick<Highlights, 'forget'>
  bookStates: Pick<BookStates, 'forget'>
  session: Pick<SavedFile<Session>, 'get' | 'patch'>
  access: Pick<BookAccess, 'allow'>
  showOpenDialog(options: {
    title: string
    properties: ['openFile']
    filters: Array<{ name: string; extensions: string[] }>
  }): Promise<{ canceled: boolean; filePaths: string[] }>
  /** Whether a file is at `path` now (main's own stat). */
  exists(path: string): Promise<boolean>
  /** The file's size in bytes, or null when it can't be read. */
  fileSize(path: string): Promise<number | null>
  log: Pick<Log, 'info' | 'warn'>
  /** Test mode only: makes one step's write fail once. */
  failure?: { take(step: RelocateFailStep): boolean }
  keyOf?: (path: string) => string
}

export interface Relocate {
  dialog(oldPath: unknown): Promise<string | null>
  relocate(oldPath: unknown, identity: unknown): Promise<RelocateResult>
}

const DIALOG_CHANNEL = 'book:relocate-dialog'
const RELOCATE_CHANNEL = 'book:relocate'

const errorName = (error: unknown): string => (error instanceof Error ? error.name : 'unknown')

/** One saved-data file of a book: its folder's storage and its createSavedFile spec. */
interface FileKind<D extends { book: BookIdentity | null }> {
  label: 'highlights' | 'books'
  storage: RelocateStorage
  currentVersion: number
  fields: FieldSpecs<D>
}

/** The undo of steps 4 and 5. */
interface Undo {
  written: Array<{ storage: RelocateStorage; name: string }>
  replaced: Array<{ storage: RelocateStorage; name: string; keptAs: string }>
}

export function createRelocate(deps: RelocateDeps): Relocate {
  const { session, log } = deps
  const keyOf = deps.keyOf ?? ((path: string): string => bookKey(path))
  const short = (key: string): string => key.slice(0, 8)

  const highlightsKind: FileKind<HighlightsFile> = {
    label: 'highlights',
    storage: deps.highlightsStorage,
    ...HIGHLIGHTS_FILE
  }
  const booksKind: FileKind<BookStateFile> = { label: 'books', storage: deps.booksStorage, ...BOOK_STATE_FILE }

  /** old book key → the file the reader chose in this relocate's dialog (the one allowed target). */
  const targets = new Map<string, string>()
  /** One relocate at a time. */
  let chain: Promise<void> = Promise.resolve()

  function refusal(channel: string, field: string, reason: string): Error {
    log.warn(`[relocate] refused ${channel}: "${field}" (${reason})`)
    return new Error(`${channel} was refused: "${field}" (${reason}).`)
  }

  /**
   * The listed Recent path of a Missing book, or a refusal. The page's string is matched without
   * the disk; only the listed path is ever looked up.
   */
  async function missingRecent(channel: string, value: unknown): Promise<string> {
    const check = checkOldPathText(value)
    if (!check.ok) throw refusal(channel, 'oldPath', check.reason)
    const spelling = spellingOf(check.value)
    const listed = session
      .get()
      .data.recentBooks.find((entry) => entry.path === check.value || spellingOf(entry.path) === spelling)
    if (listed === undefined) throw refusal(channel, 'oldPath', 'not-recent')
    if (await deps.exists(listed.path)) throw refusal(channel, 'oldPath', 'not-missing')
    return listed.path
  }

  async function dialog(oldPath: unknown): Promise<string | null> {
    const listedPath = await missingRecent(DIALOG_CHANNEL, oldPath)
    const result = await deps.showOpenDialog({
      title: `Find "${win32.basename(listedPath)}"`,
      properties: ['openFile'],
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    })
    const chosen = result.canceled ? undefined : result.filePaths[0]
    if (chosen === undefined) {
      targets.delete(keyOf(listedPath))
      return null
    }
    deps.access.allow(chosen)
    targets.set(keyOf(listedPath), chosen)
    return chosen
  }

  const newFile = <D extends { book: BookIdentity | null }>(kind: FileKind<D>, name: string): SavedFile<D> =>
    createSavedFile<D>({
      storage: kind.storage,
      name,
      currentVersion: kind.currentVersion,
      migrations: {},
      fields: kind.fields,
      rendererFields: [],
      log
    })

  async function loaded<D extends { book: BookIdentity | null }>(kind: FileKind<D>, name: string): Promise<SavedFile<D>> {
    const file = newFile(kind, name)
    await file.load()
    return file
  }

  /** Keeps `<name>.json` aside; false when there is no file. */
  async function keepAsideIfThere(storage: RelocateStorage, name: string, label: string): Promise<string | null> {
    try {
      return await storage.keepAside(name, label)
    } catch (error) {
      if (errorCode(error) === 'ENOENT') return null
      throw error
    }
  }

  /** Step 4 for one moved file: true = an equal copy is already there (don't write it). */
  async function prepareTarget<D extends { book: BookIdentity | null }>(
    kind: FileKind<D>,
    newKey: string,
    old: D,
    undo: Undo
  ): Promise<boolean | 'has-highlights'> {
    const target = (await loaded(kind, newKey)).get().data
    if (equalApartFromPath(target, old)) return true
    if (kind.label === 'highlights' && (target as unknown as HighlightsFile).highlights.length > 0) {
      return 'has-highlights'
    }
    const keptAs = await keepAsideIfThere(kind.storage, newKey, 'replaced')
    if (keptAs !== null) undo.replaced.push({ storage: kind.storage, name: newKey, keptAs })
    return false
  }

  /** Step 5 for one moved file: the old content with the new path. */
  async function writeTarget<D extends { book: BookIdentity | null }>(
    kind: FileKind<D>,
    newKey: string,
    old: D,
    newPath: string,
    undo: Undo
  ): Promise<void> {
    if (kind.label === 'books' && deps.failure?.take('new-books') === true) {
      throw new StorageSaveError(`${newKey}.json`, new Error('test hook: new-books'))
    }
    const file = await loaded(kind, newKey)
    undo.written.push({ storage: kind.storage, name: newKey })
    const book = old.book === null ? null : { ...old.book, path: newPath }
    await file.patch({ ...old, book } as Partial<D>, { rejectOnSaveFailure: true })
  }

  /** Deletes this attempt's copies and puts the `replaced` files back; problems are logged. */
  async function undoTargets(undo: Undo, newKey: string): Promise<void> {
    for (const { storage, name } of undo.written) {
      await storage.discard(name).catch((error: unknown) => {
        log.warn(`[relocate] ${short(newKey)}: couldn't remove a new copy: ${errorName(error)}`)
      })
    }
    for (const { storage, name, keptAs } of undo.replaced) {
      await storage.restoreAside(name, keptAs).catch((error: unknown) => {
        log.warn(`[relocate] ${short(newKey)}: couldn't put a replaced file back: ${errorName(error)}`)
      })
    }
  }

  async function relocateNow(oldPath: unknown, identity: unknown): Promise<RelocateResult> {
    const listedPath = await missingRecent(RELOCATE_CHANNEL, oldPath)
    const check = checkBookIdentity(identity)
    if (!check.ok) {
      throw refusal(RELOCATE_CHANNEL, check.field === null ? 'identity' : `identity.${check.field}`, 'invalid-value')
    }
    const chosen = check.value
    const oldKey = keyOf(listedPath)
    // The page's path is matched as text against main's own dialog answer; only that answer ever
    // reaches the disk (keyOf resolves the path, fileSize reads it).
    const target = targets.get(oldKey)
    if (target === undefined || (chosen.path !== target && spellingOf(chosen.path) !== spellingOf(target))) {
      throw refusal(RELOCATE_CHANNEL, 'identity.path', 'not-chosen')
    }
    const newKey = keyOf(target)
    if (newKey === oldKey) throw refusal(RELOCATE_CHANNEL, 'identity.path', 'not-chosen')
    const realSize = await deps.fileSize(target)
    if (realSize === null) throw refusal(RELOCATE_CHANNEL, 'identity.path', 'not-found')
    if (realSize !== chosen.fileSize) {
      throw refusal(RELOCATE_CHANNEL, 'identity.fileSize', 'size-differs')
    }

    let highlightCount = 0
    const answer = <R extends RelocateResult>(result: R): R => {
      log.info(`[relocate] ${short(oldKey)} -> ${short(newKey)}: ${result.status} (${highlightCount} highlights)`)
      return result
    }

    // 1. Nothing of either key stays loaded (the renderer closed the book first; its saves flush).
    await Promise.all([
      deps.highlights.forget(oldKey),
      deps.highlights.forget(newKey),
      deps.bookStates.forget(oldKey),
      deps.bookStates.forget(newKey)
    ])

    // 2. The old files. A newer schemaVersion is checked with a quiet peek first, so the only
    // message is the relocate's own (a load would also send F-000's read-only notice).
    for (const kind of [highlightsKind, booksKind] as const) {
      if ((await kind.storage.peek(oldKey, kind.currentVersion + 1)) !== null) return answer({ status: 'read-only' })
    }
    const oldHighlights = (await loaded(highlightsKind, oldKey)).get()
    const oldBooks = (await loaded(booksKind, oldKey)).get()
    if (oldHighlights.readOnly || oldBooks.readOnly) return answer({ status: 'read-only' })
    const hl = oldHighlights.data.book === null ? null : oldHighlights.data
    const bk = oldBooks.data.book === null ? null : oldBooks.data
    highlightCount = hl?.highlights.length ?? 0

    // 3. Each moved file must be the same book as the chosen file.
    for (const data of [hl, bk]) {
      if (data?.book != null && !sameBook(data.book, chosen)) return answer({ status: 'different-book' })
    }

    // 4 and 5, undone as a whole on any failure.
    const undo: Undo = { written: [], replaced: [] }
    try {
      // With no old highlights file there is nothing to move, but the chosen file's own highlights
      // still refuse the relocate (step 4: never replace a book's highlights).
      const keepHl =
        hl === null
          ? (await loaded(highlightsKind, newKey)).get().data.highlights.length > 0
            ? 'has-highlights'
            : true
          : await prepareTarget(highlightsKind, newKey, hl, undo)
      if (keepHl === 'has-highlights') {
        await undoTargets(undo, newKey)
        return answer({ status: 'has-highlights' })
      }
      const keepBk = bk === null ? true : await prepareTarget(booksKind, newKey, bk, undo)
      if (hl !== null && keepHl !== true) await writeTarget(highlightsKind, newKey, hl, target, undo)
      if (bk !== null && keepBk !== true) await writeTarget(booksKind, newKey, bk, target, undo)
    } catch (error) {
      log.warn(`[relocate] ${short(oldKey)} -> ${short(newKey)}: couldn't write the new copies: ${errorName(error)}`)
      await undoTargets(undo, newKey)
      throw error
    }

    // 6. Recent and lastBook follow the new path. A read-only session changes memory only.
    const current = session.get()
    const changes = relocatedSession(current.data, listedPath, target, keyOf)
    try {
      if (current.readOnly) {
        await session.patch(changes)
      } else {
        if (deps.failure?.take('session') === true) {
          throw new StorageSaveError('session.json', new Error('test hook: session'))
        }
        await session.patch(changes, { rejectOnSaveFailure: true })
      }
    } catch (error) {
      log.warn(`[relocate] ${short(oldKey)} -> ${short(newKey)}: couldn't update Recent: ${errorName(error)}`)
      throw error
    }

    // 7. The old files are kept aside (never deleted, D4); skipped while session.json is read-only.
    if (!current.readOnly) {
      for (const [kind, data] of [
        [highlightsKind, hl],
        [booksKind, bk]
      ] as const) {
        if (data === null) continue
        try {
          await keepAsideIfThere(kind.storage, oldKey, 'relocated')
        } catch (error) {
          // "position", not the folder's name: no log line may look like a path (D10).
          const what = kind.label === 'highlights' ? 'highlights' : 'position'
          log.warn(`[relocate] ${short(oldKey)}: couldn't keep the old ${what} file aside: ${errorName(error)}`)
        }
      }
    }

    targets.delete(oldKey)
    return answer({ status: 'done', page: bk?.page ?? 1, highlightCount })
  }

  function relocate(oldPath: unknown, identity: unknown): Promise<RelocateResult> {
    const run = chain.then(() => relocateNow(oldPath, identity))
    chain = run.then(
      () => undefined,
      () => undefined
    )
    return run
  }

  return { dialog, relocate }
}

/** Test mode only: `set(step)` makes that step's next write fail once. */
export function createRelocateFailureSwitch(): {
  set(step: RelocateFailStep | null): void
  take(step: RelocateFailStep): boolean
} {
  let pending: RelocateFailStep | null = null
  return {
    set(step) {
      pending = step === 'new-books' || step === 'session' ? step : null
    },
    take(step) {
      if (pending !== step) return false
      pending = null
      return true
    }
  }
}
