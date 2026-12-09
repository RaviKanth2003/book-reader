// F-009: the area tool's pure rules. Pure: no DOM.
//
//   press ──move──► box = clampBox(start, current, page box)   (normalised, inside the page)
//   release: travel < 4 px          → 'click' (F-008's hit test decides)
//            box ≥ 8 × 8 CSS px     → 'area'  (the store's area selection)
//            anything in between    → 'none'
import type { Box } from './link-geometry'
import type { Size } from './render-size'

/** Pointer travel under this many CSS px is a click, not a drag (F-008's hit test uses it too). */
export const CLICK_SLOP_PX = 4
/** The smallest area selection, in CSS px on each side. */
export const MIN_AREA_PX = 8

export interface Point {
  x: number
  y: number
}

const clamp = (value: number, max: number): number => Math.min(Math.max(value, 0), max)

/** Both points in page-box CSS px; each is clamped into [0,w]x[0,h]; the box is normalised (x,y = top-left). */
export function clampBox(start: Point, current: Point, pageBox: Size): Box {
  const x1 = clamp(start.x, pageBox.width)
  const y1 = clamp(start.y, pageBox.height)
  const x2 = clamp(current.x, pageBox.width)
  const y2 = clamp(current.y, pageBox.height)
  return { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) }
}

/** `moved`: pointer travel in px from press to release (unclamped). */
export function classifyDrag(moved: number, box: Box): 'click' | 'area' | 'none' {
  if (moved < CLICK_SLOP_PX) return 'click'
  return box.width >= MIN_AREA_PX && box.height >= MIN_AREA_PX ? 'area' : 'none'
}
