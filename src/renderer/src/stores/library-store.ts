// The library's state in the renderer (F-011): whether it is shown, the last scan (kept for the
// session and shown at once while a new scan runs) and each card's cover state.
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { BookTitle, CoverFailure, LibraryScan, RecentBook } from '../../../shared/ipc'
import type { LibraryTab } from '../features/notebook/notebook-tabs'
import { isSameBookPath } from '../lib/book-file'

/** A card's cover: being made (shimmer), shown, or an error cover with its reason. */
export type CoverState = 'loading' | 'shown' | { error: CoverFailure }

/** F-062: the spine selected in the Margin look: its book, and which row's spine it was. */
export interface Selection {
  path: string
  fromRecent: boolean
}

/** The selection after the books changed: gone with its book; off Recent, it is the folder's spine. */
function kept(selected: Selection | null, books: readonly { path: string }[], recent: readonly RecentBook[]): Selection | null {
  if (selected === null) return null
  const has = (list: readonly { path: string }[]): boolean => list.some((book) => isSameBookPath(book.path, selected.path))
  const inRecent = has(recent)
  if (!inRecent && !has(books)) return null
  return selected.fromRecent && !inRecent ? { ...selected, fromRecent: false } : selected
}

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
  /** F-062: the book whose record is open; not remembered. */
  selected: Selection | null
  /** F-050's `Books | Notebook` choice; every visit starts on Books. */
  tab: LibraryTab
  select(selection: Selection): void
  closeRecord(): void
  setTab(tab: LibraryTab): void
  /** Shows the Library on the Notebook, also over an open book (F-061's rail). */
  showNotebook(): void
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
    selected: null,
    tab: 'books',
    select: (selected) => set({ selected }),
    closeRecord: () => set({ selected: null }),
    setTab: (tab) => set({ tab, selected: null }),
    showNotebook: () => set({ shown: true, tab: 'notebook', selected: null }),
    show: () => set({ shown: true, selected: null, tab: 'books' }),
    hide: () => set({ shown: false, selected: null, tab: 'books' }),
    setScan: (scan) =>
      set((current) => {
        const recent = scan.recent ?? []
        return { scan, recent, covers: {}, titles: {}, selected: kept(current.selected, scan.books, recent) }
      }),
    // "Remove from recent" returns the list without titles: each path keeps the one it had.
    setRecent: (recent) =>
      set((current) => ({
        selected: kept(current.selected, current.scan?.books ?? [], recent),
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
