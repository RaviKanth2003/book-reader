// F-065: when the Margin look's note margins show, and the layout between them. Pure: no DOM.
//
//   area:  |  .. | 180 px of slips | pages, laid out in (area less 180 px a side) | 180 px | .. |
//
// The size never depends on whether a spread has a highlight, so a page turn or a new highlight
// never changes it.
import type { Look } from '../../../shared/themes'
import type { Size } from './render-size'
import { layoutSpread, type PlacedPage, type SpreadLayoutOptions } from './spread-layout'
import type { ReadingDirection, Side, Spread, SpreadMode } from './spreads'
import type { Zoom } from './zoom'

export const NOTE_MARGIN_PX = 180
/** The reading area's least width for margins (its own width: what a docked panel leaves). */
export const NOTE_MARGINS_FROM_PX = 1220

/** 'zoom' and 'narrow': the choice is on, but the margins can't show; the rail button says why. */
export type NoteMarginsState = 'off' | 'shown' | 'zoom' | 'narrow'

export function noteMarginsState(options: {
  look: Look
  on: boolean
  zoom: Zoom['mode']
  mode: SpreadMode
  areaWidth: number
}): NoteMarginsState {
  if (options.look !== 'margin' || !options.on) return 'off'
  if (options.zoom !== 'fit-spread') return 'zoom'
  if (options.mode !== 'spread' || options.areaWidth < NOTE_MARGINS_FROM_PX) return 'narrow'
  return 'shown'
}

/** `layoutSpread` in the area less the two margins; positions stay relative to the whole area. */
export function layoutBesideNotes(
  spread: Spread,
  pageSizes: readonly Size[],
  area: Size,
  options: SpreadLayoutOptions
): PlacedPage[] {
  const between = { width: area.width - 2 * NOTE_MARGIN_PX, height: area.height }
  return layoutSpread(spread, pageSizes, between, options).map((page) => ({ ...page, x: page.x + NOTE_MARGIN_PX }))
}

/** The left edge of the 180 px column beside the page's outer edge (a centred page: the reading-end side). */
export function noteColumnLeft(page: PlacedPage, side: Side, direction: ReadingDirection): number {
  const onLeft = side === 'left' || (side === 'center' && direction === 'rtl')
  return onLeft ? page.x - NOTE_MARGIN_PX : page.x + page.width
}

/** The room between the two margins, the same distance from both edges (a lone page keeps both). */
export function noteBounds(pages: readonly PlacedPage[], areaWidth: number): { left: number; right: number } {
  const left = Math.min(...pages.map((p) => p.x), ...pages.map((p) => areaWidth - (p.x + p.width)))
  return { left, right: areaWidth - left }
}
