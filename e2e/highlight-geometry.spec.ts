import { expect, test, type Page } from '@playwright/test'
import { expectInnerSize, expectNoPageErrors, expectShown, setContentSize, shownPages, type Box } from './helpers/book-spread'
import { expectDetailSharp } from './helpers/detail'
import { generated } from './helpers/fixtures'
import { getHighlights } from './helpers/highlights'
import { requests, type LaunchedApp } from './helpers/launch'
import { setCurrentPage } from './helpers/open-book'
import { waitShownRendered } from './helpers/render-window'
import {
  drawnUnion,
  edgeDiff,
  expectBoxClose,
  highlightSession,
  highlightText,
  highlightTextSpec,
  inkBox,
  openBookAt,
  pageRect,
  screenshotRegion,
  scrollBoxIntoView,
  union,
  waitTextBoxes,
  waitTextLayers,
  withoutOverlays
} from './helpers/text-highlighter'
import { expectZoomText, getZoom, shownCanvasSizes, clickZoom, zoomToPercent } from './helpers/zoom'

const FILE = 'highlight-text.pdf'

test.describe('highlight geometry', () => {
  const session = highlightSession()
  test.afterEach(() => session.cleanup())

  async function finish(launched: LaunchedApp) {
    expect((await requests(launched.app)).blocked).toEqual([])
    await expectNoPageErrors(launched)
  }

  /**
   * Waits until the page's drawing is the crisp one after a zoom. At or below fit: the canvas holds one
   * device pixel per CSS pixel. Above fit (F-032, P3): the first canvas is the zoom-independent backdrop,
   * so it waits for the detail canvas: |pixelWidth - round(region.width x dpr)| <= 1 and it covers the
   * visible part (the text's box is scrolled into it).
   */
  async function waitSharp(window: Page, page: number, aboveFit: boolean) {
    if (aboveFit) {
      await expectDetailSharp(window, page, `waitSharp page ${page}`, 30_000)
      return
    }
    await expect
      .poll(
        async () => {
          const size = (await shownCanvasSizes(window)).find((c) => c.page === page)
          return size === undefined ? Infinity : Math.abs(size.pixelWidth - size.cssWidth)
        },
        { timeout: 30_000, message: `page ${page}'s canvas is redrawn at the shown size` }
      )
      .toBeLessThanOrEqual(2)
  }

  /** The reading area's client box (without the scrollbars) in window coordinates. */
  async function clientBox(window: Page): Promise<Box> {
    return (await window.evaluate(`(() => {
      const el = document.querySelector('[data-testid="book-view"]')
      const r = el.getBoundingClientRect()
      return { x: r.x + el.clientLeft, y: r.y + el.clientTop, width: el.clientWidth, height: el.clientHeight }
    })()`)) as Box
  }

  /**
   * The drawn box of the text's highlight is within 3 px of the text range's boxes and, when `ink` is
   * set, covers the bounding box of the inked pixels of a screenshot without the highlight (each edge
   * at or outside the ink, 1 px slack): the edges along the line are within 2 px of the ink, the edges
   * across the line (line-height boxes) at most 0.35 em outside it. `rotated`: the text runs
   * vertically on the screen, so the two pairs of edges swap.
   */
  async function expectHighlightOnText(window: Page, page: number, text: string, what: string, ink: boolean, rotated = false, aboveFit = false) {
    await waitShownRendered(window, page)
    await waitTextLayers(window, [page])
    const first = await waitTextBoxes(window, page, text)
    await scrollBoxIntoView(window, page, union(first))
    // The text layer is rebuilt after a zoom or resize: wait until it agrees with the drawn box.
    await expect
      .poll(async () => edgeDiff(await drawnUnion(window, page), union(await waitTextBoxes(window, page, text))), {
        timeout: 20_000,
        message: `${what}: the drawn box and the text range's boxes agree`
      })
      .toBeLessThanOrEqual(3)
    const drawn = await drawnUnion(window, page)
    expectBoxClose(drawn, union(await waitTextBoxes(window, page, text)), 3, `${what}: text range`)
    if (!ink) return

    await waitSharp(window, page, aboveFit)
    const rect = await pageRect(window, page)
    const spec = await highlightTextSpec()
    const emPx = (spec.fontSize * Math.max(rect.width, rect.height)) / Math.max(spec.size[0], spec.size[1])
    const drawnInWindow: Box = { x: rect.x + drawn.x, y: rect.y + drawn.y, width: drawn.width, height: drawn.height }
    const margin = 14
    const wanted: Box = {
      x: drawnInWindow.x - margin,
      y: drawnInWindow.y - margin,
      width: drawnInWindow.width + 2 * margin,
      height: drawnInWindow.height + 2 * margin
    }
    // Clip to the reading area's client box: a scrollbar is dark and would count as ink.
    const client = await clientBox(window)
    const left = Math.max(wanted.x, client.x)
    const top = Math.max(wanted.y, client.y)
    const region: Box = {
      x: left,
      y: top,
      width: Math.min(wanted.x + wanted.width, client.x + client.width) - left,
      height: Math.min(wanted.y + wanted.height, client.y + client.height) - top
    }
    // The floating pill has an outline, which would count as ink too.
    const noPill = await window.addStyleTag({ content: '[data-ui="float"] { visibility: hidden !important; }' })
    const png = await withoutOverlays(window, () => screenshotRegion(window, region))
    await noPill.evaluate('(el) => el.remove()')
    const found = await inkBox(png)
    expect(found, `${what}: there is ink to measure`).not.toBeNull()
    const ox = Math.floor(region.x)
    const oy = Math.floor(region.y)
    const inkL = ox + (found?.x ?? 0)
    const inkT = oy + (found?.y ?? 0)
    const inkR = inkL + (found?.width ?? 0)
    const inkB = inkT + (found?.height ?? 0)
    const dL = drawnInWindow.x
    const dT = drawnInWindow.y
    const dR = dL + drawnInWindow.width
    const dB = dT + drawnInWindow.height
    const note = `${what}: drawn [${dL.toFixed(1)} ${dT.toFixed(1)} ${dR.toFixed(1)} ${dB.toFixed(1)}] ink [${inkL} ${inkT} ${inkR} ${inkB}] em ${emPx.toFixed(1)}`
    // Covers the ink (1 px slack).
    expect(dL, `${note}: left covers`).toBeLessThanOrEqual(inkL + 1)
    expect(dT, `${note}: top covers`).toBeLessThanOrEqual(inkT + 1)
    expect(dR, `${note}: right covers`).toBeGreaterThanOrEqual(inkR - 1)
    expect(dB, `${note}: bottom covers`).toBeGreaterThanOrEqual(inkB - 1)
    const along = rotated ? { a: inkT - dT, b: dB - inkB } : { a: inkL - dL, b: dR - inkR }
    const across = rotated ? { a: inkL - dL, b: dR - inkR } : { a: inkT - dT, b: dB - inkB }
    expect(Math.abs(along.a), `${note}: start edge along the line`).toBeLessThanOrEqual(2)
    expect(Math.abs(along.b), `${note}: end edge along the line`).toBeLessThanOrEqual(2)
    expect(across.a, `${note}: edge across the line, start`).toBeLessThanOrEqual(0.35 * emPx)
    expect(across.b, `${note}: edge across the line, end`).toBeLessThanOrEqual(0.35 * emPx)
  }

  test('F008_AC2_storedRectMatchesFixture', async () => {
    test.setTimeout(120_000)
    const spec = await highlightTextSpec()
    const S1 = spec.sentences.S1
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, generated(FILE), { page: 2 })
    await waitTextLayers(window, [2, 3])
    await highlightText(window, 2, S1.text, 'button')

    const stored = (await getHighlights(window)).highlights
    expect(stored).toHaveLength(1)
    expect(stored[0].rects).toHaveLength(1)
    const [x1, y1, x2, y2] = stored[0].rects[0]
    const [fx1, fy1, fx2, fy2] = S1.lines[0].box
    // Within 2 PDF units horizontally and 3 vertically of the fixture's box.
    expect(Math.abs(x1 - fx1), `x1 ${x1} vs ${fx1}`).toBeLessThanOrEqual(2)
    expect(Math.abs(x2 - fx2), `x2 ${x2} vs ${fx2}`).toBeLessThanOrEqual(2)
    expect(Math.abs(y1 - fy1), `y1 ${y1} vs ${fy1}`).toBeLessThanOrEqual(3)
    expect(Math.abs(y2 - fy2), `y2 ${y2} vs ${fy2}`).toBeLessThanOrEqual(3)
    await finish(launched)
  })

  test('F008_AC2_coversInkAtThreeZooms', async () => {
    test.setTimeout(240_000)
    const spec = await highlightTextSpec()
    const S1 = spec.sentences.S1
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, generated(FILE), { page: 2 })
    await waitTextLayers(window, [2, 3])
    await highlightText(window, 2, S1.text, 'key')

    for (const percent of [50, 100, 200]) {
      await zoomToPercent(window, percent)
      await expectZoomText(window, `${percent}%`)
      await expectHighlightOnText(window, 2, S1.text, `S1 at ${percent}%`, true, false, percent === 200)
    }
    await finish(launched)
  })

  test('F008_AC2_fitWidthAndSinglePage', async () => {
    test.setTimeout(180_000)
    const spec = await highlightTextSpec()
    const S1 = spec.sentences.S1
    const launched = await session.launch()
    const { window, app } = launched
    await openBookAt(launched, generated(FILE), { page: 2 })
    await waitTextLayers(window, [2, 3])
    await highlightText(window, 2, S1.text, 'key')

    // Fit width.
    await clickZoom(window, 'Fit width')
    await expect.poll(async () => (await getZoom(window)).mode).toBe('fit-width')
    await expectHighlightOnText(window, 2, S1.text, 'S1 at fit width', false)

    // Single-page mode: an 800 x 900 window shows one page.
    await clickZoom(window, 'Fit spread')
    await setContentSize(app, 800, 900)
    await expectInnerSize(window, 800, 900)
    await expect.poll(async () => (await shownPages(window)).length, { message: 'single-page mode' }).toBe(1)
    await expectShown(window, [2])
    await expectHighlightOnText(window, 2, S1.text, 'S1 in single-page mode', false)
    await finish(launched)
  })

  test('F008_AC2_rotatedPageS4', async () => {
    test.setTimeout(240_000)
    const spec = await highlightTextSpec()
    const S4 = spec.sentences.S4
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, generated(FILE), { page: 4 })
    await setCurrentPage(window, 4)
    await expectShown(window, [4])
    await waitTextLayers(window, [4])
    // /Rotate 90: the page is shown on its side.
    const rect = await pageRect(window, 4)
    expect(rect.width).toBeGreaterThan(rect.height)
    await highlightText(window, 4, S4.text, 'key')

    for (const percent of [50, 200]) {
      await zoomToPercent(window, percent)
      await expectZoomText(window, `${percent}%`)
      await expectHighlightOnText(window, 4, S4.text, `S4 (/Rotate 90) at ${percent}%`, true, true, percent === 200)
    }
    await finish(launched)
  })
})
