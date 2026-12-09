// The library's state in the renderer (F-011): whether it is shown, the last scan (kept for the
// session and shown at once while a new scan runs) and each card's cover state.
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { BookTitle, CoverFailure, LibraryScan, RecentBook } from '../../../shared/ipc'

/** A card's cover: being made (shimmer), shown, or an error cover with its reason. */
export type CoverState = 'loading' | 'shown' | { error: CoverFailure }

export interface LibraryState {
  /** True whenever no book is open; over a book, toggled by Ctrl+L, the button and Escape. */
  shown: boolean
  scan: LibraryScan | null
  /** F-012: the Recent books, newest first (from the scan; `setRecent` replaces them alone). */
  recent: RecentBook[]
  scanning: boolean
  /** Keyed by book path. */
  covers: Record<string, CoverState>
  /** F-027: titles read this session by book path; `setScan` clears them (the scan carries main's cache). */
  titles: Record<string, BookTitle>
  show(): void
  hide(): void
  /** Also resets `covers`: error covers are tried again at each scan. */
  setScan(scan: LibraryScan): void
  setScanning(scanning: boolean): void
  setRecent(recent: RecentBook[]): void
  setCover(path: string, state: CoverState): void
  /** F-027: a title read (null: the PDF has none). */
  setTitle(path: string, title: string | null): void
}

export type LibraryStore = StoreApi<LibraryState>

export function createLibraryStore(): LibraryStore {
  return createStore<LibraryState>()((set) => ({
    shown: true,
    scan: null,
    recent: [],
    scanning: false,
    covers: {},
    titles: {},
    show: () => set({ shown: true }),
    hide: () => set({ shown: false }),
    setScan: (scan) => set({ scan, recent: scan.recent ?? [], covers: {}, titles: {} }),
    // "Remove from recent" returns the list without titles: each path keeps the one it had.
    setRecent: (recent) =>
      set((current) => ({
        recent: recent.map((book) => {
          if (book.title !== undefined) return book
          const before = current.recent.find((item) => item.path === book.path)?.title
          return before === undefined ? book : { ...book, title: before }
        })
      })),
    setScanning: (scanning) => set({ scanning }),
    setCover: (path, state) => set((current) => ({ covers: { ...current.covers, [path]: state } })),
    setTitle: (path, title) =>
      set((current) => ({ titles: { ...current.titles, [path]: { state: 'read', title } } }))
  }))
}
