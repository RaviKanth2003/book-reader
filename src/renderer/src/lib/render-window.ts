// The render window (F-024): which pages stay rendered around the shown spread, in which order,
// and when the neighbours may start. Pure: no DOM, no PDF.js.
import type { Spread } from './spreads'

/**
 * Spreads kept rendered on each side of the shown one: at most 3 spreads (6 pages). Learner
 * decision 2026-11-21: ±2 peaked at 1.05–1.14 GB on javabook.pdf, over the 1 GB limit.
 */
export const RENDER_RADIUS = 1

/**
 * F-006 AC-8 (learner decision 2026-11-21): the render radius for a zoom. At or below fit spread
 * (the shown spread's effective percent no larger than its fit-spread percent) F-024's ±1 window;
 * above it (fit width or a percent that makes the spread larger) only the shown spread, because
 * at 400 % and dpr 1.5 the ±1 window measured 2.9 GB. Both percents are the rounded ones the
 * toolbar shows.
 */
export function renderRadiusForZoom(effectivePercent: number, fitSpreadPercent: number): number {
  return effectivePercent > fitSpreadPercent ? 0 : RENDER_RADIUS
}

/**
 * Spread indexes in render order: the shown one, then next 1, previous 1 (and next 2, previous
 * 2… for a larger radius; "next" in reading order, so the list doesn't depend on the direction).
 * Only indexes in 0…count-1, so there are fewer near the ends. A shown index outside 0…count-1
 * gives [].
 */
export function windowSpreadIndexes(
  spreadCount: number,
  shownIndex: number,
  radius: number = RENDER_RADIUS
): number[] {
  if (!Number.isInteger(shownIndex) || shownIndex < 0 || shownIndex >= spreadCount) return []
  const indexes = [shownIndex]
  for (let step = 1; step <= radius; step++) {
    if (shownIndex + step < spreadCount) indexes.push(shownIndex + step)
    if (shownIndex - step >= 0) indexes.push(shownIndex - step)
  }
  return indexes
}

/** The page numbers to keep rendered, in render order; each spread's pages in reading order. */
export function renderWindow(
  spreads: readonly Spread[],
  shownIndex: number,
  radius: number = RENDER_RADIUS
): number[] {
  return windowSpreadIndexes(spreads.length, shownIndex, radius).flatMap((i) => spreads[i].pages)
}

/** The state of one page canvas (F-002). */
export type PageState = 'loading' | 'rendered' | 'error'

/** What a page canvas tells the book view: its state, for the request named by `key`. */
export interface PageReport {
  state: PageState
  key: string
}

/** Same CSS size and pixel ratio → same key. PageCanvas and BookView both use it. */
export function pageRequestKey(cssWidth: number, cssHeight: number, dpr: number): string {
  return `${cssWidth}:${cssHeight}:${dpr}`
}

/**
 * True when something is shown and every shown page has finished its current request (a report
 * with that request's key, `rendered` or `error`). A resize changes the keys, so it is false
 * again at once and the neighbours wait for the shown spread once more.
 */
export function neighboursMayRender(
  shown: ReadonlyArray<{ page: number; key: string }>,
  reports: ReadonlyMap<number, PageReport>
): boolean {
  if (shown.length === 0) return false
  return shown.every(({ page, key }) => {
    const report = reports.get(page)
    return report !== undefined && report.key === key && report.state !== 'loading'
  })
}
