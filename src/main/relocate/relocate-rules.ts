// F-030's pure rules: the old path's text check, the identity comparison, the "left by an
// interrupted relocate" test and the session change. No disk, no Electron.
import { isDeepStrictEqual } from 'node:util'
import type { BookIdentity } from '../../shared/ipc'
import { normalizeBookPath } from '../highlights/book-key'
import type { RuleCheck } from '../highlights/highlight-rules'
import type { Session } from '../saved/app-files'
import { isAbsoluteBookPath, MAX_LAST_BOOK_PATH_LENGTH } from '../saved/last-book'

/**
 * The page's old path as text: a string of 1–32,767 characters, no NUL, absolute (drive or UNC),
 * ending in `.pdf`. Reasons: `not-a-string`, `too-long`, `invalid-value`.
 */
export function checkOldPathText(value: unknown): RuleCheck<string> {
  if (typeof value !== 'string') return { ok: false, field: 'oldPath', reason: 'not-a-string' }
  if (value.length > MAX_LAST_BOOK_PATH_LENGTH) return { ok: false, field: 'oldPath', reason: 'too-long' }
  if (value.length === 0 || value.includes('\0') || !isAbsoluteBookPath(value) || !/\.pdf$/i.test(value)) {
    return { ok: false, field: 'oldPath', reason: 'invalid-value' }
  }
  return { ok: true, value }
}

/**
 * A path's normalized form without the disk (resolve, NFC, lower case; no realpath), to match the
 * page's string against the Recent list (as `recent:remove` does): the page's string never reaches
 * the file system.
 */
export const spellingOf = (path: string): string => normalizeBookPath(path, (resolved) => resolved)

/** F-007's `compareIdentity` without the path: fingerprint, page count and file size equal. */
export function sameBook(stored: BookIdentity, chosen: BookIdentity): boolean {
  return (
    stored.fingerprint === chosen.fingerprint &&
    stored.pageCount === chosen.pageCount &&
    stored.fileSize === chosen.fileSize
  )
}

/**
 * True when `target` (a new key's file) equals `old` apart from `book.path`: a copy left by an
 * interrupted relocate. A target or old file without a `book` is never equal.
 */
export function equalApartFromPath<D extends { book: BookIdentity | null }>(target: D, old: D): boolean {
  if (target.book === null || old.book === null) return false
  return isDeepStrictEqual({ ...target, book: { ...target.book, path: '' } }, { ...old, book: { ...old.book, path: '' } })
}

/**
 * The session after a relocate: the old Recent entry takes the new path and keeps its `openedAt`
 * and its place; any other entry of the new path's book is removed; `lastBook` follows when it was
 * the old book.
 */
export function relocatedSession(
  session: Pick<Session, 'recentBooks' | 'lastBook'>,
  oldPath: string,
  newPath: string,
  keyOf: (path: string) => string
): Pick<Session, 'recentBooks' | 'lastBook'> {
  const oldKey = keyOf(oldPath)
  const newKey = keyOf(newPath)
  const recentBooks = session.recentBooks
    .filter((entry) => keyOf(entry.path) === oldKey || keyOf(entry.path) !== newKey)
    .map((entry) => (keyOf(entry.path) === oldKey ? { path: newPath, openedAt: entry.openedAt } : entry))
  const { lastBook } = session
  return {
    recentBooks,
    lastBook: lastBook !== null && keyOf(lastBook.path) === oldKey ? { ...lastBook, path: newPath } : lastBook
  }
}
