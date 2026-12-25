// F-047: what one press of J or K does. The keys are decided in lib/highlight-keys.ts; the order
// is the panel's (row-order.ts) and the jump is F-010's (jump-to-highlight.ts).
//
//   loading            → nothing
//   no rows            → "no highlights" toast
//   past either end    → "last" / "first" toast (no wrap-around)
//   otherwise          → close the note editor (its unmount saves the draft) ─► jump(id)
import type { HighlightRow } from '../../lib/highlight-groups'
import { FIRST_HIGHLIGHT_MESSAGE, LAST_HIGHLIGHT_MESSAGE, NO_HIGHLIGHTS_MESSAGE } from '../../lib/highlight-messages'
import { stepRow } from '../../lib/highlight-order'
import type { HighlightsStore } from '../../stores/highlights-store'
import type { OpenBookStore } from '../../stores/open-book-store'

export function createHighlightStepper(deps: {
  books: OpenBookStore
  highlights: HighlightsStore
  /** The rows in the panel's order. */
  rows(): readonly HighlightRow[]
  /** The shown spread's pages, ascending. */
  shownPages(): readonly number[]
  jump(id: string): void
  toast(message: string): void
}): (dir: 1 | -1) => void {
  const { books, highlights, rows, shownPages, jump, toast } = deps
  return (dir) => {
    const { status, selectedId, editingNoteId, closeNoteEditor } = highlights.getState()
    if (books.getState().loading !== null || status === 'loading') return
    const ordered = rows()
    if (ordered.length === 0) {
      toast(NO_HIGHLIGHTS_MESSAGE)
      return
    }
    const next = stepRow(ordered, shownPages(), selectedId, dir)
    if (next === 'end') {
      toast(dir === 1 ? LAST_HIGHLIGHT_MESSAGE : FIRST_HIGHLIGHT_MESSAGE)
      return
    }
    if (editingNoteId !== null) closeNoteEditor()
    jump(next.id)
  }
}
