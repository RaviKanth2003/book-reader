// F-039: what counts as a stored bookmark. Shared: main filters the saved items and doesn't import
// the renderer's lib/.
import type { Bookmark } from './ipc'

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/

/** A plain object with a whole page from 1 to `pageCount` and an ISO 8601 `createdAt`. */
export function isBookmark(item: unknown, pageCount: number): item is Bookmark {
  if (typeof item !== 'object' || item === null || Array.isArray(item)) return false
  const { page, createdAt } = item as { page?: unknown; createdAt?: unknown }
  return (
    typeof page === 'number' &&
    Number.isSafeInteger(page) &&
    page >= 1 &&
    page <= pageCount &&
    typeof createdAt === 'string' &&
    ISO_TIME.test(createdAt) &&
    !Number.isNaN(Date.parse(createdAt))
  )
}
