import { expect, type Locator, type Page } from '@playwright/test'
import { directionButton } from './book-spread'
import { htmlLook } from './look'

// e2e code has no DOM types: the page-side code is a string.

export type ArrowName = 'Previous spread' | 'Next spread'

/** The "Previous spread" or "Next spread" button. */
export const arrow = (window: Page, name: ArrowName): Locator =>
  window.getByRole('button', { name, exact: true })

/** The page indicator pill (also the button that opens go-to-page). */
export const indicator = (window: Page): Locator => window.getByTestId('page-indicator')

/** Waits until the indicator's text is exactly `text`. */
export async function expectIndicator(window: Page, text: string) {
  await expect
    .poll(async () => (await indicator(window).textContent()) ?? '', { timeout: 15_000 })
    .toBe(text)
}

/** F-038: waits until the indicator's page part (`formatIndicator`'s text, after any chapter part) is exactly `text`. */
export async function expectPageText(window: Page, text: string) {
  await expect
    .poll(
      async () => {
        const part = window.getByTestId('indicator-page')
        return (await part.count()) === 1 ? ((await part.textContent()) ?? '') : null
      },
      { timeout: 15_000, message: 'the page part of the indicator' }
    )
    .toBe(text)
}

/** The go-to-page input. */
export const goToInput = (window: Page): Locator =>
  window.getByRole('textbox', { name: 'Go to page' })

/** The go-to-page error message. */
export const goToMessage = (window: Page): Locator => window.getByTestId('go-to-message')

/** Removes focus from whatever has it, so keys go to the global handler. */
export async function blur(window: Page) {
  await window.evaluate(`(() => { const el = document.activeElement; if (el && el.blur) el.blur() })()`)
}

/** The `aria-label` of the focused element (null when none, or without a label). */
export function focusedLabel(window: Page): Promise<string | null> {
  return window.evaluate(
    `(() => { const el = document.activeElement; return el ? el.getAttribute('aria-label') : null })()`
  ) as Promise<string | null>
}

export interface WheelEventSpec {
  deltaY: number
  deltaX?: number
  /** 0 pixels (default), 1 lines, 2 pages. */
  deltaMode?: number
  ctrlKey?: boolean
  shiftKey?: boolean
  /** Milliseconds after the first event. */
  atMs: number
}

export interface KeyEventSpec {
  key: string
  repeat: boolean
  shiftKey?: boolean
  ctrlKey?: boolean
  code?: string
  atMs: number
}

/** One event of a mixed dispatch: a wheel or a key. */
export type MixedEventSpec =
  | ({ kind: 'wheel' } & WheelEventSpec)
  | ({ kind: 'key' } & KeyEventSpec)

const DEFAULT_TARGET = '[data-testid="book-view"]'

/**
 * Dispatches synthetic, bubbling, cancelable events on `target` inside the page. Each fires at
 * its `atMs` after the first, timed with performance.now() in the page. Resolves with the real
 * offsets (ms after the first event), so a stalled machine fails with numbers.
 */
function dispatchTimed(
  window: Page,
  events: Array<{ kind: 'wheel' | 'keydown' } & (WheelEventSpec | KeyEventSpec)>,
  target: string
): Promise<number[]> {
  return window.evaluate(`(async () => {
    const events = ${JSON.stringify(events)}
    const el = document.querySelector(${JSON.stringify(target)})
    if (!el) throw new Error('no element for ' + ${JSON.stringify(target)})
    const offsets = []
    const start = performance.now()
    for (const spec of events) {
      let wait = spec.atMs - (performance.now() - start)
      while (wait > 0) {
        await new Promise((resolve) => setTimeout(resolve, Math.min(wait, 5)))
        wait = spec.atMs - (performance.now() - start)
      }
      const init = { bubbles: true, cancelable: true }
      if (spec.kind === 'wheel') {
        el.dispatchEvent(new WheelEvent('wheel', {
          ...init, deltaY: spec.deltaY, deltaX: spec.deltaX || 0, deltaMode: spec.deltaMode || 0,
          ctrlKey: !!spec.ctrlKey, shiftKey: !!spec.shiftKey
        }))
      } else {
        el.dispatchEvent(new KeyboardEvent('keydown', {
          ...init, key: spec.key, code: spec.code || '', repeat: spec.repeat,
          shiftKey: !!spec.shiftKey, ctrlKey: !!spec.ctrlKey
        }))
      }
      offsets.push(performance.now() - start)
    }
    return offsets
  })()`) as Promise<number[]>
}

export const dispatchWheel = (
  window: Page,
  events: WheelEventSpec[],
  target: string = DEFAULT_TARGET
) =>
  dispatchTimed(
    window,
    events.map((e) => ({ kind: 'wheel' as const, ...e })),
    target
  )

export const dispatchKeys = (
  window: Page,
  events: KeyEventSpec[],
  target: string = DEFAULT_TARGET
) =>
  dispatchTimed(
    window,
    events.map((e) => ({ kind: 'keydown' as const, ...e })),
    target
  )

/**
 * Wheel and key events in one in-page run, so the gap between them is measured, not guessed.
 * Resolves with each event's real offset (ms after the first), in the order given.
 */
export const dispatchMixed = (
  window: Page,
  events: MixedEventSpec[],
  target: string = DEFAULT_TARGET
) =>
  dispatchTimed(
    window,
    events.map((e) => ({ ...e, kind: e.kind === 'key' ? ('keydown' as const) : ('wheel' as const) })),
    target
  )

/**
 * Picks a reading direction, then blurs, so Space and Enter don't press that button. In Margin
 * there is no toolbar (F-061): the choice is in the rail's View menu, which is closed again.
 */
export async function setDirection(window: Page, direction: 'ltr' | 'rtl') {
  const name = direction === 'ltr' ? 'Left to right' : 'Right to left'
  if ((await htmlLook(window)) === 'margin') {
    const view = window.locator('nav[aria-label="Tools"] button[aria-label="View"]')
    const menu = window.getByTestId('view-menu')
    const choice = menu.getByRole('button', { name, exact: true })
    await view.click()
    await choice.click()
    await expect(choice).toHaveAttribute('aria-pressed', 'true')
    await view.click()
    await expect(menu).toHaveCount(0)
  } else {
    await directionButton(window, name).click()
    await expect(directionButton(window, name)).toHaveAttribute('aria-pressed', 'true')
  }
  await blur(window)
}

/** The key that moves forward in a direction. */
export const forwardKey = (direction: 'ltr' | 'rtl') =>
  direction === 'ltr' ? 'ArrowRight' : 'ArrowLeft'

/** The key that moves back in a direction. */
export const backKey = (direction: 'ltr' | 'rtl') =>
  direction === 'ltr' ? 'ArrowLeft' : 'ArrowRight'

/** Presses Tab until the element with this aria-label has focus (at most 30 presses). */
export async function focusByTab(window: Page, label: string) {
  for (let i = 0; i < 30; i++) {
    await window.keyboard.press('Tab')
    if ((await focusedLabel(window)) === label) return
  }
  throw new Error(`Tab never reached "${label}"`)
}
