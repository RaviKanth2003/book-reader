// Helpers for F-008's e2e: the highlight test hooks, mouse drags over text, the floating buttons,
// pixel checks and a launch/cleanup session. e2e code has no DOM types: page-side code is a string,
// or reads through globalThis.
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { expect, type Locator, type Page } from '@playwright/test'
import { rm } from 'node:fs/promises'
import type { BookReaderTestHook, HookBox } from '../../src/shared/e2e'
import { expectInnerSize, setContentSize, type Box } from './book-spread'
import { sampleHighlight, writeHighlightsFile } from './highlights-file'
import { settledHighlights } from './highlights'
import { launchApp, makeUserDataDir, type LaunchedApp } from './launch'
import { openPath, setCurrentPage } from './open-book'
import { setDirection } from './navigation'
import { waitShownRendered } from './render-window'
import { nextFrames } from './zoom'

type HookHost = { __bookReaderTest: BookReaderTestHook }

export type { HookBox }

/** highlight-text.pdf's numbers (scripts/lib/fixture-spec.mjs, the one copy). */
export async function highlightTextSpec() {
  return (await import('../../scripts/lib/fixture-spec.mjs')).HIGHLIGHT_TEXT
}

/** The Hebrew heading rtl.pdf shows on page `n` ("פרק ב" for 2). */
export async function hebrewHeadingOf(n: number): Promise<string> {
  return (await import('../../scripts/lib/synthetic-text.mjs')).hebrewHeading(n)
}

// ---- the test hooks ------------------------------------------------------------------------

export function highlightBoxes(window: Page, page: number): Promise<Array<{ id: string; rects: HookBox[] }>> {
  return window.evaluate(
    (p) => (globalThis as unknown as HookHost).__bookReaderTest.highlightBoxes(p),
    page
  )
}

export function textRangeBoxes(window: Page, page: number, text: string): Promise<HookBox[]> {
  return window.evaluate(
    (args) => (globalThis as unknown as HookHost).__bookReaderTest.textRangeBoxes(args.page, args.text),
    { page, text }
  )
}

export function getHighlightSelection(window: Page) {
  return window.evaluate(() => (globalThis as unknown as HookHost).__bookReaderTest.getHighlightSelection())
}

/** The text layer's boxes for `text`, once the layer has them (the layer is built after the page shows). */
export async function waitTextBoxes(window: Page, page: number, text: string): Promise<HookBox[]> {
  let boxes: HookBox[] = []
  await expect
    .poll(
      async () => {
        boxes = await textRangeBoxes(window, page, text)
        return boxes.length
      },
      { timeout: 20_000, message: `the text layer of page ${page} has boxes for "${text.slice(0, 30)}"` }
    )
    .toBeGreaterThan(0)
  return boxes
}

/** Waits until every listed shown page has a text layer with text in it. */
export async function waitTextLayers(window: Page, pages: number[]): Promise<void> {
  for (const page of pages) {
    await expect
      .poll(() => textLayerSpanCount(window, page), {
        timeout: 20_000,
        message: `a text layer with text on page ${page}`
      })
      .toBeGreaterThan(0)
  }
}

/** How many text spans the page's `.textLayer` holds (0 when it has no text layer). */
export function textLayerSpanCount(window: Page, page: number): Promise<number> {
  return window.evaluate(`document.querySelectorAll('[data-page="${page}"] .textLayer span').length`) as Promise<number>
}

/** How many `.textLayer` elements the page box has. */
export function textLayerCount(window: Page, page: number): Promise<number> {
  return window.evaluate(`document.querySelectorAll('[data-page="${page}"] .textLayer').length`) as Promise<number>
}

/** The DOM selection's text (what `getSelection().toString()` gives). */
export function domSelectionText(window: Page): Promise<string> {
  return window.evaluate(`String(window.getSelection())`) as Promise<string>
}

/** The text of the first non-blank span of the page's text layer. */
export function firstSpanText(window: Page, page: number): Promise<string> {
  return window.evaluate(`(() => {
    const spans = Array.from(document.querySelectorAll('[data-page="${page}"] .textLayer span'))
    const span = spans.find((s) => (s.textContent || '').trim() !== '')
    return span ? (span.textContent || '').trim() : ''
  })()`) as Promise<string>
}

// ---- boxes ---------------------------------------------------------------------------------

/** The page box (the `spread-page` or hidden `window-page` element) in window coordinates. */
export async function pageRect(window: Page, page: number): Promise<Box> {
  const rect = (await window.evaluate(`(() => {
    const el = document.querySelector('[data-page="${page}"][data-testid="spread-page"], [data-page="${page}"][data-testid="window-page"]')
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, width: r.width, height: r.height }
  })()`)) as Box | null
  if (!rect) throw new Error(`page ${page} has no page box in the window`)
  return rect
}

/** The smallest box holding all the boxes. */
export function union(boxes: readonly Box[]): Box {
  if (boxes.length === 0) throw new Error('union of no boxes')
  const left = Math.min(...boxes.map((b) => b.x))
  const top = Math.min(...boxes.map((b) => b.y))
  const right = Math.max(...boxes.map((b) => b.x + b.width))
  const bottom = Math.max(...boxes.map((b) => b.y + b.height))
  return { x: left, y: top, width: right - left, height: bottom - top }
}

/** Every edge of `a` is within `tolPx` of the same edge of `b`. */
export function expectBoxClose(a: Box, b: Box, tolPx: number, what = 'box'): void {
  const edges = (box: Box) => ({ left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height })
  const ea = edges(a)
  const eb = edges(b)
  for (const edge of ['left', 'top', 'right', 'bottom'] as const) {
    expect(Math.abs(ea[edge] - eb[edge]), `${what}: ${edge} ${ea[edge].toFixed(2)} vs ${eb[edge].toFixed(2)}`).toBeLessThanOrEqual(tolPx)
  }
}

/** The largest distance between two boxes' matching edges. */
export function edgeDiff(a: Box, b: Box): number {
  return Math.max(
    Math.abs(a.x - b.x),
    Math.abs(a.y - b.y),
    Math.abs(a.x + a.width - (b.x + b.width)),
    Math.abs(a.y + a.height - (b.y + b.height))
  )
}

/** The union of the first highlight drawn on the page (it must be drawn: the poll waits for it). */
export async function drawnUnion(window: Page, page: number, index = 0): Promise<Box> {
  await expect
    .poll(async () => (await highlightBoxes(window, page)).length, { timeout: 15_000, message: `a highlight drawn on page ${page}` })
    .toBeGreaterThan(index)
  const drawn = (await highlightBoxes(window, page))[index]
  return union(drawn.rects)
}

// ---- mouse ---------------------------------------------------------------------------------

type Point = { x: number; y: number }

/** Presses at `from`, drags to `to` in small steps and releases. */
export async function dragPoints(window: Page, from: Point, to: Point): Promise<void> {
  await window.mouse.move(from.x, from.y)
  await window.mouse.down()
  await window.mouse.move(to.x, to.y, { steps: 12 })
  await window.mouse.up()
  await nextFrames(window)
}

/**
 * Drags from 2 px before the first box to 2 px past the last one, at mid-line. The boxes are in CSS px
 * relative to the page box (what `textRangeBoxes` gives).
 */
export async function dragBetween(
  window: Page,
  from: { page: number; box: Box },
  to: { page: number; box: Box }
): Promise<void> {
  const a = await pageRect(window, from.page)
  const b = await pageRect(window, to.page)
  // Text on a page turned a quarter (/Rotate 90) runs down the screen: its line boxes are tall and
  // narrow, so the drag goes from above the first box to below the last one, at mid-line.
  const vertical = from.box.height > from.box.width
  await dragPoints(
    window,
    vertical
      ? { x: a.x + from.box.x + from.box.width / 2, y: a.y + from.box.y - 2 }
      : { x: a.x + from.box.x - 2, y: a.y + from.box.y + from.box.height / 2 },
    vertical
      ? { x: b.x + to.box.x + to.box.width / 2, y: b.y + to.box.y + to.box.height + 2 }
      : { x: b.x + to.box.x + to.box.width + 2, y: b.y + to.box.y + to.box.height / 2 }
  )
}

/** `dragBetween` over the first and last of one page's boxes. */
export function dragAcross(window: Page, page: number, boxes: readonly Box[]): Promise<void> {
  return dragBetween(window, { page, box: boxes[0] }, { page, box: boxes[boxes.length - 1] })
}

/** Where a box's centre is in window coordinates. */
export async function centerOf(window: Page, page: number, box: Box): Promise<Point> {
  const rect = await pageRect(window, page)
  return { x: rect.x + box.x + box.width / 2, y: rect.y + box.y + box.height / 2 }
}

/** Scrolls the reading area so the box's centre is in the middle of it (when it can scroll). */
export async function scrollBoxIntoView(window: Page, page: number, box: Box): Promise<void> {
  for (let i = 0; i < 5; i++) {
    const c = await centerOf(window, page, box)
    const delta = (await window.evaluate(`(() => {
      const v = document.querySelector('[data-testid="book-view"]')
      const r = v.getBoundingClientRect()
      const dx = ${c.x} - (r.left + r.width / 2)
      const dy = ${c.y} - (r.top + r.height / 2)
      const before = [v.scrollLeft, v.scrollTop]
      v.scrollBy(dx, dy)
      return { moved: v.scrollLeft !== before[0] || v.scrollTop !== before[1] }
    })()`)) as { moved: boolean }
    await nextFrames(window)
    if (!delta.moved) return
  }
}

// ---- the floating buttons and toasts -------------------------------------------------------

export const highlightButton = (window: Page): Locator => window.getByRole('button', { name: 'Highlight', exact: true })
export const deleteButton = (window: Page): Locator => window.getByRole('button', { name: 'Delete highlight', exact: true })
export const undoButton = (window: Page): Locator => window.getByRole('button', { name: 'Undo', exact: true })

/** Where the page's selected highlight's outline is drawn (outside the blended layer). */
export const outlines = (window: Page): Locator => window.locator('[data-testid="highlight-outline"]')

/** Texts of the "Highlight deleted." toasts now in the window. */
export async function deletedToasts(window: Page): Promise<string[]> {
  const texts = (await window.evaluate(
    `Array.from(document.querySelectorAll('[data-testid="toast"] p')).map((p) => p.textContent || '')`
  )) as string[]
  return texts.filter((t) => t === 'Highlight deleted.')
}

// ---- making highlights ---------------------------------------------------------------------

/**
 * Drags across `text` on `page`, then makes the highlight with the button or with `H`; waits until
 * one more highlight is drawn on the page. Returns the boxes the drag covered.
 */
export async function highlightText(
  window: Page,
  page: number,
  text: string,
  via: 'button' | 'key' = 'key'
): Promise<Box[]> {
  const before = (await highlightBoxes(window, page)).length
  const boxes = await waitTextBoxes(window, page, text)
  await dragAcross(window, page, boxes)
  await expect.poll(async () => (await getHighlightSelection(window)).selection, { message: 'a text selection after the drag' }).toBe('text')
  if (via === 'button') await highlightButton(window).click()
  else await window.keyboard.press('h')
  await expect.poll(async () => (await highlightBoxes(window, page)).length, { timeout: 15_000 }).toBe(before + 1)
  return boxes
}

/** A saved text highlight of a highlight-text.pdf sentence, as `writeHighlightsFile` takes it. */
export async function fixtureHighlight(n: number, sentence: 'S1' | 'S2' | 'S4') {
  const spec = await highlightTextSpec()
  const { text, lines } = spec.sentences[sentence]
  return { ...sampleHighlight(n, lines[0].page), rects: lines.map((l) => [...l.box]), text }
}

// ---- pixels --------------------------------------------------------------------------------

/** The box of the pixels clearly darker than the paper (every channel under `threshold`), or null. */
export async function inkBox(png: Buffer, threshold = 200): Promise<Box | null> {
  const image = await loadImage(png)
  const canvas = createCanvas(image.width, image.height)
  const context = canvas.getContext('2d')
  context.drawImage(image, 0, 0)
  const { data } = context.getImageData(0, 0, image.width, image.height)
  let minX = Infinity
  let minY = Infinity
  let maxX = -1
  let maxY = -1
  for (let i = 0; i < data.length; i += 4) {
    if ((data[i] ?? 255) < threshold && (data[i + 1] ?? 255) < threshold && (data[i + 2] ?? 255) < threshold) {
      const p = i / 4
      const x = p % image.width
      const y = Math.floor(p / image.width)
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  if (maxX < 0) return null
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
}

/** A screenshot of a window region (window coordinates, rounded outwards). */
export function screenshotRegion(window: Page, region: Box): Promise<Buffer> {
  const x = Math.floor(region.x)
  const y = Math.floor(region.y)
  return window.screenshot({
    clip: { x, y, width: Math.ceil(region.x + region.width) - x, height: Math.ceil(region.y + region.height) - y }
  })
}

/** Runs `fn` with the highlight layers, outlines and text layers hidden (a screenshot of the bare canvas). */
export async function withoutOverlays<T>(window: Page, fn: () => Promise<T>): Promise<T> {
  await window.evaluate(`(() => {
    const style = document.createElement('style')
    style.id = 'e2e-hide-overlays'
    style.textContent = '[data-testid="highlight-layer"], [data-testid="highlight-outline"], .textLayer { visibility: hidden !important; }'
    document.head.appendChild(style)
  })()`)
  await nextFrames(window)
  try {
    return await fn()
  } finally {
    await window.evaluate(`document.getElementById('e2e-hide-overlays')?.remove()`)
    await nextFrames(window)
  }
}

// ---- launching -----------------------------------------------------------------------------

export interface HighlightLaunchOptions {
  /** Highlights written for `book` before the launch (a file is written even when it is empty). */
  saved?: { book: string; items: unknown[]; schemaVersion?: number }
  /** Reuse this user-data folder (a relaunch). */
  userDataDir?: string
  /** false: skip the initial reload (a relaunch that must reopen the book by itself). */
  reload?: boolean
  /** F-020: the `ocr` setting. Off unless a test asks: these tests don't test recognition. */
  ocr?: 'auto' | 'off'
}

/** Launches the app and removes its folders afterwards: `await session.cleanup()` in `afterEach`. */
export function highlightSession() {
  const launches: LaunchedApp[] = []
  const folders: string[] = []
  return {
    async launch(options: HighlightLaunchOptions = {}): Promise<LaunchedApp> {
      let userDataDir = options.userDataDir
      if (userDataDir === undefined) {
        userDataDir = await makeUserDataDir()
        folders.push(userDataDir)
      }
      if (options.saved !== undefined) {
        await writeHighlightsFile(userDataDir, options.saved.book, options.saved.items, {
          schemaVersion: options.saved.schemaVersion
        })
      }
      const launched = await launchApp({ userDataDir, reload: options.reload, ocr: options.ocr ?? 'off' })
      launches.push(launched)
      return launched
    },
    /** A folder to remove at the end (a copied book, say). */
    track(folder: string): void {
      folders.push(folder)
    },
    async cleanup(): Promise<void> {
      for (const launched of launches.reverse()) await launched.close({ keepUserData: true })
      launches.length = 0
      for (const folder of folders) await rm(folder, { recursive: true, force: true })
      folders.length = 0
    }
  }
}

/**
 * Sizes the window, opens `path` and shows page `page` (fit spread); waits until the highlights have
 * loaded and the shown pages are drawn. `direction` switches the reading direction first.
 */
export async function openBookAt(
  launched: LaunchedApp,
  path: string,
  options: { page?: number; direction?: 'ltr' | 'rtl'; width?: number; height?: number } = {}
): Promise<void> {
  const { window, app } = launched
  const { page = 1, direction, width = 1600, height = 900 } = options
  await setContentSize(app, width, height)
  await expectInnerSize(window, width, height)
  expect(['opened', 'unchanged']).toContain(await openPath(window, path))
  if (direction !== undefined) await setDirection(window, direction)
  if (page !== 1) await setCurrentPage(window, page)
  await settledHighlights(window)
  await waitShownRendered(window, page)
}
