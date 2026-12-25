// F-045 helpers: the preview card, the peek hook, hovering and Alt+clicking links.pdf's links.
// The card is [data-testid="link-peek"]; it is aria-hidden, so it is found by CSS, not by role.
// e2e code has no DOM types: page-side code is a string.
import { expect, type Locator, type Page } from '@playwright/test'
import { generated } from './fixtures'
import { linkAt, linkRects, scrollPointIntoView, LINKS_PDF } from './links'

export interface PeekSnapshot {
  open: boolean
  page: number | null
  canvases: number
  released: number
  cancelled: number
}

export interface Point {
  x: number
  y: number
}

export const card = (window: Page): Locator => window.getByTestId('link-peek')
export const picture = (window: Page): Locator => card(window).locator('canvas')
export const goButton = (window: Page): Locator => card(window).locator('button')

/** `peek()` from the test hook, or null while the hook has no such function. */
export function peek(window: Page): Promise<PeekSnapshot | null> {
  return window.evaluate(
    `typeof globalThis.__bookReaderTest.peek === 'function' ? globalThis.__bookReaderTest.peek() : null`
  ) as Promise<PeekSnapshot | null>
}

export async function expectPeek(window: Page, expected: Partial<PeekSnapshot>): Promise<void> {
  await expect.poll(() => peek(window), { timeout: 10_000, message: 'peek() in the test hook' }).toMatchObject(expected)
}

export async function setPeekDelay(window: Page, ms: number): Promise<void> {
  const set = await window.evaluate(`(() => {
    const hook = globalThis.__bookReaderTest
    if (typeof hook.setPeekDelay !== 'function') return false
    hook.setPeekDelay(${ms})
    return true
  })()`)
  expect(set, 'the test hook has setPeekDelay() (F-045)').toBe(true)
}

/** The window point of link `index` of links.pdf page `page`, scrolled into view and on the link. */
export async function linkPoint(window: Page, page: number, index: number): Promise<Point> {
  const { view, links } = await linkRects(generated(LINKS_PDF), page)
  const point = await scrollPointIntoView(window, page, view, links[index].rect)
  await expect.poll(() => linkAt(window, point), { timeout: 15_000, message: 'a link area' }).not.toBeNull()
  return point
}

export async function altClick(window: Page, point: Point, also: Array<'Control' | 'Shift' | 'Meta'> = []): Promise<void> {
  const keys = ['Alt', ...also]
  for (const key of keys) await window.keyboard.down(key)
  await window.mouse.click(point.x, point.y)
  for (const key of keys.reverse()) await window.keyboard.up(key)
}

/** The preview is there and its picture is drawn (not blank). */
export async function expectDrawn(window: Page): Promise<void> {
  await expect(card(window), 'the preview').toBeVisible({ timeout: 10_000 })
  await expect(picture(window), 'the picture').toBeVisible({ timeout: 10_000 })
  await expect
    .poll(
      () =>
        window.evaluate(`(() => {
          const canvas = document.querySelector('[data-testid="link-peek"] canvas')
          if (!canvas || canvas.width === 0 || canvas.height === 0) return 0
          const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
          let ink = 0
          for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 0 && data[i] < 160) ink++
          return ink
        })()`),
      { timeout: 10_000, message: 'ink on the preview canvas' }
    )
    .toBeGreaterThan(20)
}

export async function expectClosed(window: Page, what = 'the preview is closed'): Promise<void> {
  await expect(card(window), what).toHaveCount(0, { timeout: 5_000 })
  await expectPeek(window, { open: false, canvases: 0 })
}

/** Alt+clicks the point and waits for the drawn preview. */
export async function openPeek(window: Page, point: Point): Promise<void> {
  await altClick(window, point)
  await expectDrawn(window)
}

/** Stops the page's timers (installing Playwright's clock on first use). */
export async function pauseClock(window: Page): Promise<void> {
  const now = (await window.evaluate('Date.now()')) as number
  await window.clock.install({ time: now })
  await window.clock.pauseAt(now + 1000)
}

export interface Edges {
  left: number
  top: number
  right: number
  bottom: number
}

export async function edges(locator: Locator): Promise<Edges> {
  const box = await locator.boundingBox()
  expect(box, 'the element has a box').not.toBeNull()
  const b = box as { x: number; y: number; width: number; height: number }
  return { left: b.x, top: b.y, right: b.x + b.width, bottom: b.y + b.height }
}

const distance = (p: Point, r: Edges): number =>
  Math.hypot(Math.max(r.left - p.x, 0, p.x - r.right), Math.max(r.top - p.y, 0, p.y - r.bottom))

/** A point on a shown page or the reading area, on no link, at least `min` px from every box. */
export async function freeSpot(window: Page, boxes: Edges[], min: number): Promise<Point> {
  const area = await edges(window.getByTestId('book-view'))
  for (const fy of [0.92, 0.7, 0.5, 0.2]) {
    for (const fx of [0.45, 0.55, 0.35, 0.65, 0.15, 0.85]) {
      const p = { x: area.left + (area.right - area.left) * fx, y: area.top + (area.bottom - area.top) * fy }
      if (boxes.some((box) => distance(p, box) < min)) continue
      const busy = await window.evaluate(
        `!!document.elementFromPoint(${p.x}, ${p.y})?.closest('[data-testid="page-link"], [data-testid="link-peek"], button')`
      )
      if (!busy) return p
    }
  }
  throw new Error('no free spot in the reading area')
}
