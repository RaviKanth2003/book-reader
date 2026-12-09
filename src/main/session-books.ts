// The books loaded in this session (F-019): book key → the identity the page loaded it with.
// `book-state:load` and `highlights:load` write it after their checks (the path was chosen by the
// reader, the identity is valid), so a later call that names only a book key (`ocr:save`) gets
// the identity from main's own record, never from the page.
import type { BookIdentity } from '../shared/ipc'

export interface SessionBooks {
  /** The newest load of a key wins (the file may have changed between two opens). */
  remember(key: string, book: BookIdentity): void
  get(key: string): BookIdentity | undefined
}

export function createSessionBooks(): SessionBooks {
  const books = new Map<string, BookIdentity>()
  return {
    remember: (key, book) => {
      books.set(key, { ...book })
    },
    get: (key) => books.get(key)
  }
}
