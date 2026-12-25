import { describe, expect, it } from 'vitest'
import { runSearch, type PageSkip, type PageText, type RunnerDeps, type SearchMatch } from './search-runner'

type Progress = Parameters<RunnerDeps['onProgress']>[0]
/** A page's text as `getText` hands it out (F-049): lowercased, and each character as the page has it. */
const pageText = (original: string): PageText => ({ text: original.toLowerCase(), display: original.split('') })
/** A match with the parts of its snippet (F-049), for short pages where nothing is cut. */
const found = (page: number, start: number, end: number, before: string, match: string, after: string): SearchMatch => ({
  page,
  start,
  end,
  snippet: { before, match, after }
})

/**
 * Fake deps: `texts` gives a page's text (or an Error to reject with); every call is recorded.
 * `onProgress` is assumed to carry ALL matches found so far (not only the new ones).
 */
function setup(pageCount: number, texts: (page: number) => string | Error, controller = new AbortController()) {
  const calls: number[] = []
  const progress: Progress[] = []
  let waiting = 0
  let maxWaiting = 0
  const deps: RunnerDeps = {
    pageCount,
    signal: controller.signal,
    getText(page) {
      calls.push(page)
      waiting += 1
      maxWaiting = Math.max(maxWaiting, waiting)
      return new Promise<PageText>((resolve, reject) => {
        setTimeout(() => {
          waiting -= 1
          const value = texts(page)
          if (value instanceof Error) reject(value)
          else resolve(pageText(value))
        }, 0)
      })
    },
    yieldNow: () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
    onProgress: (update) => progress.push(update)
  }
  return { deps, calls, progress, controller, maxWaiting: () => maxWaiting }
}
const last = (progress: Progress[]): Progress => progress[progress.length - 1]

describe('search runner (F-014)', () => {
  it('F014_AC3_runnerCapFailureCancelAndScanned_cap', async () => {
    // 600 matches a page: the cap of 1,000 is reached inside page 2; page 3 onwards is never asked.
    const { deps, calls, progress } = setup(5, () => 'a '.repeat(600))
    expect(await runSearch('a', deps)).toBe('capped')
    expect(calls).toEqual([1, 2])
    expect(last(progress).capped).toBe(true)
    expect(last(progress).matches).toHaveLength(1000)
    expect(last(progress).matches[0]).toMatchObject({ page: 1, start: 0, end: 1, snippet: { before: '', match: 'a' } })
    expect(last(progress).matches[999].page).toBe(2)
  })

  it('F014_AC3_runnerCapFailureCancelAndScanned_failedPageSkipped', async () => {
    const { deps, calls, progress } = setup(4, (page) => (page === 2 ? new Error('boom') : 'ab ab'))
    expect(await runSearch('ab', deps)).toBe('done')
    expect(calls).toEqual([1, 2, 3, 4])
    const final = last(progress)
    expect(final.failedPages).toBe(1)
    expect(final.scannedSkipped).toBe(0)
    expect(final.capped).toBe(false)
    const expected: SearchMatch[] = []
    for (const page of [1, 3, 4]) {
      expected.push(found(page, 0, 2, '', 'ab', ' ab'), found(page, 3, 5, 'ab ', 'ab', ''))
    }
    expect(final.matches).toEqual(expected)
  })

  it('F014_AC3_runnerCapFailureCancelAndScanned_tenFailuresInARowStop', async () => {
    const { deps, calls, progress } = setup(20, () => new Error('boom'))
    expect(await runSearch('a', deps)).toBe('stopped')
    expect(calls).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(last(progress).failedPages).toBe(10)

    // Failures that are not in a row never stop the search: a good page resets the count.
    const mixed = setup(20, (page) => (page === 10 || page === 20 ? 'a' : new Error('boom')))
    expect(await runSearch('a', mixed.deps)).toBe('done')
    expect(mixed.calls).toHaveLength(20)
    expect(last(mixed.progress).failedPages).toBe(18)
  })

  it('F014_AC3_runnerCapFailureCancelAndScanned_scannedPagesCounted', async () => {
    const { deps, progress } = setup(5, (page) => (page === 2 || page === 4 ? '' : 'a'))
    expect(await runSearch('a', deps)).toBe('done')
    const final = last(progress)
    expect(final.scannedSkipped).toBe(2)
    expect(final.failedPages).toBe(0)
    expect(final.matches.map((m) => m.page)).toEqual([1, 3, 5])
  })

  it('F014_AC3_runnerCapFailureCancelAndScanned_oneRequestAtATime', async () => {
    const { deps, calls, maxWaiting } = setup(8, () => 'x')
    expect(await runSearch('x', deps)).toBe('done')
    expect(calls).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(maxWaiting()).toBe(1)
  })

  it('F014_AC3_runnerCapFailureCancelAndScanned_abortStopsEverything', async () => {
    // Abort while page 2's text is being read: nothing more is asked or reported.
    const controller = new AbortController()
    const { deps, calls, progress } = setup(
      10,
      (page) => {
        if (page === 2) controller.abort()
        return 'a'
      },
      controller
    )
    expect(await runSearch('a', deps)).toBe('cancelled')
    const callsAtAbort = calls.length
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(calls).toHaveLength(callsAtAbort)
    expect(calls).not.toContain(3)
    // Page 1 was reported before the abort; the aborted page 2 reports nothing.
    expect(progress).toHaveLength(1)
    expect(progress[0].matches).toEqual([found(1, 0, 1, '', 'a', '')])

    // Aborted before the start: no request at all.
    const early = new AbortController()
    early.abort()
    const none = setup(5, () => 'a', early)
    expect(await runSearch('a', none.deps)).toBe('cancelled')
    expect(none.calls).toEqual([])
    expect(none.progress).toEqual([])
  })

  // F-020: a page can be skipped as "not read yet" or because OCR is "off"; `''` still means unread.
  it('F020_AC3_runnerCountsUnreadAndOff', async () => {
    const pages: Array<PageText | PageSkip> = [
      pageText('One Cat'), // 1: text
      { skipped: 'unread' }, // 2
      { skipped: 'off' }, // 3
      pageText(''), // 4: F-014's way to say a scanned page (counts as unread)
      pageText('Cat and cat'), // 5: text
      { skipped: 'unread' } // 6
    ]
    const calls: number[] = []
    const progress: Progress[] = []
    const deps: RunnerDeps = {
      pageCount: pages.length,
      signal: new AbortController().signal,
      getText: (page) => {
        calls.push(page)
        return Promise.resolve(pages[page - 1])
      },
      yieldNow: () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
      onProgress: (update) => progress.push(update)
    }
    expect(await runSearch('cat', deps)).toBe('done')
    expect(calls, 'every page is asked once, in order').toEqual([1, 2, 3, 4, 5, 6])
    const final = last(progress)
    expect(final.unreadSkipped, 'pages 2, 4 and 6').toBe(3)
    expect(final.offSkipped, 'page 3').toBe(1)
    expect(final.scannedSkipped, 'scannedSkipped stays as the total').toBe(4)
    expect(final.failedPages).toBe(0)
    // matches only on the text pages
    expect(final.matches).toEqual<SearchMatch[]>([
      // F-049: the snippet is cut from the page's own letters.
      found(1, 4, 7, 'One ', 'Cat', ''),
      found(5, 0, 3, '', 'Cat', ' and cat'),
      found(5, 8, 11, 'Cat and ', 'cat', '')
    ])
  })
})
