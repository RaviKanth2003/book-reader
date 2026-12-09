// F-020: where the OCR text layer's spans go, and the text search reads from the same words. Pure:
// no DOM, no I/O (the layer component measures glyphs and passes the numbers in).
//
// One line of OCR words becomes one row of spans, all with the line's band as their height:
//
//   band top ─►  ┌─────┐ ┌─┐ ┌───────┐ ┌─┐ ┌─────┐     word, space, word, space, word, br
//                │ The │ │ │ │ quick │ │ │ │ fox │
//   band bottom ►└─────┘ └─┘ └───────┘ └─┘ └─────┘
//
// A shared band means every span on a line has the same height, so F-008's mergeLineRects makes one
// clean rect per selected line. Each space is its own span over the gap between two words (a bare
// whitespace text node between absolutely positioned spans would get no box).
//
// Text that runs down (or up) the shown page, as on a /Rotate 90 page whose image holds upright
// text: the words are laid out in the text's own frame (lines across, as above) and each span is
// turned back with F-008's `--rotate`. `textTurn` tells which way the page's text runs.
import type { OcrPage } from '../../../shared/ipc'
import type { PageGeometry } from '../pdf/types'
import { linkBox, type Box } from './link-geometry'
import type { Size } from './render-size'
import type { TextItem } from './search-text'

/** Font box per 1 px of font size (canvas fontBoundingBoxAscent/Descent ÷ size). */
export interface FontMetrics {
  ascent: number
  descent: number
}

/** How far the text's lines are turned (clockwise) on the shown page: 0 across, 90 down, 270 up. */
export type TextTurn = 0 | 90 | 270

export type OcrLayerNode =
  | {
      kind: 'word' | 'space'
      text: string
      /** The span's CSS left and top (its turning point when `rotate` isn't 0). */
      left: number
      top: number
      fontSize: number
      scaleX: number
      /** The span's box on the shown page. The text layer component doesn't read it; the unit tests do. */
      box: Box
      /** CSS rotation of the span, in degrees (the page's TextTurn). */
      rotate: TextTurn
    }
  | { kind: 'br' }

/** Below this (px), a width counts as 0, so a touching gap gives scaleX 0 rather than a huge one. */
const TINY = 1e-6

const SPACE = ' '

const centerX = (b: Box): number => b.x + b.width / 2
const centerY = (b: Box): number => b.y + b.height / 2

/**
 * Which way the page's text runs on the shown page, from the word boxes of each line (in reading
 * order): mostly downward → 90, upward → 270, else 0. Lines of one word count by their shape only
 * when no line has two words.
 */
export function textTurn(lines: ReadonlyArray<ReadonlyArray<Box>>): TextTurn {
  let across = 0
  let down = 0
  let multi = false
  for (const boxes of lines) {
    if (boxes.length < 2) continue
    multi = true
    const first = boxes[0]
    const last = boxes[boxes.length - 1]
    across += Math.abs(centerX(last) - centerX(first))
    down += centerY(last) - centerY(first)
  }
  if (multi) {
    if (Math.abs(down) <= across) return 0
    return down > 0 ? 90 : 270
  }
  let wide = 0
  let tall = 0
  for (const boxes of lines) {
    for (const b of boxes) {
      wide += b.width
      tall += b.height
    }
  }
  return tall > 2 * wide ? 90 : 0
}

/** A shown-page box in the text's frame (lines across), and back; `shown` is the page box size. */
function toTextFrame(b: Box, turn: TextTurn, shown: Size): Box {
  if (turn === 90) return { x: b.y, y: shown.width - b.x - b.width, width: b.height, height: b.width }
  if (turn === 270) return { x: shown.height - b.y - b.height, y: b.x, width: b.height, height: b.width }
  return b
}
function fromTextFrame(b: Box, turn: TextTurn, shown: Size): Box {
  if (turn === 90) return { x: shown.width - b.y - b.height, y: b.x, width: b.height, height: b.width }
  if (turn === 270) return { x: b.y, y: shown.height - b.x - b.width, width: b.height, height: b.width }
  return b
}
/** A span's turning point (its top-left in the text's frame) on the shown page. */
function originFromTextFrame(left: number, top: number, turn: TextTurn, shown: Size): { left: number; top: number } {
  if (turn === 90) return { left: shown.width - top, top: left }
  if (turn === 270) return { left: top, top: shown.height - left }
  return { left, top }
}

/**
 * One line at a time, in the engine's order: word, space, word, …, br. Each word's box is
 * linkBox(word.rect, geometry, shown) along the line and the line's band across it (min top, max
 * bottom of the line's word boxes, in the text's frame). fontSize = band height / (ascent +
 * descent); top = band top − (fontSize − band height) / 2 (line-height 1); scaleX = box width ÷
 * measure(text, fontSize). A space spans the gap to the next word (width max(gap, 0); scaleX 0
 * when the gap is 0). A br follows every line, the last one too. A line without words is skipped.
 */
export function ocrLayerNodes(
  page: Pick<OcrPage, 'lines'>,
  geometry: PageGeometry,
  shown: Size,
  metrics: FontMetrics,
  measure: (text: string, fontSize: number) => number
): OcrLayerNode[] {
  const lines = page.lines
    .filter((line) => line.words.length > 0)
    .map((line) => ({ words: line.words, boxes: line.words.map((word) => linkBox(word.rect, geometry, shown)) }))
  const turn = textTurn(lines.map((line) => line.boxes))
  const nodes: OcrLayerNode[] = []
  const fontBox = metrics.ascent + metrics.descent
  for (const line of lines) {
    const boxes = line.boxes.map((b) => toTextFrame(b, turn, shown))
    const bandTop = Math.min(...boxes.map((b) => b.y))
    const bandBottom = Math.max(...boxes.map((b) => b.y + b.height))
    const bandHeight = bandBottom - bandTop
    const fontSize = fontBox > 0 ? bandHeight / fontBox : bandHeight
    const top = bandTop - (fontSize - bandHeight) / 2

    const span = (kind: 'word' | 'space', text: string, x: number, width: number): OcrLayerNode => {
      const w = width > TINY ? width : 0
      const measured = w > 0 ? measure(text, fontSize) : 0
      const origin = originFromTextFrame(x, top, turn, shown)
      return {
        kind,
        text,
        left: origin.left,
        top: origin.top,
        fontSize,
        scaleX: w > 0 && measured > 0 ? w / measured : 0,
        box: fromTextFrame({ x, y: bandTop, width: w, height: bandHeight }, turn, shown),
        rotate: turn
      }
    }

    line.words.forEach((word, i) => {
      const box = boxes[i]
      nodes.push(span('word', word.text, box.x, box.width))
      const next = boxes[i + 1]
      if (next !== undefined) {
        const right = box.x + box.width
        nodes.push(span('space', SPACE, right, Math.max(next.x - right, 0)))
      }
    })
    nodes.push({ kind: 'br' })
  }
  return nodes
}

/** The items F-014's normalizeText reads: the same text nodes as ocrLayerNodes, br → hasEOL on the item before. */
export function ocrSearchItems(page: Pick<OcrPage, 'lines'>): TextItem[] {
  const items: TextItem[] = []
  for (const line of page.lines) {
    line.words.forEach((word, i) => {
      const last = i === line.words.length - 1
      items.push({ str: word.text, hasEOL: last })
      if (!last) items.push({ str: SPACE, hasEOL: false })
    })
  }
  return items
}
