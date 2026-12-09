// Helpers for F-009's e2e: the area selection hook, drags given as fractions of a page box, the
// computed cursor, and a few saved-file readers. e2e code has no DOM types: page-side code is a
// string, or reads through globalThis.
import { expect, type Locator, type Page } from '@playwright/test'
import type { BookReaderTestHook, HookBox } from '../../src/shared/e2e'
import type { Box } from './book-spread'
import { readHighlightsFile } from './highlights-file'
import type { LaunchedApp } from './launch'
import { dragPoints, drawnUnion, getHighlightSelection, highlightBoxes, pageRect } from './text-highlighter'
import { nextFrames } from './zoom'

type HookHost = { __bookReaderTest: BookReaderTestHook }
type Point = { x: number; y: number }
type Fraction = readonly [number, number]

export const SCANNED = 'scanned.pdf'
export const MIXED = 'mixed-scanned.pdf'
export const DIRECTIONS = ['ltr', 'rtl'] as const

/** AC-1's drag: from 20% / 20% to 60% / 40% of the page box. */
export const AC1_FROM: Fraction = [0.2, 0.2]
export const AC1_TO: Fraction = [0.6, 0.4]

export function areaSelection(window: Page): Promise<{ page: number; box: HookBox } | null> {
  return window.evaluate(() => (globalThis as unknown as HookHost).__bookReaderTest.areaSelection())
}

/** The dashed box shown while a drag runs. */
export const areaDragBox = (window: Page): Locator => window.locator('[data-testid="area-drag-box"]')

/**
 * After the release the dashed box stays while the store holds the area selection: exactly one
 * box is visible and it matches the stored selection's box within 1 px (F-009 review round 1).
 */
export async function expectPendingAreaBox(window: Page, page: number): Promise<void> {
  const selection = await areaSelection(window)
  expect(selection, 'an area selection in the store').not.toBeNull()
  expect(selection!.page).toBe(page)
  const dashed = areaDragBox(window)
  await expect(dashed, 'the dashed area selection stays after the release').toHaveCount(1)
  await expect(dashed).toBeVisible()
  const shown = await dashed.boundingBox()
  expect(shown, 'the dashed box has a size').not.toBeNull()
  const rect = await pageRect(window, page)
  const want = selection!.box
  const got = { x: shown!.x - rect.x, y: shown!.y - rect.y, width: shown!.width, height: shown!.height }
  for (const key of ['x', 'y', 'width', 'height'] as const) {
    expect(Math.abs(got[key] - want[key]), `the dashed box ${key}: ${got[key]} vs stored ${want[key]}`).toBeLessThanOrEqual(1)
  }
}

/** Waits until the area tool is mounted on each page (it needs the page kind first). */
export async function waitAreaTools(window: Page, pages: number[]): Promise<void> {
  for (const page of pages) {
    await expect
      .poll(() => window.evaluate(`document.querySelectorAll('[data-testid="area-tool"][data-page="${page}"]').length`), {
        timeout: 15_000,
        message: `an area tool on page ${page}`
      })
      .toBe(1)
  }
}

/** How many area tools the window holds in total. */
export function areaToolCount(window: Page): Promise<number> {
  return window.evaluate(`document.querySelectorAll('[data-testid="area-tool"]').length`) as Promise<number>
}

/** A window point at fractions of the page box. */
export async function pointAt(window: Page, page: number, fraction: Fraction): Promise<Point> {
  const rect = await pageRect(window, page)
  return { x: rect.x + rect.width * fraction[0], y: rect.y + rect.height * fraction[1] }
}

/** Drags on `page` between two fractions of its box (press, small steps, release). */
export async function dragFractions(window: Page, page: number, from: Fraction, to: Fraction): Promise<void> {
  await dragPoints(window, await pointAt(window, page, from), await pointAt(window, page, to))
}

/** The box AC-1's drag covers, in CSS px relative to the page box. */
export async function ac1Box(window: Page, page: number): Promise<Box> {
  const rect = await pageRect(window, page)
  return {
    x: rect.width * AC1_FROM[0],
    y: rect.height * AC1_FROM[1],
    width: rect.width * (AC1_TO[0] - AC1_FROM[0]),
    height: rect.height * (AC1_TO[1] - AC1_FROM[1])
  }
}

/** Drags AC-1's box on `page` and waits for the area selection. */
export async function dragAc1(window: Page, page: number): Promise<void> {
  await waitAreaTools(window, [page])
  await dragFractions(window, page, AC1_FROM, AC1_TO)
  await expect.poll(async () => (await areaSelection(window))?.page ?? null, { message: `an area selection on page ${page}` }).toBe(page)
  expect((await getHighlightSelection(window)).selection).toBe('area')
}

/** The computed `cursor` of the topmost element at a window point. */
export function cursorAt(window: Page, point: Point): Promise<string | null> {
  return window.evaluate(`(() => {
    const el = document.elementFromPoint(${point.x}, ${point.y})
    return el ? getComputedStyle(el).cursor : null
  })()`) as Promise<string | null>
}

/** A window point on the reading-area background: inside the reading area, over no page box. */
export async function backgroundPoint(window: Page): Promise<Point> {
  const point = (await window.evaluate(`(() => {
    const view = document.querySelector('[data-testid="book-view"]')
    const r = view.getBoundingClientRect()
    for (let y = r.top + 6; y < r.bottom - 20; y += 12) {
      for (let x = r.left + 6; x < r.right - 20; x += 12) {
        const el = document.elementFromPoint(x, y)
        if (el && view.contains(el) && !el.closest('[data-page]')) return { x, y }
      }
    }
    return null
  })()`)) as Point | null
  if (point === null) throw new Error('the reading area has no background to start a drag on')
  return point
}

/** The highlights saved in the book's file, parsed (empty while there is no file). */
export async function savedHighlights(launched: LaunchedApp, path: string): Promise<Array<Record<string, unknown>>> {
  const text = await readHighlightsFile(launched.userDataDir, path)
  if (text === null) return []
  return (JSON.parse(text) as { highlights: Array<Record<string, unknown>> }).highlights
}

/** A saved area highlight as `writeHighlightsFile` takes it: page `page`, one rect in PDF points. */
export function savedAreaHighlight(n: number, page: number, rect: [number, number, number, number] = [80, 300, 230, 380]) {
  const hex = n.toString(16).padStart(12, '0')
  return {
    id: `00000000-0000-4000-8000-${hex}`,
    createdAt: '2026-11-20T10:00:00.000Z',
    kind: 'area' as const,
    page,
    rects: [rect]
  }
}

/**
 * Drags AC-1's box on `page`, makes the highlight with `H` or the button, and waits until it is drawn.
 * Returns the drawn box (relative to the page box).
 */
export async function makeAreaHighlight(
  window: Page,
  page: number,
  via: 'key' | 'button' = 'key',
  button?: Locator
): Promise<Box> {
  const before = (await highlightBoxes(window, page)).length
  await dragAc1(window, page)
  if (via === 'button') await button!.click()
  else await window.keyboard.press('h')
  await expect.poll(async () => (await highlightBoxes(window, page)).length, { timeout: 15_000 }).toBe(before + 1)
  await nextFrames(window)
  return drawnUnion(window, page, before)
}
