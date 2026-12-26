// The book-state module (F-012): one `books\<key>.json` per book (identity and page), on F-023's
// createSavedFile, plus the Recent list kept in `session.json`.
//
//   load(identity) -> key -> file loaded once, kept in memory -> status (F-007's compareIdentity)
//                                   +-> book moves to the front of session.recentBooks
//   setPage(identity, page) -> per-book queue -> (changed: keep the old file aside) -> patch
//
// Every call of one book runs in that book's queue, so a load never sees a page before its save
// started. A refusal rejects, changes nothing and writes one log line naming the channel, the
// field and the reason; no log line ever holds a path or a title (D10).
import { win32 } from 'node:path'
import type {
  BookDirection,
  BookDirectionResult,
  BookIdentity,
  BookmarksResult,
  BookPageOffsetResult,
  BookStateLoadResult,
  LastBook,
  RecentBook
} from '../../shared/ipc'
import type { BookAccess } from '../book-access'
import { addBookmarks, removeBookmarks, visibleBookmarks } from './bookmark-rules'
import { bookKey, normalizeBookPath, type Realpath } from '../highlights/book-key'
import { checkBookIdentity, compareIdentity } from '../highlights/highlight-rules'
import type { Log } from '../log'
import type { Session } from '../saved/app-files'
import { isAbsoluteBookPath, MAX_LAST_BOOK_PATH_LENGTH } from '../saved/last-book'
import { dropRecent, pushRecent } from '../saved/recent-books'
import { createSavedFile, type SavedFile } from '../saved/saved-file'
import { mergeStored, type FieldSpecs } from '../saved/saved-fields'
import { changeShelfIds, isShelfId, type ShelfChange } from '../shelves/shelf-rules'
import { StorageReadOnlyError } from '../storage/errors'
import type { Storage } from '../storage/storage'

/** `books\<key>.json` (schemaVersion 1). F-021 adds `direction`. */
export interface BookStateFile {
  book: BookIdentity | null
  page: number
  direction: BookDirection | null
  /** F-040: 0..999, 0 = the PDF's own numbers. */
  pageOffset: number
  /** F-039: kept as stored; bookmark-rules picks the items that count. */
  bookmarks: unknown[]
  /** F-057: the ids of the reader's shelves the book is on; kept as stored. */
  shelfIds: unknown[]
}

/**
 * F-060: a book's saved page and page count (both or neither); F-070: its saved direction, when it
 * has one; F-057: the shelf ids in its file, when it has any (also of a book never opened).
 */
export interface SavedPosition {
  page?: number
  pageCount?: number
  direction?: BookDirection
  shelfIds?: string[]
}
type ReadPosition = SavedPosition & { page: number; pageCount: number }

export type SetShelvesResult =
  | { ok: true; stored: unknown[]; changed: boolean }
  | { ok: false; reason: 'read-only' | 'save-failed' }

export interface BookStateDeps {
  storage: Pick<Storage, 'load' | 'save' | 'keepAside' | 'peek'>
  access: Pick<BookAccess, 'isAllowed'>
  session: Pick<SavedFile<Session>, 'get' | 'patch'>
  log: Pick<Log, 'info' | 'warn'>
  /** key -> the book file name, set before each load (the notice wrapper reads it). */
  bookNames: Map<string, string>
  exists(path: string): Promise<boolean>
  /** F-019: told the identity of every accepted load (main's record of the books loaded this session). */
  onLoaded?(key: string, book: BookIdentity): void
  now?: () => Date
  realpath?: Realpath
  /** F-060: the keys that have a books file. Left out: `positions` peeks every key it is given. */
  storedKeys?(): Promise<readonly string[]>
  /** F-057: false only when the book surely has no file; tells a damaged file from none. */
  hasFile?(key: string): Promise<boolean>
}

export interface BookStates {
  /**
   * F-060: the saved positions of these book keys, for the library scan: the loaded entry, else a
   * read-only peek. A book with shelves but no page (never opened, F-057) has only
   * `shelfIds`; books with neither are absent. Never loads, writes, renames or notifies.
   */
  positions(keys: readonly string[]): Promise<Map<string, SavedPosition>>
  /**
   * Checks the identity and that the path was chosen, else rejects (one log line). Loads the
   * book file on first use and compares the identity (a null stored `book` is ok); the page is
   * the stored one when ok (a page above the page count counts as invalid: 1), else 1. Moves the
   * book to the front of `recentBooks`, also when `changed`. Never writes the book file.
   */
  load(book: unknown): Promise<BookStateLoadResult>
  /**
   * The identity comes from an accepted `lastBook` patch. Not loaded this session with exactly
   * that identity: one log line, nothing saved. A `changed` book keeps its old file aside first.
   * Read-only: memory only. Never rejects.
   */
  setPage(identity: BookIdentity, page: number): Promise<void>
  /**
   * F-021. Rejects (one log line naming the field and the reason) unless `bookKey` is a book key that
   * names a book loaded in this session and `direction` is 'ltr' or 'rtl'. A `changed` book keeps
   * its old file aside first, as setPage does. Resolves once the file is saved.
   */
  setDirection(bookKey: unknown, direction: unknown): Promise<BookDirectionResult>
  /**
   * F-040. Rejects (one log line) unless `bookKey` names a book loaded in this session and `offset`
   * is a whole number from 0 to 999 below the book's page count. Same save path as setDirection.
   */
  setPageOffset(bookKey: unknown, offset: unknown): Promise<BookPageOffsetResult>
  /**
   * F-039. Rejects (one log line) unless `bookKey` names a book loaded in this session, `pages` is
   * 1 or 2 distinct pages of it and `on` is a boolean. A change is saved as setDirection saves; no
   * change or a read-only file writes nothing.
   */
  setBookmarks(bookKey: unknown, pages: unknown, on: unknown): Promise<BookmarksResult>
  /**
   * F-057: whether the book's file can take a shelf change. False for a file of a newer version and
   * for a damaged one, which is left as it is (opening the book recovers it, F-012).
   */
  canSetShelves(path: string, key: string): Promise<boolean>
  /**
   * F-057: puts the book on `change.on` and takes it off `change.off` in one save. The caller has
   * checked the path, the key and the ids. `known`: the ids to keep (changeShelfIds). No change
   * writes nothing; a refused or failed one leaves the file and memory as they were. A `changed`
   * book starts from no shelf and keeps its old file aside first. Never rejects.
   */
  setShelves(path: string, key: string, change: ShelfChange, known: ReadonlySet<string>): Promise<SetShelvesResult>
  /**
   * The Recent entries in order, with page and page count from each book file. A share path the
   * reader did not open in this session is never touched: it counts as there (`exists: true`).
   */
  recent(): Promise<RecentBook[]>
  /**
   * Drops a book from Recent (files untouched); returns `recent()`. Rejects (one log line) unless
   * `path` is a string with `lastBook`'s path rules. Matched against the listed paths without the
   * disk (same string, or the same once resolved, NFC and lower case): an unlisted path changes
   * nothing and is never looked up.
   */
  remove(path: unknown): Promise<RecentBook[]>
  /**
   * F-012 AC-1, kept under D20 (the start no longer reopens the last book): at start, a `lastBook`
   * whose book has no books file (a v0.2 session) writes that file with its identity and page, and
   * the book goes first in Recent, so the reader reopens it there at that page. A book that has a
   * file (or a read-only one) changes nothing. Never rejects: a failure is one log line (no path).
   */
  keepLastBookPage(lastBook: LastBook): Promise<void>
  /**
   * F-050: the saved page offset of a book loaded in this session (0 unless its status is 'ok'), after
   * the key's queue; null when the book isn't loaded. Reads nothing from disk, writes nothing.
   */
  offsetOf(key: string): Promise<number | null>
  /**
   * The reader asked to open this path (library:open accepted it): from now on it may be checked, also
   * when its file is gone and `load` never comes. No disk access.
   */
  markOpened(path: string): void
  /** Whether the reader opened this path (any spelling), or asked to, in this session. No disk access. */
  openedThisSession(path: string): boolean
  /** For the library allow-list. */
  recentPaths(): string[]
  /** One entry per loaded file, keyed `books\<key>.json`: settles after its pending work. */
  flushAll(): Record<string, Promise<void>>
  /**
   * F-030: waits for the key's queue, flushes its file and drops the loaded entry (the next call
   * loads the file again). Never rejects.
   */
  forget(key: string): Promise<void>
}

interface Entry {
  file: SavedFile<BookStateFile>
  /** The identity of the book as opened in this session (the newest load); null: never opened. */
  opened: BookIdentity | null
  status: 'ok' | 'changed'
}

const CURRENT_VERSION = 1

const errorName = (error: unknown): string => (error instanceof Error ? error.name : 'unknown')

const FIELDS: FieldSpecs<BookStateFile> = {
  book: {
    default: null,
    isValid: (value: unknown): value is BookIdentity | null => value === null || checkBookIdentity(value).ok
  },
  page: {
    default: 1,
    isValid: (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 1
  },
  direction: {
    default: null,
    isValid: (value: unknown): value is BookDirection | null => value === null || value === 'ltr' || value === 'rtl'
  },
  pageOffset: {
    default: 0,
    isValid: (value: unknown): value is number =>
      Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= 999
  },
  bookmarks: {
    default: [],
    isValid: (value: unknown): value is unknown[] => Array.isArray(value)
  },
  shelfIds: {
    default: [],
    isValid: (value: unknown): value is unknown[] => Array.isArray(value)
  }
}

/** F-030: what another module needs to open a books file through createSavedFile. */
export const BOOK_STATE_FILE = { currentVersion: CURRENT_VERSION, fields: FIELDS } as const

/** A book key as `bookKey` makes it: 32 lowercase hex characters. */
const BOOK_KEY = /^[0-9a-f]{32}$/

/**
 * A path's normalized form without the disk (resolve, NFC, lower case; no realpath), to match the
 * page's string against the Recent list: the page's string itself never reaches the file system
 * (a UNC path would make main contact a remote host, a slow share would freeze it).
 */
const spellingOf = (path: string): string => normalizeBookPath(path, (resolved) => resolved)

/** A network share: the first two characters are each `\` or `/`. */
export const isSharePath = (path: string): boolean => /^[\\/]{2}/.test(path)

/** The stored page when it fits the book, else 1. */
const usablePage = (page: number, pageCount: number): number => (page >= 1 && page <= pageCount ? page : 1)

export function createBookStates(deps: BookStateDeps): BookStates {
  const { storage, access, session, log, bookNames } = deps
  const now = deps.now ?? ((): Date => new Date())
  /** The spellings of the paths the reader opened, or asked to open, in this session. */
  const openedPaths = new Set<string>()
  const markOpened = (path: string): void => {
    openedPaths.add(spellingOf(path))
  }
  const openedThisSession = (path: string): boolean => openedPaths.has(spellingOf(path))
  /** session.json can hold any path (planted, restored): a share waits until the reader opens it. */
  const mustNotTouch = (path: string): boolean => isSharePath(path) && !openedThisSession(path)
  const keyOf = (path: string): string =>
    mustNotTouch(path) ? bookKey(path, (resolved) => resolved) : bookKey(path, deps.realpath)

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

  const short = (key: string): string => key.slice(0, 8)

  /** One warn line, then the Error to throw. Never the value, never a path. */
  function refusal(channel: string, field: string, reason: string): Error {
    log.warn(`[book-state] refused ${channel}: "${field}" (${reason})`)
    return new Error(`${channel} was refused: "${field}" (${reason}).`)
  }

  const newFile = (key: string): SavedFile<BookStateFile> =>
    createSavedFile<BookStateFile>({
      storage,
      name: key,
      currentVersion: CURRENT_VERSION,
      migrations: {},
      fields: FIELDS,
      rendererFields: [],
      log
    })

  /** The entry of a book, its file loaded on first use. Call inside the book queue. */
  async function entryOf(key: string): Promise<Entry> {
    let entry = entries.get(key)
    if (entry === undefined) {
      const file = newFile(key)
      await file.load()
      entry = { file, opened: null, status: 'ok' }
      entries.set(key, entry)
    }
    return entry
  }

  function load(book: unknown): Promise<BookStateLoadResult> {
    const check = checkBookIdentity(book)
    if (!check.ok) {
      return Promise.reject(
        refusal('book-state:load', check.field === null ? 'book' : `book.${check.field}`, check.reason)
      )
    }
    const opened = check.value
    if (!access.isAllowed(opened.path)) {
      return Promise.reject(refusal('book-state:load', 'book.path', 'not-chosen'))
    }
    markOpened(opened.path)
    const key = keyOf(opened.path)
    bookNames.set(key, win32.basename(opened.path))
    deps.onLoaded?.(key, opened)

    return enqueue(key, async () => {
      const entry = await entryOf(key)
      entry.opened = opened
      const { data, readOnly } = entry.file.get()
      entry.status = compareIdentity(data.book, opened, key, keyOf)
      const page = entry.status === 'ok' ? usablePage(data.page, data.book?.pageCount ?? opened.pageCount) : 1

      // Moved to the front now (also a changed book); the save goes on in the background.
      session
        .patch({
          recentBooks: pushRecent(
            session.get().data.recentBooks,
            { path: opened.path, openedAt: now().toISOString() },
            keyOf
          )
        })
        .catch((error: unknown) => {
          log.warn(`[book-state] couldn't remember the recent books: ${errorName(error)}`)
        })
      log.info(`[book-state] ${short(key)}: opened (page ${page})`)
      return {
        bookKey: key,
        status: entry.status,
        page, direction: entry.status === 'ok' ? data.direction : null,
        pageOffset: entry.status === 'ok' ? data.pageOffset : 0,
        bookmarks: entry.status === 'ok' ? visibleBookmarks(data.bookmarks, opened.pageCount) : [],
        readOnly
      }
    })
  }

  /**
   * A `changed` book keeps its old file aside (never deleted) and starts a fresh one; read-only
   * files are left alone. False when keeping aside failed: nothing changes. Call inside the queue.
   */
  async function startFreshIfChanged(key: string, entry: Entry): Promise<boolean> {
    if (entry.status !== 'changed' || entry.file.get().readOnly) return true
    try {
      await storage.keepAside(key, 'changed')
    } catch (error) {
      log.warn(`[book-state] ${short(key)}: couldn't keep the old file aside: ${errorName(error)}`)
      return false
    }
    log.info(`[book-state] ${short(key)}: changed book, old file kept aside`)
    const file = newFile(key)
    await file.load()
    entry.file = file
    entry.status = 'ok'
    return true
  }

  function setPage(identity: BookIdentity, page: number): Promise<void> {
    const key = keyOf(identity.path)
    return enqueue(key, async () => {
      const entry = entries.get(key)
      const opened = entry?.opened ?? null
      if (
        entry === undefined ||
        opened === null ||
        opened.fingerprint !== identity.fingerprint ||
        opened.pageCount !== identity.pageCount ||
        opened.fileSize !== identity.fileSize
      ) {
        log.info(`[book-state] ${short(key)}: ignored setPage (book not loaded)`)
        return
      }
      if (!(await startFreshIfChanged(key, entry))) return
      await entry.file.patch({ book: identity, page })
      log.info(`[book-state] ${short(key)}: saved (page ${page})`)
    })
  }

  function setDirection(bookKey: unknown, direction: unknown): Promise<BookDirectionResult> {
    const channel = 'book-state:set-direction'
    if (typeof bookKey !== 'string') return Promise.reject(refusal(channel, 'bookKey', 'not-a-string'))
    // Checked before the queue: it keeps one chain per key it ever saw, so an unknown key is
    // refused here and never stored.
    if (!BOOK_KEY.test(bookKey)) return Promise.reject(refusal(channel, 'bookKey', 'not-a-book-key'))
    if (direction !== 'ltr' && direction !== 'rtl') {
      return Promise.reject(refusal(channel, 'direction', 'not-ltr-or-rtl'))
    }
    if ((entries.get(bookKey)?.opened ?? null) === null) {
      return Promise.reject(refusal(channel, 'bookKey', 'not-loaded'))
    }
    return enqueue(bookKey, async () => {
      const entry = entries.get(bookKey)
      const opened = entry?.opened ?? null
      if (entry === undefined || opened === null) throw refusal(channel, 'bookKey', 'not-loaded')
      if (!(await startFreshIfChanged(bookKey, entry))) {
        throw new Error(`${channel}: the old file couldn't be kept aside, nothing was saved.`)
      }
      await entry.file.patch({ book: opened, direction })
      log.info(`[book-state] ${short(bookKey)}: saved direction`)
      return { direction, readOnly: entry.file.get().readOnly }
    })
  }

  function setPageOffset(bookKey: unknown, offset: unknown): Promise<BookPageOffsetResult> {
    const channel = 'book-state:set-page-offset'
    if (typeof bookKey !== 'string') return Promise.reject(refusal(channel, 'bookKey', 'not-a-string'))
    if (!BOOK_KEY.test(bookKey)) return Promise.reject(refusal(channel, 'bookKey', 'not-a-book-key'))
    const opened = entries.get(bookKey)?.opened ?? null
    if (opened === null) return Promise.reject(refusal(channel, 'bookKey', 'not-loaded'))
    if (typeof offset !== 'number' || !FIELDS.pageOffset.isValid(offset)) {
      return Promise.reject(refusal(channel, 'offset', 'not-a-whole-number-0-to-999'))
    }
    if (offset >= opened.pageCount) {
      return Promise.reject(refusal(channel, 'offset', 'not-below-the-page-count'))
    }
    return enqueue(bookKey, async () => {
      const entry = entries.get(bookKey)
      const current = entry?.opened ?? null
      if (entry === undefined || current === null) throw refusal(channel, 'bookKey', 'not-loaded')
      if (!(await startFreshIfChanged(bookKey, entry))) {
        throw new Error(`${channel}: the old file couldn't be kept aside, nothing was saved.`)
      }
      await entry.file.patch({ book: current, pageOffset: offset })
      log.info(`[book-state] ${short(bookKey)}: saved page offset`)
      return { pageOffset: offset, readOnly: entry.file.get().readOnly }
    })
  }

  function setBookmarks(bookKey: unknown, pages: unknown, on: unknown): Promise<BookmarksResult> {
    const channel = 'book-state:set-bookmarks'
    if (typeof bookKey !== 'string') return Promise.reject(refusal(channel, 'bookKey', 'not-a-string'))
    if (!BOOK_KEY.test(bookKey)) return Promise.reject(refusal(channel, 'bookKey', 'not-a-book-key'))
    const opened = entries.get(bookKey)?.opened ?? null
    if (opened === null) return Promise.reject(refusal(channel, 'bookKey', 'not-loaded'))
    if (!Array.isArray(pages) || pages.length < 1 || pages.length > 2) {
      return Promise.reject(refusal(channel, 'pages', 'not-1-or-2-pages'))
    }
    const wanted: unknown[] = Array.from(pages)
    const inBook = (page: unknown): page is number =>
      Number.isSafeInteger(page) && (page as number) >= 1 && (page as number) <= opened.pageCount
    if (!wanted.every(inBook) || new Set(wanted).size !== wanted.length) {
      return Promise.reject(refusal(channel, 'pages', 'not-distinct-pages-of-the-book'))
    }
    if (typeof on !== 'boolean') return Promise.reject(refusal(channel, 'on', 'not-a-boolean'))
    return enqueue(bookKey, async () => {
      const entry = entries.get(bookKey)
      const current = entry?.opened ?? null
      if (entry === undefined || current === null) throw refusal(channel, 'bookKey', 'not-loaded')
      // A changed book's stored bookmarks are another file's: not used, and not carried over.
      const items = entry.status === 'changed' ? [] : entry.file.get().data.bookmarks
      const { readOnly } = entry.file.get()
      const result = (stored: readonly unknown[]): BookmarksResult => ({
        bookmarks: visibleBookmarks(stored, current.pageCount),
        readOnly
      })
      if (readOnly) return result(items)
      const change = on
        ? addBookmarks(items, wanted, current.pageCount, now().toISOString())
        : removeBookmarks(items, wanted)
      const count = 'added' in change ? change.added : change.removed
      if (count === 0) return result(items)
      if (!(await startFreshIfChanged(bookKey, entry))) {
        throw new Error(`${channel}: the old file couldn't be kept aside, nothing was saved.`)
      }
      await entry.file.patch({ book: current, bookmarks: change.items })
      log.info(`[book-state] ${short(bookKey)}: bookmarks ${on ? 'added' : 'removed'} (${count} pages)`)
      return result(change.items)
    })
  }

  /** The book's entry when its file can be written, else null and nothing changes. Call inside the queue. */
  async function writableEntry(path: string, key: string): Promise<Entry | null> {
    bookNames.set(key, win32.basename(path))
    // `load` would rename a damaged file aside, so a file that can't be read is refused before it.
    if (!entries.has(key) && (await storage.peek(key, CURRENT_VERSION)) === null) {
      const present = deps.hasFile === undefined || (await deps.hasFile(key).catch(() => true))
      if (present) return null
    }
    const entry = await entryOf(key)
    return entry.file.get().readOnly ? null : entry
  }

  const canSetShelves = (path: string, key: string): Promise<boolean> =>
    enqueue(key, async () => (await writableEntry(path, key)) !== null).catch(() => false)

  function setShelves(
    path: string,
    key: string,
    change: ShelfChange,
    known: ReadonlySet<string>
  ): Promise<SetShelvesResult> {
    return enqueue(key, async (): Promise<SetShelvesResult> => {
      const entry = await writableEntry(path, key)
      if (entry === null) return { ok: false, reason: 'read-only' }
      // A changed book's stored shelves are another file's: not used, and not carried over.
      const stored = entry.status === 'changed' ? [] : entry.file.get().data.shelfIds
      const next = changeShelfIds(stored, change, known)
      if (next === null) return { ok: true, stored, changed: false }
      if (!(await startFreshIfChanged(key, entry))) return { ok: false, reason: 'save-failed' }
      // Only a book opened in this session has an identity to save; none is made up.
      const book = entry.opened === null ? {} : { book: entry.opened }
      await entry.file.patch({ ...book, shelfIds: next }, { rejectOnSaveFailure: true })
      return { ok: true, stored: next, changed: true }
    }).catch((error: unknown) => ({
      ok: false,
      reason: error instanceof StorageReadOnlyError ? 'read-only' : 'save-failed'
    }))
  }

  function offsetOf(key: string): Promise<number | null> {
    return enqueue(key, () => {
      const entry = entries.get(key)
      if (entry === undefined || entry.opened === null) return Promise.resolve(null)
      return Promise.resolve(entry.status === 'ok' ? entry.file.get().data.pageOffset : 0)
    })
  }

  const directionOf = (direction: BookDirection | null): { direction?: BookDirection } =>
    direction === null ? {} : { direction }
  const shelfIdsOf = (stored: readonly unknown[]): { shelfIds?: string[] } => {
    const shelfIds = stored.filter(isShelfId)
    return shelfIds.length === 0 ? {} : { shelfIds }
  }

  /** A book's saved page and page count (0 when unknown); only reads. Call inside the book queue. */
  async function positionOf(key: string): Promise<ReadPosition> {
    const entry = entries.get(key)
    if (entry === undefined) {
      // Only drawing the library (gap-report-v0.3 finding 6): a read-only peek, so a damaged file
      // is neither kept aside nor toasted now; the book's real load does both when it opens
      // (F-012 AC-4), in this session or a later one. Unusable: page 1, no page count.
      const stored = await storage.peek(key, CURRENT_VERSION)
      const data = mergeStored<BookStateFile>(stored ?? {}, FIELDS).data
      const pageCount = data.book?.pageCount ?? 0
      return { page: usablePage(data.page, pageCount), pageCount, ...directionOf(data.direction), ...shelfIdsOf(data.shelfIds) }
    }
    const { data } = entry.file.get()
    const changed = entry.status === 'changed'
    const pageCount = changed ? (entry.opened?.pageCount ?? 0) : (data.book?.pageCount ?? 0)
    // Another file at the same path: the page, the direction and the shelves aren't this book's.
    return changed
      ? { page: 1, pageCount }
      : { page: usablePage(data.page, pageCount), pageCount, ...directionOf(data.direction), ...shelfIdsOf(data.shelfIds) }
  }

  /** F-060: the positions of those books that have one, 32 at a time. */
  async function positions(keys: readonly string[]): Promise<Map<string, SavedPosition>> {
    let stored: Set<string> | null = null
    if (deps.storedKeys !== undefined) stored = new Set(await deps.storedKeys().catch(() => []))
    const wanted = keys.filter((key) => stored === null || stored.has(key) || entries.has(key))
    const found = new Map<string, SavedPosition>()
    for (let start = 0; start < wanted.length; start += 32) {
      await Promise.all(
        wanted.slice(start, start + 32).map(async (key) => {
          const position = await enqueue(key, () => positionOf(key))
          // F-057: a book put on a shelf before it was ever opened has no page to hand on.
          if (position.pageCount > 0) found.set(key, position)
          else if (position.shelfIds !== undefined) found.set(key, { shelfIds: position.shelfIds })
        })
      )
    }
    return found
  }

  function recentOne(path: string): Promise<RecentBook> {
    const key = keyOf(path)
    bookNames.set(key, win32.basename(path))
    const stored = enqueue(key, () => positionOf(key))
    const there = mustNotTouch(path) ? Promise.resolve(true) : deps.exists(path).catch(() => false)
    return Promise.all([stored, there]).then(([position, exists]) => ({
      path,
      fileName: win32.basename(path),
      ...position,
      exists
    }))
  }

  const recentPaths = (): string[] => session.get().data.recentBooks.map((entry) => entry.path)
  const recent = (): Promise<RecentBook[]> => Promise.all(recentPaths().map(recentOne))

  async function remove(path: unknown): Promise<RecentBook[]> {
    const channel = 'recent:remove'
    if (typeof path !== 'string') throw refusal(channel, 'path', 'not-a-string')
    if (path.length > MAX_LAST_BOOK_PATH_LENGTH) throw refusal(channel, 'path', 'too-long')
    if (path.includes('\0') || !isAbsoluteBookPath(path) || !/\.pdf$/i.test(path)) {
      throw refusal(channel, 'path', 'invalid-value')
    }
    const list = session.get().data.recentBooks
    // Only a listed path is ever looked up on disk; the page's string is matched without it.
    const spelling = spellingOf(path)
    const listed = list.find((item) => item.path === path || spellingOf(item.path) === spelling)
    if (listed !== undefined) {
      const left = dropRecent(list, listed.path, keyOf)
      try {
        await session.patch({ recentBooks: left })
      } catch (error) {
        log.warn(`[book-state] couldn't remember the recent books: ${errorName(error)}`)
      }
      log.info(`[book-state] ${short(keyOf(listed.path))}: removed from recent`)
    }
    return recent()
  }

  function keepLastBookPage(lastBook: LastBook): Promise<void> {
    const { page, ...identity } = lastBook
    const key = keyOf(identity.path)
    bookNames.set(key, win32.basename(identity.path))
    return enqueue(key, async () => {
      const entry = await entryOf(key)
      const { data, readOnly } = entry.file.get()
      // A stored identity means the book already has its file (v0.3 writes it with every page).
      if (readOnly || data.book !== null) return
      await entry.file.patch({ book: identity, page })
      await session.patch({
        recentBooks: pushRecent(
          session.get().data.recentBooks,
          { path: identity.path, openedAt: now().toISOString() },
          keyOf
        )
      })
      log.info(`[book-state] ${short(key)}: kept the last book's page (page ${page})`)
    }).catch((error: unknown) => {
      log.warn(`[book-state] couldn't keep the last book's page: ${errorName(error)}`)
    })
  }

  function flushAll(): Record<string, Promise<void>> {
    const flushes: Record<string, Promise<void>> = {}
    for (const key of entries.keys()) {
      const tail = chains.get(key) ?? Promise.resolve()
      flushes[`books\\${key}.json`] = tail.then(() => entries.get(key)?.file.flush())
    }
    return flushes
  }

  function forget(key: string): Promise<void> {
    return enqueue(key, async () => {
      await entries.get(key)?.file.flush()
      entries.delete(key)
    }).catch(() => undefined)
  }

  return { load, setPage, setDirection, setPageOffset, setBookmarks, canSetShelves, setShelves, offsetOf, recent, remove, keepLastBookPage, markOpened, openedThisSession, recentPaths, flushAll, forget, positions }
}
