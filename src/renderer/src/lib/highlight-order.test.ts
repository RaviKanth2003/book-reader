import { describe, expect, it } from 'vitest'
import type { Highlight } from '../../../shared/ipc'
import type { PageGeometry } from '../pdf/types'
import { groupHighlights } from './highlight-groups'
import { focusAfterDelete, panelRowOf, rowLabel, sortHighlights } from './highlight-order'
import { applyPageOffset } from './page-labels'

const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
type Rect = [number, number, number, number]

/** A text highlight with one rect (PDF points, origin bottom-left). */
function text(n: number, page: number, rect: Rect, createdAt = '2026-11-20T10:00:00.000Z'): Highlight {
  return { id: uuid(n), createdAt, kind: 'text', page, rects: [rect], text: `Sentence ${n}.` }
}

const geometry = (rotation: PageGeometry['rotation'], originX = 0, originY = 0): PageGeometry => ({
  width: 600,
  height: 800,
  rotation,
  originX,
  originY
})
const ids = (list: readonly Highlight[]): string[] => list.map((h) => h.id)

describe('sortHighlights', () => {
  it('F010_AC1_sortByPageThenTopThenCreatedAt', () => {
    const lowOnPage5 = text(1, 5, [72, 100, 300, 114])
    const highOnPage5 = text(2, 5, [72, 700, 300, 714])
    const onPage2 = text(3, 2, [72, 300, 300, 314])
    const onPage9 = text(4, 9, [72, 700, 300, 714])
    // Same page and same position: the older one first.
    const newer = text(5, 7, [72, 400, 300, 414], '2026-11-20T12:00:00.000Z')
    const older = text(6, 7, [72, 400, 300, 414], '2026-11-20T09:00:00.000Z')
    const input = [onPage9, lowOnPage5, newer, onPage2, highOnPage5, older]
    const before = input.map((h) => ({ ...h }))
    const frozen = Object.freeze([...input])

    const sorted = sortHighlights(frozen, new Map())

    // Page order; on one page the higher one (larger y) first, as shown at rotation 0.
    expect(ids(sorted)).toEqual([onPage2, highOnPage5, lowOnPage5, older, newer, onPage9].map((h) => h.id))
    // Input untouched and a new array comes back.
    expect(input).toEqual(before)
    expect(sorted).not.toBe(frozen)
    expect(sorted).toHaveLength(6)
  })

  it('F010_AC1_sortRotatedPageUsesShownTopEdge', () => {
    // A is high on the unrotated page and far right; B is low and far left.
    const a = text(1, 3, [300, 700, 400, 710])
    const b = text(2, 3, [100, 100, 200, 110])
    const order = (rotation: PageGeometry['rotation'], originX = 0, originY = 0): string[] =>
      ids(sortHighlights([b, a], new Map([[3, geometry(rotation, originX, originY)]])))
    const A = uuid(1)
    const B = uuid(2)
    expect(order(0), 'rotation 0: A (higher) is on top').toEqual([A, B])
    expect(order(90), 'rotation 90: the left one (B) is on top').toEqual([B, A])
    expect(order(180), 'rotation 180: the lower one (B) is on top').toEqual([B, A])
    expect(order(270), 'rotation 270: the right one (A) is on top').toEqual([A, B])
    // A box origin that is not (0, 0) moves every rect alike: the order stays.
    expect(order(0, 40, 25)).toEqual([A, B])
    expect(order(90, 40, 25)).toEqual([B, A])
    expect(order(180, 40, 25)).toEqual([B, A])
    expect(order(270, 40, 25)).toEqual([A, B])
  })

  it('F010_AC1_sortWithoutGeometryFallsBackToUnrotated', () => {
    const a = text(1, 3, [300, 700, 400, 710])
    const b = text(2, 3, [100, 100, 200, 110])
    const c = text(3, 4, [100, 100, 200, 110])
    let sorted: Highlight[] = []
    expect(() => {
      sorted = sortHighlights([c, b, a], new Map())
    }).not.toThrow()
    expect(ids(sorted)).toEqual([uuid(1), uuid(2), uuid(3)])
    // Geometry for another page changes nothing for this one.
    sorted = sortHighlights([c, b, a], new Map([[4, geometry(90)]]))
    expect(ids(sorted)).toEqual([uuid(1), uuid(2), uuid(3)])
    expect(sortHighlights([], new Map())).toEqual([])
  })
})

describe('rowLabel and panelRowOf', () => {
  const labels = Array.from({ length: 40 }, (_, i) => String(i + 1))
  labels[12] = 'xii' // page 13
  labels[21] = '1' // page 22
  labels[29] = '9' // page 30

  it('F010_AC1_rowLabelDiffersFromNumber', () => {
    expect(rowLabel(13, labels)).toBe('xii · page 13')
    expect(rowLabel(22, labels)).toBe('1 · page 22')
    expect(rowLabel(30, labels)).toBe('9 · page 30')
  })

  it('F010_AC1_rowLabelNoLabelsOrEqual', () => {
    expect(rowLabel(13, null)).toBe('Page 13')
    expect(rowLabel(13, Array.from({ length: 40 }, (_, i) => String(i + 1)))).toBe('Page 13')
    // A page the label list doesn't reach reads as a plain page.
    expect(rowLabel(50, labels)).toBe('Page 50')
  })

  // F-040: a highlight on PDF page 3 in a book with offset 2 reads "1 · page 3".
  // Catches: a row that reads the PDF number only, or ignores the offset labels.
  it('F040_AC4_rowLabelFollowsOffset', () => {
    const offsetLabels = applyPageOffset(null, 2, 4)
    expect(rowLabel(3, offsetLabels)).toBe('1 · page 3')
    expect(rowLabel(2, offsetLabels)).toBe('ii · page 2')
    expect(rowLabel(3, applyPageOffset(null, 0, 4))).toBe('Page 3')
  })

  it('F029_AC2_rowLabelForTwoPages', () => {
    expect(rowLabel(2, null, 3)).toBe('Pages 2–3')
    // labels that equal the numbers read as plain pages
    expect(rowLabel(13, Array.from({ length: 40 }, (_, i) => String(i + 1)), 14)).toBe('Pages 13–14')
    // Effective-Java-like labels: pages 13 and 14 are "xii" and "xiii"
    const roman = Array.from({ length: 40 }, (_, i) => String(i + 1))
    roman[12] = 'xii'
    roman[13] = 'xiii'
    expect(rowLabel(13, roman, 14)).toBe('xii–xiii · pages 13–14')
    // a single page is unchanged, also with lastPage equal to the page
    expect(rowLabel(13, roman)).toBe('xii · page 13')
    expect(rowLabel(13, roman, 13)).toBe('xii · page 13')
    expect(rowLabel(3, null, 3)).toBe('Page 3')
  })

  it('F010_AC1_panelRowOfTextAndArea', () => {
    const t: Highlight = { ...text(1, 13, [72, 500, 300, 514]), text: 'Two   lines\nof text' } as Highlight
    expect(panelRowOf(groupHighlights([t])[0]!, labels)).toEqual({
      id: uuid(1),
      ids: [uuid(1)],
      page: 13,
      kind: 'text',
      label: 'xii · page 13',
      text: 'Two lines of text',
      color: 'sunny',
      note: null
    })
    const area: Highlight = {
      id: uuid(2),
      createdAt: '2026-11-20T10:00:00.000Z',
      kind: 'area',
      page: 22,
      rects: [[10, 20, 110, 220]]
    }
    expect(panelRowOf(groupHighlights([area])[0]!, labels)).toEqual({
      id: uuid(2),
      ids: [uuid(2)],
      page: 22,
      kind: 'area',
      label: '1 · page 22',
      text: 'Area highlight',
      color: 'sunny',
      note: null
    })
  })
})

describe('panelRowOf (F-016)', () => {
  it('F016_AC2_panelRowCarriesColorAndNote', () => {
    const base = text(1, 4, [72, 500, 300, 514])
    const row = (extra: Record<string, unknown>) => panelRowOf(groupHighlights([{ ...base, ...extra } as Highlight])[0]!, null)

    expect(row({ color: 'sky', note: 'First line\nsecond line' })).toMatchObject({
      color: 'sky',
      note: 'First line\nsecond line'
    })
    for (const color of ['sunny', 'mint', 'sky', 'pink', 'lavender']) {
      expect(row({ color }).color, color).toBe(color)
    }
    // no color and no note: Sunny and null
    expect(row({})).toMatchObject({ color: 'sunny', note: null })
    // odd stored values: Sunny, no note
    expect(row({ color: 'red', note: 42 })).toMatchObject({ color: 'sunny', note: null })
    expect(row({ color: 3, note: '' })).toMatchObject({ color: 'sunny', note: null })
    expect(row({ note: 'a'.repeat(2001) }).note).toBeNull()
    expect(row({ note: 'a'.repeat(2000) }).note).toBe('a'.repeat(2000))
  })
})

describe('focusAfterDelete', () => {
  it('F010_AC3_focusAfterDeleteNextPreviousClose', () => {
    const list = ['a', 'b', 'c']
    expect(focusAfterDelete(list, 'b'), 'a middle row: the next one').toBe('c')
    expect(focusAfterDelete(list, 'a'), 'the first row: the next one').toBe('b')
    expect(focusAfterDelete(list, 'c'), 'the last row: the previous one').toBe('b')
    expect(focusAfterDelete(['a'], 'a'), 'the only row: the close button').toBe('close')
    expect(list).toEqual(['a', 'b', 'c'])
  })
})
