// The library allow-list (F-011): the paths the latest scan returned, plus the extra paths
// (F-012's `recentBooks`). Exact strings, not normalized: main only accepts the strings it handed
// out, so a `..` spelling, a look-alike or a path through a junction never matches, and the page
// never builds a path itself.
//
// F-051: the Notebook's part is apart: the paths of its latest answer, for `library:open` alone
// (`mayOpen`). `isAllowed` (read, covers, titles, shelves, known paths) never sees it.

export interface LibraryAllowList {
  /** A scan replaces only its own part; the extra paths stay. */
  replaceScan(paths: readonly string[]): void
  isAllowed(path: unknown): path is string
  /** F-051: replaces the whole Notebook part. */
  replaceNotebook(paths: readonly string[]): void
  /** F-051: `isAllowed`, or a path of the latest Notebook answer. For `library:open` only. */
  mayOpen(path: unknown): path is string
}

export function createAllowList(extraPaths: () => readonly string[]): LibraryAllowList {
  let scanned = new Set<string>()
  let notebook = new Set<string>()
  const isAllowed = (path: unknown): path is string => {
    if (typeof path !== 'string' || path === '') return false
    return scanned.has(path) || extraPaths().includes(path)
  }
  return {
    replaceScan(paths) {
      scanned = new Set(paths)
    },
    isAllowed,
    replaceNotebook(paths) {
      notebook = new Set(paths)
    },
    mayOpen(path: unknown): path is string {
      return isAllowed(path) || (typeof path === 'string' && notebook.has(path))
    }
  }
}
