// The app's highlights panel (F-010): its open/closed store, the jump wiring, the rows published
// for the test hook, and when the current highlights load started (for the 300 ms shimmer).
// F-047: also the row order source and the J/K step.
// Here rather than in stores/ so the store module stays free of app wiring (as features/settings).
import { createRef } from 'react'
import { useStore } from 'zustand'
import type { StoreApi } from 'zustand/vanilla'
import type { BookReaderTestHook } from '../../../../shared/e2e'
import type { PanelItem, PanelRowData } from '../../lib/highlight-order'
import { createColourFilterStore } from '../../stores/colour-filter-store'
import { createPanelStore, isNarrowWindow, type PanelState } from '../../stores/panel-store'
import { noticesStore } from '../../stores/notices-store'
import { openBookStore } from '../../stores/open-book-store'
import { renderWindowStore } from '../../stores/render-window-store'
import { clearDomSelection, highlightsStore, setHighlightStepHandler } from '../highlights'
import { libraryStore } from '../library'
import { closeSearch, searchStore } from '../search'
import { jumpToPage } from '../navigation/jump-app'
import { createHighlightJumper } from './jump-to-highlight'
import { revealHighlight } from './reveal-highlight'
import { createRowOrderSource } from './row-order'
import { createHighlightStepper } from './step-highlight'

export const panelStore: StoreApi<PanelState> = createPanelStore(openBookStore)

// One side tool at a time in a narrow window (ADV-07): opening a panel closes Search; the search
// box closes the panel when it opens (search-box.tsx). F-049's result list is Search's own panel
// and stays beside the box.
panelStore.subscribe((state, before) => {
  if (state.sidePanel !== 'none' && state.sidePanel !== 'search' && before.sidePanel !== state.sidePanel && isNarrowWindow() && searchStore.getState().open) {
    closeSearch()
  }
})

/** Reads the app's panel store in a component. */
export function usePanel<T>(selector: (state: PanelState) => T): T {
  return useStore(panelStore, selector)
}

/** F-048: the colour filter (memory only). */
export const colourFilterStore = createColourFilterStore(openBookStore)

/** The toolbar button and Ctrl+Shift+H. */
export function toggleHighlights(): void {
  panelStore.getState().toggle('highlights')
}

/** The toolbar's Highlights button: Escape in the panel closes it and gives this the focus. */
export const highlightsButtonRef = createRef<HTMLButtonElement>()

/** A row click or Enter: the page, the selection, then the scroll into view (AC-2). */
export const highlightJumper = createHighlightJumper({
  books: openBookStore,
  highlights: highlightsStore,
  reveal: (highlight) => {
    const doc = openBookStore.getState().document
    if (doc !== null) revealHighlight(doc, highlight)
  },
  jump: (page) => {
    jumpToPage(page, 'highlight')
  },
  // Over the library (F-011) the jump would be out of sight: the library closes first.
  hideLibrary: () => {
    if (libraryStore.getState().shown) libraryStore.getState().hide()
  }
})

// ---- F-047: the row order and the J/K step ----------------------------------------------

export const rowOrder = createRowOrderSource({ books: openBookStore, highlights: highlightsStore })

const STEP_TOAST_MS = 4000

const stepHighlight = createHighlightStepper({
  books: openBookStore,
  highlights: highlightsStore,
  rows: () => rowOrder.rows(),
  // The shown spread as BookView published it; the current page alone until it has.
  shownPages: () => {
    const { book, document } = openBookStore.getState()
    const { doc, shown } = renderWindowStore.getState()
    if (doc === document && shown.length > 0) return shown
    return book === null ? [] : [book.currentPage]
  },
  jump: (id) => {
    // A text selection on the page goes, also when the step stays on the same page.
    clearDomSelection()
    highlightJumper.jump(id)
  },
  toast: (message) => {
    noticesStore.getState().push('info', message, { timeoutMs: STEP_TOAST_MS, group: 'highlight-step' })
  }
})

// ---- the rows, for the test hook -------------------------------------------------------

let published: readonly PanelRowData[] = []

/** The open panel's shown rows (F-048: after the colour filter), in order; [] while it is closed. */
export function publishedRows(): ReturnType<BookReaderTestHook['panelRows']> {
  return published.map(({ id, ids, label, text, color, note }) => ({ id, ids: [...ids], label, text, color, note }))
}

let publishedItems: readonly PanelItem[] = []

/** F-048: the open panel's chapter headers in order; [] while it is closed. */
export function publishedHeaders(): ReturnType<BookReaderTestHook['panelHeaders']> {
  return publishedItems.flatMap((item) => (item.kind === 'header' ? [{ title: item.title, count: item.count }] : []))
}

export function publishRows(rows: readonly PanelRowData[], items: readonly PanelItem[]): void {
  published = rows
  publishedItems = items
}

// ---- when the highlights started loading (AC-4: shimmer after 300 ms of loading) ----------

let loadingSince = 0

/** performance.now() when the highlights store last went to 'loading'. */
export function highlightsLoadingSince(): number {
  return loadingSince
}

/** Called once from main.tsx, before any book opens. */
export function startHighlightsPanel(): void {
  rowOrder.start()
  setHighlightStepHandler(stepHighlight)
  highlightsStore.subscribe((state, previous) => {
    if (state.status === 'loading' && previous.status !== 'loading') loadingSince = performance.now()
  })
}
