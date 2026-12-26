// window.__bookReaderTest (F-001): how e2e tests read and drive the open book. main.tsx installs
// it only when window.bookReaderE2E exists, which the preload exposes only when the app runs
// with BOOK_READER_E2E=1, so a normal run never has it.
import type { BookReaderE2EApi, BookReaderTestHook, HookBox, LibraryCoverState } from '../../../../shared/e2e'
import { cardTitle } from '../../lib/book-title'
import type { HighlightsStore } from '../../stores/highlights-store'
import type { CoverState, LibraryStore } from '../../stores/library-store'
import type { ModalStore } from '../../stores/modal-store'
import type { OpenBookStore } from '../../stores/open-book-store'
import type { ZoomStore } from '../../stores/zoom-store'
import type { BookOpener } from './book-opener'

export function installTestHook(
  target: { __bookReaderTest?: BookReaderTestHook },
  deps: {
    books: OpenBookStore
    opener: Pick<BookOpener, 'open' | 'openCount'>
    e2e: BookReaderE2EApi
    /** F-007: the app's highlights store and its one-shot load delay. */
    highlights: HighlightsStore
    setHighlightsLoadDelay(ms: number): void
    failNextHighlightsLoad(): void
    /** F-024: the pages whose canvas holds a render (main.tsx passes renderedPagesIn(document)). */
    renderedPages: () => number[]
    /** F-032: page n's backdrop and detail (main.tsx passes pageDrawingIn(document, n)). */
    pageDrawing: BookReaderTestHook['pageDrawing']
    /** F-006: the app's zoom store and the modalOpen flag. */
    zoom: ZoomStore
    modal: ModalStore
    /** F-008: the page's drawn highlights and its text layer's boxes (main.tsx passes text-range.ts). */
    highlightBoxes: BookReaderTestHook['highlightBoxes']
    textRangeBoxes(page: number, text: string): HookBox[]
    ocrLayerBoxes(page: number, text: string): HookBox[]
    /** F-009: the pending area selection (main.tsx passes area-selection.ts). */
    areaSelection(): { page: number; box: HookBox } | null
    /** F-011: the library store, its cards' data-cover rule, and pdf/'s cover counters. */
    library: LibraryStore
    coverAttribute(state: CoverState | undefined): LibraryCoverState
    coverStats(): { made: number; maxLoadedAtOnce: number }
    /** F-010: the highlights panel's rows (features/highlights-panel publishedRows). */
    panelRows: BookReaderTestHook['panelRows']
    /** F-048: its chapter headers. */
    panelHeaders: BookReaderTestHook['panelHeaders']
    /** F-013: the contents panel's visible rows, and its test-only delay and failure of the next load. */
    contentsRows: BookReaderTestHook['contentsRows']
    setOutlineDelay(ms: number): void
    failNextOutline(): void
    /** F-010 / F-013: when the highlights and the outline started loading (the panels' shimmer clocks). */
    loadingSince: BookReaderTestHook['loadingSince']
    /** F-014: the search's numbers, the drawn marks and the page text request counter. */
    searchState: BookReaderTestHook['searchState']
    /** F-049: the result list's rows. */
    searchRows: BookReaderTestHook['searchRows']
    searchMarkBoxes: BookReaderTestHook['searchMarkBoxes']
    pageTextRequests: BookReaderTestHook['pageTextRequests']
    /** F-019: the OCR queue's state and its test controls (features/ocr). */
    ocrState: BookReaderTestHook['ocrState']
    forceOcr: BookReaderTestHook['forceOcr']
    getOcrPage: BookReaderTestHook['getOcrPage']
    setOcrFailure: BookReaderTestHook['setOcrFailure']
    holdOcr: BookReaderTestHook['holdOcr']
    /** F-036: the meaning popup's state (features/meaning/test-hook.ts). */
    meaning: BookReaderTestHook['meaning']
    /** F-050: the Notebook's state, rows and test switches (features/notebook/test-hook.ts). */
    notebook: Pick<BookReaderTestHook, 'notebookState' | 'notebookRows' | 'setNotebookDelay' | 'failNextNotebookLoad'>
    /** F-037: the jump history's stack of origin pages. */
    jumpHistory(): number[]
    /** F-045: the link preview's numbers, and its test-only drawing delay. */
    peek: BookReaderTestHook['peek']
    setPeekDelay(ms: number): void
    /** F-038: the page scrubber as it is drawn (features/navigation/scrubber-hook.ts). */
    scrubber: BookReaderTestHook['scrubber']
    /** F-069: the Margin Library's shelves as drawn (features/library/shelf-hook.ts). */
    libraryShelves: BookReaderTestHook['libraryShelves']
    /** F-070: the open book's pictures (features/library/open-pages-store.ts). */
    openBookPages: BookReaderTestHook['openBookPages']
    holdOpenPages: BookReaderTestHook['holdOpenPages']
    /** F-039: the bookmarks' state, panel rows and test-only load delay (features/bookmarks). */
    bookmarks: Pick<BookReaderTestHook, 'getBookmarks' | 'setBookStateLoadDelay' | 'bookmarksRows'>
    /** F-041: the fullscreen flag and the controls shown. */
    fullscreen: BookReaderTestHook['fullscreen']
    controls: BookReaderTestHook['controls']
  }
): void {
  const { books, opener, e2e, highlights, renderedPages } = deps
  target.__bookReaderTest = {
    getOpenBook: () => {
      const book = books.getState().book
      if (book === null) return null
      const { path, fileName, pageCount, currentPage } = book
      return { path, fileName, pageCount, currentPage }
    },
    // The store's own rules: Error with no book, RangeError for a page outside the book.
    setCurrentPage: (n) => books.getState().setCurrentPage(n),
    // Main allows the path (a .pdf in test-fixtures/ or the temp folder) as if the user had
    // chosen it; then the normal open flow runs.
    bookOpenCount: () => opener.openCount(),
    openPath: async (path) => {
      await e2e.allowOpenPath(path)
      return opener.open(path)
    },
    getHighlights: () => {
      const { status, book, highlights: items, hiddenCount, readOnly } = highlights.getState()
      return { status, bookKey: book?.bookKey ?? null, highlights: items, hiddenCount, readOnly }
    },
    setHighlightsLoadDelay: (ms) => deps.setHighlightsLoadDelay(ms),
    failNextHighlightsLoad: () => deps.failNextHighlightsLoad(),
    // Learner decision 1: adds through the store, as F-008's UI will (toasts and store updates).
    addHighlightViaStore: (input) => highlights.getState().add(input),
    // F-016: recolor or note through the store, as the pill and the note editor do.
    updateHighlightViaStore: (id, changes) => highlights.getState().update(id, changes),
    // F-024: the document's own rules: Error with no book, RangeError for a page outside it.
    getPageKind: async (n) => {
      const doc = books.getState().document
      if (doc === null) throw new Error('No book is open')
      return doc.getPageKind(n)
    },
    renderedPages: () => renderedPages(),
    pageDrawing: (n) => deps.pageDrawing(n),
    // F-006: the mode and the effective percent the toolbar shows.
    getZoom: () => {
      const { zoom, effectivePercent } = deps.zoom.getState()
      return { mode: zoom.mode, percent: effectivePercent }
    },
    setModalOpen: (open) => deps.modal.getState().setModalOpen(open),
    highlightBoxes: (page) => deps.highlightBoxes(page),
    textRangeBoxes: (page, text) => deps.textRangeBoxes(page, text),
    ocrLayerBoxes: (page, text) => deps.ocrLayerBoxes(page, text),
    getHighlightSelection: () => {
      const { selection, selectedId } = highlights.getState()
      return { selection: selection?.kind ?? null, selectedId }
    },
    areaSelection: () => deps.areaSelection(),
    // F-011: the cards as the page shows them (the scan's order, each card's data-cover).
    libraryState: () => {
      const { shown, scan, covers, recent, titles } = deps.library.getState()
      return {
        shown,
        folders: scan?.folders.map((folder) => folder.path) ?? [],
        books: (scan?.books ?? []).map((book) => ({
          fileName: book.fileName,
          cover: deps.coverAttribute(covers[book.path]),
          title: cardTitle(titles[book.path] ?? book.title, book.fileName)
        })),
        // F-012: the Recent list as the page has it.
        recent: recent.map(({ path, fileName, page = 1, pageCount = 0, exists, title }) => ({
          fileName,
          page,
          pageCount,
          exists,
          title: cardTitle(titles[path] ?? title, fileName)
        }))
      }
    },
    coverStats: () => deps.coverStats(),
    panelRows: () => deps.panelRows(),
    panelHeaders: () => deps.panelHeaders(),
    contentsRows: () => deps.contentsRows(),
    setOutlineDelay: (ms) => deps.setOutlineDelay(ms),
    failNextOutline: () => deps.failNextOutline(),
    loadingSince: () => deps.loadingSince(),
    searchState: () => deps.searchState(),
    searchRows: () => deps.searchRows(),
    searchMarkBoxes: () => deps.searchMarkBoxes(),
    pageTextRequests: () => deps.pageTextRequests(),
    ocrState: () => deps.ocrState(),
    forceOcr: (pages) => deps.forceOcr(pages),
    getOcrPage: (page) => deps.getOcrPage(page),
    setOcrFailure: (failure) => deps.setOcrFailure(failure),
    holdOcr: (on) => deps.holdOcr(on),
    meaning: deps.meaning,
    ...deps.notebook,
    getJumpHistory: () => deps.jumpHistory(),
    peek: () => deps.peek(),
    setPeekDelay: (ms) => deps.setPeekDelay(ms),
    scrubber: () => deps.scrubber(),
    libraryShelves: () => deps.libraryShelves(),
    openBookPages: () => deps.openBookPages(),
    holdOpenPages: (hold) => deps.holdOpenPages(hold),
    ...deps.bookmarks,
    fullscreen: () => deps.fullscreen(),
    controls: () => deps.controls()
  }
}
