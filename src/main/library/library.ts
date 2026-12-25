// The library service (F-011): scan, folders, and the five channels that take a path from the
// page. Pure apart from its injected dependencies, so every refusal has a unit test.
//
//   page ──path──► check: a string? in the latest scan (or extraPaths)? ──no──► one log line,
//                    │                                                        reject (LibraryRefusal)
//                    yes
//                    ▼
//   read: size ≤ 128 MiB → readBook · open: bookAccess.allow · get/save-cover: key + fresh stamp
//
// Main never trusts a name from the page: a cover's file name comes from the path's book key and
// a stamp main computes from its own stat.
import { win32 } from 'node:path'
import type { BookTitle, LibraryBook, LibraryScan, ReadBookResult, RecentBook } from '../../shared/ipc'
import type { BookAccess } from '../book-access'
import { readBook, type BookFs } from '../book-files'
import type { Log } from '../log'
import type { SettingsFile } from '../saved/app-files'
import { folderKey, MAX_LIBRARY_FOLDERS } from '../saved/library-folders'
import type { SavedFile } from '../saved/saved-file'
import { cutTitle, exceeds, MAX_SAVE_TITLE_CHARS, type TitlesFile } from '../saved/titles-file'
import { createAllowList } from './allow-list'
import { coverFileName, coverStamp, isWebp, type Covers } from './covers'
import { scanLibrary, type ScanFs } from './library-scan'

export type RefusalReason = 'not-a-string' | 'not-allowed' | 'too-large' | 'not-webp' | 'unknown-folder' | 'bad-title'

/** A call main refused; IPC turns it into a rejection. Its message never holds a path. */
export class LibraryRefusal extends Error {
  readonly channel: string
  readonly reason: RefusalReason
  constructor(channel: string, reason: RefusalReason) {
    super(`${channel} refused: ${reason}`)
    this.name = 'LibraryRefusal'
    this.channel = channel
    this.reason = reason
  }
}

export const MAX_LIBRARY_READ_BYTES = 128 * 1024 * 1024
export const FOLDER_LIMIT_MESSAGE = 'Book Reader can show up to 20 library folders.'
/** Stats in flight at once while a scan stamps its books. */
const STAT_CONCURRENCY = 32

export interface LibraryDeps {
  settings: Pick<SavedFile<SettingsFile>, 'get' | 'patch'>
  covers: Covers
  /** F-027: titles.json (its own storage folder). */
  titles: Pick<SavedFile<TitlesFile>, 'get' | 'patch'>
  scanFs: ScanFs
  /** book-files.ts: stat (with mtimeMs) + readFile. */
  bookFs: BookFs
  /** F-001's list, for library:open. */
  access: Pick<BookAccess, 'allow'>
  bookKey(path: string): string
  /**
   * The scan's book key from a real path (real root + relative path), so a scan needs no sync
   * realpath per book. Must give the same key as `bookKey` for a path without links (the scan
   * skips links). When left out, the scan uses `bookKey(path)` for each book.
   */
  scanKeyOf?(realPath: string): string
  /** F-012: the Recent books (book-state's `recent()`); `scan()` returns them as `recent`. */
  recent(): Promise<RecentBook[]>
  /** F-060: book-state's saved positions by the scan's book keys. */
  positions?(keys: readonly string[]): Promise<ReadonlyMap<string, { page: number; pageCount: number }>>
  /** The paths besides the scan that library:open accepts: F-012's `recentBooks`. */
  extraPaths(): readonly string[]
  /** F-062: the book key of a network path without touching it (no realpath). */
  networkKey?(path: string): string
  /** Main's folder dialog, or the test stub. */
  chooseFolder(): Promise<string | null>
  /** appNotices.push({ message }). */
  notify(message: string): void
  log: Pick<Log, 'info' | 'warn'>
  now(): number
}

export interface Library {
  scan(): Promise<LibraryScan>
  addFolder(): Promise<LibraryScan | null>
  removeFolder(path: unknown): Promise<LibraryScan>
  /**
   * ADV-04 (Undo): puts back a folder this session's removeFolder took out, at its old place, once.
   * Refuses any other path: the page still can't add a folder main's dialog never gave.
   */
  restoreFolder(path: unknown): Promise<LibraryScan>
  read(path: unknown): Promise<ReadBookResult>
  open(path: unknown): boolean
  getCover(path: unknown): Promise<Uint8Array | null>
  saveCover(path: unknown, bytes: unknown): Promise<void>
  /** F-027: caches the PDF title of a listed book (cut to 400 code points); never logs it. */
  saveTitle(path: unknown, title: unknown): Promise<void>
  /** F-050: whether this exact path is in the scan or in Recent (the reader chose it there). No disk access. */
  isKnownPath(path: string): boolean
  /** F-062: a known book's key: the scan's own; a network path's without disk access. */
  bookKeyOfKnown(path: string): string
  /** Test hook: library:read calls that reached the file system. */
  readsDone(): number
}

/** Runs `task` over `items` with at most `limit` in flight; results in input order. */
async function mapLimit<T, R>(items: readonly T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const index = next
      next += 1
      results[index] = await task(items[index] as T)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

export function createLibrary(deps: LibraryDeps): Library {
  const { settings, covers, titles, scanFs, bookFs, log } = deps
  const allowList = createAllowList(deps.extraPaths)
  let scansStarted = 0
  let scanApplied = 0
  let reads = 0
  /** F-062: the applied scan's book keys by path. */
  let scanKeys = new Map<string, string>()
  /** Folder add/remove run one after another, so two patches can't interleave (plan R5). */
  let folderQueue: Promise<unknown> = Promise.resolve()
  /** ADV-04: folders removed this session (by folder key), with their saved spelling and place. */
  const removed = new Map<string, { path: string; index: number }>()

  const refuse = (channel: string, reason: RefusalReason): LibraryRefusal => {
    log.warn(`[library] ${channel} refused: ${reason}`)
    return new LibraryRefusal(channel, reason)
  }

  /** A string in the allow-list, else throws the refusal (after its one log line). */
  const listedPath = (channel: string, path: unknown): string => {
    if (typeof path !== 'string') throw refuse(channel, 'not-a-string')
    if (!allowList.isAllowed(path)) throw refuse(channel, 'not-allowed')
    return path
  }

  const stampOf = async (path: string): Promise<{ size: number; stamp: string } | null> => {
    try {
      const info = await bookFs.stat(path)
      return { size: info.size, stamp: coverStamp({ size: info.size, mtimeMs: info.mtimeMs ?? 0 }) }
    } catch {
      return null
    }
  }

  /** F-027: `read` when the cached entry for the key was read at this stamp, else `unread`. */
  const titleOf = (
    key: string,
    stamp: string | null,
    entries: Readonly<Record<string, { stamp: string; title: string | null }>>
  ): BookTitle => {
    const entry = Object.prototype.hasOwnProperty.call(entries, key) ? entries[key] : undefined
    return entry !== undefined && stamp !== null && entry.stamp === stamp
      ? { state: 'read', title: entry.title }
      : { state: 'unread' }
  }

  const folders = (): string[] => [...settings.get().data.libraryFolders]

  function inFolderQueue<T>(task: () => Promise<T>): Promise<T> {
    const run = folderQueue.then(task, task)
    folderQueue = run.catch(() => undefined)
    return run
  }

  /** The compare form of a folder through its real path (`D:\Books` and a junction to it are one). */
  const realFolderKey = async (path: string): Promise<string> => {
    let real: string
    try {
      real = await scanFs.realpath(path)
    } catch {
      real = win32.resolve(path)
    }
    return folderKey(real)
  }

  async function scan(): Promise<LibraryScan> {
    const started = deps.now()
    scansStarted += 1
    const sequence = scansStarted
    const scanKeyOf = deps.scanKeyOf
    const result = await scanLibrary(folders(), scanFs, scanKeyOf === undefined ? {} : { keyOf: scanKeyOf })
    const cached = await covers.cached()
    const titleEntries = titles.get().data.titles
    const keyOfScanned = (book: { path: string; key: string }): string =>
      scanKeyOf === undefined ? deps.bookKey(book.path) : book.key
    let positions: ReadonlyMap<string, { page: number; pageCount: number }> = new Map()
    try {
      if (deps.positions !== undefined) positions = await deps.positions(result.books.map(keyOfScanned))
    } catch (error) {
      log.warn(`[library] couldn't read the saved positions: ${error instanceof Error ? error.name : 'unknown'}`)
    }
    const keys = new Map<string, string>()
    const books: LibraryBook[] = await mapLimit(result.books, STAT_CONCURRENCY, async (book) => {
      const stamp = await stampOf(book.path)
      const key = keyOfScanned(book)
      keys.set(book.path, key)
      const cover = stamp !== null && cached.has(coverFileName(key, stamp.stamp)) ? 'cached' : 'missing'
      const title = titleOf(key, stamp?.stamp ?? null, titleEntries)
      return { path: book.path, fileName: book.fileName, cover, title, ...positions.get(key) }
    })
    // Only the newest scan replaces the allow-list; an older one finishing late changes nothing.
    if (sequence > scanApplied) {
      scanApplied = sequence
      allowList.replaceScan(books.map((book) => book.path))
      scanKeys = keys
    }
    const unreachable = result.folders.filter((folder) => folder.status === 'unreachable').length
    log.info(
      `[library] scan: ${books.length} books, ${unreachable} folders unreachable (${Math.round(deps.now() - started)} ms)`
    )
    let recent: RecentBook[] = []
    try {
      recent = await deps.recent()
    } catch (error) {
      log.warn(`[library] couldn't read the recent books: ${error instanceof Error ? error.name : 'unknown'}`)
    }
    const withTitles = await mapLimit(recent, STAT_CONCURRENCY, async (book) => {
      const stamp = await stampOf(book.path)
      let key: string
      try {
        key = deps.bookKey(book.path)
      } catch {
        return { ...book, title: { state: 'unread' } as BookTitle }
      }
      return { ...book, title: titleOf(key, stamp?.stamp ?? null, titleEntries) }
    })
    return { folders: result.folders, books, truncated: result.truncated, recent: withTitles }
  }

  return {
    scan,

    addFolder: () =>
      inFolderQueue(async () => {
        const chosen = await deps.chooseFolder()
        if (chosen === null) return null
        const resolved = win32.resolve(chosen)
        const current = folders()
        const chosenKeys = [folderKey(resolved), await realFolderKey(resolved)]
        for (const folder of current) {
          if (chosenKeys.includes(folderKey(folder)) || chosenKeys.includes(await realFolderKey(folder))) {
            return scan()
          }
        }
        if (current.length >= MAX_LIBRARY_FOLDERS) {
          deps.notify(FOLDER_LIMIT_MESSAGE)
          return scan()
        }
        try {
          await settings.patch({ libraryFolders: [...current, resolved] })
          // Added again by the dialog: an older Undo for it has nothing left to undo.
          removed.delete(folderKey(resolved))
        } catch (error) {
          log.warn(`[library] couldn't add a folder: ${error instanceof Error ? error.name : 'unknown'}`)
        }
        return scan()
      }),

    removeFolder: (path) =>
      inFolderQueue(async () => {
        if (typeof path !== 'string') throw refuse('library:remove-folder', 'not-a-string')
        const current = folders()
        const key = folderKey(path)
        const listed = current.find((folder) => folderKey(folder) === key)
        if (listed === undefined) throw refuse('library:remove-folder', 'unknown-folder')
        await settings.patch({ libraryFolders: current.filter((folder) => folder !== listed) })
        removed.set(key, { path: listed, index: current.indexOf(listed) })
        return scan()
      }),

    restoreFolder: (path) =>
      inFolderQueue(async () => {
        if (typeof path !== 'string') throw refuse('library:restore-folder', 'not-a-string')
        const key = folderKey(path)
        const entry = removed.get(key)
        const current = folders()
        // Only a folder main removed, and only while it is still out of the list.
        if (entry === undefined || current.some((folder) => folderKey(folder) === key)) {
          throw refuse('library:restore-folder', 'unknown-folder')
        }
        if (current.length >= MAX_LIBRARY_FOLDERS) {
          deps.notify(FOLDER_LIMIT_MESSAGE)
          return scan()
        }
        const next = [...current]
        next.splice(Math.min(entry.index, next.length), 0, entry.path)
        await settings.patch({ libraryFolders: next })
        removed.delete(key)
        return scan()
      }),

    async read(input) {
      const path = listedPath('library:read', input)
      const info = await stampOf(path)
      if (info !== null && info.size > MAX_LIBRARY_READ_BYTES) throw refuse('library:read', 'too-large')
      reads += 1
      return readBook(
        path,
        { allow: () => undefined, isAllowed: (candidate) => allowList.isAllowed(candidate) },
        { fs: bookFs, maxBytes: MAX_LIBRARY_READ_BYTES, log: (line) => log.warn(line) }
      )
    },

    open(input) {
      const path = listedPath('library:open', input)
      deps.access.allow(path)
      return true
    },

    async getCover(input) {
      const path = listedPath('library:get-cover', input)
      const info = await stampOf(path)
      // F-062: a missing file has no stamp: its saved cover, for the book record.
      if (info === null) return covers.readLatest(deps.bookKey(path))
      return covers.read(deps.bookKey(path), info.stamp)
    },

    async saveCover(input, bytes) {
      const path = listedPath('library:save-cover', input)
      if (!isWebp(bytes)) throw refuse('library:save-cover', 'not-webp')
      const info = await stampOf(path)
      if (info === null) return
      await covers.save(deps.bookKey(path), info.stamp, bytes)
    },

    async saveTitle(input, title) {
      const path = listedPath('library:save-title', input)
      if (title !== null && (typeof title !== 'string' || exceeds(title, MAX_SAVE_TITLE_CHARS))) throw refuse('library:save-title', 'bad-title')
      const info = await stampOf(path)
      if (info === null) return
      const key = deps.bookKey(path)
      const entry = { stamp: info.stamp, title: title === null ? null : cutTitle(title) }
      const current = titles.get().data.titles
      const stored = Object.prototype.hasOwnProperty.call(current, key) ? current[key] : undefined
      if (stored !== undefined && stored.stamp === entry.stamp && stored.title === entry.title) return
      try {
        await titles.patch({ titles: { ...current, [key]: entry } })
      } catch (error) {
        log.warn(`[library] couldn't save a title: ${error instanceof Error ? error.name : 'unknown'}`)
      }
    },

    isKnownPath: (path) => allowList.isAllowed(path),

    bookKeyOfKnown(path) {
      const scanned = scanKeys.get(path)
      if (scanned !== undefined) return scanned
      if (deps.networkKey !== undefined && /^[\\/]{2}/.test(path)) return deps.networkKey(path)
      return deps.bookKey(path)
    },

    readsDone: () => reads
  }
}
