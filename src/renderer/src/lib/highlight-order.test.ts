import { describe, expect, it } from 'vitest'
import type { Highlight } from '../../../shared/ipc'
import type { PageGeometry } from '../pdf/types'
import { groupHighlights } from './highlight-groups'
import {
  filterRows,
  focusAfterDelete,
  groupRows,
  panelRowOf,
  rowLabel,
  sortHighlights,
  sortRows,
  stepRow
} from './highlight-order'
import type { HighlightColor } from '../../../shared/ipc'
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

describe('stepRow (F-047)', () => {
  // Catches: wrap-around at an end; a start rule that reads only the first shown page for K or only
  // the last for J; a pair walked as two stops or placed by its second page; a selected second part
  // treated as nothing selected; an unknown id treated as an end; an order of its own instead of the
  // rows as given.
  it('F047_AC1_AC4_stepRowTable', () => {
    const groupId = uuid(900)
    const a = text(2, 2, [72, 700, 300, 714])
    const b = text(1, 2, [72, 300, 300, 314])
    const c = text(3, 5, [72, 500, 300, 514])
    const p1: Highlight = { ...text(4, 6, [72, 80, 300, 94]), groupId }
    const p2: Highlight = { ...text(5, 7, [72, 560, 300, 574]), groupId }
    const d = text(6, 8, [72, 500, 300, 514])
    const rows = sortRows(groupHighlights([d, p2, b, c, p1, a]), new Map())
    expect(rows.map((row) => row.id)).toEqual([a.id, b.id, c.id, p1.id, d.id])

    const table: Array<[string, number[], string | null, 1 | -1, string | 'end']> = [
      ['middle, next', [2, 3], b.id, 1, c.id],
      ['middle, previous', [2, 3], b.id, -1, a.id],
      ['the last row, next', [8], d.id, 1, 'end'],
      ['the first row, previous', [2, 3], a.id, -1, 'end'],
      ['nothing selected on a spread with highlights, next', [2, 3], null, 1, a.id],
      ['nothing selected on a spread with highlights, previous', [2, 3], null, -1, b.id],
      ['a highlight on the second shown page, previous', [4, 5], null, -1, c.id],
      ['a highlight on the second shown page, next', [4, 5], null, 1, c.id],
      ['a spread without highlights, next', [3, 4], null, 1, c.id],
      ['a spread without highlights, previous', [3, 4], null, -1, b.id],
      ['before every highlight, previous', [1], null, -1, 'end'],
      ['before every highlight, next', [1], null, 1, a.id],
      ['after every highlight, next', [9], null, 1, 'end'],
      ['after every highlight, previous', [9], null, -1, d.id],
      ["on the pair's second page, next", [7], null, 1, d.id],
      ["on the pair's second page, previous", [7], null, -1, p1.id],
      ['into the pair', [4, 5], c.id, 1, p1.id],
      ['from the pair, next', [6, 7], p1.id, 1, d.id],
      ["from the pair's second part, next", [6, 7], p2.id, 1, d.id],
      ["from the pair's second part, previous", [6, 7], p2.id, -1, c.id],
      ['an id in no row, next', [4, 5], uuid(777), 1, c.id],
      ['an id in no row, previous', [3, 4], uuid(777), -1, b.id]
    ]
    for (const [name, shown, selected, dir, wanted] of table) {
      expect(stepRow(rows, shown, selected, dir), name).toEqual(wanted === 'end' ? 'end' : { id: wanted })
    }
    expect(stepRow([], [1], null, 1)).toBe('end')
    expect(stepRow([], [1], null, -1)).toBe('end')
    expect(stepRow([], [1], a.id, 1)).toBe('end')

    // Two highlights on a rotated page: the order given (sortRows) is the order walked.
    const high = text(1, 3, [300, 700, 400, 710])
    const low = text(2, 3, [100, 100, 200, 110])
    const flat = sortRows(groupHighlights([low, high]), new Map())
    const turned = sortRows(groupHighlights([high, low]), new Map([[3, geometry(90)]]))
    expect(stepRow(flat, [3], null, 1), 'geometry unknown: the higher rect first').toEqual({ id: high.id })
    expect(stepRow(flat, [3], high.id, 1)).toEqual({ id: low.id })
    expect(stepRow(turned, [3], null, 1), 'geometry known: the order as shown').toEqual({ id: low.id })
    expect(stepRow(turned, [3], low.id, 1)).toEqual({ id: high.id })
    expect(stepRow(turned, [3], null, -1)).toEqual({ id: high.id })
  })
})

describe('groupRows and filterRows (F-048)', () => {
  const rowsOf = (items: Highlight[]) => sortRows(groupHighlights(items), new Map()).map((row) => panelRowOf(row, null))
  const header = (title: string, count: number) => ({ kind: 'header' as const, title, count })

  // Catches: a header above the rows before the first chapter; a header for an empty chapter; a pair
  // grouped by its last page; two chapters with one title merged; a count of highlights, not rows.
  it('F048_AC1_groupRowsByChapter', () => {
    const chapters = [
      { title: 'Intro', page: 2, end: 3 },
      { title: 'Empty', page: 4, end: 4 },
      { title: 'Part', page: 5, end: 8 },
      { title: 'Part', page: 9, end: 12 }
    ]
    const groupId = uuid(900)
    const before = text(1, 1, [72, 500, 300, 514])
    const first = text(2, 2, [72, 500, 300, 514])
    const pairStart: Highlight = { ...text(3, 3, [72, 80, 300, 94]), groupId }
    const pairEnd: Highlight = { ...text(4, 4, [72, 560, 300, 574]), groupId }
    const inPart = text(5, 5, [72, 500, 300, 514])
    const inSecondPart = text(6, 10, [72, 500, 300, 514])
    const rows = rowsOf([inSecondPart, pairEnd, inPart, before, pairStart, first])
    expect(rows.map((row) => row.id)).toEqual([before.id, first.id, pairStart.id, inPart.id, inSecondPart.id])
    const row = (i: number) => ({ kind: 'row' as const, row: rows[i]! })

    expect(groupRows(rows, chapters)).toEqual([
      row(0),
      header('Intro', 2),
      row(1),
      row(2),
      header('Part', 1),
      row(3),
      header('Part', 1),
      row(4)
    ])
    expect(groupRows([], chapters)).toEqual([])
  })

  // Catches: a placeholder header ("No chapter") in a book without chapters, or a changed order.
  it('F048_AC2_noChaptersRowsOnly', () => {
    const rows = rowsOf([text(1, 3, [72, 500, 300, 514]), text(2, 1, [72, 500, 300, 514])])
    expect(groupRows(rows, [])).toEqual(rows.map((row) => ({ kind: 'row', row })))
    expect(groupRows([], [])).toEqual([])
  })

  // Catches: an empty set that hides everything; only the first pressed colour used; a filter on the
  // stored colour (an unknown one would vanish from Sunny); rows re-ordered by colour.
  it('F048_AC3_filterRows', () => {
    const colored = (n: number, color?: string): Highlight =>
      ({ ...text(n, n, [72, 500, 300, 514]), ...(color === undefined ? {} : { color }) }) as Highlight
    const rows = rowsOf([colored(1, 'pink'), colored(2, 'mint'), colored(3), colored(4, 'red'), colored(5, 'pink')])
    const shown = (...colours: HighlightColor[]) => filterRows(rows, new Set(colours)).map((row) => row.id)
    const all = [1, 2, 3, 4, 5].map(uuid)

    expect(shown()).toEqual(all)
    expect(shown('pink')).toEqual([uuid(1), uuid(5)])
    expect(shown('mint', 'pink')).toEqual([uuid(1), uuid(2), uuid(5)])
    expect(shown('sunny')).toEqual([uuid(3), uuid(4)])
    expect(shown('lavender')).toEqual([])
    expect(rows.map((row) => row.id)).toEqual(all)
  })
})
