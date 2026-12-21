// The app's highlights panel (F-010): its open/closed store, the jump wiring, the rows published
// for the test hook, and when the current highlights load started (for the 300 ms shimmer).
// Here rather than in stores/ so the store module stays free of app wiring (as features/settings).
import { createRef } from 'react'
import { useStore } from 'zustand'
import type { StoreApi } from 'zustand/vanilla'
import type { BookReaderTestHook } from '../../../../shared/e2e'
import type { PanelRowData } from '../../lib/highlight-order'
import { createPanelStore, isNarrowWindow, type PanelState } from '../../stores/panel-store'
import { openBookStore } from '../../stores/open-book-store'
import { highlightsStore } from '../highlights'
import { libraryStore } from '../library'
import { closeSearch, searchStore } from '../search'
import { jumpToPage } from '../navigation/jump-app'
import { createHighlightJumper } from './jump-to-highlight'
import { revealHighlight } from './reveal-highlight'

export const panelStore: StoreApi<PanelState> = createPanelStore(openBookStore)

// One side tool at a time in a narrow window (ADV-07): opening a panel closes Search; the search
// box closes the panel when it opens (search-box.tsx).
panelStore.subscribe((state, before) => {
  if (state.sidePanel !== 'none' && before.sidePanel !== state.sidePanel && isNarrowWindow() && searchStore.getState().open) {
    closeSearch()
  }
})

/** Reads the app's panel store in a component. */
export function usePanel<T>(selector: (state: PanelState) => T): T {
  return useStore(panelStore, selector)
}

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

// ---- the rows, for the test hook -------------------------------------------------------

let published: readonly PanelRowData[] = []

/** The open panel's rows (all of them, in order); [] while it is closed. */
export function publishedRows(): ReturnType<BookReaderTestHook['panelRows']> {
  return published.map(({ id, ids, label, text, color, note }) => ({ id, ids: [...ids], label, text, color, note }))
}

export function publishRows(rows: readonly PanelRowData[]): void {
  published = rows
}

// ---- when the highlights started loading (AC-4: shimmer after 300 ms of loading) ----------

let loadingSince = 0

/** performance.now() when the highlights store last went to 'loading'. */
export function highlightsLoadingSince(): number {
  return loadingSince
}

/** Called once from main.tsx, before any book opens. */
export function startHighlightsPanel(): void {
  highlightsStore.subscribe((state, previous) => {
    if (state.status === 'loading' && previous.status !== 'loading') loadingSince = performance.now()
  })
}
