// F-014: where the matches of a shown page are drawn. The search finds matches in the page's
// normalized text (pdf/ getPageText); the marks come from the text layer's own DOM text, run
// through the same normalizeText and findMatches (PDF.js doesn't expose which span an item became),
// so the i-th match of a page in the store is the i-th match found here. Boxes are in CSS px
// relative to the page box (F-008's textRangeBoxes approach: the text nodes' own rects, merged per
// line).
import { mergeLineRects } from '../../lib/highlight-geometry'
import type { Box } from '../../lib/link-geometry'
import { findMatches, normalizeText, type TextItem } from '../../lib/search-text'
import { isVerticalLayer, textPieceRects } from '../highlights/read-selection'

/** The boxes (one per line) of each of the first `count` matches of `needle` in the page box's text layer. */
export function markBoxes(pageBox: HTMLElement, needle: string, count: number): Box[][] {
  const layer = pageBox.querySelector('.textLayer')
  if (layer === null || count <= 0) return []
  // Each text node is one item; a <br> ends the item before it.
  const items: TextItem[] = []
  const nodes: Text[] = []
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if (node instanceof Text) {
      items.push({ str: node.data, hasEOL: false })
      nodes.push(node)
    } else if (node instanceof HTMLBRElement && items.length > 0) {
      items[items.length - 1].hasEOL = true
    }
  }
  const { text, map } = normalizeText(items)
  const origin = pageBox.getBoundingClientRect()
  const result: Box[][] = []
  for (const match of findMatches(text, needle, count)) {
    const first = map[match.start]
    const last = map[match.end - 1]
    if (first === undefined || last === undefined) {
      result.push([])
      continue
    }
    const endNode = nodes[last.item]
    const range = document.createRange()
    range.setStart(nodes[first.item], Math.min(first.offset, nodes[first.item].length))
    const width = String.fromCodePoint(endNode.data.codePointAt(last.offset) ?? 32).length
    range.setEnd(endNode, Math.min(last.offset + width, endNode.length))
    const rects = textPieceRects(range).map((r) => ({ ...r, x: r.x - origin.left, y: r.y - origin.top }))
    result.push(mergeLineRects(rects, isVerticalLayer(layer)))
  }
  return result
}

/** The drawn marks, for the test hook: CSS px relative to the page box. */
export function searchMarkBoxes(): Array<{
  page: number
  current: boolean
  x: number
  y: number
  width: number
  height: number
}> {
  const boxes: ReturnType<typeof searchMarkBoxes> = []
  for (const mark of document.querySelectorAll<HTMLElement>('[data-testid="search-mark"]')) {
    const page = mark.closest<HTMLElement>('[data-testid="spread-page"], [data-testid="window-page"]')
    if (page === null) continue
    const origin = page.getBoundingClientRect()
    const rect = mark.getBoundingClientRect()
    boxes.push({
      page: Number(page.dataset.page),
      current: mark.dataset.current === 'true',
      x: rect.left - origin.left,
      y: rect.top - origin.top,
      width: rect.width,
      height: rect.height
    })
  }
  return boxes
}
