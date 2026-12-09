// F-008: the pure geometry of highlights. A highlight's rects are stored in absolute PDF user
// space, unrotated (the same frame as F-025's links), so they stay on the words at any zoom,
// rotation or window size; drawing uses linkBox, and boxToPdfRect is its exact inverse.
//
//   selection (CSS px, page box) ──mergeLineRects──► one box per line ──boxToPdfRect──► stored rects
//   stored rects ──linkBox──► drawn boxes (CSS px)            click point ──highlightAt──► id | null
import type { Highlight, HighlightRect } from '../../../shared/ipc'
import type { PageGeometry } from '../pdf/types'
import { linkBox, type Box } from './link-geometry'
import type { Size } from './render-size'

/** The most line rects one highlight keeps (a whole page of text). */
export const MAX_LINE_RECTS = 100

/**
 * The box (CSS px, relative to the page box's top-left corner) as a rect in absolute PDF user
 * space, with x1 < x2 and y1 < y2: linkBox's inverse (both corners mapped back, origin added).
 */
export function boxToPdfRect(box: Box, geometry: PageGeometry, shown: Size): HighlightRect {
  const { rotation, originX, originY } = geometry
  const sideways = rotation === 90 || rotation === 270
  const W = geometry.width
  const H = geometry.height
  const shownWidthInUnits = sideways ? H : W
  const s = shownWidthInUnits > 0 && shown.width > 0 ? shown.width / shownWidthInUnits : 1

  // A shown point (CSS px) back to (x, y) in user space: undo the scale, the turn, then the flip.
  const unmap = (px: number, py: number): [number, number] => {
    const a = px / s
    const b = py / s
    let u: number
    let v: number
    switch (rotation) {
      case 90:
        u = b
        v = H - a
        break
      case 180:
        u = W - a
        v = H - b
        break
      case 270:
        u = W - b
        v = a
        break
      default:
        u = a
        v = b
    }
    return [u + originX, H - v + originY]
  }
  const [ax, ay] = unmap(box.x, box.y)
  const [bx, by] = unmap(box.x + box.width, box.y + box.height)
  return [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)]
}

const bottomOf = (box: Box): number => box.y + box.height
const rightOf = (box: Box): number => box.x + box.width

/** The smallest box holding both. */
function unite(a: Box, b: Box): Box {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return { x, y, width: Math.max(rightOf(a), rightOf(b)) - x, height: Math.max(bottomOf(a), bottomOf(b)) - y }
}

/** True when the boxes overlap vertically by at least half the smaller height. */
function sameLine(a: Box, b: Box): boolean {
  const overlap = Math.min(bottomOf(a), bottomOf(b)) - Math.max(a.y, b.y)
  return overlap >= 0.5 * Math.min(a.height, b.height)
}

const transpose = (b: Box): Box => ({ x: b.y, y: b.x, width: b.height, height: b.width })

/**
 * One box per line: boxes overlapping vertically by at least 50 % of the smaller height join into
 * their union; empty boxes are dropped; the lines come back top to bottom, at most MAX_LINE_RECTS.
 * `vertical` (F-020: OCR text that runs down or up the shown page, one span per word): the lines
 * are columns, so boxes overlapping horizontally join and the lines come back left to right.
 */
export function mergeLineRects(boxes: readonly Box[], vertical = false): Box[] {
  if (vertical) return mergeLineRects(boxes.map(transpose)).map(transpose)
  const sorted = boxes.filter((b) => b.width > 0 && b.height > 0).sort((a, b) => a.y - b.y || a.x - b.x)
  const lines: Box[] = []
  for (const box of sorted) {
    const index = lines.findIndex((line) => sameLine(line, box))
    if (index === -1) lines.push({ ...box })
    else lines[index] = unite(lines[index], box)
  }
  return lines.sort((a, b) => a.y - b.y || a.x - b.x).slice(0, MAX_LINE_RECTS)
}

const contains = (box: Box, point: { x: number; y: number }): boolean =>
  point.x >= box.x && point.x <= rightOf(box) && point.y >= box.y && point.y <= bottomOf(box)

/**
 * The id of the highlight drawn at `point` (CSS px, relative to the page box): the last one in the
 * array (array order = draw order, so the one on top) with a rect containing it; null when none.
 */
export function highlightAt(
  point: { x: number; y: number },
  highlights: readonly Pick<Highlight, 'id' | 'rects'>[],
  geometry: PageGeometry,
  shown: Size
): string | null {
  for (let i = highlights.length - 1; i >= 0; i--) {
    const highlight = highlights[i]
    if (highlight.rects.some((rect) => contains(linkBox(rect, geometry, shown), point))) return highlight.id
  }
  return null
}
