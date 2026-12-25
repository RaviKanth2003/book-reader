// F-062: the pure rules of the Margin look's book record: which book the selection stands for, what
// a click on a spine does, and the words for the page the reader is on.
import type { BookTitle, LibraryScan, RecentBook } from '../../../shared/ipc'
import { isSameBookPath } from './book-file'
import { applyPageOffset } from './page-labels'

export interface RecordBook {
  path: string
  fileName: string
  title: BookTitle
  page?: number
  pageCount?: number
  /** The Recent entry, when the book stands there. */
  recent?: RecentBook
  missing: boolean
}

/** The selected book as the scan and Recent know it (Recent's page wins); null when neither does. */
export function recordOf(path: string, scan: LibraryScan | null, recentBooks: readonly RecentBook[]): RecordBook | null {
  const recent = recentBooks.find((book) => isSameBookPath(book.path, path))
  const scanned = scan?.books.find((book) => isSameBookPath(book.path, path))
  const known = recent ?? scanned
  if (known === undefined) return null
  const position = recent?.page !== undefined ? recent : scanned
  return {
    path: known.path,
    fileName: known.fileName,
    title: recent?.title ?? scanned?.title ?? { state: 'unread' },
    page: position?.page,
    pageCount: position?.pageCount,
    recent,
    missing: recent !== undefined && !recent.exists
  }
}

/**
 * A click on a spine by its click count. 0 is the keyboard: Enter selects, Enter again opens. The
 * second click of a double-click is left to the record's window listener.
 */
export function spineClick(detail: number, isSelected: boolean): 'select' | 'open' | 'none' {
  if (detail === 0) return isSelected ? 'open' : 'select'
  return detail === 1 ? 'select' : 'none'
}

/** The page line and the main button's words, in F-040's form where the book has a printed offset. */
export function positionTexts(
  page: number | undefined,
  pageCount: number | undefined,
  pageOffset: number
): { line: string; button: string } {
  if (page === undefined || pageCount === undefined || pageCount <= 0) {
    return { line: 'Not started', button: 'Start reading' }
  }
  const label = applyPageOffset(null, pageOffset, pageCount)?.[page - 1]
  if (label !== undefined && label !== String(page)) {
    return { line: `Page ${label} (${page} of ${pageCount})`, button: `Continue on page ${label}` }
  }
  return { line: `Page ${page} of ${pageCount}`, button: `Continue on page ${page}` }
}
