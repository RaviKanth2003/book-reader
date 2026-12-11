// The meaning popup's state (F-036). Not saved. `startedAt` and `shownMs` are only for the test hook and
// the measured budget: the time from the press to the popup being in the page.
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { MeaningResult } from '../../../shared/ipc'
import type { Rect } from '../lib/meaning-placement'

export interface MeaningState {
  open: boolean
  /** The selection's text as looked up (the text rule applied). */
  text: string
  result: MeaningResult | null
  /** The selection's line rectangles in window coordinates when the popup was asked for. */
  anchor: Rect[]
  /** "Show more" was pressed. */
  expanded: boolean
  startedAt: number | null
  shownMs: number | null
  show(next: { text: string; result: MeaningResult; anchor: Rect[]; startedAt: number }): void
  expand(): void
  close(): void
  markShown(ms: number): void
}

export type MeaningStore = StoreApi<MeaningState>

export function createMeaningStore(): MeaningStore {
  return createStore<MeaningState>()((set, get) => ({
    open: false,
    text: '',
    result: null,
    anchor: [],
    expanded: false,
    startedAt: null,
    shownMs: null,
    // A new text starts with the first senses again; the same popup stays (no flicker).
    show: ({ text, result, anchor, startedAt }) =>
      set({ open: true, text, result, anchor, expanded: false, startedAt, shownMs: null }),
    expand: () => set({ expanded: true }),
    close: () => {
      if (get().open) set({ open: false, result: null, anchor: [], expanded: false })
    },
    markShown: (ms) => set({ shownMs: ms })
  }))
}
