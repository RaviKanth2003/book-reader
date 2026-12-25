// F-039: which page a bookmark marks and when a spread counts as bookmarked (both directions).
export { isBookmark } from '../../../shared/bookmarks'

/** The first page of the spread in reading order: the lower number, in both directions. */
export function bookmarkTarget(spreadPages: readonly number[]): number {
  return Math.min(...spreadPages)
}

export function isSpreadBookmarked(spreadPages: readonly number[], bookmarkPages: readonly number[]): boolean {
  return spreadPages.some((page) => bookmarkPages.includes(page))
}
