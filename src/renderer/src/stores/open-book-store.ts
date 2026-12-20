// The open book (F-001): the only place `currentPage` lives. F-003 and F-004 read and change it
// here. A vanilla store, so code outside React (the open flow, the test hook) uses it directly.
import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { PdfDocument } from '../pdf/types'

export interface OpenBook {
  /** Main's resolved path, in its original case. */
  readonly path: string
  readonly fileName: string
  readonly pageCount: number
  /** 1-based (D16). */
  readonly currentPage: number
  /** PDF.js's fingerprint and the file's byte length: with pageCount, the §8.1 fingerprint (F-026). */
  readonly fingerprint: string
  readonly fileSize: number
}

export interface OpenBookState {
  book: OpenBook | null
  /** The open document; F-003 renders from it. */
  document: PdfDocument | null
  /** F-019: the open book's key from `book-state:load` (null when that load failed). */
  bookKey: string | null
  /** F-027: the open book's raw metadata title (null: none or not read); the display rule runs where it is shown. */
  metaTitle: string | null
  /** F-040: the open book's page number offset (0 with no book, 0 = the PDF's own numbers). */
  pageOffset: number
  /** Set only once an open has taken longer than LOADING_DELAY_MS. */
  loading: { fileName: string } | null
  /**
   * F-026: true from page load until the start flow found nothing to reopen or the newest open
   * ended; while true (and no book), the reading area shows no empty state.
   */
  starting: boolean
  setStarting(starting: boolean): void
  /** Opens a book at `page` (default 1); same rules as setCurrentPage (RangeError, nothing changes). */
  setOpen(book: Omit<OpenBook, 'currentPage'>, document: PdfDocument, page?: number,
    bookKey?: string | null,
    metaTitle?: string | null,
    pageOffset?: number
  ): void
  /** F-040: the offset after the reader set it (the file is saved by main). */
  setPageOffset(offset: number): void
  /** No book → Error; not an integer in 1…pageCount → RangeError (the page is unchanged). */
  setCurrentPage(page: number): void
  setLoading(loading: { fileName: string } | null): void
  /**
   * F-030: closes the book: `book`, `document`, `bookKey` and `metaTitle` become null, `pageOffset` 0. The caller
   * destroys the document it held (read it before calling).
   */
  close(): void
}

export type OpenBookStore = StoreApi<OpenBookState>

function checkPage(page: number, pageCount: number): void {
  if (!Number.isInteger(page) || page < 1 || page > pageCount) {
    throw new RangeError(`Page must be a whole number from 1 to ${pageCount}, got ${page}`)
  }
}

export function createOpenBookStore(initial: { starting?: boolean } = {}): OpenBookStore {
  return createStore<OpenBookState>()((set, get) => ({
    book: null,
    document: null,
    bookKey: null,
    metaTitle: null,
    pageOffset: 0,
    loading: null,
    starting: initial.starting ?? false,
    setStarting: (starting) => set({ starting }),
    setOpen: (book, document, page = 1, bookKey = null, metaTitle = null, pageOffset = 0) => {
      checkPage(page, book.pageCount)
      set({
        book: {
          path: book.path,
          fileName: book.fileName,
          pageCount: book.pageCount,
          currentPage: page,
          fingerprint: book.fingerprint,
          fileSize: book.fileSize
        },
        document,
        bookKey,
        metaTitle,
        pageOffset
      })
    },
    setPageOffset: (pageOffset) => set({ pageOffset }),
    setCurrentPage: (page) => {
      const { book } = get()
      if (book === null) throw new Error('No book is open')
      checkPage(page, book.pageCount)
      set({ book: { ...book, currentPage: page } })
    },
    setLoading: (loading) => set({ loading }),
    close: () => set({ book: null, document: null, bookKey: null, metaTitle: null, pageOffset: 0 })
  }))
}

/** The app's open-book store. `starting` until the start flow (F-026) has decided. */
export const openBookStore: OpenBookStore = createOpenBookStore({ starting: true })

/** Reads the app's open-book store in a component. */
export function useOpenBook<T>(selector: (state: OpenBookState) => T): T {
  return useStore(openBookStore, selector)
}
