// F-069: the pure rules of the Margin Library: the grid, the piles, how shelves flow, which books
// are being read, and where an arrow key goes.
import { describe, expect, it } from 'vitest'
import type { RecentBook } from '../../../shared/ipc'
import { flowShelves, gridColumns, isBeingRead, moveInShelf, piles, readingNow } from './piles'

/** The notes' part 2 (FNV-1a, then mixed), written again here so the module's copy is checked. */
function mixedHash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

const books = (names: readonly string[]): { fileName: string }[] => names.map((fileName) => ({ fileName }))
const namesOf = (list: { fileName: string }[][]): string[][] => list.map((pile) => pile.map((book) => book.fileName))
const MANY = Array.from({ length: 112 }, (_, i) => `Book ${String(i + 1).padStart(3, '0')}.pdf`)

const recent = (name: string, page: number, pageCount: number, exists = true): RecentBook => ({
  path: `D:\\${name}.pdf`,
  fileName: `${name}.pdf`,
  page,
  pageCount,
  exists
})
const stems = (list: readonly RecentBook[]): string[] => list.map((book) => book.fileName.replace('.pdf', ''))

describe('piles (F-069)', () => {
  // Catches: rounding up, no gap in the formula, no minimum of one column.
  it('F069_AC1_gridColumns', () => {
    expect([1144, 1784, 784, 820, 600, 0].map(gridColumns)).toEqual([4, 6, 3, 3, 2, 1])
  })

  // Catches: one shelf a row, a shelf split over two rows, a short last shelf, an empty shelf with
  // no column, a long shelf squeezed beside another.
  it('F069_AC1_flowShelves', () => {
    const places = (counts: number[]): string[] =>
      flowShelves(counts, 4).map((s) => `r${s.row} c${s.column} s${s.span}`)
    expect(places([1, 1])).toEqual(['r0 c1 s1', 'r0 c2 s3'])
    expect(places([3, 2, 1])).toEqual(['r0 c1 s4', 'r1 c1 s2', 'r1 c3 s2'])
    expect(places([0, 1])).toEqual(['r0 c1 s1', 'r0 c2 s3'])
    expect(places([1, 5, 1])).toEqual(['r0 c1 s4', 'r1 c1 s4', 'r2 c1 s4'])
    expect(flowShelves([14], 4)[0]!.boards).toEqual([
      [0, 1, 2, 3],
      [4, 5, 6, 7],
      [8, 9, 10, 11],
      [12, 13]
    ])
    expect(flowShelves([3], 4)[0]!.boards).toEqual([[0, 1, 2]])
    expect(flowShelves([0], 4)[0]!.boards).toEqual([[]])
  })

  // Catches: 8 to a pile (one new book moves every pile), plain FNV-1a, a lost or reordered book,
  // a pile of 9.
  it('F069_AC2_pilesKeepOrderAndSizes', () => {
    for (const count of [0, 1, 8, 9, 13, 112]) {
      const names = MANY.slice(0, count)
      const made = namesOf(piles(books(names)))
      expect(made.flat()).toEqual(names)
      for (const [i, pile] of made.entries()) {
        expect(pile.length).toBeLessThanOrEqual(8)
        if (i === made.length - 1) continue
        expect(pile.length).toBeGreaterThanOrEqual(5)
        // the next pile starts at the lowest hash among places 6 to 9 of what was left
        const left = made.slice(i).flat()
        const choices = left.slice(5, 9).map(mixedHash)
        expect(mixedHash(left[pile.length]!)).toBe(Math.min(...choices))
      }
    }
    expect(namesOf(piles(books(MANY.slice(0, 8))))).toEqual([MANY.slice(0, 8)])
    const before = namesOf(piles(books(MANY))).map((pile) => pile.join())
    const after = new Set(namesOf(piles(books([...MANY, 'Book 010a.pdf'].sort()))).map((pile) => pile.join()))
    expect(before.filter((pile) => !after.has(pile)).length).toBeLessThanOrEqual(3)
  })

  // Catches: the last spread or a finished, missing, damaged or never opened book counted as being
  // read; more than 4 in the pile; a pile at 3 columns; a book shown twice or lost.
  it('F069_AC4_readingNowRule', () => {
    const table: [number, number, boolean][] = [
      [4, 8, true],
      [95, 190, true],
      [6, 8, true],
      [7, 8, false],
      [8, 9, false],
      [2, 2, false],
      [1, 2, false],
      [1, 1, false],
      [1, 0, false]
    ]
    for (const [page, count, read] of table) {
      expect(isBeingRead(recent('a', page, count), false), `${page}/${count}`).toBe(read)
    }
    expect(isBeingRead(recent('a', 4, 8, false), false)).toBe(false)
    expect(isBeingRead(recent('a', 4, 8), true)).toBe(false)

    const list = [
      recent('gone', 4, 8, false),
      recent('done', 2, 2),
      recent('one', 4, 8),
      recent('two', 4, 8),
      recent('damaged', 4, 8),
      recent('three', 4, 8),
      recent('four', 4, 8),
      recent('five', 4, 8),
      recent('six', 4, 8),
      recent('new', 1, 0)
    ]
    const unreadable = new Set(['D:\\damaged.pdf'])
    const wide = readingNow(list, 4, unreadable)
    expect(wide.current?.fileName).toBe('one.pdf')
    expect(stems(wide.pile)).toEqual(['two', 'three', 'four', 'five'])
    expect(stems(wide.rest)).toEqual(['done', 'damaged', 'six', 'new', 'gone'])
    expect(wide.count).toBe(6)
    const narrow = readingNow(list, 3, unreadable)
    expect(narrow.current?.fileName).toBe('one.pdf')
    expect(narrow.pile).toEqual([])
    expect(stems(narrow.rest)).toEqual(['done', 'two', 'damaged', 'three', 'four', 'five', 'six', 'new', 'gone'])
    expect(narrow.count).toBe(6)
    const none = readingNow([recent('done', 2, 2), recent('gone', 4, 8, false)], 4)
    expect([none.current, none.pile, none.count]).toEqual([null, [], 0])
    expect(stems(none.rest)).toEqual(['done', 'gone'])
  })

  // Catches: arrows that stop at a pile's end, Left/Right by place or by height from the top, wrap
  // around at the ends.
  it('F069_AC6_arrowMoves', () => {
    // thicknesses, top to bottom; centres above the board: 100 60 20 | 60 22 | 22
    const shelf = [[40, 40, 40], [32, 44], [44]]
    expect(moveInShelf(shelf, 0, 'ArrowDown')).toBe(1)
    expect(moveInShelf(shelf, 2, 'ArrowDown')).toBe(3)
    expect(moveInShelf(shelf, 3, 'ArrowUp')).toBe(2)
    expect(moveInShelf(shelf, 0, 'ArrowUp')).toBeNull()
    expect(moveInShelf(shelf, 5, 'ArrowDown')).toBeNull()
    expect(moveInShelf(shelf, 0, 'ArrowRight')).toBe(3)
    expect(moveInShelf(shelf, 2, 'ArrowRight')).toBe(4)
    expect(moveInShelf(shelf, 3, 'ArrowRight')).toBe(5)
    expect(moveInShelf(shelf, 4, 'ArrowLeft')).toBe(2)
    expect(moveInShelf(shelf, 3, 'ArrowLeft')).toBe(1)
    expect(moveInShelf(shelf, 1, 'ArrowLeft')).toBeNull()
    expect(moveInShelf(shelf, 5, 'ArrowRight')).toBeNull()
    expect(moveInShelf(shelf, 4, 'Home')).toBe(0)
    expect(moveInShelf(shelf, 1, 'End')).toBe(5)
  })
})
