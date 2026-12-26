// The library's state in the renderer (F-011): whether it is shown, the last scan (kept for the
// session and shown at once while a new scan runs) and each card's cover state.
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { BookTitle, CoverFailure, LibraryScan, RecentBook, Shelf } from '../../../shared/ipc'
import type { LibraryTab } from '../features/notebook/notebook-tabs'
import { placesOf, shelfKey, type BookPlace, type BookShelves } from '../lib/shelf-rows'

/**
 * A card's cover: being made (shimmer), shown, plain (none is made: a share book not opened in this
 * session, whose file nobody looked at), or an error cover with its reason.
 */
export type CoverState = 'loading' | 'shown' | 'plain' | { error: CoverFailure }

/** F-062: the spine selected in the Margin look: its book, and which copy of it (F-057). */
export interface Selection {
  path: string
  place: BookPlace
}

type Books = Pick<LibraryState, 'scan' | 'recent' | 'shelves' | 'bookShelves'>

/** The selection after the books changed: gone with its book; when its copy is gone, the book's first one. */
function kept(selected: Selection | null, { scan, recent, shelves, bookShelves }: Books): Selection | null {
  if (selected === null) return null
  const places = placesOf(selected.path, scan, recent, shelves, bookShelves)
  if (places.includes(selected.place)) return selected
  const first = places[0]
  return first === undefined ? null : { ...selected, place: first }
}

export interface LibraryState {
  /** True whenever no book is open; over a book, toggled by Ctrl+L, the button and Escape. */
  shown: boolean
  scan: LibraryScan | null
  /** F-012: the Recent books, newest first (from the scan; `setRecent` replaces them alone). */
  recent: RecentBook[]
  /** F-057: the reader's own shelves. Beside the scan, not in it: a new `scan` restarts titles and covers. */
  shelves: Shelf[]
  bookShelves: BookShelves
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
  /** F-057: main's answer to a shelf change; it also holds over the result of a scan already running. */
  setShelves(shelves: Shelf[]): void
  setBookShelves(path: string, shelfIds: string[]): void
  setCover(path: string, state: CoverState): void
  /** F-027: a title read (null: the PDF has none). */
  setTitle(path: string, title: string | null): void
}

export type LibraryStore = StoreApi<LibraryState>

export function createLibraryStore(): LibraryStore {
  /** F-057: shelf changes answered since the newest scan started: its result may be older than they are. */
  let newer: { shelves: Shelf[] | null; books: Record<string, string[]> } = { shelves: null, books: {} }
  return createStore<LibraryState>()((set) => ({
    shown: true,
    scan: null,
    recent: [],
    shelves: [],
    bookShelves: {},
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
        const bookShelves: Record<string, string[]> = {}
        for (const book of [...scan.books, ...recent]) {
          if (book.shelfIds !== undefined) bookShelves[shelfKey(book.path)] = book.shelfIds
        }
        Object.assign(bookShelves, newer.books)
        const books = { scan, recent, shelves: newer.shelves ?? scan.shelves ?? [], bookShelves }
        return { ...books, covers: {}, titles: {}, selected: kept(current.selected, books) }
      }),
    // "Remove from recent" returns the list without titles: each path keeps the one it had.
    setRecent: (recent) =>
      set((current) => ({
        selected: kept(current.selected, { ...current, recent }),
        recent: recent.map((book) => {
          if (book.title !== undefined) return book
          const before = current.recent.find((item) => item.path === book.path)?.title
          return before === undefined ? book : { ...book, title: before }
        })
      })),
    setShelves: (shelves) => {
      newer.shelves = shelves
      set((current) => ({ shelves, selected: kept(current.selected, { ...current, shelves }) }))
    },
    setBookShelves: (path, shelfIds) => {
      newer.books[shelfKey(path)] = shelfIds
      set((current) => {
        const bookShelves = { ...current.bookShelves, [shelfKey(path)]: shelfIds }
        return { bookShelves, selected: kept(current.selected, { ...current, bookShelves }) }
      })
    },
    setScanning: (scanning) => {
      if (scanning) newer = { shelves: null, books: {} }
      set({ scanning })
    },
    setCover: (path, state) => set((current) => ({ covers: { ...current.covers, [path]: state } })),
    setTitle: (path, title) =>
      set((current) => ({ titles: { ...current.titles, [path]: { state: 'read', title } } }))
  }))
}
