// F-010 AC-2: a row click (or Enter) jumps to its highlight.
//
//   hideLibrary ─► jump(page)   F-037's shared jump (F-004's go-to rule; F-003 picks the spread)
//               ─► select(id)   F-008 clears the selection on every page change, so this comes after
//               ─► reveal(h)    scrolls a zoomed spread so the first rect is visible
//   F-029: a cross-page highlight jumps to its first part (its page, selected; both parts then look
//   selected, as the layer draws the whole row)
import type { Highlight } from '../../../../shared/ipc'
import { rowsOf } from '../highlights/highlight-rows'
import type { HighlightsStore } from '../../stores/highlights-store'
import type { OpenBookStore } from '../../stores/open-book-store'

export interface HighlightJumper {
  jump(id: string): void
}

export function createHighlightJumper(deps: {
  books: OpenBookStore
  highlights: HighlightsStore
  reveal(highlight: Highlight): void
  hideLibrary(): void
  /** F-037: the shared jump (records the origin). */
  jump(page: number): void
}): HighlightJumper {
  const { books, highlights, reveal, hideLibrary, jump } = deps
  return {
    jump(id) {
      const book = books.getState().book
      const highlight = rowsOf(highlights.getState().highlights).byId.get(id)?.parts[0]
      if (book === null || highlight === undefined) return
      hideLibrary()
      if (book.currentPage !== highlight.page) jump(highlight.page)
      highlights.getState().select(highlight.id)
      reveal(highlight)
    }
  }
}
