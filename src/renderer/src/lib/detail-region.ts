// F-032: the math of detail drawing above fit. Pure: no DOM, no PDF.js.
//
//   content (scroll) px
//   +---------------------------------------------+
//   |   page box                                  |
//   |   +-------------------------------+         |
//   |   |  region (visible part grown   |         |
//   |   |  by 25% on each side, cut to  |         |
//   |   |  the box, edges on whole      |         |
//   |   |  device pixels)               |         |
//   |   |    +-------------+            |         |
//   |   |    | visible area|            |         |
//   |   |    +-------------+            |         |
//   |   +-------------------------------+         |
//   +---------------------------------------------+
//
// The backdrop (the whole page at low resolution) lies beneath; the detail canvas draws only the
// region, at full device resolution, and is drawn again only when the visible part leaves it or
// the zoom (page box size) or dpr changes.

import { MAX_RENDER_PIXELS, type Size } from './render-size'

/** A rectangle in CSS px. */
export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** The margin around the visible area, as a share of its width and height on each side. */
export const DETAIL_MARGIN_RATIO = 0.25
/** The most device pixels a backdrop holds (the whole page at low resolution). */
export const BACKDROP_MAX_PIXELS = 2_000_000
/** The most device pixels a detail canvas holds (F-006 AC-8's 16 MP cap). */
export const DETAIL_MAX_PIXELS = MAX_RENDER_PIXELS
/** The detail is drawn this long after the last scroll, zoom, pan or resize event. */
export const DETAIL_SETTLE_MS = 100

/** Float noise allowed in comparisons (CSS px). */
const SLACK = 1e-6

/**
 * The part of `pageBox` to draw sharply: its intersection with `visibleArea` grown by
 * `marginRatio` of the area's width and height on each side, in CSS px of the page box (0, 0 is
 * the box's top left). Both inputs are in the same (content) CSS px. Each edge that isn't the
 * box's own edge is snapped outward to a whole device pixel in content px (the page's offset
 * included, so the detail has no seam against the backdrop at dpr 1.25 or 1.5), and the result
 * stays inside the box. Null when the page and the visible area don't meet.
 */
export function detailRegion(
  pageBox: Rect,
  visibleArea: Rect,
  dpr: number,
  marginRatio = DETAIL_MARGIN_RATIO
): Rect | null {
  const boxRight = pageBox.x + pageBox.width
  const boxBottom = pageBox.y + pageBox.height
  const areaRight = visibleArea.x + visibleArea.width
  const areaBottom = visibleArea.y + visibleArea.height
  // Off screen: the box and the visible area (without margin) don't overlap.
  if (
    Math.min(boxRight, areaRight) - Math.max(pageBox.x, visibleArea.x) <= 0 ||
    Math.min(boxBottom, areaBottom) - Math.max(pageBox.y, visibleArea.y) <= 0
  ) {
    return null
  }

  const mx = visibleArea.width * marginRatio
  const my = visibleArea.height * marginRatio
  // Outward to whole device pixels (a tiny epsilon keeps an exact edge on its own pixel).
  const down = (v: number): number => Math.floor(v * dpr + SLACK) / dpr
  const up = (v: number): number => Math.ceil(v * dpr - SLACK) / dpr
  const left = down(visibleArea.x - mx)
  const top = down(visibleArea.y - my)
  const right = up(areaRight + mx)
  const bottom = up(areaBottom + my)

  // In page-box px; an edge cut by the box is the box's own edge, exactly.
  const x = left <= pageBox.x ? 0 : left - pageBox.x
  const y = top <= pageBox.y ? 0 : top - pageBox.y
  const r = right >= boxRight ? pageBox.width : right - pageBox.x
  const b = bottom >= boxBottom ? pageBox.height : bottom - pageBox.y
  return { x, y, width: r - x, height: b - y }
}

/**
 * `detailRegion` with the 25% margin, or with no margin when that region would hold more than
 * `maxPixels` device pixels (plan P5). A visible area over the cap by itself is drawn at the cap
 * by the render (`maxPixels`).
 */
export function detailRegionWithinCap(
  pageBox: Rect,
  visibleArea: Rect,
  dpr: number,
  maxPixels = DETAIL_MAX_PIXELS
): Rect | null {
  const region = detailRegion(pageBox, visibleArea, dpr)
  if (region === null) return null
  if (region.width * region.height * dpr * dpr <= maxPixels) return region
  return detailRegion(pageBox, visibleArea, dpr, 0)
}

/** What a finished detail canvas holds: its region (page-box px), the box size and dpr it was drawn at. */
export interface DrawnDetail {
  region: Rect
  box: Size
  dpr: number
}

/** What is shown now. `area`: the visible part of the page (no margin), page-box px; null = off screen. */
export interface VisibleDetail {
  area: Rect | null
  box: Size
  dpr: number
}

/**
 * Whether the detail must be drawn again: nothing drawn yet, a new zoom (box size) or dpr, or a
 * visible part that has left the drawn region. Never for a page off screen.
 */
export function needsDetailRedraw(drawn: DrawnDetail | null, visible: VisibleDetail): boolean {
  const area = visible.area
  if (area === null) return false
  if (drawn === null) return true
  if (drawn.box.width !== visible.box.width || drawn.box.height !== visible.box.height) return true
  if (drawn.dpr !== visible.dpr) return true
  const r = drawn.region
  return (
    area.x < r.x - SLACK ||
    area.y < r.y - SLACK ||
    area.x + area.width > r.x + r.width + SLACK ||
    area.y + area.height > r.y + r.height + SLACK
  )
}

/**
 * Device px per CSS px of the page at 100% for its backdrop: the dpr, or less so that the whole
 * page holds at most `maxPixels`. It has no zoom input, so a zoom step never draws it again.
 */
export function backdropScale(pageSizeAt100: Size, dpr: number, maxPixels = BACKDROP_MAX_PIXELS): number {
  return Math.min(dpr, Math.sqrt(maxPixels / (pageSizeAt100.width * pageSizeAt100.height)))
}

/** The part of `pageBox` inside `visibleArea`, in page-box px; null when they don't overlap. */
export function visiblePartOf(pageBox: Rect, visibleArea: Rect): Rect | null {
  const left = Math.max(pageBox.x, visibleArea.x)
  const top = Math.max(pageBox.y, visibleArea.y)
  const right = Math.min(pageBox.x + pageBox.width, visibleArea.x + visibleArea.width)
  const bottom = Math.min(pageBox.y + pageBox.height, visibleArea.y + visibleArea.height)
  if (right - left <= 0 || bottom - top <= 0) return null
  return { x: left - pageBox.x, y: top - pageBox.y, width: right - left, height: bottom - top }
}
