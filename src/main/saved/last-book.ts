// `session.json` → `lastBook` (F-026): its validator, its field spec, and the main-side rule that
// the renderer may only save a path the reader chose. Pure: no Electron, no disk.
//
// Why the path rule: `lastBook.path` is added to F-001's book-access list at the next start, so
// `readBook` may read it. Without the rule a compromised page could save any path and have main
// read that file on the next start; with it, the page can only save a book the reader opened.
import { win32 } from 'node:path'
import type { LastBook, SavedFileName } from '../../shared/ipc'
import type { BookAccess } from '../book-access'
import { isPlainObject, type FieldSpec } from './saved-fields'

/** Windows' longest path (with the `\\?\` prefix rules): the release doc's limit. */
export const MAX_LAST_BOOK_PATH_LENGTH = 32_767
export const MAX_FINGERPRINT_LENGTH = 256

const KEYS = ['path', 'page', 'pageCount', 'fingerprint', 'fileSize'] as const

/** Absolute as F-001 defines it: a drive path (`C:\`) or a UNC path; `\book.pdf` fails. */
export function isAbsoluteBookPath(path: string): boolean {
  return win32.isAbsolute(path) && /^(?:[a-zA-Z]:[\\/]|[\\/]{2}[^\\/])/.test(path)
}

/**
 * A plain object with exactly the 5 keys; `path`: a string, absolute (drive or UNC), ending in
 * `.pdf` (any case), at most 32,767 characters; `page`, `pageCount`: integers with
 * 1 ≤ page ≤ pageCount; `fingerprint`: a string of at most 256 characters ('' is fine);
 * `fileSize`: a safe integer ≥ 0. Anything else → false.
 */
export function isLastBook(value: unknown): value is LastBook {
  if (!isPlainObject(value)) return false
  const keys = Object.keys(value)
  if (keys.length !== KEYS.length || !KEYS.every((key) => keys.includes(key))) return false
  const { path, page, pageCount, fingerprint, fileSize } = value
  return (
    typeof path === 'string' &&
    path.length <= MAX_LAST_BOOK_PATH_LENGTH &&
    !path.includes('\0') &&
    isAbsoluteBookPath(path) &&
    /\.pdf$/i.test(path) &&
    Number.isSafeInteger(pageCount) &&
    Number.isSafeInteger(page) &&
    (page as number) >= 1 &&
    (page as number) <= (pageCount as number) &&
    typeof fingerprint === 'string' &&
    fingerprint.length <= MAX_FINGERPRINT_LENGTH &&
    Number.isSafeInteger(fileSize) &&
    (fileSize as number) >= 0
  )
}

/** Default null (nothing to reopen); valid: null or a whole valid `LastBook`. */
export const lastBookField: FieldSpec<LastBook | null> = {
  default: null,
  isValid: (value: unknown): value is LastBook | null => value === null || isLastBook(value)
}

/**
 * The saved-ipc `checkValue` rule: `session.lastBook` whose path isn't in `access` (the paths the
 * reader chose, plus the saved one main allowed at startup) → 'not-chosen'. Every other file,
 * field or value (null included) → null. Runs after the field validator, so the value is valid.
 */
export function lastBookPathCheck(
  access: Pick<BookAccess, 'isAllowed'>
): (file: SavedFileName, field: string, value: unknown) => string | null {
  return (file, field, value) => {
    if (file !== 'session' || field !== 'lastBook' || value === null) return null
    if (!isLastBook(value)) return 'invalid-value'
    return access.isAllowed(value.path) ? null : 'not-chosen'
  }
}
