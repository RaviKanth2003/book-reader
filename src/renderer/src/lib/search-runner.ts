// F-014: the background pass over a book's pages. Written against injected deps so it runs in Node.
import { MAX_MATCHES, findMatches } from './search-text'

export interface SearchMatch {
  page: number
  start: number
  end: number
}
/** F-020: a scanned page that wasn't searched: not read by OCR yet, or OCR is 'off'. */
export type PageSkip = { skipped: 'unread' | 'off' }
export interface RunnerProgress {
  matches: SearchMatch[]
  /** unreadSkipped + offSkipped (F-014's count). */
  scannedSkipped: number
  unreadSkipped: number
  offSkipped: number
  failedPages: number
  capped: boolean
}
export interface RunnerDeps {
  pageCount: number
  /** The page's normalized text, or why a scanned page was skipped ('' still means 'unread', F-014). */
  getText(page: number): Promise<string | PageSkip>
  signal: AbortSignal
  /** One macrotask between pages. */
  yieldNow(): Promise<void>
  onProgress(update: RunnerProgress): void
}
export type RunnerResult = 'done' | 'capped' | 'cancelled' | 'stopped'

const MAX_CONSECUTIVE_FAILURES = 10

/** `query` is already normalized. Pages 1..N, one at a time. Nothing is called after an abort. */
export async function runSearch(query: string, deps: RunnerDeps): Promise<RunnerResult> {
  const { signal } = deps
  const matches: SearchMatch[] = []
  let unreadSkipped = 0
  let offSkipped = 0
  let failedPages = 0
  let failuresInARow = 0
  let capped = false

  for (let page = 1; page <= deps.pageCount; page++) {
    if (signal.aborted) return 'cancelled'
    let changed = false
    try {
      const text = await deps.getText(page)
      if (signal.aborted) return 'cancelled'
      failuresInARow = 0
      if (typeof text !== 'string' || text === '') {
        if (typeof text !== 'string' && text.skipped === 'off') offSkipped += 1
        else unreadSkipped += 1
        changed = true
      } else {
        const found = findMatches(text, query, MAX_MATCHES - matches.length)
        for (const m of found) matches.push({ page, start: m.start, end: m.end })
        if (found.length > 0) changed = true
        if (matches.length >= MAX_MATCHES) {
          capped = true
          changed = true
        }
      }
    } catch {
      if (signal.aborted) return 'cancelled'
      failedPages += 1
      failuresInARow += 1
      changed = true
    }
    if (changed) {
      deps.onProgress({
        matches: matches.slice(),
        scannedSkipped: unreadSkipped + offSkipped,
        unreadSkipped,
        offSkipped,
        failedPages,
        capped
      })
    }
    if (capped) return 'capped'
    if (failuresInARow >= MAX_CONSECUTIVE_FAILURES) return 'stopped'
    if (page < deps.pageCount) {
      await deps.yieldNow()
      if (signal.aborted) return 'cancelled'
    }
  }
  return 'done'
}
