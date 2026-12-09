// F-010: the highlights panel's windowing (AC-6). Rows have one fixed height, so the rows that
// touch the list's scroll view follow from the scroll position alone; only those (plus a few
// on each side) are mounted, so 5,000 highlights cost as much as a dozen.

/** One row's height in CSS px (the page text over two lines of snippet, plus padding). */
export const ROW_HEIGHT_PX = 76
/** Rows mounted beyond each edge of the view, so a short scroll or a Tab never shows a gap. */
export const OVERSCAN_ROWS = 4

/**
 * The rows to mount, `end` exclusive, clamped to 0..rowCount. A row counts when any part of it is
 * inside [scrollTop, scrollTop + viewportHeight).
 */
export function visibleRange(
  scrollTop: number,
  viewportHeight: number,
  rowCount: number,
  rowHeight: number = ROW_HEIGHT_PX,
  overscan: number = OVERSCAN_ROWS
): { start: number; end: number } {
  if (rowCount <= 0 || !(rowHeight > 0)) return { start: 0, end: 0 }
  const top = Math.max(0, scrollTop)
  const height = Math.max(0, viewportHeight)
  const first = Math.floor(top / rowHeight)
  const last = Math.ceil((top + height) / rowHeight)
  const end = Math.min(rowCount, Math.max(last + overscan, 0))
  const start = Math.max(0, Math.min(first - overscan, end))
  return { start, end }
}
