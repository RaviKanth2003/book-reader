// F-037 helpers: the Back button, the jump history from the test hook, and Alt+arrow key events.
// e2e code has no DOM types: page-side code is a string or goes through globalThis casts.
import { expect, type Locator, type Page } from '@playwright/test'
import { expectCurrentPage } from './book-state'
import { goToPage } from './contents-panel'
import { launchApp, type LaunchedApp } from './launch'
import { blur } from './navigation'

/** The Back button, whatever it names. */
export const backButton = (window: Page): Locator => window.getByRole('button', { name: /^Back to page/ })

/** The Back button with exactly this visible text (its accessible name too). */
export const backButtonNamed = (window: Page, text: string): Locator =>
  window.getByRole('button', { name: text, exact: true })

/** window.__bookReaderTest.getJumpHistory(), or null while the hook has no such function. */
export function jumpHistory(window: Page): Promise<number[] | null> {
  return window.evaluate(() => {
    const hook = (globalThis as unknown as { __bookReaderTest: { getJumpHistory?: () => number[] } }).__bookReaderTest
    return typeof hook.getJumpHistory === 'function' ? hook.getJumpHistory() : null
  })
}

/** Waits until the jump history is exactly `expected`. */
export async function expectHistory(window: Page, expected: number[]): Promise<void> {
  await expect.poll(() => jumpHistory(window), { timeout: 10_000, message: 'the jump history' }).toEqual(expected)
}

/** Waits until the Back button reads exactly `text` (and is the only one). */
export async function expectBackButton(window: Page, text: string): Promise<void> {
  await expect(backButtonNamed(window, text), `the button reads "${text}"`).toHaveCount(1, { timeout: 10_000 })
  await expect(backButton(window)).toHaveCount(1)
  await expect(backButton(window)).toBeVisible()
}

/** Waits until no Back button is shown. */
export async function expectNoBackButton(window: Page): Promise<void> {
  await expect(backButton(window)).toHaveCount(0, { timeout: 10_000 })
}

export interface KeyInit {
  key: string
  altKey?: boolean
  shiftKey?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
  repeat?: boolean
}

/**
 * Sends one cancelable `keydown` to the focused element (or the body) and returns whether the app
 * called preventDefault on it (the browser's own history keys must never act). A key the app
 * drops (the link question) counts as prevented too.
 */
export function sendKey(window: Page, init: KeyInit): Promise<{ prevented: boolean }> {
  return window.evaluate((spec) => {
    const doc = (globalThis as unknown as { document: { activeElement: unknown; body: unknown } }).document
    const target = (doc.activeElement ?? doc.body) as { dispatchEvent(e: unknown): boolean }
    const Ctor = (globalThis as unknown as { KeyboardEvent: new (type: string, init: object) => unknown }).KeyboardEvent
    const event = new Ctor('keydown', {
      key: spec.key,
      code: spec.key,
      altKey: !!spec.altKey,
      shiftKey: !!spec.shiftKey,
      ctrlKey: !!spec.ctrlKey,
      metaKey: !!spec.metaKey,
      repeat: !!spec.repeat,
      bubbles: true,
      cancelable: true
    })
    return { prevented: !target.dispatchEvent(event) }
  }, init)
}

export const altLeft = (window: Page, over: Partial<KeyInit> = {}): Promise<{ prevented: boolean }> =>
  sendKey(window, { key: 'ArrowLeft', altKey: true, ...over })
export const altRight = (window: Page, over: Partial<KeyInit> = {}): Promise<{ prevented: boolean }> =>
  sendKey(window, { key: 'ArrowRight', altKey: true, ...over })

/** Takes focus out of any control, Ctrl+G, types `text`, Enter. */
export async function goTo(window: Page, text: string): Promise<void> {
  await blur(window)
  await goToPage(window, text)
}

/** `goTo(text)` and waits until the book is on `page`. */
export async function goToAndWait(window: Page, text: string, page: number): Promise<void> {
  await goTo(window, text)
  await expectCurrentPage(window, page)
}

const launched: LaunchedApp[] = []

/** A launched app that `closeLaunched` closes (call it from afterEach). */
export async function launchTracked(options: Parameters<typeof launchApp>[0] = {}): Promise<LaunchedApp> {
  const app = await launchApp(options)
  launched.push(app)
  return app
}

export async function closeLaunched(): Promise<void> {
  for (const app of launched.splice(0).reverse()) await app.close()
}
