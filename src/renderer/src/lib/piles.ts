// F-069: the pure rules of the Margin Library in piles: the grid of columns, which books lie in one
// pile, how shelves flow along a row, which books are being read, and where an arrow key goes.
// Sizes: docs/design/margin/library-piles.md.
import type { RecentBook } from '../../../shared/ipc'

const COLUMN_MIN = 236
const COLUMN_GAP = 24
const PILE_MAX = 8
/** The next pile starts at one of places 6 to 9 of the books left (0-based 5 to 8). */
const BREAK_FROM = 5
const BREAK_TO = 8
/** The most books of the pile beside the open book, and the columns it needs. */
const READING_PILE = 4
const READING_PILE_COLUMNS = 4

export function gridColumns(width: number): number {
  return Math.max(1, Math.floor((width + COLUMN_GAP) / (COLUMN_MIN + COLUMN_GAP)))
}

/** FNV-1a, then its bits mixed: plain FNV-1a differs little between similar names. */
export function nameHash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

/**
 * The books in order, in piles of 5 to 8 (the last one 1 to 8). The border is chosen by the file
 * names, so one new book moves only the piles near it, not every pile after it.
 */
export function piles<T extends { fileName: string }>(books: readonly T[]): T[][] {
  const result: T[][] = []
  let start = 0
  while (books.length - start > PILE_MAX) {
    let at = BREAK_FROM
    let lowest = Infinity
    for (let i = BREAK_FROM; i <= BREAK_TO; i++) {
      const book = books[start + i]
      if (book === undefined) break
      const hash = nameHash(book.fileName)
      if (hash < lowest) {
        lowest = hash
        at = i
      }
    }
    result.push(books.slice(start, start + at))
    start += at
  }
  if (start < books.length) result.push(books.slice(start))
  return result
}

export interface FlowShelf {
  /** 0-based flow row. */
  row: number
  /** 1-based start column. */
  column: number
  /** Columns taken; the last shelf of a row runs to the right edge. */
  span: number
  /** Pile indices per board; every board after the first is "continued". */
  boards: number[][]
}

/** Shelves flow like words, one pile a column; a shelf with more piles than columns takes whole boards. */
export function flowShelves(pileCounts: readonly number[], columns: number): FlowShelf[] {
  const result: FlowShelf[] = []
  let row = 0
  /** Columns taken in the current row. */
  let used = 0
  const endRow = (): void => {
    const last = result[result.length - 1]
    if (used === 0 || last === undefined) return
    last.span = columns - last.column + 1
    row += 1
    used = 0
  }
  for (const count of pileCounts) {
    const boards = Array.from({ length: Math.max(1, Math.ceil(count / columns)) }, (_, board) =>
      Array.from({ length: Math.max(0, Math.min(columns, count - board * columns)) }, (_, i) => board * columns + i)
    )
    const long = boards.length > 1
    const span = long ? columns : Math.max(1, count)
    if (long || used + span > columns) endRow()
    result.push({ row, column: used + 1, span, boards })
    used += span
    if (long) endRow()
  }
  endRow()
  return result
}

/** In Recent, its file found and readable, and not yet on its last spread. */
export function isBeingRead(book: RecentBook, unreadable: boolean): boolean {
  const { exists, page, pageCount } = book
  return exists && !unreadable && page !== undefined && pageCount !== undefined && pageCount > 0 && page < pageCount - 1
}

/**
 * Reading now from the Recent list (newest first): the open book, the pile beside it (from 4
 * columns), the books left for the Recent shelf (missing ones last) and how many are being read.
 */
export function readingNow(
  recent: readonly RecentBook[],
  columns: number,
  unreadable: ReadonlySet<string> = new Set()
): { current: RecentBook | null; pile: RecentBook[]; rest: RecentBook[]; count: number } {
  const read = recent.filter((book) => isBeingRead(book, unreadable.has(book.path)))
  const current = read[0] ?? null
  const pile = columns >= READING_PILE_COLUMNS ? read.slice(1, 1 + READING_PILE) : []
  const others = recent.filter((book) => book !== current && !pile.includes(book))
  return {
    current,
    pile,
    rest: [...others.filter((book) => book.exists), ...others.filter((book) => !book.exists)],
    count: read.length
  }
}

export type MoveKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End'

/**
 * piles: the books' thicknesses, top to bottom; `at` and the result are places in reading order.
 * Up and Down go along the piles; Left and Right to the book of the next pile whose middle is at
 * about the same height above the board. null: stay.
 */
export function moveInShelf(piles: readonly (readonly number[])[], at: number, key: MoveKey): number | null {
  const places: { pile: number; height: number }[] = []
  piles.forEach((books, pile) => {
    let above = books.reduce((sum, thickness) => sum + thickness, 0)
    for (const thickness of books) {
      above -= thickness
      places.push({ pile, height: above + thickness / 2 })
    }
  })
  const from = places[at]
  if (from === undefined) return null
  let to: number
  if (key === 'Home') to = 0
  else if (key === 'End') to = places.length - 1
  else if (key === 'ArrowUp') to = at - 1
  else if (key === 'ArrowDown') to = at + 1
  else {
    const pile = from.pile + (key === 'ArrowLeft' ? -1 : 1)
    to = -1
    let nearest = Infinity
    places.forEach((place, index) => {
      const distance = Math.abs(place.height - from.height)
      if (place.pile === pile && distance < nearest) {
        nearest = distance
        to = index
      }
    })
  }
  return to === at || places[to] === undefined ? null : to
}
