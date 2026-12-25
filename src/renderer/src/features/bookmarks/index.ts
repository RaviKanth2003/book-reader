// F-039: the app's bookmarks store, its loading clock, the test-only load delay and the rows
// published for the test hook. Kept free of the navigation and library modules: the opener imports
// this one.
import { useStore } from 'zustand'
import type { BookReaderTestHook } from '../../../../shared/e2e'
import { warn } from '../../app-log'
import { createBookmarksStore, type BookmarksState } from '../../stores/bookmarks-store'
import { openBookStore } from '../../stores/open-book-store'

let nextLoadDelay = 0

export const bookmarksStore = createBookmarksStore({
  setBookmarks: (bookKey, pages, on) => window.bookReader.setBookmarks(bookKey, pages, on),
  warn,
  delay: () => {
    const ms = nextLoadDelay
    nextLoadDelay = 0
    return ms > 0 ? new Promise<void>((resolve) => window.setTimeout(resolve, ms)) : null
  }
})

/** Reads the app's bookmarks store in a component. */
export function useBookmarks<T>(selector: (state: BookmarksState) => T): T {
  return useStore(bookmarksStore, selector)
}

/** Test mode: the NEXT load's bookmarks arrive `ms` later. */
export function setBookStateLoadDelay(ms: number): void {
  nextLoadDelay = ms
}

let loadingSince = 0
bookmarksStore.subscribe((state, before) => {
  if (state.status === 'loading' && before.status !== 'loading') loadingSince = performance.now()
})

/** performance.now() when the bookmarks last started loading (the panel's 300 ms shimmer). */
export function bookmarksLoadingSince(): number {
  return loadingSince
}

// A closed book has no bookmarks.
openBookStore.subscribe((state) => {
  if (state.book === null && bookmarksStore.getState().status !== 'none') bookmarksStore.getState().show(null)
})

export function bookmarksSnapshot(): ReturnType<BookReaderTestHook['getBookmarks']> {
  const { status, readOnly, bookmarkPages } = bookmarksStore.getState()
  return { status, readOnly, pages: [...bookmarkPages] }
}

let published: ReturnType<BookReaderTestHook['bookmarksRows']> = []

/** The open panel's rows; [] while it is closed. */
export function publishedBookmarkRows(): ReturnType<BookReaderTestHook['bookmarksRows']> {
  return published.map((row) => ({ ...row }))
}

export function publishBookmarkRows(rows: ReturnType<BookReaderTestHook['bookmarksRows']>): void {
  published = rows
}
