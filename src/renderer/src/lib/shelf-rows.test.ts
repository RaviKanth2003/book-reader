// F-057: the pure rows of the Library with shelves of my own, the drop table and the drop place.
import { describe, expect, it } from 'vitest'
import type { LibraryBook, LibraryScan, RecentBook, Shelf } from '../../../shared/ipc'
import { piles } from './piles'
import { dropPlace, dropResult, placesOf, shelfKey, shelfRows, sortShelves } from './shelf-rows'

const S1 = '00000000-0000-4000-8000-000000000001'
const S2 = '00000000-0000-4000-8000-000000000002'
const S3 = '00000000-0000-4000-8000-000000000003'
const GONE = '00000000-0000-4000-8000-000000000009'

const reference: Shelf = { id: S1, name: 'reference' }
const java: Shelf = { id: S2, name: 'Java' }
const archive: Shelf = { id: S3, name: 'archive' }
const shelves = [reference, java, archive]

const path = (name: string): string => `D:\\Books\\${name}.pdf`
const book = (p: string): LibraryBook => ({
  path: p,
  fileName: p.split('\\').pop() ?? '',
  cover: 'missing',
  title: { state: 'unread' }
})
const recentBook = (p: string, exists = true): RecentBook => ({ path: p, fileName: p.split('\\').pop() ?? '', exists })

const D = 'D:\\More\\d.pdf'
const X = 'E:\\Loose\\x.pdf'
const LOST = 'E:\\Loose\\lost.pdf'
const scan: LibraryScan = {
  folders: [
    { path: 'D:\\Books', status: 'ok' },
    { path: 'D:\\More', status: 'ok' }
  ],
  books: [book(path('a')), book(path('b')), book(path('c')), book(D)],
  truncated: false
}
const recent = [recentBook(X), recentBook(path('c')), recentBook(LOST, false)]
const on = {
  [shelfKey(path('a'))]: [S2],
  [shelfKey(path('b'))]: [GONE],
  [shelfKey(D)]: [S2],
  [shelfKey(X)]: [S1, S2],
  [shelfKey(LOST)]: [S2]
}

describe('shelf rows (F-057)', () => {
  // Catches: case-sensitive order, "last added on top", a Recent-only or missing book wrong, a
  // folder still showing sorted books, a stale id hiding a book everywhere.
  it('F057_AC1_rowsAndOrder', () => {
    expect(sortShelves(shelves).map((s) => s.name)).toEqual(['archive', 'Java', 'reference'])
    expect(sortShelves([{ id: S2, name: 'x' }, { id: S1, name: 'X' }]).map((s) => s.id)).toEqual([S1, S2])

    const rows = shelfRows(scan, recent, shelves, on)
    expect(rows.mine.map((row) => [row.shelf.name, row.books.map((b) => b.path)])).toEqual([
      ['archive', []],
      ['Java', [path('a'), D, X]],
      ['reference', [X]]
    ])
    expect(rows.folders.map((row) => [row.path, row.books.map((b) => b.path), row.total])).toEqual([
      ['D:\\Books', [path('b'), path('c')], 3],
      ['D:\\More', [], 1]
    ])
    expect(shelfRows(scan, [], [], {}).folders.map((row) => row.books.length)).toEqual([3, 1])

    expect(placesOf(path('c'), scan, recent, shelves, on)).toEqual(['recent', 'folder'])
    expect(placesOf(X, scan, recent, shelves, on)).toEqual(['recent', `shelf ${S2}`, `shelf ${S1}`])
    expect(placesOf(path('a'), scan, recent, shelves, on)).toEqual([`shelf ${S2}`])
  })

  // Catches: a move that adds, Ctrl ignored or taking off, a drag from Recent or a folder removing
  // something, a drop back on the same place changing data.
  it('F057_AC3_dropResultTable', () => {
    const a = `shelf ${S1}` as const
    const b = `shelf ${S2}` as const
    expect(dropResult(a, b, false)).toEqual({ on: S2, off: S1 })
    expect(dropResult(a, b, true)).toEqual({ on: S2 })
    for (const ctrl of [false, true]) {
      expect(dropResult('recent', b, ctrl)).toEqual({ on: S2 })
      expect(dropResult('folder', b, ctrl)).toEqual({ on: S2 })
      expect(dropResult(a, a, ctrl)).toEqual({})
      expect(dropResult('recent', 'recent', ctrl)).toEqual({})
      expect(dropResult('folder', 'folder', ctrl)).toEqual({})
      expect(dropResult('recent', 'folder', ctrl)).toEqual({})
    }
    expect(dropResult(a, 'folder', false)).toEqual({ off: S1 })
    expect(dropResult(a, 'folder', true)).toEqual({})
  })

  // Catches: the gap always on top or at the bottom, off by one, in the wrong pile at a pile's
  // border, a gap for a book that is there already.
  it('F057_AC2_dropPlace', () => {
    const row = (...names: string[]): LibraryBook[] => names.map((name) => book(path(name)))
    expect(dropPlace([], row('a'), path('a'))).toEqual({ pile: 0, at: 0 })
    expect(dropPlace([row('b', 'c')], row('a', 'b', 'c'), path('a'))).toEqual({ pile: 0, at: 0 })
    expect(dropPlace([row('a', 'c')], row('a', 'b', 'c'), path('b'))).toEqual({ pile: 0, at: 1 })
    expect(dropPlace([row('a', 'b')], row('a', 'b', 'c'), path('c'))).toEqual({ pile: 0, at: 2 })
    expect(dropPlace([row('a', 'b')], row('a', 'b'), path('a'))).toBeNull()

    // between two piles: the top of the next one when the new piles start one with the book there,
    // else the bottom of the one before
    const upper = row('u1', 'u2', 'u3', 'u4', 'u5')
    // these names let a new pile start at lower[0] for some added names (l1 to l5 never would)
    const lower = row('r1', 'r2', 'r3', 'r4', 'r5')
    const seen = new Set<boolean>()
    for (let i = 0; i < 200 && seen.size < 2; i++) {
      const added = book(path(`new${i}`))
      const then = [...upper, added, ...lower]
      const starts = piles(then).some((pile) => pile[0]?.path === added.path)
      const borders = piles(then).some((pile) => pile[0]?.path === lower[0]?.path)
      if (!starts && !borders) continue
      seen.add(starts)
      expect(dropPlace([upper, lower], then, added.path)).toEqual(starts ? { pile: 1, at: 0 } : { pile: 0, at: 5 })
    }
    expect(seen.size, 'both kinds of border found').toBe(2)
  })
})
