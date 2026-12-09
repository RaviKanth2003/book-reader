// F-024: tells pdf/ which pages left the render window, once per departure. Imports nothing at
// runtime, so its unit test runs in Node.

export interface PageReleaser {
  /** Records the window's pages; releases each page of the previous window that isn't in it. */
  update(windowPages: readonly number[]): void
}

/** Calls release(page) once for each page in the previous update that isn't in this one. */
export function createPageReleaser(release: (pageNumber: number) => void): PageReleaser {
  let previous = new Set<number>()
  return {
    update(windowPages) {
      const next = new Set(windowPages)
      for (const page of previous) {
        if (!next.has(page)) release(page)
      }
      previous = next
    }
  }
}
