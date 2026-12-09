// F-019: the OCR queue's pure rules: which page to read next, and when the render window is quiet
// enough for an OCR render. No DOM, no timers: the queue passes the clock in.
//
//   ocrOrder(6, [2, 3], 2) = [2, 3, 4, 5, 6, 1]   the shown spread, then onward, then from page 1
//
// The order goes by page number, never by reading direction (spec edge case).

/** The shown pages (ascending), then currentPage+1…pageCount, then 1…currentPage-1; no repeats. */
export function ocrOrder(pageCount: number, shownPages: readonly number[], currentPage: number): number[] {
  const inRange = (page: number): boolean => Number.isInteger(page) && page >= 1 && page <= pageCount
  const order: number[] = []
  const seen = new Set<number>()
  const add = (page: number): void => {
    if (inRange(page) && !seen.has(page)) {
      seen.add(page)
      order.push(page)
    }
  }
  for (const page of [...shownPages].sort((a, b) => a - b)) add(page)
  const start = inRange(currentPage) ? currentPage : 1
  for (let page = start + 1; page <= pageCount; page++) add(page)
  for (let page = 1; page <= pageCount; page++) add(page)
  return order
}

/** How long the render window must have been idle before an OCR render may start. */
export const OCR_IDLE_MS = 1000

/** The render window: `busy` while a page of it has no finished render; `since` = when that last changed. */
export interface RenderWindowSignal {
  busy: boolean
  since: number
}

/** OCR may render: the window has been idle (busy false) for at least OCR_IDLE_MS at `now`. */
export function mayRenderForOcr(window: RenderWindowSignal, now: number): boolean {
  return !window.busy && now - window.since >= OCR_IDLE_MS
}

/** The worker ends this long after the queue empties. */
export const WORKER_IDLE_END_MS = 30_000
