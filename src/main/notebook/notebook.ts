// F-050: the Notebook's reader. Lists `highlights\`, reads each saved file the way the Library reads
// a book's saved page (`storage.peek`: read-only), and builds one capped answer.
//
//   readdir ──► exact names ──► stat (newest 2,000; over 16 MB not parsed) ──► one file at a time:
//     loaded entry (the open book, as it is now) or peek ──► valid items ──► rows
//   ──► titles (one peek) · offsets · places (8 at a time, networks never touched) ──► order ──► caps
//
// Nothing here calls `load`, `save`, `keepAside` or `discard`: a file is never written, migrated,
// given a `.bak` or kept aside because the reader looked. One load runs at a time. The log line holds
// counts only (D10).
import { win32 } from 'node:path'
import type { BookNotesResult, NotebookBook, NotebookLoadResult } from '../../shared/ipc'
import { displayTitle } from '../../renderer/src/lib/book-title'
import { checkBookIdentity, splitValid } from '../highlights/highlight-rules'
import type { HighlightsFile } from '../highlights/highlights'
import type { Log } from '../log'
import type { StoredObject } from '../storage/stored-file'
import {
  capRows,
  compareBooks,
  isHighlightsFileName,
  latestNotes,
  MAX_FILE_BYTES,
  MAX_FILES,
  newestCreatedAt,
  rowsOfFile
} from './notebook-rules'
import { openablePaths } from './openable'
import { checkPlaces } from './place'

export interface NotebookDeps {
  fs: {
    readdir(dir: string): Promise<string[]>
    stat(path: string): Promise<{ size: number; mtimeMs: number }>
  }
  /** `<storage>\highlights` */
  dir: string
  /** The highlights storage's read-only look. */
  peek(name: string, version: number): Promise<StoredObject | null>
  /** The books storage's read-only look. */
  peekBook(name: string, version: number): Promise<StoredObject | null>
  /** The titles storage's read-only look at `titles`. */
  peekTitles(): Promise<StoredObject | null>
  loaded: {
    snapshot(key: string): Promise<HighlightsFile | null>
    offsetOf(key: string): Promise<number | null>
  }
  exists(path: string): Promise<boolean>
  isKnownPath(path: string): boolean
  /** F-051: gets the answer's openable paths after each load. Missing: nothing is offered. */
  offerPaths?(paths: string[]): void
  /** F-062: a known book's key, without touching its file. Needed by `bookNotes` only. */
  keyOf?(path: string): string
  log: Pick<Log, 'info' | 'warn'>
}

export interface Notebook {
  /** Concurrent calls share one run; the next call reads again (no cache, D5). */
  load(): Promise<NotebookLoadResult>
  /** F-062: one known book's highlights, read-only; rejects for any other argument. */
  bookNotes(path: unknown): Promise<BookNotesResult>
}

const CURRENT_VERSION = 1
const MAX_OFFSET = 999

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isMissing = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'ENOENT'

/** Runs `task` over `items`, at most `limit` at once; results in input order. */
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

export function createNotebook(deps: NotebookDeps): Notebook {
  const { fs, dir, log } = deps
  let running: Promise<NotebookLoadResult> | null = null

  /** The cached titles by book key (one read-only look; a failure is no titles). */
  async function cachedTitles(): Promise<Record<string, unknown>> {
    try {
      const data = await deps.peekTitles()
      const titles = data?.titles
      return isRecord(titles) ? titles : {}
    } catch {
      return {}
    }
  }

  async function offsetOf(key: string): Promise<number> {
    try {
      const loaded = await deps.loaded.offsetOf(key)
      if (loaded !== null) return loaded
      const data = await deps.peekBook(key, CURRENT_VERSION)
      const offset = data?.pageOffset
      return typeof offset === 'number' && Number.isInteger(offset) && offset >= 0 && offset <= MAX_OFFSET ? offset : 0
    } catch {
      return 0
    }
  }

  /** The file's content: the loaded entry (the open book, as it is now), else a read-only peek. */
  async function contentOf(key: string): Promise<{ book: unknown; highlights: unknown } | null> {
    const loaded = await deps.loaded.snapshot(key)
    if (loaded !== null) return loaded
    const data = await deps.peek(key, CURRENT_VERSION)
    return data === null ? null : { book: data.book, highlights: data.highlights }
  }

  async function run(): Promise<NotebookLoadResult> {
    let names: string[]
    try {
      names = await fs.readdir(dir)
    } catch (error) {
      if (!isMissing(error)) throw error
      names = []
    }
    const keys: string[] = []
    for (const name of names) {
      const key = isHighlightsFileName(name)
      if (key !== null) keys.push(key)
    }

    let unreadable = 0
    const stats = await mapLimit(keys, 16, async (key) => {
      try {
        const info = await fs.stat(`${dir}\\${key}.json`)
        return { key, size: info.size, mtimeMs: info.mtimeMs }
      } catch {
        return null
      }
    })
    const present = stats.filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    unreadable += stats.length - present.length
    // The newest files first (ties by name, so the cut is the same every time).
    present.sort((a, b) => b.mtimeMs - a.mtimeMs || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    const chosen = present.slice(0, MAX_FILES)
    const filesLeftOut = present.length - chosen.length

    const titles = await cachedTitles()
    const built: Array<{ book: NotebookBook; newest: string }> = []
    // One file at a time: five files of 5,000 highlights never sit in memory together.
    for (const entry of chosen) {
      if (entry.size > MAX_FILE_BYTES) {
        unreadable += 1
        continue
      }
      let content: { book: unknown; highlights: unknown } | null
      try {
        content = await contentOf(entry.key)
      } catch {
        content = null
      }
      if (content === null || !Array.isArray(content.highlights)) {
        unreadable += 1
        continue
      }
      const identity = checkBookIdentity(content.book)
      const { valid } = splitValid(content.highlights, identity.ok ? identity.value.pageCount : Number.MAX_SAFE_INTEGER)
      // Nothing to show or lose: skipped silently. Items without a valid `book` can't be listed.
      if (valid.length === 0) continue
      if (!identity.ok) {
        unreadable += 1
        continue
      }
      const { path, pageCount } = identity.value
      const fileName = win32.basename(path)
      const meta = titles[entry.key]
      const metaTitle = isRecord(meta) && typeof meta.title === 'string' ? meta.title : null
      const shown = displayTitle(metaTitle, fileName)
      const rows = rowsOfFile(valid)
      built.push({
        newest: newestCreatedAt(rows),
        book: {
          key: entry.key,
          path,
          fileName,
          title: metaTitle !== null && shown !== displayTitle(null, fileName) ? shown : null,
          place: 'ok',
          pageOffset: await offsetOf(entry.key),
          pageCount,
          rows
        }
      })
    }

    const places = await checkPlaces(
      built.map((item) => item.book.path),
      { exists: deps.exists, isKnownPath: deps.isKnownPath }
    )
    built.sort((a, b) => compareBooks({ newest: a.newest, fileName: a.book.fileName, key: a.book.key }, { newest: b.newest, fileName: b.book.fileName, key: b.book.key }))
    const ordered = built.map((item) => ({ ...item.book, place: places.get(item.book.path) ?? 'missing' }))
    const capped = capRows(ordered)
    deps.offerPaths?.(openablePaths(capped.books))

    const rowCount = capped.books.reduce((sum, book) => sum + book.rows.length, 0)
    log.info(`[notebook] ${capped.books.length} books, ${rowCount} highlights, ${unreadable} unreadable`)
    return { books: capped.books, unreadable, filesLeftOut, truncated: capped.truncated }
  }

  function load(): Promise<NotebookLoadResult> {
    if (running !== null) return running
    const current = run().finally(() => {
      running = null
    })
    running = current
    return current
  }

  /** The same reading rules as `run()`, for one book. */
  async function readNotes(key: string): Promise<BookNotesResult> {
    const unavailable: BookNotesResult = { status: 'unavailable' }
    let content: { book: unknown; highlights: unknown } | null = await deps.loaded.snapshot(key)
    if (content === null) {
      try {
        const info = await fs.stat(`${dir}\\${key}.json`)
        if (info.size > MAX_FILE_BYTES) return unavailable
      } catch (error) {
        if (!isMissing(error)) return unavailable
        return { status: 'ok', count: 0, latest: [], pageOffset: await offsetOf(key) }
      }
      content = await contentOf(key)
    }
    if (content === null || !Array.isArray(content.highlights)) return unavailable
    const identity = checkBookIdentity(content.book)
    const { valid } = splitValid(content.highlights, identity.ok ? identity.value.pageCount : Number.MAX_SAFE_INTEGER)
    if (valid.length > 0 && !identity.ok) return unavailable
    const rows = rowsOfFile(valid)
    return { status: 'ok', count: rows.length, latest: latestNotes(rows), pageOffset: await offsetOf(key) }
  }

  async function bookNotes(path: unknown): Promise<BookNotesResult> {
    if (typeof path !== 'string' || !deps.isKnownPath(path)) {
      const reason = typeof path !== 'string' ? 'not-a-string' : 'not-allowed'
      log.warn(`[notebook] notebook:book refused: ${reason}`)
      throw new Error(`notebook:book refused: ${reason}`)
    }
    let result: BookNotesResult
    try {
      result = deps.keyOf === undefined ? { status: 'unavailable' } : await readNotes(deps.keyOf(path))
    } catch {
      result = { status: 'unavailable' }
    }
    log.info(`[notebook] one book: ${result.status === 'ok' ? `${result.count} highlights` : 'unreadable'}`)
    return result
  }

  return { load, bookNotes }
}
