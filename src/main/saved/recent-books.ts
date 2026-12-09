// `session.json` → `recentBooks` (F-012): the books opened last, newest first. Main-only: the
// page can neither see nor write it. Pure: no Electron, no disk (bookKey only reads real paths).
import { bookKey } from '../highlights/book-key'
import { isAbsoluteBookPath, MAX_LAST_BOOK_PATH_LENGTH } from './last-book'
import { isPlainObject, type FieldSpec } from './saved-fields'

export interface RecentEntry {
  path: string
  openedAt: string
}

export const MAX_RECENT_BOOKS = 12

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

function isIsoUtc(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_UTC.test(value)) return false
  const time = new Date(value)
  return !Number.isNaN(time.getTime()) && time.toISOString() === value
}

function isEntry(value: unknown): value is RecentEntry {
  if (!isPlainObject(value)) return false
  const keys = Object.keys(value)
  if (keys.length !== 2 || !keys.includes('path') || !keys.includes('openedAt')) return false
  const { path, openedAt } = value
  return (
    typeof path === 'string' &&
    path.length <= MAX_LAST_BOOK_PATH_LENGTH &&
    !path.includes('\0') &&
    isAbsoluteBookPath(path) &&
    /\.pdf$/i.test(path) &&
    isIsoUtc(openedAt)
  )
}

/**
 * An array of at most 12 plain `{ path, openedAt }`: `path` as `lastBook`'s rules (absolute, `.pdf`,
 * at most 32,767 characters); `openedAt` an ISO UTC time that round-trips through toISOString; no
 * two entries of the same book (same book key). Anything else is not valid (the field resets to []).
 */
export const recentBooksField: FieldSpec<RecentEntry[]> = {
  default: [],
  isValid: (value: unknown): value is RecentEntry[] => {
    if (!Array.isArray(value) || value.length > MAX_RECENT_BOOKS || !value.every(isEntry)) return false
    const keys = new Set(value.map((entry) => bookKey(entry.path)))
    return keys.size === value.length
  }
}

/** `entry` first, any entry of the same book removed, cut to 12. Pure. */
export function pushRecent(
  list: readonly RecentEntry[],
  entry: RecentEntry,
  keyOf: (path: string) => string = bookKey
): RecentEntry[] {
  const key = keyOf(entry.path)
  return [entry, ...list.filter((item) => keyOf(item.path) !== key)].slice(0, MAX_RECENT_BOOKS)
}

/** The list without the entry of the book at `path` (by key). Pure. */
export function dropRecent(
  list: readonly RecentEntry[],
  path: string,
  keyOf: (path: string) => string = bookKey
): RecentEntry[] {
  const key = keyOf(path)
  return list.filter((item) => keyOf(item.path) !== key)
}
