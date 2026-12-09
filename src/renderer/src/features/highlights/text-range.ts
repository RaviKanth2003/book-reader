// F-008 test hook helpers: what the text layer and the highlight layer of a page hold, in CSS px
// relative to the page box. Used by __bookReaderTest only (e2e compares the two).
import { mergeLineRects } from '../../lib/highlight-geometry'
import type { Box } from '../../lib/link-geometry'
import { isVerticalLayer, textPieceRects } from './read-selection'

/** The page box (shown or hidden window page) of page `page`, or null. */
function pageBox(page: number): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    `[data-testid="spread-page"][data-page="${page}"], [data-testid="window-page"][data-page="${page}"]`
  )
}

const relativeTo = (rect: DOMRect, origin: DOMRect): Box => ({
  x: rect.left - origin.left,
  y: rect.top - origin.top,
  width: rect.width,
  height: rect.height
})

/**
 * The text layer's boxes (merged per line, top to bottom) for the first occurrence of `text` on the
 * page, matched with whitespace ignored (lines join with no space in the layer); [] when absent.
 * `layerSelector` picks the layer (F-020: the OCR layer is a `.textLayer` too).
 */
export function textRangeBoxes(page: number, text: string, layerSelector = '.textLayer'): Box[] {
  const box = pageBox(page)
  const layer = box?.querySelector(layerSelector)
  if (box === null || layer === null || layer === undefined) return []
  // Every non-whitespace character of the layer, with the text node and offset it came from.
  const chars: Array<{ node: Text; offset: number }> = []
  let haystack = ''
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const textNode = node as Text
    for (let i = 0; i < textNode.data.length; i++) {
      const ch = textNode.data[i]
      if (/\s/.test(ch)) continue
      chars.push({ node: textNode, offset: i })
      haystack += ch
    }
  }
  const needle = text.replace(/\s+/g, '')
  const at = needle === '' ? -1 : haystack.indexOf(needle)
  if (at === -1) return []
  const first = chars[at]
  const last = chars[at + needle.length - 1]
  const range = document.createRange()
  range.setStart(first.node, first.offset)
  range.setEnd(last.node, last.offset + 1)
  const origin = box.getBoundingClientRect()
  const rects = textPieceRects(range).map((r) => ({ ...r, x: r.x - origin.left, y: r.y - origin.top }))
  return mergeLineRects(rects, isVerticalLayer(layer))
}

/** F-020: the OCR text layer's boxes for `text`, as textRangeBoxes. */
export function ocrLayerBoxes(page: number, text: string): Box[] {
  return textRangeBoxes(page, text, '[data-testid="ocr-text-layer"]')
}

/** The highlights drawn on the page (shown or hidden), in draw order, with their rects. */
export function highlightBoxes(
  page: number
): Array<{ id: string; rects: Box[]; color: string; hasNote: boolean }> {
  const box = pageBox(page)
  if (box === null) return []
  const origin = box.getBoundingClientRect()
  const byId = new Map<string, Box[]>()
  const colors = new Map<string, string>()
  const layer = box.querySelector(`[data-testid="highlight-layer"][data-page="${page}"]`)
  for (const rect of layer?.querySelectorAll<HTMLElement>('[data-testid="highlight-rect"]') ?? []) {
    const id = rect.dataset.highlightId ?? ''
    const list = byId.get(id) ?? []
    list.push(relativeTo(rect.getBoundingClientRect(), origin))
    byId.set(id, list)
    colors.set(id, rect.dataset.highlightColor ?? 'sunny')
  }
  const noted = new Set(
    [...box.querySelectorAll<HTMLElement>('[data-testid="note-badge"]')].map((badge) => badge.dataset.highlightId)
  )
  return [...byId].map(([id, rects]) => ({
    id,
    rects,
    color: colors.get(id) ?? 'sunny',
    hasNote: noted.has(id)
  }))
}
