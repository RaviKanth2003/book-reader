import { expect, type ElectronApplication, type Page } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { LaunchedApp } from './launch'
import { inViewMenu, viewGroup } from './view-menu'

// e2e code has no DOM types: the page-side code is a string (or reads through globalThis).

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface ShownPage {
  page: number
  side: string | null
  /** The `spread-page` wrapper, in window coordinates (CSS pixels). */
  box: Box
  /** The inner `page-canvas`, or null when the slot has none. */
  canvas: Box | null
}

/** Resizes the window's content area (the plan's "1600 x 900 window"). */
export function setContentSize(app: ElectronApplication, width: number, height: number) {
  return app.evaluate(
    ({ BrowserWindow }, size) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height)
    },
    { width, height }
  )
}

/**
 * Waits until the page's `innerWidth x innerHeight` equals the size. When it never does (the
 * screen is too small and Windows clamped the window), fails with a clear message.
 */
export async function expectInnerSize(window: Page, width: number, height: number) {
  try {
    await window.waitForFunction(
      (want) => {
        const w = globalThis as unknown as { innerWidth: number; innerHeight: number }
        return w.innerWidth === want.width && w.innerHeight === want.height
      },
      { width, height },
      { timeout: 5_000 }
    )
  } catch {
    const actual = (await window.evaluate(
      `({ width: window.innerWidth, height: window.innerHeight })`
    )) as { width: number; height: number }
    throw new Error(
      `This PC cannot make the window ${width} x ${height} (got ${actual.width} x ` +
        `${actual.height}): the screen is probably too small. The test must not be weakened.`
    )
  }
}

/** The `book-view` box (the reading area) in window coordinates. */
export async function readingArea(window: Page): Promise<Box> {
  const box = await window.getByTestId('book-view').boundingBox()
  if (!box) throw new Error('the book view is not on screen')
  return box
}

/** The `data-mode` of the book view. */
export function bookViewMode(window: Page): Promise<string | null> {
  return window.getByTestId('book-view').getAttribute('data-mode')
}

/** Every `spread-page` now in the page, ordered by page number. */
export async function shownPages(window: Page): Promise<ShownPage[]> {
  const pages = (await window.evaluate(`(() => {
    const rect = (el) => {
      const r = el.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    }
    return Array.from(document.querySelectorAll('[data-testid="spread-page"]')).map((el) => {
      const canvas = el.querySelector('[data-testid="page-canvas"]')
      return {
        page: Number(el.getAttribute('data-page')),
        side: el.getAttribute('data-side'),
        box: rect(el),
        canvas: canvas ? rect(canvas) : null
      }
    })
  })()`)) as ShownPage[]
  return pages.sort((a, b) => a.page - b.page)
}

/** Waits until exactly these pages (and no others) are shown. */
export async function expectShown(window: Page, pages: number[]) {
  await expect
    .poll(async () => (await shownPages(window)).map((p) => p.page), { timeout: 15_000 })
    .toEqual(pages)
}

/** Waits until `count` page canvases of the shown spread are rendered and there are no others there. */
export async function waitRendered(window: Page, count: number) {
  await expect(
    window.locator('[data-testid="spread-page"] [data-testid="page-canvas"][data-state="rendered"]')
  ).toHaveCount(count, { timeout: 60_000 })
  await expect(
    window.locator('[data-testid="spread-page"] [data-testid="page-canvas"]')
  ).toHaveCount(count)
}

/** The page by number; fails with a clear message when it isn't shown. */
export function pageOf(shown: ShownPage[], n: number): ShownPage {
  const found = shown.find((p) => p.page === n)
  if (!found) throw new Error(`page ${n} is not shown (shown: ${shown.map((p) => p.page).join(', ')})`)
  return found
}

/** The canvas box of a shown page; fails when there is none. */
export function canvasOf(shown: ShownPage[], n: number): Box {
  const canvas = pageOf(shown, n).canvas
  if (!canvas) throw new Error(`page ${n} has no canvas`)
  return canvas
}

export const withinPx = (actual: number, expected: number, slack: number, what: string) =>
  expect(Math.abs(actual - expected), `${what}: ${actual} vs ${expected}`).toBeLessThanOrEqual(slack)

/** The canvases are inside `area` (the reading area box). */
export function expectInside(canvas: Box, area: Box, what: string) {
  const slack = 1
  expect(canvas.x, `${what}: left`).toBeGreaterThanOrEqual(area.x - slack)
  expect(canvas.y, `${what}: top`).toBeGreaterThanOrEqual(area.y - slack)
  expect(canvas.x + canvas.width, `${what}: right`).toBeLessThanOrEqual(area.x + area.width + slack)
  expect(canvas.y + canvas.height, `${what}: bottom`).toBeLessThanOrEqual(
    area.y + area.height + slack
  )
}

/** Left and right margins of the block made by `canvases` inside `area` differ by at most 1. */
export function expectHorizontallyCentered(canvases: Box[], area: Box, what: string) {
  const left = Math.min(...canvases.map((c) => c.x)) - area.x
  const right = area.x + area.width - Math.max(...canvases.map((c) => c.x + c.width))
  withinPx(left, right, 1, `${what}: left and right margins`)
}

/** Top and bottom margins differ by at most 1. */
export function expectVerticallyCentered(canvases: Box[], area: Box, what: string) {
  const top = Math.min(...canvases.map((c) => c.y)) - area.y
  const bottom = area.y + area.height - Math.max(...canvases.map((c) => c.y + c.height))
  withinPx(top, bottom, 1, `${what}: top and bottom margins`)
}

/** No page-error placeholder and no console error. */
export async function expectNoPageErrors(launched: LaunchedApp) {
  await expect(launched.window.getByTestId('page-error')).toHaveCount(0)
  expect(launched.messages.filter((m) => m.type === 'error')).toEqual([])
}

export type DirectionName = 'Left to right' | 'Right to left'

/** The View menu's reading-direction buttons. Only in the page while it is open: see `inViewMenu`. */
export const directionButton = (window: Page, name: DirectionName) =>
  viewGroup(window, 'Reading direction').getByRole('button', { name, exact: true })

/** Checks that `name` is the pressed direction and the other one is not. */
export function expectDirectionPressed(window: Page, name: DirectionName): Promise<void> {
  return inViewMenu(window, async () => {
    for (const other of ['Left to right', 'Right to left'] as const) {
      await expect(directionButton(window, other)).toHaveAttribute('aria-pressed', String(other === name))
    }
  })
}

/** Clicks the direction in the View menu and checks it is now the pressed one. */
export function chooseDirection(window: Page, name: DirectionName): Promise<void> {
  return inViewMenu(window, async () => {
    await directionButton(window, name).click()
    await expectDirectionPressed(window, name)
  })
}

export const chooseRightToLeft = (window: Page): Promise<void> => chooseDirection(window, 'Right to left')

/** Saves a screenshot of the window, creating the folder. */
export async function screenshot(window: Page, path: string) {
  await mkdir(dirname(path), { recursive: true })
  await window.screenshot({ path })
}
