// F-039: which stored items count, and what adding and removing do to the stored array. Pure: the
// input is never changed, and an item that doesn't count stays in the file where it was.
import { isBookmark } from '../../shared/bookmarks'
import type { Bookmark } from '../../shared/ipc'

/** The items shown, as they are stored: the first valid one of each page. */
function shownItems(items: readonly unknown[], pageCount: number): Set<Bookmark> {
  const byPage = new Map<number, Bookmark>()
  for (const item of items) {
    if (isBookmark(item, pageCount) && !byPage.has(item.page)) byPage.set(item.page, item)
  }
  return new Set(byPage.values())
}

const byPageNumber = (a: Bookmark, b: Bookmark): number => a.page - b.page

/** The valid items, one per page, by page. */
export function visibleBookmarks(items: readonly unknown[], pageCount: number): Bookmark[] {
  return [...shownItems(items, pageCount)].sort(byPageNumber).map(({ page, createdAt }) => ({ page, createdAt }))
}

/**
 * Adds an item for each page without a valid one. The valid items end up sorted by page in the
 * places valid items held (the new ones after the end); every other item keeps its place.
 */
export function addBookmarks(
  items: readonly unknown[],
  pages: readonly number[],
  pageCount: number,
  createdAt: string
): { items: unknown[]; added: number } {
  const shown = shownItems(items, pageCount)
  const marked = new Set([...shown].map((item) => item.page))
  const fresh = pages.filter((page) => !marked.has(page)).map((page): Bookmark => ({ page, createdAt }))
  if (fresh.length === 0) return { items: [...items], added: 0 }
  const sorted = [...shown, ...fresh].sort(byPageNumber)
  let next = 0
  const result = items.map((item) => (shown.has(item as Bookmark) ? sorted[next++] : item))
  return { items: [...result, ...sorted.slice(next)], added: fresh.length }
}

/** Removes every item of each page, valid or not, so a hidden duplicate can't bring it back. */
export function removeBookmarks(
  items: readonly unknown[],
  pages: readonly number[]
): { items: unknown[]; removed: number } {
  const gone = new Set<unknown>()
  const left = items.filter((item) => {
    const page = typeof item === 'object' && item !== null ? (item as { page?: unknown }).page : undefined
    if (typeof page !== 'number' || !pages.includes(page)) return true
    gone.add(page)
    return false
  })
  return { items: left, removed: gone.size }
}
