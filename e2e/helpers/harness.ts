import { expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type {
  HarnessOpenResult,
  HarnessPage,
  HarnessRenderResult,
  RenderHarnessApi,
  SlotReport
} from '../../src/shared/e2e'
import { fitToHeight } from '../../src/renderer/src/lib/render-size'
import { rotatedRef } from './fixtures'

/**
 * Typed calls into `window.__renderHarness`. The page-side code is a string, so these helpers
 * need no DOM types. `inPage(...)` runs a longer script in the page, with `h` = the harness.
 */
export function harness(window: Page) {
  const call = <T>(method: keyof RenderHarnessApi, ...args: unknown[]): Promise<T> =>
    window.evaluate(`window.__renderHarness.${method}(...${JSON.stringify(args)})`) as Promise<T>

  return {
    open: (path: string) => call<HarnessOpenResult>('open', path),
    pageLabels: () => call<string[] | null>('pageLabels'),
    pageSizes: () =>
      call<{ sizes: Array<{ width: number; height: number }>; ms: number }>('pageSizes'),
    documentOptions: () => call<Record<string, unknown>>('documentOptions'),
    show: (pages: HarnessPage[]) => call<SlotReport[]>('show', pages),
    update: (pages: HarnessPage[]) => call<SlotReport[]>('update', pages),
    slots: () => call<SlotReport[]>('slots'),
    startRender: (canvasKey: string, page: HarnessPage) =>
      call<number>('startRender', canvasKey, page),
    result: (handleId: number) => call<HarnessRenderResult>('result', handleId),
    destroy: () => call<void>('destroy'),
    devicePixelRatio: () => call<number>('devicePixelRatio'),
    compareCanvas: (slot: number, pngBase64: string, tolerance: number) =>
      call<{
        width: number
        height: number
        refWidth: number
        refHeight: number
        differingShare: number
      }>('compareCanvas', { slot }, pngBase64, tolerance),
    /** Runs `script` in the page; `h` is the harness. Resolves with the script's value. */
    inPage: <T>(script: string): Promise<T> =>
      window.evaluate(`(async () => { const h = window.__renderHarness; ${script} })()`) as Promise<T>
  }
}
export type Harness = ReturnType<typeof harness>

export function pngBase64(pageNumber: number): string {
  return readFileSync(rotatedRef(pageNumber)).toString('base64')
}

/** Opens `path` and asserts it loaded; returns the page count. */
export async function openOk(h: Harness, path: string): Promise<number> {
  const result = await h.open(path)
  if (!result.ok) throw new Error(`open failed for ${path}: ${JSON.stringify(result.error)}`)
  return result.pageCount
}

/** Page `pageNumber` fitted into a box `height` px tall (AC-1's size). */
export function fitPage(
  sizes: Array<{ width: number; height: number }>,
  pageNumber: number,
  height: number
): HarnessPage {
  return { pageNumber, ...fitToHeight(sizes[pageNumber - 1], height) }
}

/**
 * AC-1's checks for one book: page 1 and page floor(pageCount / 2) rendered 1000 px tall have at
 * least 5 distinct colors and the page's aspect ratio within 1%. A legitimately blank middle page
 * is replaced by the first later page with at least 5 colors.
 */
export async function expectBookRendersSharp(h: Harness, path: string, expectedPages: number) {
  const pageCount = await openOk(h, path)
  expect(pageCount, path).toBe(expectedPages)
  const { sizes } = await h.pageSizes()
  expect(sizes).toHaveLength(expectedPages)

  const check = (report: SlotReport, page: HarnessPage) => {
    const canvas = report.canvas
    expect(report.state, `${path} page ${page.pageNumber}`).toBe('rendered')
    expect(canvas).not.toBeNull()
    if (!canvas) return
    const size = sizes[page.pageNumber - 1]
    const pageRatio = size.width / size.height
    expect(Math.abs(canvas.pixelWidth / canvas.pixelHeight / pageRatio - 1)).toBeLessThan(0.01)
    expect(Math.round(canvas.cssHeight)).toBe(1000)
  }

  const first = fitPage(sizes, 1, 1000)
  const [firstReport] = await h.show([first])
  expect(firstReport.canvas?.distinctColors, `${path} page 1 colors`).toBeGreaterThanOrEqual(5)
  check(firstReport, first)

  const middle = Math.floor(expectedPages / 2)
  let found = false
  for (let n = middle; n <= Math.min(expectedPages, middle + 30); n++) {
    const page = fitPage(sizes, n, 1000)
    const [report] = await h.show([page])
    check(report, page)
    if ((report.canvas?.distinctColors ?? 0) >= 5) {
      found = true
      break
    }
  }
  expect(found, `${path}: no page from ${middle} on has 5 distinct colors`).toBe(true)
  return { sizes, firstReport }
}
