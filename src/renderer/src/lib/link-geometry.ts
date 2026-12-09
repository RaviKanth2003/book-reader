// F-025: where a link's rectangle is drawn on the shown page. Pure, so every rotation is
// unit-tested (rotated.pdf's pages). F-008 draws highlights with the same function.
//
// A PDF rect is in unrotated user space; the view box starts at (originX, originY), its lower-left
// corner. The page is shown turned clockwise by /Rotate, then scaled to its box:
//
//   unrotated (W x H)          shown at 90 (H x W)
//   +-----------+              +---------------+
//   |           |              | link          |
//   |           |     ─►       |               |
//   | link      |              +---------------+
//   +-----------+
import type { PageGeometry, PageLink } from '../pdf/types'
import type { Size } from './render-size'

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/**
 * The rect's box in CSS px relative to the page box's top-left corner. `rect` is in absolute PDF
 * user space (F-008: links and highlights share this frame); `geometry` gives the unrotated view
 * box, its lower-left corner and /Rotate; `shown` is the page box's size in CSS px.
 */
export function linkBox(rect: PageLink['rect'], geometry: PageGeometry, shown: Size): Box {
  const { rotation, originX, originY } = geometry
  const sideways = rotation === 90 || rotation === 270
  // The unrotated size.
  const W = geometry.width
  const H = geometry.height
  const shownWidthInUnits = sideways ? H : W
  const s = shownWidthInUnits > 0 ? shown.width / shownWidthInUnits : 0

  // A point (x, y) with u = x − originX, v = H − (y − originY) (top-left origin, unrotated),
  // turned by `rotation`.
  const map = (x: number, y: number): [number, number] => {
    const u = x - originX
    const v = H - (y - originY)
    switch (rotation) {
      case 90:
        return [H - v, u]
      case 180:
        return [W - u, H - v]
      case 270:
        return [v, W - u]
      default:
        return [u, v]
    }
  }
  const [ax, ay] = map(rect[0], rect[1])
  const [bx, by] = map(rect[2], rect[3])
  return {
    x: Math.min(ax, bx) * s,
    y: Math.min(ay, by) * s,
    width: Math.abs(bx - ax) * s,
    height: Math.abs(by - ay) * s
  }
}
