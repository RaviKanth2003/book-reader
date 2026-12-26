// F-051: the Notebook's filter. A substring match of F-014's folded text (NFKC, lower case, one
// space per run, no soft hyphens) over a row's text, its note, its book's title and its file name.
// Not `normalizeText` itself: that builds a per-character map, too slow for 15,000 rows. Pure.
import type { NotebookBook, NotebookRow } from '../../../shared/ipc'

const MAX_FILTER_CHARS = 200

export function foldText(s: string): string {
  return (
    s
      .normalize('NFKC')
      .toLowerCase()
      .replace(/\u00AD/g, '')
      .replace(/\s+/g, ' ')
      // Lower-casing a whole string gives a word's last sigma its final form.
      .replace(/ς/g, 'σ')
  )
}

export interface FilteredNotebook {
  books: NotebookBook[]
  /** Rows that match, of `total`. */
  shown: number
  total: number
  /** False: the filter is empty and `books` is the list handed in. */
  active: boolean
}

/** A row's folded text and note, kept while the loaded list lives. */
const folded = new WeakMap<NotebookRow, { text: string; note: string }>()

function foldedRow(row: NotebookRow): { text: string; note: string } {
  let entry = folded.get(row)
  if (entry === undefined) {
    entry = { text: foldText(row.text ?? ''), note: foldText(row.note ?? '') }
    folded.set(row, entry)
  }
  return entry
}

export function filterNotebook(books: NotebookBook[], query: string): FilteredNotebook {
  const needle = foldText(Array.from(query).slice(0, MAX_FILTER_CHARS).join('')).trim()
  const total = books.reduce((sum, book) => sum + book.rows.length, 0)
  if (needle === '') return { books, shown: total, total, active: false }
  const matching: NotebookBook[] = []
  let shown = 0
  for (const book of books) {
    const name = book.fileName.replace(/\.pdf$/i, '')
    const wholeBook = foldText(book.title ?? name).includes(needle) || foldText(name).includes(needle)
    const rows = wholeBook
      ? book.rows
      : book.rows.filter((row) => {
          const { text, note } = foldedRow(row)
          return text.includes(needle) || note.includes(needle)
        })
    if (rows.length === 0) continue
    shown += rows.length
    matching.push({ ...book, rows })
  }
  return { books: matching, shown, total, active: true }
}
