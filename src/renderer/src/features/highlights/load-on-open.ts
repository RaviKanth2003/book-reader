// Loads the highlights of every book that opens (F-007), whichever route opened it: the dialog,
// a drop, a second launch (F-001) or the reopen at start (F-026). They all end in the open-book
// store's setOpen with a new document, so watching for that covers every route at once.
import type { OpenBookStore } from '../../stores/open-book-store'
import type { HighlightsState } from '../../stores/highlights-store'

/** Subscribes to `books`: a new document → `highlights.load(book)`. Returns the unsubscribe. */
export function watchOpenBook(books: OpenBookStore, highlights: Pick<HighlightsState, 'load'>): () => void {
  return books.subscribe((state, previous) => {
    const { book, document } = state
    if (book === null || document === null || document === previous.document) return
    const { path, fileName, fingerprint, pageCount, fileSize } = book
    // load never rejects (a failure is logged and leaves the status 'none'); the catch is a guard.
    highlights.load({ path, fileName, fingerprint, pageCount, fileSize }).catch(() => undefined)
  })
}
