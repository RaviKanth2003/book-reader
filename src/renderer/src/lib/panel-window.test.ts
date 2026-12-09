import { describe, expect, it } from 'vitest'
import { ROW_HEIGHT_PX, visibleRange } from './panel-window'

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
