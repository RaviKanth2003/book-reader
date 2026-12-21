// The highlights module (F-007): one `highlights\<key>.json` per book, on F-023's createSavedFile.
//
//   load(identity) ──► key = bookKey(path) ──► file loaded once, then kept in memory
//                                              status: compareIdentity (+ learner decision 2)
//   add / remove / restore / update ──► per-book queue ──► checks ──► patch(…, { rejectOnSaveFailure })
//                                                           resolves once the file is on disk
//
// F-029: a text highlight across pages n and n+1 is a linked pair, two items with one `groupId`.
// `add` takes the pair in one save; `update` and `remove` change both parts in one save, but only when
// `isLinkedPair` (shared with the renderer) says the item's group is a valid pair of the valid items;
// otherwise they change exactly the one item. `restore` takes 1–2 items, all or none.
//
// Every call of one book runs in that book's queue, so two quick adds can't overwrite each other
// and a load never sees an add's change before its save has settled. A refusal rejects, changes
// nothing and writes one log line naming the field and the reason; no log line ever holds
// highlight text, a path or an unchecked book key (D10).
import { randomUUID as nodeRandomUUID } from 'node:crypto'
import { win32 } from 'node:path'
import { isLinkedPair, partsOf } from '../../shared/highlight-pairs'
import type {
  BookIdentity,
  Highlight,
  HighlightSyncResult,
  HighlightsLoadResult,
  NewHighlight
} from '../../shared/ipc'
import type { BookAccess } from '../book-access'
import type { Log } from '../log'
import { createSavedFile, type SavedFile } from '../saved/saved-file'
import type { FieldSpecs } from '../saved/saved-fields'
import type { Storage } from '../storage/storage'
import { bookKey, type Realpath } from './book-key'
import {
  checkBookIdentity,
  checkChanges,
  checkNewHighlight,
  checkNewPair,
  checkRestoreItems,
  compareIdentity,
  MAX_HIGHLIGHTS_PER_BOOK,
  splitValid,
  withinSizeCap
} from './highlight-rules'

/** `highlights\<key>.json` (schemaVersion 1). */
export interface HighlightsFile {
  book: BookIdentity | null
  /** Valid as a whole if it is an array; each item is checked when sent, so bad items stay. */
  highlights: unknown[]
}

export interface HighlightsDeps {
  storage: Pick<Storage, 'load' | 'save' | 'keepAside'>
  access: Pick<BookAccess, 'isAllowed'>
  log: Pick<Log, 'info' | 'warn'>
  /** key → the book's file name, set before each load (the notice wrapper reads it). */
  bookNames: Map<string, string>
  /** F-019: told the identity of every accepted load (main's record of the books loaded this session). */
  onLoaded?(key: string, book: BookIdentity): void
  now?: () => Date
  randomUUID?: () => string
  realpath?: Realpath
}

export interface Highlights {
  load(book: unknown): Promise<HighlightsLoadResult>
  /** One new highlight → the saved item; an array of two (F-029) → the linked pair, in page order. */
  add(bookKey: unknown, input: readonly unknown[]): Promise<Highlight[]>
  add(bookKey: unknown, input: NewHighlight): Promise<Highlight>
  add(bookKey: unknown, input: unknown): Promise<Highlight | Highlight[]>
  /** Every item removed (one, or both parts of a linked pair, page order); `[]` when nothing was. */
  remove(bookKey: unknown, id: unknown): Promise<Highlight[]>
  /** F-029: 1 or 2 items (what `remove` returned), all or none. */
  restore(bookKey: unknown, items: unknown): Promise<Highlight[]>
  /** F-016: recolors a highlight and/or sets (or with `note: null` removes) its note; F-029: both
   *  parts of a linked pair. Resolves with every changed item. */
  update(bookKey: unknown, id: unknown, changes: unknown): Promise<Highlight[]>
  /** F-016: `update`, applied synchronously (for the page's last save while it unloads). */
  updateSync(bookKey: unknown, id: unknown, changes: unknown): HighlightSyncResult
  /** One entry per loaded file, keyed `highlights\<key>.json`: settles after its pending work. */
  flushAll(): Record<string, Promise<void>>
  /**
   * F-030: waits for the key's queue, flushes its file and drops the loaded entry (the next call
   * loads the file again). Never rejects.
   */
  forget(key: string): Promise<void>
  /**
   * F-050: the loaded entry's file as it is now, after the key's queue (so an add a moment ago is in
   * it); null when the key isn't loaded. Reads nothing from disk and writes nothing.
   */
  snapshot(key: string): Promise<HighlightsFile | null>
}

type Operation = 'load' | 'add' | 'remove' | 'restore' | 'update'

interface Entry {
  file: SavedFile<HighlightsFile>
  /** The identity of the book as opened in this session (the newest load). */
  opened: BookIdentity
  status: 'ok' | 'changed'
}

const KEY_PATTERN = /^[0-9a-f]{32}$/
const CURRENT_VERSION = 1

const errorName = (error: unknown): string => (error instanceof Error ? error.name : 'unknown')

const FIELDS: FieldSpecs<HighlightsFile> = {
  book: {
    default: null,
    isValid: (value: unknown): value is BookIdentity | null => value === null || checkBookIdentity(value).ok
  },
  highlights: {
    default: [],
    isValid: (value: unknown): value is unknown[] => Array.isArray(value)
  }
}

/** F-030: what another module needs to open a highlights file through createSavedFile. */
export const HIGHLIGHTS_FILE = { currentVersion: CURRENT_VERSION, fields: FIELDS } as const

export function createHighlights(deps: HighlightsDeps): Highlights {
  const { storage, access, log, bookNames } = deps
  const now = deps.now ?? ((): Date => new Date())
  const randomUUID = deps.randomUUID ?? ((): string => nodeRandomUUID())
  const keyOf = (path: string): string => bookKey(path, deps.realpath)

  const entries = new Map<string, Entry>()
  /** One promise chain per book key: its calls run one after another. */
  const chains = new Map<string, Promise<void>>()

  function enqueue<R>(key: string, operation: () => Promise<R>): Promise<R> {
    const previous = chains.get(key) ?? Promise.resolve()
    const result = previous.then(operation)
    // A failed call must not block the next one.
    chains.set(
      key,
      result.then(
        () => undefined,
        () => undefined
      )
    )
    return result
  }

  const short = (key: string | null): string => (key === null ? 'unknown book' : key.slice(0, 8))

  /** One warn line, then the Error to throw. `key` is null unless it is a checked key. */
  function refusal(op: Operation, key: string | null, field: string | null, reason: string): Error {
    const name = field ?? 'input'
    log.warn(`[highlights] ${short(key)}: refused ${op}: "${name}" (${reason})`)
    return new Error(`highlights:${op} was refused: "${name}" (${reason}).`)
  }

  const newFile = (key: string): SavedFile<HighlightsFile> =>
    createSavedFile<HighlightsFile>({
      storage,
      name: key,
      currentVersion: CURRENT_VERSION,
      migrations: {},
      fields: FIELDS,
      rendererFields: [],
      log
    })

  /** The checked key of a loaded book, or a refusal. */
  function loadedKey(op: Operation, value: unknown): string {
    if (typeof value !== 'string' || !KEY_PATTERN.test(value) || !entries.has(value)) {
      throw refusal(op, null, 'bookKey', 'unknown-book')
    }
    return value
  }

  const entryOf = (op: Operation, key: string): Entry => {
    const entry = entries.get(key)
    if (entry === undefined) throw refusal(op, null, 'bookKey', 'unknown-book')
    return entry
  }

  /** Learner decision 2: stored items next to a missing (or invalid) `book` are never `ok`. */
  function statusOf(data: HighlightsFile, opened: BookIdentity, key: string): 'ok' | 'changed' {
    if (data.book === null) return data.highlights.length > 0 ? 'changed' : 'ok'
    return compareIdentity(data.book, opened, key, keyOf)
  }

  /** Valid items only: invalid ones are kept in the file but never counted or shown. */
  const validItems = (entry: Entry): Highlight[] =>
    splitValid(entry.file.get().data.highlights, entry.opened.pageCount).valid

  function load(book: unknown): Promise<HighlightsLoadResult> {
    const check = checkBookIdentity(book)
    if (!check.ok) {
      return Promise.reject(refusal('load', null, check.field === null ? 'book' : `book.${check.field}`, check.reason))
    }
    const opened = check.value
    if (!access.isAllowed(opened.path)) {
      return Promise.reject(refusal('load', null, 'book.path', 'not-chosen'))
    }
    const key = keyOf(opened.path)
    bookNames.set(key, win32.basename(opened.path))
    deps.onLoaded?.(key, opened)

    return enqueue(key, async () => {
      let entry = entries.get(key)
      if (entry === undefined) {
        const file = newFile(key)
        await file.load()
        entry = { file, opened, status: 'ok' }
        entries.set(key, entry)
      }
      entry.opened = opened
      const { data, readOnly } = entry.file.get()
      entry.status = statusOf(data, opened, key)

      if (entry.status === 'changed') {
        // Counted against the page count they were made on (any page when that is unknown).
        const hidden = splitValid(data.highlights, data.book?.pageCount ?? Number.MAX_SAFE_INTEGER).valid
        return { bookKey: key, status: 'changed', highlights: [], hiddenCount: hidden.length, readOnly }
      }
      const { valid, invalidCount } = splitValid(data.highlights, opened.pageCount)
      if (invalidCount > 0) {
        log.info(`[highlights] ${short(key)}: ${invalidCount} stored item(s) aren't valid; kept, not shown`)
      }
      return { bookKey: key, status: 'ok', highlights: valid, hiddenCount: 0, readOnly }
    })
  }

  /**
   * The first highlight on a changed file: the old file is kept aside (never deleted) and the book
   * starts a fresh list. If keeping aside fails, nothing changes. Returns the entry to add to.
   */
  async function freshEntryIfChanged(key: string, entry: Entry): Promise<Entry> {
    if (entry.status !== 'changed') return entry
    try {
      await storage.keepAside(key, 'changed')
    } catch (error) {
      log.warn(`[highlights] ${short(key)}: couldn't keep the old file aside: ${errorName(error)}`)
      throw error
    }
    log.info(`[highlights] ${short(key)}: changed book, old file kept aside`)
    const file = newFile(key)
    await file.load()
    const fresh: Entry = { file, opened: entry.opened, status: 'ok' }
    entries.set(key, fresh)
    return fresh
  }

  /** The 5,000 limit, counted for the whole set of `count` new items (a set that would pass it is refused whole). */
  function checkLimit(op: 'add' | 'restore', key: string, entry: Entry, count: number): void {
    if (entry.status === 'ok' && validItems(entry).length + count > MAX_HIGHLIGHTS_PER_BOOK) {
      throw refusal(op, key, 'highlights', 'limit')
    }
  }

  function add(bookKeyValue: unknown, input: readonly unknown[]): Promise<Highlight[]>
  function add(bookKeyValue: unknown, input: NewHighlight): Promise<Highlight>
  function add(bookKeyValue: unknown, input: unknown): Promise<Highlight | Highlight[]>
  async function add(bookKeyValue: unknown, input: unknown): Promise<Highlight | Highlight[]> {
    const key = loadedKey('add', bookKeyValue)
    if (Array.isArray(input)) return addPair(key, input)
    return enqueue(key, async () => {
      let entry = entryOf('add', key)
      const check = checkNewHighlight(input, entry.opened.pageCount)
      if (!check.ok) throw refusal('add', key, check.field, check.reason)
      if (entry.file.get().readOnly) throw refusal('add', key, 'highlights', 'read-only')
      checkLimit('add', key, entry, 1)
      entry = await freshEntryIfChanged(key, entry)

      const item = { ...check.value, id: randomUUID(), createdAt: now().toISOString() } as Highlight
      const all = entry.file.get().data.highlights
      await entry.file.patch({ book: entry.opened, highlights: [...all, item] }, { rejectOnSaveFailure: true })
      log.info(`[highlights] ${short(key)}: added (page ${item.page})`)
      return item
    })
  }

  /** F-029: both parts get one new `groupId` and go into the file in one patch, or neither does. */
  function addPair(key: string, input: unknown[]): Promise<Highlight[]> {
    return enqueue(key, async () => {
      let entry = entryOf('add', key)
      const check = checkNewPair(input, entry.opened.pageCount)
      if (!check.ok) throw refusal('add', key, check.field, check.reason)
      if (entry.file.get().readOnly) throw refusal('add', key, 'highlights', 'read-only')
      checkLimit('add', key, entry, 2)
      entry = await freshEntryIfChanged(key, entry)

      const groupId = randomUUID()
      const createdAt = now().toISOString()
      const pair = check.value.map((part) => ({ ...part, id: randomUUID(), createdAt, groupId }) as Highlight)
      const all = entry.file.get().data.highlights
      await entry.file.patch({ book: entry.opened, highlights: [...all, ...pair] }, { rejectOnSaveFailure: true })
      log.info(`[highlights] ${short(key)}: added ${what(pair)}`)
      return pair
    })
  }

  /**
   * "(page 3)" for one item, "a pair (pages 2–3)" for a linked pair, "2 items (pages 2–3)" for two
   * unlinked items; pages in page order, never text (D10).
   */
  const what = (items: readonly Highlight[]): string => {
    if (items.length !== 2) return `(page ${items[0]?.page})`
    const [first, second] = [...items].sort((x, y) => x.page - y.page)
    return `${isLinkedPair(items) ? 'a pair' : '2 items'} (pages ${first?.page}–${second?.page})`
  }

  /**
   * The valid item `id` of `all` (one snapshot of the file's list: `get()` copies) and its parts:
   * itself, or its linked pair in page order; null when absent. The parts are objects of `all`.
   */
  function partsFor(entry: Entry, all: unknown[], id: string): Highlight[] | null {
    const valid = splitValid(all, entry.opened.pageCount).valid
    const item = valid.find((candidate) => candidate.id === id)
    return item === undefined ? null : partsOf(item, valid)
  }

  async function remove(bookKeyValue: unknown, id: unknown): Promise<Highlight[]> {
    const key = loadedKey('remove', bookKeyValue)
    if (typeof id !== 'string') throw refusal('remove', key, 'id', 'invalid-value')
    return enqueue(key, async () => {
      const entry = entryOf('remove', key)
      if (entry.file.get().readOnly) throw refusal('remove', key, 'highlights', 'read-only')
      // Learner decision 4: the hidden highlights of a changed book can't be removed.
      if (entry.status === 'changed') return []
      const all = entry.file.get().data.highlights
      const parts = partsFor(entry, all, id)
      if (parts === null) return []
      // By object, not by id: an invalid item that happens to share an id is never touched.
      await entry.file.patch(
        { highlights: all.filter((stored) => !parts.includes(stored as Highlight)) },
        { rejectOnSaveFailure: true }
      )
      log.info(`[highlights] ${short(key)}: removed ${what(parts)}`)
      return parts
    })
  }

  async function restore(bookKeyValue: unknown, items: unknown): Promise<Highlight[]> {
    const key = loadedKey('restore', bookKeyValue)
    return enqueue(key, async () => {
      const entry = entryOf('restore', key)
      // F-016's size cap first, then F-007's checks, on each item; restored items keep unknown keys
      // (a `groupId` among them). Main never writes a new groupId here.
      const check = checkRestoreItems(items, entry.opened.pageCount)
      if (!check.ok) throw refusal('restore', key, check.field, check.reason)
      const restored = check.value
      const all = entry.file.get().data.highlights
      const ids = new Set(restored.map((item) => item.id))
      const present = all.some(
        (stored) => typeof stored === 'object' && stored !== null && ids.has((stored as { id?: unknown }).id as string)
      )
      if (present) throw refusal('restore', key, 'id', 'duplicate-id')
      if (entry.file.get().readOnly) throw refusal('restore', key, 'highlights', 'read-only')
      // Learner decision 4: nothing is put back into the hidden list of a changed book.
      if (entry.status === 'changed') throw refusal('restore', key, 'bookKey', 'changed-book')
      checkLimit('restore', key, entry, restored.length)

      await entry.file.patch({ highlights: [...all, ...restored] }, { rejectOnSaveFailure: true })
      log.info(`[highlights] ${short(key)}: restored ${what(restored)}`)
      return restored
    })
  }

  /**
   * The checks and the change of one update, with no await: memory changes and the save starts
   * before this returns. `saving` settles when the file is on disk (or rejects).
   */
  function applyUpdate(key: string, id: string, changes: unknown): { items: Highlight[]; saving: Promise<unknown> } {
    const entry = entryOf('update', key)
    // A second line of defence: a `changes` that passes checkChanges is far under the cap.
    if (!withinSizeCap(changes)) throw refusal('update', key, null, 'too-large')
    const check = checkChanges(changes)
    if (!check.ok) throw refusal('update', key, check.field, check.reason)
    if (entry.file.get().readOnly) throw refusal('update', key, 'highlights', 'read-only')
    if (entry.status === 'changed') throw refusal('update', key, 'bookKey', 'changed-book')
    const all = entry.file.get().data.highlights
    const parts = partsFor(entry, all, id)
    if (parts === null) throw refusal('update', key, 'id', 'unknown-id')

    // A copy of each stored part with only the asked changes: every other key stays as it is.
    // A linked pair gets the same colour and note on both parts, in one patch (F-029).
    const changed = new Map<unknown, Highlight>()
    for (const part of parts) {
      const item = { ...part }
      if (check.value.color !== undefined) item.color = check.value.color
      if (check.value.note === null) delete item.note
      else if (check.value.note !== undefined) item.note = check.value.note
      changed.set(part, item)
    }
    const saving = entry.file.patch(
      { highlights: all.map((stored) => changed.get(stored) ?? stored) },
      { rejectOnSaveFailure: true }
    )
    return { items: [...changed.values()], saving }
  }

  async function update(bookKeyValue: unknown, id: unknown, changes: unknown): Promise<Highlight[]> {
    const key = loadedKey('update', bookKeyValue)
    if (typeof id !== 'string') throw refusal('update', key, 'id', 'invalid-value')
    return enqueue(key, async () => {
      const { items, saving } = applyUpdate(key, id, changes)
      await saving
      log.info(`[highlights] ${short(key)}: updated ${what(items)}`)
      return items
    })
  }

  /**
   * F-016: the same checks and change as `update`, applied before this returns (memory changes and
   * the save is queued; it doesn't wait for the disk). For the note editor's last save while the
   * page unloads. The update is then queued once more behind the book's pending calls, so an
   * older update that was still waiting can't overwrite it; will-quit's flush waits for both.
   * Never throws: a refusal is a `{ ok: false }` value.
   */
  function updateSync(bookKeyValue: unknown, id: unknown, changes: unknown): HighlightSyncResult {
    try {
      const key = loadedKey('update', bookKeyValue)
      if (typeof id !== 'string') throw refusal('update', key, 'id', 'invalid-value')
      const { saving } = applyUpdate(key, id, changes)
      saving.catch((error: unknown) => {
        log.warn(`[highlights] ${short(key)}: couldn't save an update: ${errorName(error)}`)
      })
      update(key, id, changes).catch(() => undefined)
      return { ok: true }
    } catch (error) {
      return { ok: false, name: errorName(error), message: error instanceof Error ? error.message : 'refused' }
    }
  }

  function flushAll(): Record<string, Promise<void>> {
    const flushes: Record<string, Promise<void>> = {}
    for (const key of entries.keys()) {
      const tail = chains.get(key) ?? Promise.resolve()
      flushes[`highlights\\${key}.json`] = tail.then(() => entries.get(key)?.file.flush())
    }
    return flushes
  }

  function forget(key: string): Promise<void> {
    return enqueue(key, async () => {
      await entries.get(key)?.file.flush()
      entries.delete(key)
    }).catch(() => undefined)
  }

  function snapshot(key: string): Promise<HighlightsFile | null> {
    return enqueue(key, () => {
      const entry = entries.get(key)
      if (entry === undefined) return Promise.resolve(null)
      const { book, highlights } = entry.file.get().data
      return Promise.resolve({ book, highlights: [...highlights] })
    })
  }

  return { load, add, remove, restore, update, updateSync, flushAll, forget, snapshot }
}
