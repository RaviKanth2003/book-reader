// F-050: what the Notebook shows, as plain data. Pure, so the counts, the lines and the page text
// are unit-tested.
import type { NotebookBook, NotebookLoadResult, NotebookRow } from '../../../../shared/ipc'
import { rowLabel } from '../../lib/highlight-order'
import { applyPageOffset } from '../../lib/page-labels'

export type NotebookItem =
  | {
      kind: 'header'
      key: string
      title: string
      countText: string
      place: NotebookBook['place']
    }
  | {
      kind: 'row'
      key: string
      bookTitle: string
      pageText: string
      row: NotebookRow
    }

const plural = (n: number, one: string, many: string): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

/** The group's title: the cached sensible title, else the file name without `.pdf`. */
export const titleOfBook = (book: NotebookBook): string => book.title ?? book.fileName.replace(/\.pdf$/i, '')

export const highlightsText = (count: number): string => plural(count, 'highlight', 'highlights')

/** `3 highlights in 2 books`. */
export function countLine(result: NotebookLoadResult): string {
  const rows = result.books.reduce((sum, book) => sum + book.rows.length, 0)
  return `${highlightsText(rows)} in ${plural(result.books.length, 'book', 'books')}`
}

/** `Page 13`, `Pages 13–14`, or F-040's form when the book has a saved offset. */
export function pageText(row: NotebookRow, book: Pick<NotebookBook, 'pageOffset' | 'pageCount'>): string {
  return rowLabel(row.page, applyPageOffset(null, book.pageOffset, book.pageCount), row.lastPage)
}

/** A header per book, then its rows in the order main sent. */
export function notebookItems(result: NotebookLoadResult): NotebookItem[] {
  const items: NotebookItem[] = []
  for (const book of result.books) {
    const title = titleOfBook(book)
    items.push({ kind: 'header', key: `h:${book.key}`, title, countText: highlightsText(book.rows.length), place: book.place })
    for (const row of book.rows) {
      items.push({ kind: 'row', key: `r:${book.key}:${row.id}`, bookTitle: title, pageText: pageText(row, book), row })
    }
  }
  return items
}

/** The quiet last lines. */
export function footerLines(result: NotebookLoadResult): string[] {
  const lines: string[] = []
  if (result.unreadable > 0) {
    lines.push(
      result.unreadable === 1
        ? "1 book's highlights couldn't be read."
        : `${result.unreadable.toLocaleString('en-US')} books' highlights couldn't be read.`
    )
  }
  if (result.truncated !== null) {
    lines.push(
      `Showing ${result.truncated.shown.toLocaleString('en-US')} of ${result.truncated.total.toLocaleString('en-US')} highlights.`
    )
  }
  if (result.filesLeftOut > 0) lines.push('Some books were left out.')
  return lines
}
