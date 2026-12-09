import { expect, type ElectronApplication, type Page } from '@playwright/test'
import type {
  BookReaderTestHook,
  MainTestHook,
  OpenBookSnapshot,
  OpenOutcome
} from '../../src/shared/e2e'
import type { StorageNotice } from '../../src/shared/ipc'

// e2e code has no DOM types: the page-side code reads the hook through globalThis.
type HookHost = { __bookReaderTest: BookReaderTestHook }

/** window.__bookReaderTest.getOpenBook(). */
export function getOpenBook(window: Page): Promise<OpenBookSnapshot | null> {
  return window.evaluate(() => (globalThis as unknown as HookHost).__bookReaderTest.getOpenBook())
}

/** window.__bookReaderTest.openPath(path): resolves with the open flow's outcome. */
export function openPath(window: Page, path: string): Promise<OpenOutcome> {
  return window.evaluate(
    (target) => (globalThis as unknown as HookHost).__bookReaderTest.openPath(target),
    path
  )
}

/** Like `openPath`, and how long it took in the page, in ms (from the call until it resolves). */
export function openPathTimed(
  window: Page,
  path: string
): Promise<{ outcome: OpenOutcome; ms: number }> {
  return window.evaluate(async (target) => {
    const hook = (globalThis as unknown as HookHost).__bookReaderTest
    const start = performance.now()
    const outcome = await hook.openPath(target)
    return { outcome, ms: performance.now() - start }
  }, path)
}

/** window.__bookReaderTest.setCurrentPage(n); rejects when the store refuses the page. */
export function setCurrentPage(window: Page, page: number): Promise<void> {
  return window.evaluate(
    (n) => (globalThis as unknown as HookHost).__bookReaderTest.setCurrentPage(n),
    page
  )
}

/** Every later book read in main waits `ms` first (captured when the read starts). */
export function setReadDelay(app: ElectronApplication, ms: number): Promise<void> {
  return app.evaluate((_electron, delay) => {
    const hook = (globalThis as unknown as { __bookReaderMainTest: MainTestHook }).__bookReaderMainTest
    hook.setReadDelay(delay)
  }, ms)
}

/** A storage notice sent by main through the real outbox. */
export function pushStorageNotice(app: ElectronApplication, notice: StorageNotice): Promise<void> {
  return app.evaluate((_electron, payload) => {
    const hook = (globalThis as unknown as { __bookReaderMainTest: MainTestHook }).__bookReaderMainTest
    hook.pushStorageNotice(payload)
  }, notice)
}

/** The native window title (not document.title). */
export function nativeTitle(app: ElectronApplication): Promise<string> {
  return app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    if (!win) throw new Error('no window')
    return win.getTitle()
  })
}

/** Waits until the open book equals `expected`. */
export async function expectOpenBook(window: Page, expected: OpenBookSnapshot): Promise<void> {
  await expect.poll(() => getOpenBook(window), { timeout: 10_000 }).toEqual(expected)
}

/** Waits until the native title is `title`. */
export async function expectNativeTitle(app: ElectronApplication, title: string): Promise<void> {
  await expect.poll(() => nativeTitle(app), { timeout: 10_000 }).toBe(title)
}

/** Starts recording every `data-testid="loading-indicator"` text that appears in the page. */
export async function watchLoadingIndicator(window: Page): Promise<void> {
  await window.evaluate(`(() => {
    window.__loadingSeen = []
    const record = () => {
      const el = document.querySelector('[data-testid="loading-indicator"]')
      if (el) window.__loadingSeen.push(el.textContent || '')
    }
    new MutationObserver(record).observe(document.body, { subtree: true, childList: true, characterData: true })
    record()
  })()`)
}

/** The texts recorded by `watchLoadingIndicator`. */
export function loadingSeen(window: Page): Promise<string[]> {
  return window.evaluate(`window.__loadingSeen || []`) as Promise<string[]>
}

/** Starts recording every page-canvas `data-state` and every page-error node (Book view tests). */
export async function watchPageStates(window: Page): Promise<void> {
  await window.evaluate(`(() => {
    window.__pageLog = { states: [], errors: 0 }
    const record = () => {
      document.querySelectorAll('[data-testid="page-canvas"]').forEach((el) => {
        window.__pageLog.states.push(el.getAttribute('data-state'))
      })
      if (document.querySelector('[data-testid="page-error"]')) window.__pageLog.errors++
    }
    new MutationObserver(record).observe(document.body, {
      subtree: true, childList: true, attributes: true, attributeFilter: ['data-state']
    })
    record()
  })()`)
}

/** What `watchPageStates` recorded. */
export function pageStates(window: Page): Promise<{ states: string[]; errors: number }> {
  return window.evaluate(`window.__pageLog || { states: [], errors: 0 }`) as Promise<{
    states: string[]
    errors: number
  }>
}

/** The message (the <p>) of every toast, newest first (the DOM order). */
export function toastTexts(window: Page): Promise<string[]> {
  return window.evaluate(
    `Array.from(document.querySelectorAll('[data-testid="toast"] p')).map((p) => p.textContent || '')`
  ) as Promise<string[]>
}
