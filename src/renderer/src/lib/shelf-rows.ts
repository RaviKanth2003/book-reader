// F-057: the pure rows of the Margin Library with the reader's own shelves: which books stand on
// which shelf, every place one book stands at, what a drop does and where the dropped book will lie.
import type { LibraryBook, LibraryScan, RecentBook, Shelf } from '../../../shared/ipc'
import { normalizeWindowsPath } from './book-file'
import { piles } from './piles'
import { rowOfBook } from './spine'

/** Where one drawn copy of a book stands. `recent`: Reading now or the Recent shelf. */
export type BookPlace = 'recent' | 'folder' | `shelf ${string}`
export type DropTarget = BookPlace | 'new'
/** The shelf ids of each book, by `shelfKey` of its path. */
export type BookShelves = Readonly<Record<string, readonly string[]>>
export type RowBook = LibraryBook | RecentBook

export interface ShelfRows {
  mine: { shelf: Shelf; books: RowBook[] }[]
  /** `total`: all books of the folder, also those on a shelf of mine. */
  folders: { path: string; books: RowBook[]; total: number }[]
}

/** The form in which two spellings of one book's path are equal (isSameBookPath). */
export const shelfKey = (path: string): string => normalizeWindowsPath(path) ?? path

const form = (name: string): string => name.toLowerCase()

/** A to Z, case ignored; the same name twice (a hand-edited file): by id. */
export function sortShelves(shelves: readonly Shelf[]): Shelf[] {
  return [...shelves].sort((a, b) => form(a.name).localeCompare(form(b.name)) || (a.id < b.id ? -1 : 1))
}

/** Calls `each` for every book that can stand on a shelf of mine: the scan's, then the ones only in Recent. */
function forEachBook(scan: LibraryScan | null, recent: readonly RecentBook[], each: (book: RowBook, key: string, scanned: boolean) => void): void {
  const seen = new Set<string>()
  for (const book of scan?.books ?? []) {
    const key = shelfKey(book.path)
    seen.add(key)
    each(book, key, true)
  }
  for (const book of recent) {
    const key = shelfKey(book.path)
    if (book.exists && !seen.has(key)) each(book, key, false)
  }
}

export function shelfRows(
  scan: LibraryScan,
  recent: readonly RecentBook[],
  shelves: readonly Shelf[],
  on: BookShelves
): ShelfRows {
  const mine = sortShelves(shelves).map((shelf) => ({ shelf, books: [] as RowBook[] }))
  const byId = new Map(mine.map((row) => [row.shelf.id, row]))
  const folders = scan.folders.map((folder) => ({ path: folder.path, books: [] as RowBook[], total: 0 }))
  const byFolder = new Map(folders.map((row) => [row.path, row]))
  const paths = folders.map((row) => row.path)
  forEachBook(scan, recent, (book, key, scanned) => {
    const rows = [...new Set(on[key] ?? [])].flatMap((id) => byId.get(id) ?? [])
    for (const row of rows) row.books.push(book)
    const folder = scanned ? byFolder.get(rowOfBook(book.path, paths) ?? '') : undefined
    if (folder === undefined) return
    folder.total += 1
    if (rows.length === 0) folder.books.push(book)
  })
  return { mine, folders }
}

/** Every place the book stands at, from the top of the Library down. */
export function placesOf(
  path: string,
  scan: LibraryScan | null,
  recent: readonly RecentBook[],
  shelves: readonly Shelf[],
  on: BookShelves
): BookPlace[] {
  const key = shelfKey(path)
  const entry = recent.find((book) => shelfKey(book.path) === key)
  const scanned = scan?.books.some((book) => shelfKey(book.path) === key) ?? false
  const ids = scanned || entry?.exists === true ? (on[key] ?? []) : []
  const mine = sortShelves(shelves).filter((shelf) => ids.includes(shelf.id))
  return [
    ...(entry === undefined ? [] : ['recent' as const]),
    ...mine.map((shelf): BookPlace => `shelf ${shelf.id}`),
    ...(scanned && mine.length === 0 ? ['folder' as const] : [])
  ]
}

const shelfIdOf = (place: DropTarget): string | null => (place.startsWith('shelf ') ? place.slice(6) : null)

/**
 * What letting go does: from one of my shelves to another moves, with Ctrl it adds; from anywhere
 * else it adds; onto a folder's shelf it takes the book off the shelf it was dragged from.
 */
export function dropResult(from: BookPlace, to: DropTarget, ctrl: boolean): { on?: string; off?: string } {
  if (from === to) return {}
  const on = shelfIdOf(to)
  const off = ctrl ? null : shelfIdOf(from)
  if (on === null && to !== 'folder') return {}
  return { ...(on === null ? {} : { on }), ...(off === null ? {} : { off }) }
}

/**
 * Where the new book will lie, as a place among the piles drawn now: `at` books of pile `pile` lie
 * above it. `then`: the shelf's books with it. null when it lies there already.
 */
export function dropPlace(
  now: readonly (readonly { path: string }[])[],
  then: readonly RowBook[],
  path: string
): { pile: number; at: number } | null {
  const key = shelfKey(path)
  if (now.some((pile) => pile.some((book) => shelfKey(book.path) === key))) return null
  const index = then.findIndex((book) => shelfKey(book.path) === key)
  if (index < 0) return null
  let start = 0
  for (const [pile, books] of now.entries()) {
    const at = index - start
    if (at < books.length) return { pile, at }
    if (at === books.length) {
      // Between two piles: on top of the next one when the new piles will start with the book there.
      const startsPile = pile + 1 < now.length && piles(then).some((next) => next[0] === then[index])
      return startsPile ? { pile: pile + 1, at: 0 } : { pile, at }
    }
    start += books.length
  }
  return { pile: 0, at: 0 }
}
