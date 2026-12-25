// F-050: the Notebook's pure rules: which files, how a row is made, the order of books, the caps.
//
//   highlights file ──► valid items ──► groupHighlights (a pair is one row) ──► sortRows (no PDF open)
//        ──► rows (text cut, colour and note narrowed) ──► books newest first ──► capRows
//
// Main reuses the renderer's pure `lib/` modules (no DOM in them) so the panel and the Notebook
// never disagree about a pair, a colour, a note or the order.
import type { BookNote, Highlight, NotebookBook, NotebookRow } from '../../shared/ipc'
import { groupHighlights } from '../../renderer/src/lib/highlight-groups'
import { sortRows } from '../../renderer/src/lib/highlight-order'

/** F-031's entry cap: at most this many files are read. */
export const MAX_FILES = 2_000
/** A bigger file is not parsed (it counts as unreadable). */
export const MAX_FILE_BYTES = 16 * 1024 * 1024
export const MAX_ROWS = 20_000
/** Code points of a row's text. */
export const MAX_TEXT_CHARS = 600
/** Characters of text and notes in one answer. */
export const MAX_TOTAL_CHARS = 5_000_000

const FILE_NAME = /^([0-9a-f]{32})\.json$/

/** The key of a highlights file's name when it is exactly 32 hex characters plus `.json`, else null. */
export function isHighlightsFileName(name: string): string | null {
  const match = FILE_NAME.exec(name)
  return match === null ? null : (match[1] as string)
}

/** Whitespace collapsed (as the panel shows it), at most 600 code points, then `…`. */
export function cutText(text: string): string {
  const collapsed = text.replace(/\s+/g, ' ').trim()
  if (collapsed.length <= MAX_TEXT_CHARS) return collapsed
  const points = [...collapsed]
  return points.length <= MAX_TEXT_CHARS ? collapsed : `${points.slice(0, MAX_TEXT_CHARS).join('')}…`
}

/** The rows of one file's valid items, in page order (the panel's order with no page geometry). */
export function rowsOfFile(highlights: Highlight[]): NotebookRow[] {
  return sortRows(groupHighlights(highlights), new Map()).map((row) => ({
    id: row.id,
    page: row.page,
    lastPage: row.lastPage,
    kind: row.kind,
    text: row.text === null ? null : cutText(row.text),
    color: row.color,
    note: row.note,
    createdAt: (row.parts[0] as Highlight).createdAt
  }))
}

/** The newest `createdAt` of the rows ('' for none). */
export function newestCreatedAt(rows: readonly NotebookRow[]): string {
  let newest = ''
  for (const row of rows) if (row.createdAt > newest) newest = row.createdAt
  return newest
}

/** F-062: the newest rows first (ties by id), as the book record shows them. */
export function latestNotes(rows: readonly NotebookRow[], max = 3): BookNote[] {
  return [...rows]
    .sort((a, b) => (a.createdAt === b.createdAt ? (a.id < b.id ? -1 : 1) : a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, max)
    .map(({ color, text, page, kind }) => ({ color, text, page, kind }))
}

export interface BookSort {
  newest: string
  fileName: string
  key: string
}

/** Books by their newest highlight, newest first; ties by file name, then key. */
export function compareBooks(a: BookSort, b: BookSort): number {
  if (a.newest !== b.newest) return a.newest < b.newest ? 1 : -1
  if (a.fileName !== b.fileName) return a.fileName < b.fileName ? -1 : 1
  if (a.key !== b.key) return a.key < b.key ? -1 : 1
  return 0
}

const charsOf = (row: NotebookRow): number => (row.text?.length ?? 0) + (row.note?.length ?? 0)

/**
 * Cuts the answer at 20,000 rows or 5,000,000 characters of text and notes, counted in display order
 * (books in order, rows in order): the first row that would pass a cap and every later row are left
 * out. A book left with no row is dropped. The input is not changed.
 */
export function capRows(books: NotebookBook[]): {
  books: NotebookBook[]
  truncated: { shown: number; total: number } | null
} {
  let total = 0
  for (const book of books) total += book.rows.length
  let shown = 0
  let chars = 0
  let cut = false
  const kept: NotebookBook[] = []
  for (const book of books) {
    if (cut) break
    let take = 0
    for (const row of book.rows) {
      const size = charsOf(row)
      if (shown + 1 > MAX_ROWS || chars + size > MAX_TOTAL_CHARS) {
        cut = true
        break
      }
      shown += 1
      chars += size
      take += 1
    }
    if (take === book.rows.length) kept.push(book)
    else if (take > 0) kept.push({ ...book, rows: book.rows.slice(0, take) })
  }
  return cut ? { books: kept, truncated: { shown, total } } : { books, truncated: null }
}
