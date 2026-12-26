// F-070: which pages lie on the open book (AC-2) and the thin page-edge lines (AC-3).
import { describe, expect, it } from 'vitest'
import { edgeLines, openPages } from './open-pages'

const PORTRAIT = { width: 432, height: 648 }
const WIDE = { width: 864, height: 648 }

/** Every page of the book upright, except the ones listed. */
const sizes = (pageCount: number, other: Record<number, { width: number; height: number }> = {}) =>
  new Map(Array.from({ length: pageCount }, (_, i) => [i + 1, other[i + 1] ?? PORTRAIT] as const))
const sides = (first: number | null, second: number | null) => ({ kind: 'sides', first, second })

describe('open pages (F-070)', () => {
  // Catches: page 1 paired with 2, the partner always page + 1, the shift ignored, a wide page
  // squeezed onto one sheet or drawn beside a wide neighbour, a page past the end asked for.
  it('F070_AC2_openPagesTable', () => {
    const book = sizes(8)
    // page 1 alone, on the odd side
    expect(openPages(1, 8, book, false)).toEqual(sides(null, 1))
    // an even page with the next one, an odd page with the one before; the lower page first
    expect(openPages(4, 8, book, false)).toEqual(sides(4, 5))
    expect(openPages(5, 8, book, false)).toEqual(sides(4, 5))
    expect(openPages(2, 8, book, false)).toEqual(sides(2, 3))
    // with a shift, the other way round
    expect(openPages(4, 8, book, true)).toEqual(sides(3, 4))
    expect(openPages(5, 8, book, true)).toEqual(sides(5, 6))
    // a wide page (wider than high) lies across both sheets
    expect(openPages(4, 8, sizes(8, { 4: WIDE }), false)).toEqual({ kind: 'wide', page: 4 })
    // a square page is not wide
    expect(openPages(4, 8, sizes(8, { 4: { width: 500, height: 500 } }), false)).toEqual(sides(4, 5))
    // a wide partner: the saved page alone on its own side
    expect(openPages(4, 8, sizes(8, { 5: WIDE }), false)).toEqual(sides(4, null))
    expect(openPages(5, 8, sizes(8, { 4: WIDE }), false)).toEqual(sides(null, 5))
    // no partner: the end of the book, on the page's own side
    expect(openPages(8, 8, book, false)).toEqual(sides(8, null))
    expect(openPages(7, 7, sizes(7), true)).toEqual(sides(7, null))
    expect(openPages(1, 1, sizes(1), false)).toEqual(sides(null, 1))
    // a partner whose size could not be read: the saved page alone
    expect(openPages(4, 8, new Map([[4, PORTRAIT]]), false)).toEqual(sides(4, null))
  })

  // Catches: the lines left as F-069 drew them for a right-to-left book, the two sides swapped.
  it('F070_AC3_edgeLinesMirrored', () => {
    expect(edgeLines(0, 'ltr')).toEqual({ left: 1, right: 5 })
    expect(edgeLines(0.25, 'ltr')).toEqual({ left: 2, right: 4 })
    expect(edgeLines(0.5, 'ltr')).toEqual({ left: 3, right: 3 })
    expect(edgeLines(1, 'ltr')).toEqual({ left: 5, right: 1 })
    expect(edgeLines(0, 'rtl')).toEqual({ left: 5, right: 1 })
    expect(edgeLines(0.25, 'rtl')).toEqual({ left: 4, right: 2 })
    expect(edgeLines(0.5, 'rtl')).toEqual({ left: 3, right: 3 })
    expect(edgeLines(1, 'rtl')).toEqual({ left: 1, right: 5 })
  })
})
