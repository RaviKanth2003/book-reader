// Remembers the open book and its page in session.json → lastBook (F-026). Pure wiring: the store,
// the patch call, the timer and the log are injected, so the unit tests drive it with fakes.
//
//   book opens ───────────────► save now (page 1, or the reopened page)
//   page turn, turn, turn ─────► (300 ms after the last) one save with the last page
//   window closing ────────────► flush(): a pending page save goes now, synchronously when the
//                                 app gives patchSessionSync (an async call may not reach main
//                                 before the window closes, plan risk R1)
import type { LastBook, SavedPatchSyncResult } from '../../../../shared/ipc'
import type { OpenBook, OpenBookStore } from '../../stores/open-book-store'

/** A burst of page turns makes one save, this long after the last one. */
export const SAVE_DELAY_MS = 300

export interface LastBookSaverDeps {
  books: OpenBookStore
  patchSession(changes: { lastBook: LastBook }): Promise<unknown>
  /** The same change, applied by main before it returns; flush() uses it when given. */
  patchSessionSync?(changes: { lastBook: LastBook }): SavedPatchSyncResult
  /** Calls `callback` after `ms`; returns a function that cancels it. */
  setTimer(callback: () => void, ms: number): () => void
  /** Gets the error's name only; never the path. */
  warn(message: string): void
}

export interface LastBookSaver {
  /** Sends a pending page save now (called from beforeunload), through patchSessionSync when
   *  given. No pending save → nothing. */
  flush(): void
}

const errorName = (error: unknown): string => (error instanceof Error ? error.name : 'unknown')

const lastBookOf = (book: OpenBook): LastBook => ({
  path: book.path,
  page: book.currentPage,
  pageCount: book.pageCount,
  fingerprint: book.fingerprint,
  fileSize: book.fileSize
})

/**
 * Subscribes to `books`. A new `document` (a book opened) → send any pending save (the old book's page), then save the new book now.
 * Same document, new `currentPage` → (re)start a SAVE_DELAY_MS timer, then save. A rejected patch
 * → one warn line. The book closed (F-030) → a pending save goes now (the last page turn is kept).
 * A failed open (the store doesn't change) → nothing.
 */
export function startLastBookSaver(deps: LastBookSaverDeps): LastBookSaver {
  const { books } = deps
  let cancelTimer: (() => void) | null = null
  let pending: LastBook | null = null

  const save = (lastBook: LastBook): void => {
    deps.patchSession({ lastBook }).catch((error: unknown) => {
      deps.warn(`[reopen] couldn't remember the last book: ${errorName(error)}`)
    })
  }
  const cancel = (): void => {
    cancelTimer?.()
    cancelTimer = null
    pending = null
  }
  const sendPending = (): void => {
    const lastBook = pending
    cancel()
    if (lastBook !== null) save(lastBook)
  }
  const flush = (): void => {
    const lastBook = pending
    const patchSync = deps.patchSessionSync
    if (lastBook === null || patchSync === undefined) {
      sendPending()
      return
    }
    cancel()
    let result: SavedPatchSyncResult
    try {
      result = patchSync({ lastBook })
    } catch (error) {
      result = { ok: false, error: errorName(error) }
    }
    if (!result.ok) deps.warn(`[reopen] couldn't remember the last book: ${result.error}`)
  }

  books.subscribe((state, previous) => {
    const book = state.book
    if (book === null) {
      // F-030: the book was closed; its last page turn still reaches main, before any later call.
      sendPending()
      return
    }
    if (state.document !== previous.document) {
      // F-012: the book being left keeps its last page: a pending save goes out before the new book's.
      sendPending()
      save(lastBookOf(book))
    } else if (book.currentPage !== previous.book?.currentPage) {
      cancelTimer?.()
      pending = lastBookOf(book)
      cancelTimer = deps.setTimer(sendPending, SAVE_DELAY_MS)
    }
  })

  return { flush }
}
