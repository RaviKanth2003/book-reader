// Which side panel is open: none, highlights (F-010), contents (F-013), bookmarks (F-039) or the
// search results (F-049).
// A store of its own so the toolbar's buttons and Ctrl+Shift+H / Ctrl+Shift+C (which live outside
// React) open the same panel. One panel at a time. Not saved: closed at start, and closed whenever
// no book is open; opening another book keeps the panel open (it shows the new book).
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { OpenBookStore } from './open-book-store'

export type SidePanel = 'none' | 'highlights' | 'contents' | 'bookmarks' | 'search'

export interface PanelState {
  sidePanel: SidePanel
  /** The same panel again closes it; another one switches; with no book open it does nothing. */
  toggle(panel: Exclude<SidePanel, 'none'>): void
  /** 'none' always works; opening with no book open does nothing. */
  setSidePanel(panel: SidePanel): void
}

export function createPanelStore(books: OpenBookStore): StoreApi<PanelState> {
  const store = createStore<PanelState>()((set, get) => ({
    sidePanel: 'none',
    toggle: (panel) => {
      if (books.getState().book === null) return
      set({ sidePanel: get().sidePanel === panel ? 'none' : panel })
    },
    setSidePanel: (panel) => {
      if (panel !== 'none' && books.getState().book === null) return
      if (panel !== get().sidePanel) set({ sidePanel: panel })
    }
  }))
  books.subscribe((state) => {
    if (state.book === null && store.getState().sidePanel !== 'none') store.setState({ sidePanel: 'none' })
  })
  return store
}

/** Below this window width a side panel lies over the page instead of docking beside it (ADV-07). */
export const NARROW_WINDOW_PX = 900

export function isNarrowWindow(): boolean {
  return typeof window !== 'undefined' && window.innerWidth < NARROW_WINDOW_PX
}

/** For useSyncExternalStore: tells when the window may have crossed the narrow limit. */
export function subscribeNarrowWindow(onChange: () => void): () => void {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}
