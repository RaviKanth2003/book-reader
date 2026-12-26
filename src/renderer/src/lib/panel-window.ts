// F-010: the highlights panel's windowing (AC-6). Rows have one fixed height, so the rows that
// touch the list's scroll view follow from the scroll position alone; only those (plus a few
// on each side) are mounted, so 5,000 highlights cost as much as a dozen.

/** One row's height in CSS px (the page text over two lines of snippet, plus padding). */
export const ROW_HEIGHT_PX = 76
/** F-063: a Margin search result's row (58 px) and the gap under it. */
export const SEARCH_ROW_MARGIN_PX = 62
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

/** F-049: the scroll position that shows row `index`, moved as little as possible. */
export function revealScrollTop(
  scrollTop: number,
  viewport: number,
  index: number,
  rowHeight: number = ROW_HEIGHT_PX
): number {
  const top = index * rowHeight
  if (top < scrollTop) return top
  if (top + rowHeight > scrollTop + viewport) return top + rowHeight - viewport
  return scrollTop
}

// F-050: the Notebook's list. Two fixed heights (a group header and a row), so the items that touch
// the scroll view still follow from the scroll position alone: a prefix sum of the heights, then a
// binary search. 15,000 items cost the same as a dozen. `visibleRange` above is not used or changed.

/** A group header's height in CSS px. */
export const NOTEBOOK_HEADER_PX = 48
/** Items mounted beyond each edge of the view. */
export const NOTEBOOK_OVERSCAN = 4

// F-064: the Margin Notebook's three kinds lie in the flow with their real heights; these are the
// estimates for items not measured yet (they only choose what is mounted).
export type NotebookItemKind = 'header' | 'row' | 'margin-header' | 'margin-row' | 'margin-note-row'

const HEIGHTS: Readonly<Record<NotebookItemKind, number>> = {
  header: NOTEBOOK_HEADER_PX,
  row: ROW_HEIGHT_PX,
  'margin-header': 53,
  'margin-row': 44,
  'margin-note-row': 59
}

const heightOf = (kind: NotebookItemKind): number => HEIGHTS[kind]

/** The top of every item, in CSS px from the list's top (running sums of the heights). */
export function notebookOffsets(kinds: readonly NotebookItemKind[]): number[] {
  const offsets = new Array<number>(kinds.length)
  let top = 0
  for (let i = 0; i < kinds.length; i += 1) {
    offsets[i] = top
    top += heightOf(kinds[i] as NotebookItemKind)
  }
  return offsets
}

/** The list's full height. */
export function notebookHeight(kinds: readonly NotebookItemKind[]): number {
  let total = 0
  for (const kind of kinds) total += heightOf(kind)
  return total
}

/** The prefix sums of the last list asked about (one scroll event after another asks about the same array). */
const offsetCache = new WeakMap<readonly NotebookItemKind[], number[]>()

/**
 * In a list of items with these tops (not empty): the first item in the view
 * [scrollTop, scrollTop + viewportHeight) and the first item past it, by binary search.
 */
function touching(tops: readonly number[], scrollTop: number, viewportHeight: number): { first: number; past: number } {
  const count = tops.length
  const top = Math.max(0, scrollTop)
  const bottom = top + Math.max(0, viewportHeight)
  // The last item that starts at or above `top` is the first one in view.
  let low = 0
  let high = count - 1
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if ((tops[middle] as number) <= top) low = middle
    else high = middle - 1
  }
  const first = low
  // The first item that starts at or below `bottom` is past the view.
  low = first
  high = count
  while (low < high) {
    const middle = (low + high) >> 1
    if ((tops[middle] as number) < bottom) low = middle + 1
    else high = middle
  }
  return { first, past: low }
}

/**
 * The items to mount, `end` exclusive, clamped to 0..kinds.length: every item that touches
 * [scrollTop, scrollTop + viewportHeight) plus `NOTEBOOK_OVERSCAN` on each side.
 */
export function notebookWindow(
  scrollTop: number,
  viewportHeight: number,
  kinds: readonly NotebookItemKind[]
): { start: number; end: number } {
  if (kinds.length === 0) return { start: 0, end: 0 }
  let offsets = offsetCache.get(kinds)
  if (offsets === undefined) {
    offsets = notebookOffsets(kinds)
    offsetCache.set(kinds, offsets)
  }
  return notebookWindowAt(offsets, scrollTop, viewportHeight)
}

/** `notebookWindow` for tops already known (F-064: from the measured heights of the Margin rows). */
export function notebookWindowAt(
  tops: readonly number[],
  scrollTop: number,
  viewportHeight: number
): { start: number; end: number } {
  const count = tops.length
  if (count === 0) return { start: 0, end: 0 }
  const { first, past } = touching(tops, scrollTop, viewportHeight)
  const end = Math.min(count, past + NOTEBOOK_OVERSCAN)
  const start = Math.max(0, Math.min(first - NOTEBOOK_OVERSCAN, end))
  return { start, end }
}

// F-048: the highlights panel's list with chapter headers: the same two-height window as the
// Notebook's, with a lower header. `visibleRange` above stays as it is (F-049 uses the file as is).

/** A chapter header's height in CSS px. */
export const HIGHLIGHT_HEADER_PX = 32

type HighlightItemKind = 'header' | 'row'

/** The top of every item, in CSS px from the list's top, and the list's full height. */
export function highlightsOffsets(kinds: readonly HighlightItemKind[]): { tops: number[]; height: number } {
  const tops = new Array<number>(kinds.length)
  let height = 0
  for (let i = 0; i < kinds.length; i += 1) {
    tops[i] = height
    height += kinds[i] === 'header' ? HIGHLIGHT_HEADER_PX : ROW_HEIGHT_PX
  }
  return { tops, height }
}

const highlightsCache = new WeakMap<readonly HighlightItemKind[], ReturnType<typeof highlightsOffsets>>()

/**
 * The items to mount, `end` exclusive: those in view plus `OVERSCAN_ROWS` on each side. A scrollTop
 * past the end counts as the end: after a filter shortens the list the stored one is stale for a
 * render and must not give an empty window.
 */
export function highlightsWindow(
  scrollTop: number,
  viewportHeight: number,
  kinds: readonly HighlightItemKind[]
): { start: number; end: number } {
  const count = kinds.length
  if (count === 0) return { start: 0, end: 0 }
  let offsets = highlightsCache.get(kinds)
  if (offsets === undefined) {
    offsets = highlightsOffsets(kinds)
    highlightsCache.set(kinds, offsets)
  }
  const top = Math.min(scrollTop, Math.max(0, offsets.height - viewportHeight))
  const { first, past } = touching(offsets.tops, top, viewportHeight)
  const end = Math.min(count, past + OVERSCAN_ROWS)
  return { start: Math.max(0, Math.min(first - OVERSCAN_ROWS, end)), end }
}
