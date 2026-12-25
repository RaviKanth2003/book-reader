// The search store (F-014): the box, the query and what a search found so far. Not saved; reset when
// a book opens or closes. `current` is an index into `matches`; -1 until the first match on or
// after the page the search started on has arrived (or the pass ended and wrapped).
import { createStore, type StoreApi } from 'zustand/vanilla'
import { orderFrom, stepIndex } from '../lib/search-text'
import type { RunnerProgress, SearchMatch } from '../lib/search-runner'

export interface SearchState {
  open: boolean
  /** What the reader typed (the input's value). */
  query: string
  matches: SearchMatch[]
  /** Index into `matches`; -1: none yet. */
  current: number
  running: boolean
  /** unreadSkipped + offSkipped. */
  scannedSkipped: number
  /** F-020: scanned pages not read by OCR yet. */
  unreadSkipped: number
  /** F-020: scanned pages skipped because `ocr` is 'off'. */
  offSkipped: number
  failedPages: number
  capped: boolean
  stopped: boolean
  /** +1 on every move the user asked for (Enter, F3, a button, the first current): the layer scrolls only then. */
  jumpSeq: number
  /** +1 whenever the box is asked to open: the input takes the focus and selects its text. */
  focusSeq: number
  /**
   * F-049: the reader wants the result list (the box's list button or the panel's close button).
   * Kept when the box closes and when another book opens; false at app start.
   */
  listOpen: boolean
}

export type SearchProgress = RunnerProgress

export interface SearchActions {
  /** Opens the box (or, if open, asks for the focus again). */
  openBox(): void
  /** Closes the box and clears the results (the caller aborts the running search). */
  closeBox(): void
  /** A new query: the results go; `running` says whether a search will follow. */
  setQuery(query: string, running: boolean): void
  /** Book opened or closed: everything back to the start, box closed. */
  reset(): void
  /** Results so far; `startPage` is the page the search began on (the first current match comes from it). */
  applyProgress(progress: SearchProgress, startPage: number): void
  /** The pass ended; `wrap` first match if none was chosen yet. */
  finish(result: 'done' | 'capped' | 'cancelled' | 'stopped', startPage: number): void
  step(dir: 1 | -1): void
  setListOpen(open: boolean): void
  /** F-049: a result row was chosen; an index out of range does nothing. */
  setCurrent(index: number): void
}

export type SearchStore = StoreApi<SearchState & SearchActions>

const INITIAL: SearchState = {
  open: false,
  query: '',
  matches: [],
  current: -1,
  running: false,
  scannedSkipped: 0,
  unreadSkipped: 0,
  offSkipped: 0,
  failedPages: 0,
  capped: false,
  stopped: false,
  jumpSeq: 0,
  focusSeq: 0,
  listOpen: false
}

const CLEARED = {
  matches: [] as SearchMatch[],
  current: -1,
  running: false,
  scannedSkipped: 0,
  unreadSkipped: 0,
  offSkipped: 0,
  failedPages: 0,
  capped: false,
  stopped: false
}

export function createSearchStore(): SearchStore {
  return createStore<SearchState & SearchActions>()((set, get) => ({
    ...INITIAL,
    openBox: () => set((s) => ({ open: true, focusSeq: s.focusSeq + 1 })),
    closeBox: () => set({ open: false, query: '', ...CLEARED }),
    setQuery: (query, running) => set({ query, ...CLEARED, running }),
    reset: () => set({ ...INITIAL, jumpSeq: get().jumpSeq, focusSeq: get().focusSeq, listOpen: get().listOpen }),
    applyProgress: (progress, startPage) => {
      const s = get()
      let { current, jumpSeq } = s
      if (current === -1 && progress.matches.length > 0) {
        const first = progress.matches.findIndex((m) => m.page >= startPage)
        if (first !== -1) {
          current = first
          jumpSeq += 1
        }
      }
      set({
        matches: progress.matches,
        current,
        jumpSeq,
        scannedSkipped: progress.scannedSkipped,
        unreadSkipped: progress.unreadSkipped,
        offSkipped: progress.offSkipped,
        failedPages: progress.failedPages,
        capped: progress.capped
      })
    },
    finish: (result, startPage) => {
      if (result === 'cancelled') return
      const s = get()
      let { current, jumpSeq } = s
      if (current === -1 && s.matches.length > 0) {
        current = orderFrom(s.matches, startPage)
        jumpSeq += 1
      }
      set({ running: false, stopped: result === 'stopped', current, jumpSeq })
    },
    step: (dir) => {
      const s = get()
      if (s.matches.length === 0) return
      const next = s.current === -1 ? 0 : stepIndex(s.current, s.matches.length, dir)
      set({ current: next, jumpSeq: s.jumpSeq + 1 })
    },
    setListOpen: (listOpen) => set({ listOpen }),
    setCurrent: (index) => {
      const s = get()
      if (s.matches[index] === undefined) return
      set({ current: index, jumpSeq: s.jumpSeq + 1 })
    }
  }))
}
