// F-036: the text "Meaning" would look up: a text selection's parts joined with one space (as F-008 stores
// them). Null for none, an area, or a selected highlight (the highlight pill has no "Meaning").
import type { HighlightSelection } from '../../stores/highlights-store'

export function meaningTextOf(selection: HighlightSelection | null): string | null {
  return selection !== null && selection.kind === 'text' ? selection.pages.map((part) => part.text).join(' ') : null
}

/** The DOM selection's line rectangles in window coordinates (empty boxes left out). */
export function selectionRects(selection: Selection | null): Array<{ left: number; top: number; right: number; bottom: number }> {
  if (selection === null || selection.rangeCount === 0) return []
  return Array.from(selection.getRangeAt(0).getClientRects())
    .filter((r) => r.width > 0 && r.height > 0)
    .map((r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }))
}
