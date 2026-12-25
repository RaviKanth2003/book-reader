// F-037: the one jump function. Every jump (link, Contents row, search hit, go-to-page, highlights
// row; later the scrubber and bookmarks) goes through `jumpToPage`, which records the page it
// left in a per-book, in-memory stack (lib/jump-history). Back and Alt+Left return to the newest
// origin that is not on screen. Dependencies are injected so the rules run in Node tests.
import { createStore } from 'zustand/vanilla'
import { backTarget, JUMP_CAP, popTo, push } from '../../lib/jump-history'
import { decideBackKey } from '../../lib/input-map'
import { spreadIndexForPage, type Spread } from '../../lib/spreads'
import type { LibraryStore } from '../../stores/library-store'
import type { ModalStore } from '../../stores/modal-store'
import type { OpenBookStore } from '../../stores/open-book-store'

export type JumpSource = 'link' | 'contents' | 'search' | 'goto' | 'highlight' | 'scrubber' | 'bookmark'

export function createJump(deps: {
  books: OpenBookStore
  modal: ModalStore
  library: LibraryStore
  warn(message: string): void
  /** F-041: the reader was moved to another place (a jump or Back). */
  onJump?(): void
}) {
  const { books, modal, library, warn } = deps
  const store = createStore<{ stack: number[]; spreads: readonly Spread[] }>()(() => ({ stack: [], spreads: [] }))

  /** The pages of the spread that holds the open book's current page. */
  const pagesWith = (current: number): readonly number[] => {
    const { spreads } = store.getState()
    const index = spreadIndexForPage(spreads, current)
    return index === -1 ? [current] : spreads[index].pages
  }
  const ready = () => {
    const { book, loading } = books.getState()
    return book !== null && loading === null ? book : null
  }

  function resetJumps(): void {
    if (store.getState().stack.length > 0) store.setState({ stack: [] })
  }

  function jumpToPage(page: number, source: JumpSource): boolean {
    void source // for logs and tests only; no behaviour depends on it
    const book = ready()
    if (book === null) return false
    const origin = book.currentPage
    const recorded = !pagesWith(origin).includes(page)
    const next = recorded ? push(store.getState().stack, origin, JUMP_CAP, store.getState().spreads) : null
    if (page !== origin) books.getState().setCurrentPage(page)
    if (next !== null) store.setState({ stack: next })
    if (recorded) deps.onJump?.()
    return recorded
  }

  function goBack(): boolean {
    const book = ready()
    if (book === null) return false
    const { stack } = store.getState()
    const index = backTarget(stack, pagesWith(book.currentPage))
    if (index === null) return false
    let page = stack[index]
    if (page > book.pageCount) {
      page = book.pageCount
      warn('[jump] origin clamped')
    }
    books.getState().setCurrentPage(page)
    store.setState({ stack: popTo(stack, index) })
    deps.onJump?.()
    return true
  }

  function setShownSpreads(all: readonly Spread[]): void {
    store.setState({ spreads: all })
  }

  /** F-039: the pages of the spread that holds the open book's current page; [] with no book. */
  function shownPages(): readonly number[] {
    const { book } = books.getState()
    return book === null ? [] : pagesWith(book.currentPage)
  }

  function startJump(): void {
    let document = books.getState().document
    books.subscribe((state) => {
      if (state.document === document) return
      document = state.document
      resetJumps()
    })
  }

  /** Alt+Left goes Back; every Alt+Left / Alt+Right is default-prevented (Chromium's history keys). */
  function startJumpKeys(target: Pick<Window, 'addEventListener'>): void {
    target.addEventListener('keydown', (event) => {
      const book = ready()
      const decision = decideBackKey(event, {
        enabled: book !== null && !library.getState().shown,
        modalOpen: modal.getState().modalOpen,
        hasTarget: book !== null && backTarget(store.getState().stack, pagesWith(book.currentPage)) !== null
      })
      if (decision === null) return
      event.preventDefault()
      if (decision.kind === 'back') goBack()
    })
  }

  return { jumpToPage, goBack, shownPages, setShownSpreads, resetJumps, startJump, startJumpKeys, store }
}
