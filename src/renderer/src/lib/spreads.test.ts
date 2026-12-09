import { describe, expect, it } from 'vitest'
import type { Size } from './render-size'
import {
  computeSpreads,
  isWide,
  spreadIndexForPage,
  spreadModeFor,
  type ReadingDirection
} from './spreads'

const PORTRAIT: Size = { width: 600, height: 800 }
const LANDSCAPE: Size = { width: 800, height: 600 }
const DIRECTIONS: ReadingDirection[] = ['ltr', 'rtl']

/** `count` pages; the pages listed in `wide` are landscape, the others portrait. */
function book(count: number, wide: number[] = []): Size[] {
  return Array.from({ length: count }, (_, i) => (wide.includes(i + 1) ? LANDSCAPE : PORTRAIT))
}

/** Pairs [from, from+1], [from+2, from+3] ... up to and including page `to`. */
function pairs(from: number, to: number): number[][] {
  const result: number[][] = []
  for (let p = from; p < to; p += 2) result.push([p, p + 1])
  return result
}

const pagesOf = (sizes: Size[], direction: ReadingDirection) =>
  computeSpreads(sizes, direction, 'spread').map((s) => s.pages)

describe('spreads', () => {
  it('F003_AC1_portraitBooksBothDirections', () => {
    for (const direction of DIRECTIONS) {
      const even = pagesOf(book(106), direction)
      expect(even).toEqual([[1], ...pairs(2, 105), [106]])
      expect(even.flat()).toEqual(Array.from({ length: 106 }, (_, i) => i + 1))

      const odd = pagesOf(book(119), direction)
      expect(odd).toEqual([[1], ...pairs(2, 119)])
      expect(odd.flat()).toEqual(Array.from({ length: 119 }, (_, i) => i + 1))

      expect(pagesOf(book(1), direction)).toEqual([[1]])
      expect(pagesOf(book(2), direction)).toEqual([[1], [2]])
    }
  })

  it('F003_AC2_widePagesAloneBothDirections', () => {
    for (const direction of DIRECTIONS) {
      const spreads = computeSpreads(book(239, [168, 185]), direction, 'spread')
      expect(spreads.map((s) => s.pages)).toEqual([
        [1],
        ...pairs(2, 167),
        [168],
        ...pairs(169, 184),
        [185],
        ...pairs(186, 239)
      ])
      for (const page of [168, 185]) {
        const spread = spreads.find((s) => s.pages.includes(page))
        expect(spread?.slots).toEqual([{ page, side: 'center' }])
      }
    }
  })

  it('F003_AC2_wideEdgeCases', () => {
    for (const direction of DIRECTIONS) {
      // wide page 2
      expect(pagesOf(book(5, [2]), direction)).toEqual([[1], [2], [3, 4], [5]])
      // wide last page
      expect(pagesOf(book(5, [5]), direction)).toEqual([[1], [2, 3], [4], [5]])
      // wide page right after a complete pair
      expect(pagesOf(book(6, [4]), direction)).toEqual([[1], [2, 3], [4], [5, 6]])
      // two wide pages in a row
      expect(pagesOf(book(7, [4, 5]), direction)).toEqual([[1], [2, 3], [4], [5], [6, 7]])
      // an unpaired page just before a wide page
      const unpaired = computeSpreads(book(6, [3]), direction, 'spread')
      expect(unpaired.map((s) => s.pages)).toEqual([[1], [2], [3], [4, 5], [6]])
      expect(unpaired[1].slots).toEqual([{ page: 2, side: direction === 'ltr' ? 'left' : 'right' }])
    }
    // wideness uses the size after rotation: 800 x 600 is wide, 700 x 700 is not
    expect(isWide({ width: 800, height: 600 })).toBe(true)
    expect(isWide({ width: 600, height: 800 })).toBe(false)
    expect(isWide({ width: 700, height: 700 })).toBe(false)
  })

  it('F003_AC3_allLandscapeCentered', () => {
    const sizes = Array.from({ length: 329 }, () => LANDSCAPE)
    for (const direction of DIRECTIONS) {
      const spreads = computeSpreads(sizes, direction, 'spread')
      expect(spreads).toHaveLength(329)
      spreads.forEach((spread, i) => {
        expect(spread.pages).toEqual([i + 1])
        expect(spread.slots).toEqual([{ page: i + 1, side: 'center' }])
      })
    }
  })

  it('F003_AC4_slotSidesBothDirections', () => {
    const sizes = book(106)
    const ltr = computeSpreads(sizes, 'ltr', 'spread')
    const rtl = computeSpreads(sizes, 'rtl', 'spread')
    expect(rtl.map((s) => s.pages)).toEqual(ltr.map((s) => s.pages))

    expect(ltr[0].slots).toEqual([{ page: 1, side: 'right' }])
    expect(ltr[1].slots).toEqual([
      { page: 2, side: 'left' },
      { page: 3, side: 'right' }
    ])
    expect(ltr[ltr.length - 1].slots).toEqual([{ page: 106, side: 'left' }])

    expect(rtl[0].slots).toEqual([{ page: 1, side: 'left' }])
    expect(rtl[1].slots).toEqual([
      { page: 2, side: 'right' },
      { page: 3, side: 'left' }
    ])
    expect(rtl[rtl.length - 1].slots).toEqual([{ page: 106, side: 'right' }])

    for (const direction of DIRECTIONS) {
      const single = computeSpreads(sizes, direction, 'single')
      expect(single).toHaveLength(106)
      single.forEach((spread, i) => {
        expect(spread.pages).toEqual([i + 1])
        expect(spread.slots).toEqual([{ page: i + 1, side: 'center' }])
      })
    }
  })

  it('F003_AC7_spreadIndexAndMode', () => {
    const spreads = computeSpreads(book(106), 'ltr', 'spread')
    expect(spreadIndexForPage(spreads, 2)).toBe(1)
    expect(spreadIndexForPage(spreads, 3)).toBe(1)
    expect(spreads[1].pages).toEqual([2, 3])
    expect(spreadIndexForPage(spreads, 1)).toBe(0)
    expect(spreadIndexForPage(spreads, 106)).toBe(spreads.length - 1)
    expect(spreadIndexForPage(spreads, 0)).toBe(-1)
    expect(spreadIndexForPage(spreads, 107)).toBe(-1)

    for (const direction of DIRECTIONS) {
      const single = computeSpreads(book(106), direction, 'single')
      for (const n of [1, 2, 3, 50, 106]) expect(spreadIndexForPage(single, n)).toBe(n - 1)
      expect(spreadIndexForPage(single, 0)).toBe(-1)
      expect(spreadIndexForPage(single, 107)).toBe(-1)
    }

    expect(spreadModeFor(899)).toBe('single')
    expect(spreadModeFor(900)).toBe('spread')
    expect(spreadModeFor(1440)).toBe('spread')
  })
})
