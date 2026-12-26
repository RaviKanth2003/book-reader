import { describe, expect, it } from 'vitest'
import {
  HIGHLIGHT_HEADER_PX,
  highlightsOffsets,
  highlightsWindow,
  NOTEBOOK_HEADER_PX,
  notebookOffsets,
  notebookWindow,
  ROW_HEIGHT_PX,
  visibleRange
} from './panel-window'

describe('visibleRange', () => {
  it('F010_AC6_visibleRangeFirstRowsAndLast', () => {
    expect(ROW_HEIGHT_PX).toBe(76)

    // Scrolled to the top: only the first rows, never thousands.
    const top = visibleRange(0, 500, 5000)
    expect(top.start).toBe(0)
    expect(top.end).toBeGreaterThanOrEqual(Math.ceil(500 / ROW_HEIGHT_PX))
    expect(top.end).toBeLessThan(40)

    // Scrolled to the very end: the last row is inside, end is exclusive.
    const bottom = visibleRange(5000 * ROW_HEIGHT_PX - 500, 500, 5000)
    expect(bottom.end).toBe(5000)
    expect(bottom.start).toBeGreaterThan(4900)
    expect(bottom.start).toBeLessThanOrEqual(5000 - Math.floor(500 / ROW_HEIGHT_PX))

    // Always clamped to 0..rowCount, start <= end, also past the end of the list.
    const past = visibleRange(10_000_000, 500, 5000)
    expect(past.start).toBeGreaterThanOrEqual(0)
    expect(past.end).toBeLessThanOrEqual(5000)
    expect(past.start).toBeLessThanOrEqual(past.end)
    expect(visibleRange(0, 500, 3)).toEqual({ start: 0, end: 3 })
    expect(visibleRange(0, 500, 0)).toEqual({ start: 0, end: 0 })
  })

  it('F010_AC6_visibleRangeExactWithGivenRowHeightAndOverscan', () => {
    // Rows of 10 px, a 35 px view scrolled 25 px: rows 2..5 touch the view (end exclusive).
    expect(visibleRange(25, 35, 100, 10, 0)).toEqual({ start: 2, end: 6 })
    // Overscan adds rows on both sides, clamped at the list's ends.
    expect(visibleRange(25, 35, 100, 10, 2)).toEqual({ start: 0, end: 8 })
    expect(visibleRange(900, 100, 100, 10, 3)).toEqual({ start: 87, end: 100 })
  })
})

describe('notebookWindow (F-050)', () => {
  const kinds = (groups: number, rows: number): Array<'header' | 'row'> =>
    Array.from({ length: groups }, () => ['header' as const, ...Array.from({ length: rows }, () => 'row' as const)]).flat()

  it('F050_AC7_heightsAreTheSpecsAndOffsetsAreRunningSums', () => {
    expect(NOTEBOOK_HEADER_PX).toBe(48)
    // catches: rows and headers given one height
    expect(notebookOffsets(['header', 'row', 'row', 'header', 'row'])).toEqual([0, 48, 124, 200, 248])
  })

  it('F050_AC7_notebookWindowMountsAFewItemsAtAnyScroll', () => {
    // 3 books of 5,000 rows each: 15,003 items
    const list = kinds(3, 5_000)
    const total = 3 * 48 + 15_000 * 76
    for (const scrollTop of [0, 1, 47, 48, 5_000, 123_456, 760_000, total - 500]) {
      const { start, end } = notebookWindow(scrollTop, 500, list)
      // catches: the whole list mounted (F-050 AC-7: at most 40 elements at any scroll position)
      expect(end - start, `scroll ${scrollTop}`).toBeLessThanOrEqual(40)
      expect(start).toBeGreaterThanOrEqual(0)
      expect(end).toBeLessThanOrEqual(list.length)
      expect(end - start).toBeGreaterThanOrEqual(Math.floor(500 / 76))
    }
  })

  it('F050_AC7_firstItemAtTheTopAndTheLastItemIsReachable', () => {
    const list = kinds(3, 5_000)
    const total = 3 * 48 + 15_000 * 76
    expect(notebookWindow(0, 500, list).start).toBe(0)
    // catches: a last row the window never reaches (offsets built with the wrong height)
    expect(notebookWindow(total - 500, 500, list).end).toBe(list.length)
    expect(notebookWindow(total * 2, 500, list).end).toBe(list.length)
  })

  it('F050_AC7_theItemsInViewAreInsideTheWindow', () => {
    const list = kinds(2, 10)
    const offsets = notebookOffsets(list)
    // scrolled so that item 13 (a row of the second group) is at the top of a 300 px view
    const top = offsets[13] as number
    const { start, end } = notebookWindow(top, 300, list)
    expect(start).toBeLessThanOrEqual(13)
    expect(end).toBeGreaterThan(13 + Math.floor(300 / 76))
    // a header scrolled half out of view is still mounted
    const header = offsets[11] as number
    const w = notebookWindow(header + 24, 300, list)
    expect(w.start).toBeLessThanOrEqual(11)
  })

  it('F050_AC7_emptyListAndVisibleRangeUnchanged', () => {
    expect(notebookWindow(0, 500, [])).toEqual({ start: 0, end: 0 })
    expect(visibleRange(25, 35, 100, 10, 0)).toEqual({ start: 2, end: 6 })
  })
})

describe('highlightsWindow (F-048)', () => {
  const groups = (count: number, rows: number): Array<'header' | 'row'> =>
    Array.from({ length: count }, () => ['header' as const, ...Array.from({ length: rows }, () => 'row' as const)]).flat()

  // Catches: one height for both kinds (or the Notebook's 48 px header); no overscan; a stale scrollTop
  // past the end leaving only the overscan rows; more than a screenful mounted; a last item never reached.
  it('F048_AC6_highlightsWindowTwoHeights', () => {
    expect(HIGHLIGHT_HEADER_PX).toBe(32)
    expect(highlightsOffsets(['row', 'header', 'row', 'row', 'header', 'row'])).toEqual({
      tops: [0, 76, 108, 184, 260, 292],
      height: 368
    })
    expect(highlightsOffsets([])).toEqual({ tops: [], height: 0 })

    // 24 items, 184 px a group: a 100 px view at the third header (552) touches items 9 and 10.
    const short = groups(8, 2)
    expect(highlightsWindow(552, 100, short)).toEqual({ start: 5, end: 15 })
    expect(highlightsWindow(0, 100, short)).toEqual({ start: 0, end: 6 })
    expect(highlightsWindow(-50, 100, short)).toEqual(highlightsWindow(0, 100, short))
    expect(highlightsWindow(50, 5000, short)).toEqual({ start: 0, end: 24 })
    expect(highlightsWindow(0, 500, [])).toEqual({ start: 0, end: 0 })

    // 5,000 items
    const list = groups(5, 999)
    const height = 5 * 32 + 4995 * 76
    expect(highlightsOffsets(list).height).toBe(height)
    for (const scrollTop of [0, 1, 31, 32, 75_956, 123_456, height - 500]) {
      const { start, end } = highlightsWindow(scrollTop, 500, list)
      expect(end - start, `scroll ${scrollTop}`).toBeLessThanOrEqual(40)
      expect(end - start, `scroll ${scrollTop}`).toBeGreaterThanOrEqual(Math.floor(500 / 76))
    }
    expect(highlightsWindow(0, 500, list).start).toBe(0)
    const atEnd = highlightsWindow(height - 500, 500, list)
    expect(atEnd.end).toBe(5000)
    expect(highlightsWindow(height * 3, 500, list), 'a stale scrollTop past the end').toEqual(atEnd)
  })
})

// F-064: the Margin Notebook lays its rows in the flow; these estimated heights only choose what is mounted.
describe('notebookWindow, Margin kinds (F-064)', () => {
  // Cast: the three kinds are F-064's; the other two are F-050's.
  const asKinds = (list: string[]): Parameters<typeof notebookOffsets>[0] =>
    list as unknown as Parameters<typeof notebookOffsets>[0]

  // Catches: the Margin kinds given F-050's 48 / 76 px (the window lags or runs ahead of the
  // rows on screen), the whole list mounted, and a last row the window never reaches.
  it('F064_AC2_marginWindowStaysSmall', () => {
    expect(notebookOffsets(asKinds(['margin-header', 'margin-row', 'margin-note-row', 'margin-header']))).toEqual([
      0, 53, 97, 156
    ])
    const list = asKinds(
      Array.from({ length: 3 }, () => ['margin-header', ...Array.from({ length: 5_000 }, () => 'margin-row')]).flat()
    )
    const total = 3 * 53 + 15_000 * 44
    for (const scrollTop of [0, 1, 52, 53, 5_000, 123_456, total - 800]) {
      const { start, end } = notebookWindow(scrollTop, 800, list)
      expect(end - start, `scroll ${scrollTop}`).toBeLessThanOrEqual(40)
      expect(end - start, `scroll ${scrollTop}`).toBeGreaterThanOrEqual(Math.floor(800 / 44))
    }
    expect(notebookWindow(total - 800, 800, list).end).toBe(list.length)
  })
})
