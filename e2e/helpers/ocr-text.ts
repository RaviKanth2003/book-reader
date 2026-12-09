// Helpers for F-020's e2e: the OCR text layer's boxes and spans, the clipboard, the ink of a
// scanned page, and a drag-and-H routine over OCR words. e2e code has no DOM types: page-side code
// is a string, or reads through globalThis.
//
// The test contract (the builder must give the layer this shape; plan section 3):
//   [data-page="<n>"] [data-testid="ocr-text-layer"]   class "textLayer ocrTextLayer", one span per word and per space,
//                                                      a trailing .endOfContent child; absent while the page isn't recognized
//   __bookReaderTest.ocrLayerBoxes(page, text)         the layer's boxes for a text, like textRangeBoxes (CSS px, relative to the page box)
import { expect, type ElectronApplication, type Page } from '@playwright/test'
import type { HookBox } from '../../src/shared/e2e'
import type { Box } from './book-spread'
import {
  dragAcross,
  getHighlightSelection,
  highlightBoxes,
  inkBox,
  pageRect,
  screenshotRegion,
  withoutOverlays
} from './text-highlighter'

type OcrTextHook = { ocrLayerBoxes(page: number, text: string): HookBox[] }
type HookHost = { __bookReaderTest: OcrTextHook }

/** `__bookReaderTest.ocrLayerBoxes(page, text)`. */
export function ocrLayerBoxes(window: Page, page: number, text: string): Promise<HookBox[]> {
  return window.evaluate(
    (args) => (globalThis as unknown as HookHost).__bookReaderTest.ocrLayerBoxes(args.page, args.text),
    { page, text }
  )
}

/** The OCR layer's boxes for `text`, once the layer has them. */
export async function waitOcrLayerBoxes(window: Page, page: number, text: string, timeout = 30_000): Promise<HookBox[]> {
  let boxes: HookBox[] = []
  await expect
    .poll(
      async () => {
        boxes = await ocrLayerBoxes(window, page, text)
        return boxes.length
      },
      { timeout, message: `the OCR layer of page ${page} has boxes for "${text.slice(0, 30)}"` }
    )
    .toBeGreaterThan(0)
  return boxes
}

/** How many OCR layers the page box holds (0 or 1). */
export function ocrLayerCount(window: Page, page: number): Promise<number> {
  return window.evaluate(
    `document.querySelectorAll('[data-page="${page}"] [data-testid="ocr-text-layer"]').length`
  ) as Promise<number>
}

/** The layer is built: it has spans and the trailing .endOfContent (what F-014's marks wait for). */
export function ocrLayerReady(window: Page, page: number): Promise<boolean> {
  return window.evaluate(`(() => {
    const layer = document.querySelector('[data-page="${page}"] [data-testid="ocr-text-layer"]')
    return !!layer && layer.querySelectorAll('span').length > 0 && !!layer.querySelector(':scope > .endOfContent')
  })()`) as Promise<boolean>
}

/** Waits until every listed page has a built OCR layer. */
export async function waitOcrLayer(window: Page, pages: number[], timeout = 30_000): Promise<void> {
  for (const page of pages) {
    await expect.poll(() => ocrLayerReady(window, page), { timeout, message: `an OCR layer on page ${page}` }).toBe(true)
  }
}

/** The layer's `textContent` ('' when the page has none). */
export function ocrLayerText(window: Page, page: number): Promise<string> {
  return window.evaluate(
    `(document.querySelector('[data-page="${page}"] [data-testid="ocr-text-layer"]')?.textContent) || ''`
  ) as Promise<string>
}

/** The boxes (relative to the page box) of the layer's word spans that hold text, in DOM order. */
export function ocrWordBoxes(window: Page, page: number): Promise<Array<{ text: string; box: Box }>> {
  return window.evaluate(`(() => {
    const pageEl = document.querySelector('[data-page="${page}"][data-testid="spread-page"], [data-page="${page}"][data-testid="window-page"]')
    const layer = pageEl && pageEl.querySelector('[data-testid="ocr-text-layer"]')
    if (!pageEl || !layer) return []
    const origin = pageEl.getBoundingClientRect()
    return Array.from(layer.querySelectorAll('span'))
      .filter((s) => (s.textContent || '').trim() !== '')
      .map((s) => {
        const r = s.getBoundingClientRect()
        return { text: (s.textContent || '').trim(), box: { x: r.x - origin.x, y: r.y - origin.y, width: r.width, height: r.height } }
      })
  })()`) as Promise<Array<{ text: string; box: Box }>>
}

/** The box of the last non-blank span of the page's F-008 text layer (a text page), relative to the page box. */
export function lastTextSpanBox(window: Page, page: number): Promise<Box> {
  return window.evaluate(`(() => {
    const pageEl = document.querySelector('[data-page="${page}"][data-testid="spread-page"], [data-page="${page}"][data-testid="window-page"]')
    const spans = Array.from(pageEl.querySelectorAll('.textLayer:not([data-testid="ocr-text-layer"]) span'))
      .filter((s) => (s.textContent || '').trim() !== '')
    const last = spans[spans.length - 1]
    const r = last.getBoundingClientRect()
    const o = pageEl.getBoundingClientRect()
    return { x: r.x - o.x, y: r.y - o.y, width: r.width, height: r.height }
  })()`) as Promise<Box>
}

// ---- the clipboard (main process) ------------------------------------------------------------

export function readClipboard(app: ElectronApplication): Promise<string> {
  return app.evaluate(({ clipboard }) => clipboard.readText())
}

export async function clearClipboard(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ clipboard }) => clipboard.clear())
}

// ---- pixels ----------------------------------------------------------------------------------

/**
 * The box of the dark pixels of a scanned page ("Page n" on mixed-scanned.pdf), relative to the page
 * box: where its words are before any OCR layer exists.
 */
export async function inkSpot(window: Page, page: number): Promise<Box> {
  const rect = await pageRect(window, page)
  const png = await withoutOverlays(window, () => screenshotRegion(window, rect))
  const ink = await inkBox(png)
  if (ink === null) throw new Error(`page ${page} shows no ink`)
  return { x: ink.x + Math.floor(rect.x) - rect.x, y: ink.y + Math.floor(rect.y) - rect.y, width: ink.width, height: ink.height }
}

// ---- making highlights -----------------------------------------------------------------------

/**
 * Drags across `text` on `page` through the OCR layer, then presses `H`; waits until one more
 * highlight is drawn on the page. Returns the layer's boxes the drag covered.
 */
export async function highlightOcrText(window: Page, page: number, text: string): Promise<Box[]> {
  const before = (await highlightBoxes(window, page)).length
  const boxes = await waitOcrLayerBoxes(window, page, text)
  await dragAcross(window, page, boxes)
  await expect
    .poll(async () => (await getHighlightSelection(window)).selection, { message: 'a text selection after the drag' })
    .toBe('text')
  await window.keyboard.press('h')
  await expect.poll(async () => (await highlightBoxes(window, page)).length, { timeout: 15_000 }).toBe(before + 1)
  return boxes
}
