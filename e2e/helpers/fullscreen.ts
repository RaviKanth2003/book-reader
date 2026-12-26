// F-041 helpers: the fullscreen flag, the controls, and what a reader sees of them.
// e2e code has no DOM types: page-side code is a string, or goes through globalThis casts.
//
// The contract used here (from the plan): __bookReaderTest.fullscreen() and .controls(),
// <html data-fullscreen>, [data-overlay="toolbar|indicator|arrowStart|arrowEnd"].
import { expect, type Locator, type Page } from '@playwright/test'
import { blur } from './navigation'
import { openViewMenu, viewMenu } from './view-menu'

/** The View menu's last button; "F11" stands behind the words. */
export const ENTER_LABEL = 'Fullscreen'
export const LEAVE_LABEL = 'Leave fullscreen'
export const fullscreenButton = (window: Page, label: typeof ENTER_LABEL | typeof LEAVE_LABEL): Locator =>
  viewMenu(window).locator('button[data-menu-action]').filter({ hasText: new RegExp(`^${label}`) })

/** Opens the View menu and clicks the button, which closes the menu. The rail must be on screen. */
export async function clickFullscreen(window: Page, label: typeof ENTER_LABEL | typeof LEAVE_LABEL): Promise<void> {
  await openViewMenu(window)
  await expect(fullscreenButton(window, label), `the View menu has "${label}"`).toHaveCount(1)
  await fullscreenButton(window, label).click()
  await expect(viewMenu(window)).toHaveCount(0)
}

/** In fullscreen: the pointer at the left edge brings the rail back, ready to be clicked. */
export async function railBack(window: Page): Promise<void> {
  await window.mouse.move(4, 400)
  await expectControls(window, { toolbar: true, indicator: true, arrowStart: true, arrowEnd: true })
}

export const TOAST = 'Press Esc or F11 to leave fullscreen'

export interface Controls {
  toolbar: boolean
  indicator: boolean
  arrowStart: boolean
  arrowEnd: boolean
}

export const NOTHING: Controls = { toolbar: false, indicator: false, arrowStart: false, arrowEnd: false }

/** `__bookReaderTest.fullscreen()`, or null while the hook has no such function. */
export function fullscreen(window: Page): Promise<boolean | null> {
  return window.evaluate(
    `typeof globalThis.__bookReaderTest.fullscreen === 'function' ? globalThis.__bookReaderTest.fullscreen() : null`
  ) as Promise<boolean | null>
}

export function controls(window: Page): Promise<Controls | null> {
  return window.evaluate(
    `typeof globalThis.__bookReaderTest.controls === 'function' ? globalThis.__bookReaderTest.controls() : null`
  ) as Promise<Controls | null>
}

export async function expectFullscreen(window: Page, on: boolean): Promise<void> {
  await expect.poll(() => fullscreen(window), { message: `fullscreen() is ${on}` }).toBe(on)
}

export async function expectControls(window: Page, expected: Controls, timeout = 6_000): Promise<void> {
  await expect.poll(() => controls(window), { timeout, message: 'controls()' }).toEqual(expected)
}

export const htmlFullscreen = (window: Page): Promise<boolean> =>
  window.evaluate(`document.documentElement.hasAttribute('data-fullscreen')`) as Promise<boolean>

export const innerSize = (window: Page): Promise<{ width: number; height: number }> =>
  window.evaluate(`({ width: innerWidth, height: innerHeight })`) as Promise<{ width: number; height: number }>

export async function pointerToMiddle(window: Page): Promise<void> {
  const { width, height } = await innerSize(window)
  await window.mouse.move(width / 2, height / 2)
}

/** Pointer in the middle, focus on the page, F11; waits for the flag. */
export async function enterFullscreen(window: Page): Promise<void> {
  await pointerToMiddle(window)
  await blur(window)
  await window.keyboard.press('F11')
  await expectFullscreen(window, true)
}

/** What a reader sees: the opacity through every ancestor, and whether it takes the pointer. */
export function seen(target: Locator): Promise<{ opacity: number; pointer: string }> {
  return target.evaluate((element) => {
    type Node = { parentElement: Node | null }
    const host = globalThis as unknown as {
      getComputedStyle(node: unknown): { opacity: string; pointerEvents: string }
    }
    let opacity = 1
    for (let node: Node | null = element as unknown as Node; node !== null; node = node.parentElement) {
      opacity *= Number(host.getComputedStyle(node).opacity)
    }
    return { opacity, pointer: host.getComputedStyle(element).pointerEvents }
  })
}

/** Still in the page, `opacity: 0`, `pointer-events: none`. */
export async function expectHidden(target: Locator, what: string): Promise<void> {
  await expect(target, `${what} stays in the page`).toHaveCount(1)
  await expect.poll(() => seen(target), { message: `${what} is hidden` }).toEqual({ opacity: 0, pointer: 'none' })
}

export async function expectSeen(target: Locator, what: string): Promise<void> {
  await expect
    .poll(async () => (await seen(target)).opacity, { message: `${what} is visible` })
    .toBeGreaterThan(0.5)
  expect((await seen(target)).pointer, `${what} takes the pointer`).not.toBe('none')
}

/**
 * Starts a clock in the page at the next `from` event; it stops at the first frame where
 * `selector`'s own opacity is over one half ('shown'), or has been full and drops ('fading').
 * Call before the event; then await `elapsed`.
 */
export async function armClock(
  window: Page,
  from: 'pointermove' | 'keydown',
  selector: string,
  until: 'shown' | 'fading'
): Promise<void> {
  await window.evaluate(`(() => {
    const clock = { start: null, ms: null, full: false }
    globalThis.__f041Clock = clock
    addEventListener(${JSON.stringify(from)}, () => { clock.start = performance.now() }, { capture: true, once: true })
    const tick = () => {
      if (globalThis.__f041Clock !== clock) return
      const el = document.querySelector(${JSON.stringify(selector)})
      let opacity = el ? 1 : 0
      for (let n = el; n; n = n.parentElement) opacity *= Number(getComputedStyle(n).opacity)
      if (opacity > 0.99) clock.full = true
      const done = ${until === 'shown' ? 'opacity > 0.5' : 'clock.full && opacity < 0.99'}
      if (clock.start !== null && done) clock.ms = performance.now() - clock.start
      else requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })()`)
}

export async function elapsed(window: Page): Promise<number> {
  await window.waitForFunction(() => {
    const host = globalThis as unknown as { __f041Clock: { ms: number | null } }
    return host.__f041Clock.ms !== null
  }, undefined, { timeout: 8_000 })
  return window.evaluate(`globalThis.__f041Clock.ms`) as Promise<number>
}

/** Whether focus sits on a rail, bar or arrow control. */
export const focusOnAControl = (window: Page): Promise<boolean> =>
  window.evaluate(
    `!!document.activeElement.closest('[data-overlay], [data-testid="page-indicator"]') ||
      /spread$/.test(document.activeElement.getAttribute('aria-label') || '')`
  ) as Promise<boolean>

/** Whether the element at the centre of `target`'s box is `target` or inside it (a click would reach it). */
export function takesClicks(target: Locator): Promise<boolean> {
  return target.evaluate((element) => {
    const el = element as unknown as {
      getBoundingClientRect(): { x: number; y: number; width: number; height: number }
      contains(other: unknown): boolean
    }
    const box = el.getBoundingClientRect()
    const host = globalThis as unknown as { document: { elementFromPoint(x: number, y: number): unknown } }
    return el.contains(host.document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
  })
}
