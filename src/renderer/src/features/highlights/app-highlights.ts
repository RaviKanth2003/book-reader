// The app's highlights store (F-007), wired to the preload API, the notices store and the log;
// F-008 adds the "Highlight" action, the deleter and the selection watchers, wired to the app's
// stores and the page.
import { useStore } from 'zustand'
import { warn } from '../../app-log'
import type { Size } from '../../lib/render-size'
import { createHighlightsStore, type HighlightsState, type HighlightsStore } from '../../stores/highlights-store'
import { noticesStore } from '../../stores/notices-store'
import { openBookStore } from '../../stores/open-book-store'
import { createHighlightDeleter } from './delete-highlight'
import { createHighlightAction } from './highlight-action'
import { settingsStore } from '../themes'
import { knownGeometry } from './use-page-geometry'

/** Test mode only: the next load result waits this long first (setHighlightsLoadDelay). */
let nextLoadDelayMs = 0

/** Delays the NEXT highlights load result by `ms` (test hook; like F-001's setReadDelay). */
export function setHighlightsLoadDelay(ms: number): void {
  nextLoadDelayMs = Number.isFinite(ms) && ms > 0 ? ms : 0
}

/** Test mode only: the next highlights load rejects (failNextHighlightsLoad). */
let failNextLoad = false

export function failNextHighlightsLoad(): void {
  failNextLoad = true
}

export const highlightsStore: HighlightsStore = createHighlightsStore({
  api: {
    loadHighlights: (book) => {
      if (failNextLoad) {
        failNextLoad = false
        const error = new Error('load failed')
        error.name = 'LoadFailed'
        return Promise.reject(error)
      }
      return window.bookReader.loadHighlights(book)
    },
    addHighlight: (bookKey, input) => window.bookReader.addHighlight(bookKey, input),
    removeHighlight: (bookKey, id) => window.bookReader.removeHighlight(bookKey, id),
    addHighlightPair: (bookKey, inputs) => window.bookReader.addHighlightPair(bookKey, inputs),
    restoreHighlights: (bookKey, items) => window.bookReader.restoreHighlights(bookKey, items),
    updateHighlight: (bookKey, id, changes) => window.bookReader.updateHighlight(bookKey, id, changes)
  },
  notices: noticesStore,
  warn,
  beforeLoadResult: async () => {
    const ms = nextLoadDelayMs
    nextLoadDelayMs = 0
    if (ms > 0) {
      await new Promise((resolve) => {
        window.setTimeout(resolve, ms)
      })
    }
  }
})

/** Reads the app's highlights store in a component. */
export function useHighlights<T>(selector: (state: HighlightsState) => T): T {
  return useStore(highlightsStore, selector)
}

/** F-008: empties the page's DOM selection. */
export function clearDomSelection(): void {
  window.getSelection()?.removeAllRanges()
}

/** F-008: the shown page box's size in CSS px, or undefined when the page isn't shown. */
function shownSizeOf(page: number): Size | undefined {
  const element = document.querySelector(`[data-testid="spread-page"][data-page="${page}"]`)
  if (element === null) return undefined
  const { width, height } = element.getBoundingClientRect()
  return { width, height }
}

/** F-008: the "Highlight" action (floating button and H), for text and area selections. */
export const highlightAction = createHighlightAction({
  store: highlightsStore,
  geometryOf: (page) => {
    const doc = openBookStore.getState().document
    return doc === null ? undefined : knownGeometry(doc, page)
  },
  shownOf: shownSizeOf,
  clearDomSelection,
  currentColor: () => settingsStore.getState().settings.highlightColor,
  rememberColor: (color) => settingsStore.getState().setHighlightColor(color)
})

/** F-008: deleting a highlight with the Undo toast (F-009 and F-010 reuse it). */
export const highlightDeleter = createHighlightDeleter({
  store: highlightsStore,
  notices: noticesStore,
  books: openBookStore
})

// F-047: the J/K handler is registered by the highlights panel, which owns the row order and the
// jump. A registry, because highlights-panel imports this feature.
let stepHandler: ((dir: 1 | -1) => void) | null = null

export function setHighlightStepHandler(handler: (dir: 1 | -1) => void): void {
  stepHandler = handler
}

/** F-047: goes to the next (1) or previous (-1) highlight; does nothing until registered. */
export function stepHighlight(dir: 1 | -1): void {
  stepHandler?.(dir)
}

/**
 * F-008: any page change, and any new book, deselects the highlight and clears a selection (store
 * and page). Returns the unsubscribe; main.tsx starts it once.
 */
export function startSelectionWatch(): () => void {
  return openBookStore.subscribe((state, previous) => {
    const pageChanged = state.book?.currentPage !== previous.book?.currentPage
    if (!pageChanged && state.document === previous.document) return
    const { selection, selectedId } = highlightsStore.getState()
    if (selection !== null || selectedId !== null) highlightsStore.getState().clearSelection()
    // F-016: the note editor saves and closes with the page (its unmount flushes the draft).
    if (highlightsStore.getState().editingNoteId !== null) highlightsStore.getState().closeNoteEditor()
    clearDomSelection()
  })
}
