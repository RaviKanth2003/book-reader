// F-050: what the Notebook shows, as plain data. Pure, so the counts, the lines and the page text
// are unit-tested.
import type { NotebookBook, NotebookLoadResult, NotebookRow } from '../../../../shared/ipc'
import { displayTitle } from '../../lib/book-title'
import { rowLabel } from '../../lib/highlight-order'
import { applyPageOffset } from '../../lib/page-labels'
import { spineColour, type Cloth } from '../../lib/spine'

export type NotebookItem =
  | {
      kind: 'header'
      key: string
      title: string
      countText: string
      place: NotebookBook['place']
      /** F-064: the book's cloth, from the title the Library shows for it. */
      cloth: Cloth
    }
  | {
      kind: 'row'
      key: string
      bookTitle: string
      pageText: string
      row: NotebookRow
      /** F-051: what opening the row needs to know about its book. */
      book: Pick<NotebookBook, 'path' | 'fileName' | 'place'>
    }

const plural = (n: number, one: string, many: string): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

/** The group's title: the cached sensible title, else the file name without `.pdf`. */
export const titleOfBook = (book: NotebookBook): string => book.title ?? book.fileName.replace(/\.pdf$/i, '')

export const highlightsText = (count: number): string => plural(count, 'highlight', 'highlights')

/** `2 highlights`, or `1 of 2 highlights` when `total` is given (F-051). */
export const countText = (count: number, total?: number): string =>
  total === undefined ? highlightsText(count) : `${count.toLocaleString('en-US')} of ${highlightsText(total)}`

/** `3 highlights in 2 books`. */
export function countLine(result: NotebookLoadResult): string {
  const rows = result.books.reduce((sum, book) => sum + book.rows.length, 0)
  return `${highlightsText(rows)} in ${plural(result.books.length, 'book', 'books')}`
}

/** `Page 13`, `Pages 13–14`, or F-040's form when the book has a saved offset. */
export function pageText(row: NotebookRow, book: Pick<NotebookBook, 'pageOffset' | 'pageCount'>): string {
  return rowLabel(row.page, applyPageOffset(null, book.pageOffset, book.pageCount), row.lastPage)
}

/**
 * A header per book, then its rows in the order main sent. F-051: with a filter applied, `result`
 * holds the matching books and `totals` each book's row count before it (`1 of 2 highlights`).
 */
export function notebookItems(result: Pick<NotebookLoadResult, 'books'>, totals?: ReadonlyMap<string, number>): NotebookItem[] {
  const items: NotebookItem[] = []
  for (const book of result.books) {
    const title = titleOfBook(book)
    items.push({
      kind: 'header',
      key: `h:${book.key}`,
      title,
      countText: countText(book.rows.length, totals?.get(book.key)),
      place: book.place,
      cloth: spineColour(displayTitle(book.title, book.fileName))
    })
    for (const row of book.rows) {
      items.push({
        kind: 'row',
        key: `r:${book.key}:${row.id}`,
        bookTitle: title,
        pageText: pageText(row, book),
        row,
        book: { path: book.path, fileName: book.fileName, place: book.place }
      })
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
