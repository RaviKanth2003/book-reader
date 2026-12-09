// F-008: the DOM side of making a text highlight. The reader's selection (a Range over the text
// layers' spans) becomes one part per page: its line rects in PDF user space and its text.
//
//   Range ─► rects of its text pieces (client px) ─► splitByPage (by page box, so RTL works) ─►
//   per page: mergeLineRects ─► boxToPdfRect          text: the Range clamped to that page's layer
//
// Only the text nodes' own rects count (never the span elements' boxes), so a selection and the
// test hook's textRangeBoxes measure the same thing whatever element the Range starts in.
import type { PdfDocument } from '../../pdf'
import { boxToPdfRect, mergeLineRects } from '../../lib/highlight-geometry'
import type { Box } from '../../lib/link-geometry'
import { selectionText, splitByPage } from '../../lib/text-selection'
import type { TextSelectionPart } from '../../stores/highlights-store'
import { knownGeometry } from './use-page-geometry'

/** The shown page boxes, in DOM order. */
export const SHOWN_PAGE_SELECTOR = '[data-testid="spread-page"]'

/**
 * F-020: true for a layer whose lines run down or up the shown page (an OCR layer on a turned
 * scan, `data-text-turn` 90 or 270): its line rects are merged as columns.
 */
export function isVerticalLayer(layer: Element | null | undefined): boolean {
  const turn = layer?.getAttribute('data-text-turn')
  return turn === '90' || turn === '270'
}

const toBox = (rect: DOMRect): Box => ({ x: rect.left, y: rect.top, width: rect.width, height: rect.height })

/** The text nodes and line breaks (`<br>`) of text layers that the range touches, in document order. */
function* textLayerNodes(range: Range): Generator<Text | HTMLBRElement> {
  const root = range.commonAncestorContainer
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  let node: Node | null = root.nodeType === Node.TEXT_NODE ? root : walker.nextNode()
  while (node !== null) {
    const inLayer = node.parentElement?.closest('.textLayer') !== null
    if (inLayer && range.intersectsNode(node)) {
      if (node instanceof Text || node instanceof HTMLBRElement) yield node
    }
    node = node === root ? null : walker.nextNode()
  }
}

/** The part of a text node inside the range, as [start, end) offsets. */
function piece(range: Range, node: Text): [number, number] {
  const start = node === range.startContainer ? range.startOffset : 0
  const end = node === range.endContainer ? range.endOffset : node.length
  return [start, end]
}

/** The client rects of the range's text pieces inside text layers. */
export function textPieceRects(range: Range): Box[] {
  const rects: Box[] = []
  for (const node of textLayerNodes(range)) {
    if (!(node instanceof Text)) continue
    const [start, end] = piece(range, node)
    if (end <= start) continue
    const part = document.createRange()
    part.setStart(node, start)
    part.setEnd(node, end)
    for (const rect of part.getClientRects()) rects.push(toBox(rect))
  }
  return rects
}

/** The range's text inside text layers, a line break for each `<br>` (as the selection's own toString). */
export function textLayerText(range: Range): string {
  let text = ''
  for (const node of textLayerNodes(range)) {
    if (node instanceof Text) {
      const [start, end] = piece(range, node)
      text += node.data.slice(start, end)
    } else {
      text += '\n'
    }
  }
  return text
}

/** The range cut to `element`'s contents; null when they don't meet. */
function clampTo(range: Range, element: Element): Range | null {
  if (!range.intersectsNode(element)) return null
  const clamped = document.createRange()
  clamped.selectNodeContents(element)
  if (range.compareBoundaryPoints(Range.START_TO_START, clamped) > 0) {
    clamped.setStart(range.startContainer, range.startOffset)
  }
  if (range.compareBoundaryPoints(Range.END_TO_END, clamped) < 0) {
    clamped.setEnd(range.endContainer, range.endOffset)
  }
  return clamped
}

/** A shown page box: its page number, element and client box. */
export interface ShownPageBox {
  page: number
  element: HTMLElement
  box: Box
}

/** The shown page boxes in the document, in DOM order. */
export function shownPageBoxes(root: ParentNode = document): ShownPageBox[] {
  const boxes: ShownPageBox[] = []
  for (const element of root.querySelectorAll<HTMLElement>(SHOWN_PAGE_SELECTOR)) {
    const page = Number(element.dataset.page)
    if (!Number.isInteger(page)) continue
    boxes.push({ page, element, box: toBox(element.getBoundingClientRect()) })
  }
  return boxes
}

/**
 * The selection as one part per shown page, in page order: the page's line rects in PDF user space
 * and its text (whitespace collapsed, cut to 2,000 characters). Pages whose part is blank, or whose
 * geometry isn't known yet, are left out; [] for a collapsed selection.
 */
export function readSelection(selection: Selection | null, doc: PdfDocument): TextSelectionPart[] {
  if (selection === null || selection.rangeCount === 0 || selection.isCollapsed) return []
  const range = selection.getRangeAt(0)
  const pages = shownPageBoxes()
  const split = splitByPage(textPieceRects(range), pages)
  const parts: TextSelectionPart[] = []
  for (const { page, element, box } of pages) {
    const layer = element.querySelector('.textLayer')
    const boxes = split.get(page)
    const geometry = knownGeometry(doc, page)
    if (layer === null || boxes === undefined || geometry === undefined) continue
    const clamped = clampTo(range, layer)
    const text = clamped === null ? '' : selectionText(textLayerText(clamped))
    const lines = mergeLineRects(boxes, isVerticalLayer(layer))
    if (text === '' || lines.length === 0) continue
    const shown = { width: box.width, height: box.height }
    parts.push({ page, rects: lines.map((line) => boxToPdfRect(line, geometry, shown)), text })
  }
  return parts.sort((a, b) => a.page - b.page)
}
