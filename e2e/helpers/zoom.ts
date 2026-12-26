import { expect, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import type { BookReaderTestHook } from '../../src/shared/e2e'
import { blur } from './navigation'
import { inViewMenu, rail, viewGroup } from './view-menu'
import type { Box, ShownPage } from './book-spread'

// e2e code has no DOM types: page-side code is a string, or reads the hook through globalThis.
type HookHost = { __bookReaderTest: BookReaderTestHook }

/** The spec's steps (F-006 AC-2). The unit test pins the app's own list; this one is independent. */
export const STEPS = [25, 33, 50, 67, 75, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400]

/** The smallest step above `percent`, or null. */
export const stepAbove = (percent: number): number | null => STEPS.find((s) => s > percent) ?? null
/** The largest step below `percent`, or null. */
export const stepBelow = (percent: number): number | null =>
  [...STEPS].reverse().find((s) => s < percent) ?? null

export type ZoomSnapshot = ReturnType<BookReaderTestHook['getZoom']>

/** window.__bookReaderTest.getZoom(). */
export function getZoom(window: Page): Promise<ZoomSnapshot> {
  return window.evaluate(() => (globalThis as unknown as HookHost).__bookReaderTest.getZoom())
}

/** window.__bookReaderTest.setModalOpen(open): the spec's modalOpen stub. */
export function setModalOpen(window: Page, open: boolean): Promise<void> {
  return window.evaluate(
    (value) => (globalThis as unknown as HookHost).__bookReaderTest.setModalOpen(value),
    open
  )
}

/** The View menu's "Zoom" group. Only in the page while the menu is open: see `inViewMenu`. */
export const zoomGroup = (window: Page): Locator => viewGroup(window, 'Zoom')

export type ZoomButtonName = 'Zoom out' | 'Zoom in' | 'Fit spread' | 'Fit width'

/** One of the menu's four zoom buttons (the fits are in the group "Fit"). Only while the menu is open. */
export const zoomButton = (window: Page, name: ZoomButtonName): Locator =>
  viewGroup(window, name.startsWith('Fit') ? 'Fit' : 'Zoom').getByRole('button', { name, exact: true })

/** Clicks one of the four in the View menu, `times` times, and closes the menu again. */
export function clickZoom(window: Page, name: ZoomButtonName, times = 1): Promise<void> {
  return inViewMenu(window, async () => {
    for (let i = 0; i < times; i++) await zoomButton(window, name).click()
  })
}

/** Checks which of the two fits is pressed: one of them, or none at a step (`null`). */
export function expectFitPressed(window: Page, pressed: 'Fit spread' | 'Fit width' | null): Promise<void> {
  return inViewMenu(window, async () => {
    for (const name of ['Fit spread', 'Fit width'] as const) {
      await expect(zoomButton(window, name), name).toHaveAttribute('aria-pressed', String(name === pressed))
    }
  })
}

/** Checks whether one of the four is enabled. */
export function expectZoomEnabled(window: Page, name: ZoomButtonName, enabled: boolean): Promise<void> {
  return inViewMenu(window, () => expect(zoomButton(window, name), name).toBeEnabled({ enabled }))
}

const percentText = async (window: Page): Promise<string> =>
  ((await zoomGroup(window).locator('[data-numbers]').textContent()) ?? '').trim()

/** The effective percent the menu shows ("90%"). */
export const zoomText = (window: Page): Promise<string> => inViewMenu(window, () => percentText(window))

/** Waits until the menu's percent text is exactly `text`. */
export function expectZoomText(window: Page, text: string): Promise<void> {
  return inViewMenu(window, () => expect.poll(() => percentText(window), { timeout: 15_000 }).toBe(text))
}

export interface ScrollState {
  scrollLeft: number
  scrollTop: number
  clientWidth: number
  clientHeight: number
  scrollWidth: number
  scrollHeight: number
}

/** The scroll position and sizes of the reading area (`book-view`). */
export function scrollState(window: Page): Promise<ScrollState> {
  return window.evaluate(`(() => {
    const v = document.querySelector('[data-testid="book-view"]')
    if (!v) throw new Error('no book view')
    return {
      scrollLeft: v.scrollLeft, scrollTop: v.scrollTop,
      clientWidth: v.clientWidth, clientHeight: v.clientHeight,
      scrollWidth: v.scrollWidth, scrollHeight: v.scrollHeight
    }
  })()`) as Promise<ScrollState>
}

/** Scrolls the reading area to the very end (bottom, then waits one frame). */
export async function scrollToBottom(window: Page) {
  await window.evaluate(`(async () => {
    const v = document.querySelector('[data-testid="book-view"]')
    v.scrollTop = v.scrollHeight
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  })()`)
}

/** The reading area's top-left corner in window coordinates, plus its scroll offset. */
export function viewOrigin(window: Page): Promise<{ left: number; top: number; scrollTop: number }> {
  return window.evaluate(`(() => {
    const v = document.querySelector('[data-testid="book-view"]')
    const r = v.getBoundingClientRect()
    return { left: r.left + v.clientLeft, top: r.top + v.clientTop, scrollTop: v.scrollTop }
  })()`) as Promise<{ left: number; top: number; scrollTop: number }>
}

/** The box around every shown page (the spread, gutter included). */
export function spreadBox(shown: ShownPage[]): Box {
  const left = Math.min(...shown.map((p) => p.box.x))
  const top = Math.min(...shown.map((p) => p.box.y))
  const right = Math.max(...shown.map((p) => p.box.x + p.box.width))
  const bottom = Math.max(...shown.map((p) => p.box.y + p.box.height))
  return { x: left, y: top, width: right - left, height: bottom - top }
}

/** Waits one animation frame twice, so React and the layout observers have run. */
export function nextFrames(window: Page): Promise<void> {
  return window.evaluate(
    `new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))`
  ) as Promise<void>
}

/**
 * Presses Ctrl+= (or Ctrl+-) until the effective percent is `target`, waiting for each step to
 * show in the hook. Fails if it takes more than 20 presses.
 */
export async function zoomToPercent(window: Page, target: number) {
  // The percent is null until a spread is shown and its page sizes have loaded (right after
  // openPath / setCurrentPage): wait for it instead of failing on the race.
  await expect
    .poll(async () => (await getZoom(window)).percent, { timeout: 20_000, message: 'a spread with a known zoom percent' })
    .not.toBeNull()
  for (let i = 0; i < 20; i++) {
    const before = (await getZoom(window)).percent
    if (before === target) return
    if (before === null) throw new Error('no spread is shown, so there is no zoom to change')
    await blur(window)
    await window.keyboard.press(before < target ? 'Control+=' : 'Control+-')
    await expect
      .poll(async () => (await getZoom(window)).percent, { timeout: 20_000, message: 'a zoom step' })
      .not.toBe(before)
  }
  throw new Error(`could not reach ${target}%`)
}

/** `times` wheel events of `deltaY` with Control held, through the real input path. */
export async function ctrlWheel(window: Page, deltaY: number, times: number) {
  await window.mouse.move(700, 400)
  await window.keyboard.down('Control')
  try {
    for (let i = 0; i < times; i++) await window.mouse.wheel(0, deltaY)
  } finally {
    await window.keyboard.up('Control')
  }
}

/** The main process's `webContents.getZoomFactor()`. */
export function electronZoomFactor(app: ElectronApplication): Promise<number> {
  return app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    if (!win) throw new Error('no window')
    return win.webContents.getZoomFactor()
  })
}

/** `window.visualViewport.scale` in the page. */
export function visualViewportScale(window: Page): Promise<number> {
  return window.evaluate(`window.visualViewport.scale`) as Promise<number>
}

/** The box of the rail, where the toolbar's controls are now. */
export async function toolbarBox(window: Page): Promise<Box> {
  const box = await rail(window).boundingBox()
  if (!box) throw new Error('the rail is not on screen')
  return box
}

/** Every shown page canvas: its pixel `width` and `height`, and its CSS box. */
export interface CanvasSize {
  page: number
  pixelWidth: number
  pixelHeight: number
  cssWidth: number
  cssHeight: number
}

export function shownCanvasSizes(window: Page): Promise<CanvasSize[]> {
  return window.evaluate(`(() => {
    return Array.from(document.querySelectorAll('[data-testid="spread-page"]')).map((el) => {
      const c = el.querySelector('[data-testid="page-canvas"] canvas')
      const r = c.getBoundingClientRect()
      return {
        page: Number(el.getAttribute('data-page')),
        pixelWidth: c.width, pixelHeight: c.height, cssWidth: r.width, cssHeight: r.height
      }
    })
  })()`) as Promise<CanvasSize[]>
}

/**
 * Starts recording, at every DOM mutation, whether each shown page is 'rendered' or has a
 * visible stale canvas (the previous drawing, stretched), and whether any page was 'loading'.
 */
export async function watchNeverBlank(window: Page): Promise<void> {
  await window.evaluate(`(() => {
    const log = { violations: [], sawLoading: false, mutations: 0 }
    window.__neverBlank = log
    const check = () => {
      log.mutations++
      document.querySelectorAll('[data-testid="spread-page"]').forEach((page) => {
        const canvas = page.querySelector('[data-testid="page-canvas"]')
        const state = canvas ? canvas.getAttribute('data-state') : null
        if (state === 'loading') log.sawLoading = true
        if (state === 'rendered') return
        const stale = page.querySelector('[data-testid="stale-canvas"]')
        let visible = false
        if (stale) {
          const r = stale.getBoundingClientRect()
          const cs = getComputedStyle(stale)
          visible = r.width > 0 && r.height > 0 && stale.width > 0 && stale.height > 0 &&
            cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0'
        }
        if (!visible) {
          log.violations.push('page ' + page.getAttribute('data-page') + ' was ' + state +
            ' with no visible stale canvas (mutation ' + log.mutations + ')')
        }
      })
    }
    new MutationObserver(check).observe(document.body, {
      subtree: true, childList: true, attributes: true, characterData: true
    })
  })()`)
}

/** What `watchNeverBlank` recorded. */
export function neverBlankReport(
  window: Page
): Promise<{ violations: string[]; sawLoading: boolean; mutations: number }> {
  return window.evaluate(`window.__neverBlank`) as Promise<{
    violations: string[]
    sawLoading: boolean
    mutations: number
  }>
}
