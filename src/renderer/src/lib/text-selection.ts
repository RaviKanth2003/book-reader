// F-008: turning a text selection into per-page parts. Pure: the DOM side (read-selection.ts)
// hands in client rects and page boxes.
import type { Box } from './link-geometry'

/** The most characters a highlight's text keeps (F-007's limit). */
export const MAX_HIGHLIGHT_TEXT = 2000

/** Whitespace runs become one space, the ends are trimmed, then it is cut to 2,000 characters; '' when blank. */
export function selectionText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_HIGHLIGHT_TEXT)
}

/** The part of `box` inside `within`, or null when they share no area. */
function clip(box: Box, within: Box): Box | null {
  const left = Math.max(box.x, within.x)
  const top = Math.max(box.y, within.y)
  const right = Math.min(box.x + box.width, within.x + within.width)
  const bottom = Math.min(box.y + box.height, within.y + within.height)
  if (right <= left || bottom <= top) return null
  return { x: left, y: top, width: right - left, height: bottom - top }
}

/**
 * The rects (client coordinates) split by the page box they lie in, not by DOM order, so a
 * right-to-left spread works the same: each part is clipped to its page box and made relative to
 * its top-left corner. Parts outside every page box (the gap, the reading area) are dropped.
 */
export function splitByPage(
  rects: readonly Box[],
  pageBoxes: readonly { page: number; box: Box }[]
): Map<number, Box[]> {
  const byPage = new Map<number, Box[]>()
  for (const rect of rects) {
    for (const { page, box } of pageBoxes) {
      const part = clip(rect, box)
      if (part === null) continue
      const list = byPage.get(page) ?? []
      list.push({ x: part.x - box.x, y: part.y - box.y, width: part.width, height: part.height })
      byPage.set(page, list)
    }
  }
  return byPage
}
