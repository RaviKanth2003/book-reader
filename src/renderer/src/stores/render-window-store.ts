// F-019: the render window's state, published by BookView for the OCR queue. `busy` while a page of
// the window (the shown spread and its neighbours) has no finished render for its current size;
// `since` is when `busy` last changed (performance.now()), so the queue can wait for 1 s of quiet.
// `shown` is the shown spread's pages (ascending), the start of the OCR order; `pages` every page of
// the window (the OCR results of these stay in memory).
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { PdfDocument } from '../pdf/types'

export interface RenderWindowState {
  /** The document the window belongs to; null while no book view is mounted. */
  doc: PdfDocument | null
  busy: boolean
  since: number
  shown: readonly number[]
  pages: readonly number[]
  /** Publishes the window; `since` moves only when `busy` (or the document) changes. */
  publish(doc: PdfDocument, busy: boolean, shown: readonly number[], pages: readonly number[]): void
  /** The book view unmounted. */
  clear(doc: PdfDocument): void
}

export type RenderWindowStore = StoreApi<RenderWindowState>

export function createRenderWindowStore(now: () => number = () => performance.now()): RenderWindowStore {
  return createStore<RenderWindowState>()((set, get) => ({
    doc: null,
    busy: false,
    since: 0,
    shown: [],
    pages: [],
    publish: (doc, busy, shown, pages) => {
      const state = get()
      const changed = state.doc !== doc || state.busy !== busy
      const same = (a: readonly number[], b: readonly number[]): boolean =>
        a.length === b.length && a.every((page, i) => page === b[i])
      const sortedShown = [...shown].sort((a, b) => a - b)
      if (!changed && same(state.shown, sortedShown) && same(state.pages, pages)) return
      set({ doc, busy, shown: sortedShown, pages: [...pages], since: changed ? now() : state.since })
    },
    clear: (doc) => {
      if (get().doc === doc) set({ doc: null, busy: false, since: now(), shown: [], pages: [] })
    }
  }))
}

/** The app's render window store. */
export const renderWindowStore: RenderWindowStore = createRenderWindowStore()
