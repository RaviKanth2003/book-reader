import type { Page } from '@playwright/test'
import type { BookReaderTestHook } from '../../src/shared/e2e'

// "Shimmer after 300 ms of loading" (F-010 AC-4, F-013 AC-3), measured with the page's own clock:
// the app records when it started waiting (`__bookReaderTest.loadingSince()`), and a recorder in
// the page records the first frame that holds a shimmer row. Both are performance.now() of the
// same page, so a busy test process (or machine) can't shift one against the other.

interface Recorder {
  installedAt: number
  shownAt: number | null
  firstCount: number
}

/**
 * Starts recording when the first element with `data-testid=testId` appears. A MutationObserver
 * fires right after the DOM change (not on a frame, which the quiet window draws rarely); a 4 ms
 * interval backs it up.
 */
export async function recordFirstAppearance(window: Page, testId: string): Promise<void> {
  // A string script: the e2e code has no DOM types.
  await window.evaluate(`(() => {
    const record = { installedAt: performance.now(), shownAt: null, firstCount: 0 }
    globalThis.__firstAppearance = record
    const selector = ${JSON.stringify(`[data-testid="${testId}"]`)}
    let timer = 0
    const observer = new MutationObserver(() => check())
    const check = () => {
      if (record.shownAt !== null) return
      const n = document.querySelectorAll(selector).length
      if (n > 0) {
        record.shownAt = performance.now()
        record.firstCount = n
        clearInterval(timer)
        observer.disconnect()
      }
    }
    timer = setInterval(check, 4)
    observer.observe(document.body, { childList: true, subtree: true })
    check()
  })()`)
}

/** What `recordFirstAppearance` saw (all times are the page's performance.now()). */
export function firstAppearance(window: Page): Promise<Recorder> {
  return window.evaluate(() => (globalThis as unknown as { __firstAppearance: Recorder }).__firstAppearance)
}

/** The app's loading clocks (`__bookReaderTest.loadingSince()`). */
export function loadingSince(window: Page): Promise<ReturnType<BookReaderTestHook['loadingSince']>> {
  return window.evaluate(() =>
    (globalThis as unknown as { __bookReaderTest: BookReaderTestHook }).__bookReaderTest.loadingSince()
  )
}
