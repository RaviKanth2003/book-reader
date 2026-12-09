// The library allow-list (F-011): the paths the latest scan returned, plus the extra paths
// (F-012's `recentBooks`). Exact strings, not normalized: main only accepts the strings it handed
// out, so a `..` spelling, a look-alike or a path through a junction never matches, and the page
// never builds a path itself.

export interface LibraryAllowList {
  /** A scan replaces only its own part; the extra paths stay. */
  replaceScan(paths: readonly string[]): void
  isAllowed(path: unknown): path is string
}

export function createAllowList(extraPaths: () => readonly string[]): LibraryAllowList {
  let scanned = new Set<string>()
  return {
    replaceScan(paths) {
      scanned = new Set(paths)
    },
    isAllowed(path: unknown): path is string {
      if (typeof path !== 'string' || path === '') return false
      return scanned.has(path) || extraPaths().includes(path)
    }
  }
}
