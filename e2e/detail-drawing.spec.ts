// F-032: tiled rendering above fit. Each shown page has a backdrop (the whole page, never redrawn by a
// zoom) and one detail canvas for the visible part. dpr 1.5 and a 1600 x 900 window unless noted.
import { expect, test, type Page } from '@playwright/test'
import { ac1Box, areaSelection, dragFractions, makeAreaHighlight, waitAreaTools } from './helpers/area-highlighter'
import {
  bookViewMode,
  expectInnerSize,
  expectNoPageErrors,
  expectShown,
  setContentSize,
  shownPages,
  waitRendered,
  type Box
} from './helpers/book-spread'
import {
  canvasFilters,
  coverageReport,
  detailMatchesBackdrop,
  drawCounts,
  expectDetailSharp,
  mountedCanvases,
  pageDrawing,
  resetDrawCounts,
  watchCoverage,
  watchDrawCounts,
  watchMountedCanvases
} from './helpers/detail'
import { book, generated } from './helpers/fixtures'
import { highlightBoxes, getHighlightSelection } from './helpers/text-highlighter'
import { launchApp, messagesMentioning, requests, type LaunchedApp } from './helpers/launch'
import { blur, dispatchKeys, dispatchWheel, setDirection } from './helpers/navigation'
import { getOpenBook, openPath, setCurrentPage } from './helpers/open-book'
import { waitOcrLayer, waitOcrLayerBoxes, ocrWordBoxes, highlightOcrText } from './helpers/ocr-text'
import { waitOcrDone } from './helpers/ocr'
import { workingSetByType } from './helpers/render-window'
import { closeSearchButton, searchMarkBoxes, openSearch, typeQuery, waitSearchDone } from './helpers/search'
import {
  dragAcross,
  drawnUnion,
  expectBoxClose,
  highlightText,
  highlightTextSpec,
  pageRect,
  scrollBoxIntoView,
  union,
  waitTextBoxes,
  waitTextLayers,
  domSelectionText
} from './helpers/text-highlighter'
import { THEME_NAMES, chooseTheme, tokenValue } from './helpers/themes'
import { clickLink, LINKS_PDF, linkAt, linkCenter, linkRects, scrollPointIntoView, expectCurrentPage } from './helpers/links'
import { getZoom, nextFrames, scrollState, scrollToBottom, zoomToPercent } from './helpers/zoom'

const DPR = 1.5
const JAVA = 'java precisely.pdf'
const INVESTOR = 'THE-INTELLIGENT-INVESTOR.pdf'

test.describe('detail drawing', () => {
  const launches: LaunchedApp[] = []
  const launch = async (options: Parameters<typeof launchApp>[0] = {}): Promise<LaunchedApp> => {
    const launched = await launchApp({ args: [`--force-device-scale-factor=${DPR}`], ...options })
    launches.push(launched)
    return launched
  }
  test.afterEach(async () => {
    for (const launched of launches.reverse()) await launched.close()
    launches.length = 0
  })

  /** Sizes the window, opens `path`, shows `page` and zooms to `percent`. */
  async function openZoomed(
    launched: LaunchedApp,
    path: string,
    options: { page?: number; percent?: number | 'fit'; width?: number; height?: number; direction?: 'ltr' | 'rtl' } = {}
  ): Promise<void> {
    const { window, app } = launched
    const { page = 2, percent = 400, width = 1600, height = 900, direction } = options
    await setContentSize(app, width, height)
    await expectInnerSize(window, width, height)
    expect(await openPath(window, path)).toBe('opened')
    if (direction !== undefined) await setDirection(window, direction)
    if (page !== 1) await setCurrentPage(window, page)
    await expect.poll(async () => (await shownPages(window)).length, { timeout: 15_000 }).toBeGreaterThan(0)
    if (percent === 'fit') {
      // Fit spread: no detail canvas yet (the fit position the overlays are compared with later).
      await blur(window)
      await window.keyboard.press('Control+0')
      await expect.poll(async () => (await getZoom(window)).mode).toBe('fit-spread')
      return
    }
    await zoomToPercent(window, percent)
    await waitDetailsDrawn(window, `${percent}%`)
  }

  const shownNumbers = async (window: Page): Promise<number[]> => (await shownPages(window)).map((p) => p.page)

  /** Every shown page that has a drawn backdrop also has a detail covering what is visible (generous wait). */
  async function waitDetailsDrawn(window: Page, what: string, withinMs = 20_000): Promise<void> {
    const since = Date.now()
    for (const n of await shownNumbers(window)) await expectDetailSharp(window, n, what, withinMs, since)
  }

  /** AC-4: after an event, within 500 ms every shown page's detail covers the visible part. */
  async function expectSharpAfter(window: Page, what: string, since = Date.now()): Promise<void> {
    for (const n of await shownNumbers(window)) await expectDetailSharp(window, n, what, 500, since)
  }

  // ---- AC-4: always covered, sharp within 500 ms ----------------------------------------------
  // Wrong implementations this catches:
  //   a frame with a placeholder      a backdrop that is redrawn (or freed) on a zoom step or a turn
  //   detail after 500 ms             a debounce that restarts forever, or a redraw that waits for the next event
  //   detail pixels != region x dpr   a detail drawn at css x 1 (not dpr), or capped at 16 MP softening at 400%
  //   held zoom: backdrop 0, detail 1 a detail redrawn per step, or a backdrop per step
  //   filter on one canvas only       a backdrop or detail missing the theme's page filter (scanned pages included)
  test('F032_AC4_coveredAndSharpOnScrollZoomTurn_bothDirections', async () => {
    test.setTimeout(600_000)
    const cases = [
      { file: book(JAVA), direction: 'ltr' as const, label: 'java precisely, ltr' },
      { file: generated('rtl.pdf'), direction: 'rtl' as const, label: 'rtl.pdf, rtl' }
    ]
    for (const c of cases) {
      const launched = await launch()
      const { window } = launched
      await openZoomed(launched, c.file, { page: 2, percent: 200, direction: c.direction })
      await expectShown(window, [2, 3])
      await blur(window)
      await watchCoverage(window)
      await watchDrawCounts(window)

      // The wheel.
      await dispatchWheel(window, Array.from({ length: 10 }, (_, i) => ({ deltaY: 120, atMs: i * 30 })))
      let t = Date.now()
      await expectSharpAfter(window, `${c.label}: after the wheel`, t)

      // Arrow keys (held: repeat).
      await dispatchKeys(
        window,
        Array.from({ length: 8 }, (_, i) => ({ key: 'ArrowUp', repeat: i > 0, atMs: i * 40 }))
      )
      t = Date.now()
      await expectSharpAfter(window, `${c.label}: after the arrow keys`, t)

      // The scrollbar: a click on its track below the thumb pages down.
      const before = await scrollState(window)
      const area = (await window.getByTestId('book-view').boundingBox())!
      await window.mouse.click(area.x + area.width - 6, area.y + area.height - 40)
      await expect.poll(async () => (await scrollState(window)).scrollTop, { message: 'the scrollbar track click scrolled' }).not.toBe(before.scrollTop)
      t = Date.now()
      await expectSharpAfter(window, `${c.label}: after the scrollbar`, t)

      // A held Ctrl+= from 200% to 400%: the backdrop is never drawn again, the detail once per page.
      await resetDrawCounts(window)
      await dispatchKeys(
        window,
        Array.from({ length: 8 }, (_, i) => ({ key: '=', ctrlKey: true, repeat: i > 0, atMs: i * 40 }))
      )
      t = Date.now()
      expect((await getZoom(window)).percent, `${c.label}: the held key reached 400%`).toBe(400)
      await expectSharpAfter(window, `${c.label}: after the held zoom`, t)
      await window.waitForTimeout(400)
      const counts = await drawCounts(window)
      expect(counts.backdrop, `${c.label}: a held zoom draws the backdrop 0 times`).toBe(0)
      expect(counts.detail, `${c.label}: a held zoom draws each page's detail once`).toBe((await shownPages(window)).length)

      // PageDown: a turn. The next spread is covered at every frame, its detail follows within 500 ms.
      await blur(window)
      t = Date.now()
      await window.keyboard.press('PageDown')
      await expectShown(window, [4, 5])
      await expectSharpAfter(window, `${c.label}: after the turn`, t)

      const report = await coverageReport(window)
      expect(report.painted, `${c.label}: the coverage watcher saw a drawn spread`).toBe(true)
      expect(report.frames, `${c.label}: the watcher ran`).toBeGreaterThan(20)
      expect(report.violations, `${c.label}: a shown page was not covered at some frame`).toEqual([])
      await expectNoPageErrors(launched)
      expect((await requests(launched.app)).blocked).toEqual([])
      await launched.close()
    }
  })

  test('F032_AC4_singlePageAndThemesKeepOneFilterOnBothCanvases', async () => {
    test.setTimeout(300_000)
    const launched = await launch()
    const { window } = launched
    await openZoomed(launched, generated('mixed-scanned.pdf'), { page: 2, percent: 200 })
    await expectShown(window, [2, 3])

    // Page 2 is a text page, page 3 a scanned one: each canvas has its kind's filter in every theme.
    for (const theme of THEME_NAMES) {
      await chooseTheme(window, theme)
      const textFilter = await tokenValue(window, 'filter', '--page-filter')
      const scannedFilter = await tokenValue(window, 'filter', '--page-filter-scanned')
      if (theme === 'Dark') {
        expect(textFilter, 'Dark text-page filter').not.toBe('none')
        expect(scannedFilter, 'Dark scanned-page filter').not.toBe('none')
      }
      for (const [n, want] of [
        [2, textFilter],
        [3, scannedFilter]
      ] as const) {
        const kind = await window.evaluate(
          `document.querySelector('[data-testid="page-canvas"][data-page-number="${n}"]').getAttribute('data-page-kind')`
        )
        expect(kind, `page ${n} kind`).toBe(n === 2 ? 'text' : 'scanned')
        await expect
          .poll(() => canvasFilters(window, n), { message: `${theme}: page ${n} backdrop and detail filter` })
          .toEqual({ backdrop: want, detail: want })
      }
    }

    // Single-page mode (a narrow window): one page, backdrop and detail, covered after a scroll.
    await setContentSize(launched.app, 800, 900)
    await expectInnerSize(window, 800, 900)
    await expect.poll(() => bookViewMode(window)).toBe('single')
    await zoomToPercent(window, 200)
    await waitDetailsDrawn(window, 'single page, 200%')
    const only = await shownNumbers(window)
    expect(only).toHaveLength(1)
    await blur(window)
    await dispatchWheel(window, Array.from({ length: 12 }, (_, i) => ({ deltaY: 150, atMs: i * 30 })))
    await expectSharpAfter(window, 'single page: after the wheel')
    const drawing = await pageDrawing(window, only[0])
    expect(drawing.backdrop, 'single page: a backdrop').not.toBeNull()
    expect(drawing.detail, 'single page: a detail').not.toBeNull()
    await expectNoPageErrors(launched)
  })

  // ---- AC-4: the detail shows the same part as the backdrop ------------------------------------
  // Wrong implementations this catches:
  //   detail shifted or scaled wrong  a transform that ignores /Rotate 90 or 270, or uses the page's own size not the box's
  //   mixed sizes sharing one region  one region for both pages of the spread
  //   a comparison that always passes the shifted-by-10% check fails too (its difference must stay above T)
  test('F032_AC4_detailMatchesBackdropRotatedAndMixedSizes', async () => {
    test.setTimeout(300_000)
    // Mean absolute difference, 0-255 RGB (spec AC-4). The measured values and the rule behind T = 12:
    // plan, "AC-4 threshold, measured on the test fixtures".
    const T = 12
    const cases: Array<{ file: string; pages: Array<{ show: number; check: number[] }> }> = [
      { file: generated('rotated.pdf'), pages: [{ show: 2, check: [2] }, { show: 4, check: [4] }] },
      { file: generated('mixed-sizes.pdf'), pages: [{ show: 2, check: [2, 3] }] }
    ]
    for (const c of cases) {
      const launched = await launch()
      const { window } = launched
      for (const step of c.pages) {
        if (step.show === c.pages[0].show) await openZoomed(launched, c.file, { page: step.show, percent: 300 })
        else {
          await setCurrentPage(window, step.show)
          await expect.poll(() => shownNumbers(window), { timeout: 15_000 }).toContain(step.show)
          await waitDetailsDrawn(window, `page ${step.show}`)
        }
        for (const n of step.check) {
          const same = await detailMatchesBackdrop(window, n)
          expect(same, `${c.file}: page ${n}, detail vs the backdrop's same part (T = ${T})`).toBeLessThanOrEqual(T)
          const shifted = await detailMatchesBackdrop(window, n, 0.1)
          expect(shifted, `${c.file}: page ${n}, against a part shifted by 10% of the page width`).toBeGreaterThan(T)
        }
      }
      await expectNoPageErrors(launched)
      await launched.close()
    }
  })

  // ---- AC-5: overlays stay aligned and interactive over the detail -----------------------------
  // Wrong implementations this catches:
  //   a detail that takes pointer events    selection, link click or the area drag stops working over it
  //   overlays moved with the region        a text layer or highlight placed in the detail canvas's frame, not the page box's
  //   no redraw happened                    the test needs a redraw: region changes after the scroll
  async function expectScaledAndClose(
    what: string,
    overlay: Box,
    layer: Box,
    fit: { overlay: Box; page: Box; layer?: Box },
    shown: Box,
    layerTol = 1.5
  ): Promise<void> {
    const k = shown.width / fit.page.width
    // Positions measured at fit carry up to 0.5 px of rounding; at zoom k it is 0.5 * k.
    const fitTol = 1 + 0.5 * k
    const scaled: Box = { x: fit.overlay.x * k, y: fit.overlay.y * k, width: fit.overlay.width * k, height: fit.overlay.height * k }
    if (fit.layer === undefined) {
      expectBoxClose(overlay, layer, layerTol, `${what}: overlay vs the text layer`)
    } else {
      // The overlay's own geometry differs from the layer's span at fit (F-020 / F-008 selection
      // geometry); that difference must scale with the page, not grow with the detail.
      const edge = (b: Box) => [b.x, b.y, b.x + b.width, b.y + b.height]
      const [fo, fl, l] = [edge(fit.overlay), edge(fit.layer), edge(layer)]
      const expected = l.map((v, i) => v + (fo[i] - fl[i]) * k)
      const got = edge(overlay)
      got.forEach((v, i) =>
        expect(Math.abs(v - expected[i]), `${what}: edge ${i} ${v.toFixed(2)} vs the layer's plus its fit offset scaled ${expected[i].toFixed(2)}`).toBeLessThanOrEqual(fitTol)
      )
    }
    expectBoxClose(overlay, scaled, fitTol, `${what}: overlay vs its fit position scaled by ${k.toFixed(2)}`)
  }

  /** Scrolls to the bottom (a redraw), checks the region changed, and returns after the detail covers the view. */
  async function scrollAndRedraw(window: Page, n: number, what: string): Promise<void> {
    const before = (await pageDrawing(window, n)).detail?.region
    expect(before, `${what}: page ${n} has a detail before the scroll`).toBeDefined()
    await scrollToBottom(window)
    await expect
      .poll(async () => JSON.stringify((await pageDrawing(window, n)).detail?.region), {
        timeout: 5_000,
        message: `${what}: the scroll made the detail redraw`
      })
      .not.toBe(JSON.stringify(before))
    await expectDetailSharp(window, n, what, 2_000)
  }

  test('F032_AC5_textHighlightAndSearchMarkAlignOverDetail', async () => {
    test.setTimeout(300_000)
    const spec = await highlightTextSpec()
    const S1 = spec.sentences.S1
    const launched = await launch()
    const { window } = launched
    await openZoomed(launched, generated('highlight-text.pdf'), { page: 2, percent: 'fit' })
    await expectShown(window, [2, 3])
    await waitTextLayers(window, [2])

    // At fit spread: make the highlight and the search, record the positions.
    await highlightText(window, 2, S1.text, 'key')
    const word = 'quietly'
    await openSearch(window)
    await typeQuery(window, word)
    await waitSearchDone(window)
    const fitPage = await pageRect(window, 2) // the search box stays open: its marks are the overlay
    const fitHighlight = await drawnUnion(window, 2)
    const fitMarks = (await searchMarkBoxes(window)).filter((m) => m.page === 2)
    expect(fitMarks.length, 'a search mark on page 2').toBeGreaterThan(0)
    const fitMark: Box = fitMarks[0]

    for (const percent of [200, 400]) {
      await zoomToPercent(window, percent)
      await waitDetailsDrawn(window, `${percent}%`)
      await scrollAndRedraw(window, 2, `${percent}%`)
      await scrollBoxIntoView(window, 2, union(await waitTextBoxes(window, 2, S1.text)))
      await expectDetailSharp(window, 2, `${percent}% after scrolling to the text`, 2_000)
      const shown = await pageRect(window, 2)
      const layer = union(await waitTextBoxes(window, 2, S1.text))
      // Made at fit: the height was rounded to whole pixels then, and the zoom multiplies that (F-032 AC-5).
      const madeAtFitTol = Math.max(1.5, 0.5 * (shown.width / fitPage.width))
      await expectScaledAndClose(`${percent}% text highlight`, await drawnUnion(window, 2), layer, { overlay: fitHighlight, page: fitPage }, shown, madeAtFitTol)
      const wordLayer = union(await waitTextBoxes(window, 2, word))
      const marks = (await searchMarkBoxes(window)).filter((m) => m.page === 2)
      expect(marks.length, `${percent}%: the search mark is still drawn`).toBeGreaterThan(0)
      await expectScaledAndClose(`${percent}% search mark`, marks[0], wordLayer, { overlay: fitMark, page: fitPage }, shown)
    }

    // A highlight made at 400% lies on its text there.
    const S2 = spec.sentences.S2.lines[1] // its shorter line: the first is wider than the window at 400%
    await closeSearchButton(window).click() // the panel lies over the page's left side
    await expect.poll(async () => (await window.getByTestId('book-view').boundingBox())?.x, { message: 'the reading area is wide again' }).toBeLessThan(100)
    const earlier = (await highlightBoxes(window, 2)).map((h) => h.id)
    await scrollBoxIntoView(window, 2, union(await waitTextBoxes(window, 2, S2.text)))
    await expectDetailSharp(window, 2, '400% after scrolling to S2', 2_000)
    await highlightText(window, 2, S2.text, 'key')
    const made = (await highlightBoxes(window, 2)).filter((h) => !earlier.includes(h.id))
    expect(made, 'one new highlight').toHaveLength(1)
    expectBoxClose(union(made[0].rects), union(await waitTextBoxes(window, 2, S2.text)), 1.5, 'S2 made at 400%: overlay vs the text layer')
    await expectNoPageErrors(launched)
  })

  test('F032_AC5_areaHighlightAndOcrWordAlignOverDetail', async () => {
    test.setTimeout(400_000)
    const launched = await launch({ ocr: 'auto' })
    const { window } = launched
    // Page 3 of mixed-scanned.pdf is an image page; its OCR layer comes from F-020.
    await openZoomed(launched, generated('mixed-scanned.pdf'), { page: 2, percent: 'fit' })
    await expectShown(window, [2, 3])
    await waitOcrDone(window, 3, 150_000) // pages 3, 4 and 6 are images
    await waitOcrLayer(window, [3])
    const word = (await ocrWordBoxes(window, 3)).find((w) => w.text.length >= 2)
    expect(word, 'the OCR layer of page 3 has a word').toBeDefined()
    const wordText = word!.text

    await waitAreaTools(window, [3])
    const fitPage = await pageRect(window, 3)
    // An area drag in the bottom margin (the OCR layer takes a drag that starts on a word).
    await dragFractions(window, 3, [0.2, 0.9], [0.6, 0.97])
    await expect.poll(async () => (await areaSelection(window))?.page ?? null).toBe(3)
    await window.keyboard.press('h')
    await expect.poll(async () => (await highlightBoxes(window, 3)).length, { timeout: 15_000 }).toBe(1)
    const areaFit = await drawnUnion(window, 3, 0)
    await highlightOcrText(window, 3, wordText)
    const fitOcrHighlight = await drawnUnion(window, 3, 1)
    const fitLayer = union(await waitOcrLayerBoxes(window, 3, wordText))

    for (const percent of [200, 400]) {
      await zoomToPercent(window, percent)
      await waitDetailsDrawn(window, `${percent}%`)
      await scrollAndRedraw(window, 3, `${percent}%`)
      await scrollBoxIntoView(window, 3, union(await waitOcrLayerBoxes(window, 3, wordText)))
      await expectDetailSharp(window, 3, `${percent}% after scrolling to the word`, 2_000)
      const shown = await pageRect(window, 3)
      const k = shown.width / fitPage.width
      const layer = union(await waitOcrLayerBoxes(window, 3, wordText))
      // The OCR word: the layer's span against its fit position scaled, and the highlight over it.
      expectBoxClose(layer, { x: fitLayer.x * k, y: fitLayer.y * k, width: fitLayer.width * k, height: fitLayer.height * k }, 1 + 0.5 * k, `${percent}% OCR layer`)
      await expectScaledAndClose(`${percent}% OCR highlight`, await drawnUnion(window, 3, 1), layer, { overlay: fitOcrHighlight, page: fitPage, layer: fitLayer }, shown)
      // The area highlight: its box scales with the page box.
      const area = await drawnUnion(window, 3, 0)
      expectBoxClose(area, { x: areaFit.x * k, y: areaFit.y * k, width: areaFit.width * k, height: areaFit.height * k }, 1 + 0.5 * k, `${percent}% area highlight`)
    }
    await expectNoPageErrors(launched)
  })

  test('F032_AC5_selectionAndAreaDragWorkOverDetail', async () => {
    test.setTimeout(300_000)
    // Text selection and an area drag over a detail canvas (both canvases have pointer-events: none).
    const spec = await highlightTextSpec()
    const S1 = spec.sentences.S1
    const launched = await launch()
    const { window } = launched
    await openZoomed(launched, generated('highlight-text.pdf'), { page: 2, percent: 200 })
    await waitTextLayers(window, [2])
    const first = await waitTextBoxes(window, 2, S1.text)
    await scrollBoxIntoView(window, 2, union(first))
    await expectDetailSharp(window, 2, 'before the selection', 2_000)
    expect((await pageDrawing(window, 2)).detail, 'a detail canvas lies under the text').not.toBeNull()
    await dragAcross(window, 2, await waitTextBoxes(window, 2, S1.text))
    await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('text')
    expect(await domSelectionText(window)).toContain('quick')
    await window.keyboard.press('Escape')

    await expectNoPageErrors(launched)

    // An area drag over a detail canvas: page 3 of mixed-scanned.pdf is an image page (no OCR here).
    const second = await launch({ ocr: 'off' })
    const w2 = second.window
    await openZoomed(second, generated('mixed-scanned.pdf'), { page: 2, percent: 200 })
    await waitAreaTools(w2, [3])
    await scrollBoxIntoView(w2, 3, await ac1Box(w2, 3))
    await expectDetailSharp(w2, 3, 'before the area drag', 2_000)
    expect((await pageDrawing(w2, 3)).detail, 'a detail canvas lies under the drag').not.toBeNull()
    await makeAreaHighlight(w2, 3)
    expect((await highlightBoxes(w2, 3)).length, 'the area highlight was made over the detail').toBe(1)
  })

  test('F032_AC5_linkStaysClickableOverDetail', async () => {
    test.setTimeout(300_000)
    const launched = await launch()
    const { window, app } = launched
    await setContentSize(app, 1600, 900)
    await expectInnerSize(window, 1600, 900)
    expect(await openPath(window, generated(LINKS_PDF))).toBe('opened')
    await expect.poll(async () => (await shownPages(window)).length).toBeGreaterThan(0)
    await zoomToPercent(window, 200)
    await waitDetailsDrawn(window, '200% links.pdf')
    // Page 1 is alone at the start; a redraw happens when the view scrolls, then the link still works.
    await scrollToBottom(window)
    await window.evaluate(`document.querySelector('[data-testid="book-view"]').scrollTop = 0`)
    await nextFrames(window)
    expect((await pageDrawing(window, 1)).detail, 'page 1 has a detail canvas under its links').not.toBeNull()
    const { view, links } = await linkRects(generated(LINKS_PDF), 1)
    await scrollPointIntoView(window, 1, view, links[0].rect)
    await expect
      .poll(async () => (await linkAt(window, await linkCenter(window, 1, view, links[0].rect)))?.target, { timeout: 15_000 })
      .toBe('page')
    await clickLink(launched, 1, 0)
    await expectCurrentPage(window, 3)
    await expectNoPageErrors(launched)
  })

  // ---- AC-6 (the per-process split) ------------------------------------------------------------
  // Wrong implementation: a split that loses a process type (the parts must add up to the total).
  test('F032_AC6_metricsByTypeAddUp', async () => {
    const launched = await launch()
    const { window, app } = launched
    await openZoomed(launched, book(JAVA), { page: 2, percent: 'fit' })
    await expectShown(window, [2, 3])
    await waitRendered(window, 2)
    const { total, byType } = await workingSetByType(app)
    for (const type of ['Browser', 'Tab', 'GPU'] as const) {
      expect(byType[type], `the ${type} process has a working set`).toBeGreaterThan(0)
    }
    const sum = byType.Browser + byType.Tab + byType.GPU + byType.Utility + byType.Other
    expect(Math.abs(sum - total), `Σ byType ${sum} vs total ${total}`).toBeLessThanOrEqual(1)
    expect(total).toBeGreaterThan(100)
  })

  // ---- AC-8: cancelled, released, nothing left on a closed canvas --------------------------------
  // Wrong implementations this catches:
  //   a render that finishes on a released canvas   "same canvas" / "Rendering cancelled" errors or a canvas left above 0 x 0
  //   a detail not freed when its book is replaced  a canvas of the old book still holding pixels
  //   a redraw dropped after a zoom or resize       the detail stays at the old size
  test('F032_AC8_closeAndOpenMidRedrawLeaveNoCanvas', async () => {
    test.setTimeout(600_000)
    const launched = await launch()
    const { window, app } = launched
    await openZoomed(launched, book(JAVA), { page: 2, percent: 400 })
    await watchMountedCanvases(window)

    // Another book opened while the detail is about to draw, while it draws, and after it drew.
    for (const delayMs of [20, 130, 300]) {
      if (delayMs !== 20) {
        expect(await openPath(window, book(JAVA))).toBe('opened')
        await setCurrentPage(window, 2)
        await zoomToPercent(window, 400)
        await waitDetailsDrawn(window, `reopened, ${delayMs} ms`)
      }
      const started = (await window.evaluate(`(async () => {
        const hook = window.__bookReaderTest
        const view = document.querySelector('[data-testid="book-view"]')
        view.scrollTop = view.scrollTop + 900
        await new Promise((resolve) => setTimeout(resolve, ${delayMs}))
        const t0 = performance.now()
        const outcome = await hook.openPath(${JSON.stringify(book(INVESTOR))})
        return { t0, outcome }
      })()`)) as { t0: number; outcome: string }
      expect(started.outcome, `delay ${delayMs} ms`).toBe('opened')
      await expect
        .poll(async () => (await getOpenBook(window))?.currentPage, { timeout: 15_000 })
        .toBe(1)
      await expect.poll(async () => (await shownPages(window)).length, { timeout: 30_000 }).toBeGreaterThan(0)
      await window.waitForTimeout(500)
      const old = (await mountedCanvases(window)).filter((c) => c.mountedAt < started.t0)
      expect(old.length, `delay ${delayMs} ms: canvases of the old book were tracked`).toBeGreaterThan(1)
      expect(
        old.filter((c) => c.width > 0 || c.height > 0),
        `delay ${delayMs} ms: every backdrop and detail canvas of the replaced book is 0 x 0`
      ).toEqual([])
    }

    // Zoom and resize mid-redraw end with one detail per page, drawn at the new size.
    expect(await openPath(window, book(JAVA))).toBe('opened')
    await setCurrentPage(window, 2)
    await zoomToPercent(window, 400)
    await waitDetailsDrawn(window, 'before the zoom and resize')
    await window.evaluate(`document.querySelector('[data-testid="book-view"]').scrollTop += 900`)
    await window.waitForTimeout(130)
    await blur(window)
    await window.keyboard.press('Control+-')
    await expect.poll(async () => (await getZoom(window)).percent).toBe(300)
    await setContentSize(app, 1400, 800)
    await expectInnerSize(window, 1400, 800)
    const since = Date.now()
    await expectSharpAfter(window, 'after the zoom and resize', since + 5_000)
    expect(
      await window.locator('[data-testid="page-detail"]').count(),
      'one detail canvas per shown page'
    ).toBe((await shownPages(window)).length)

    expect(messagesMentioning(launched.messages, ['same canvas', 'Rendering cancelled'])).toEqual([])
    await expectNoPageErrors(launched)
    expect((await requests(app)).blocked).toEqual([])
  })

  // AC-8, round 1 review: a zoom step cancels a running detail render at once, not at the next settle
  // 100 ms later. The detail canvas's drawing calls stop between the zoom step and that settle.
  // Wrong implementation: a drawer effect that only reacts to a settled view (the running render goes on drawing
  // at the old zoom until the debounce fires).
  test('F032_AC8_zoomStepCancelsRunningDetailRender', async () => {
    test.setTimeout(300_000)
    const launched = await launch()
    const { window } = launched
    await openZoomed(launched, book(JAVA), { page: 2, percent: 400 })
    await window.evaluate(`(() => {
      const state = { calls: 0 }
      window.__detailCalls = state
      const proto = CanvasRenderingContext2D.prototype
      for (const name of ['fill', 'stroke', 'drawImage', 'fillRect', 'fillText', 'putImageData', 'clip']) {
        const original = proto[name]
        proto[name] = function (...args) {
          if (this.canvas && this.canvas.getAttribute('data-testid') === 'page-detail') {
            state.calls++
            // Each call costs 0.3 ms: the render lasts well past the 100 ms settle and yields every ~15 ms.
            const end = performance.now() + 0.3
            while (performance.now() < end);
          }
          return original.apply(this, args)
        }
      }
    })()`)
    {
      await window.evaluate(`document.querySelector('[data-testid="book-view"]').scrollTop += 900`)
      // The render is running: its drawing calls are still growing.
      await expect
        .poll(
          async () => {
            const a = (await window.evaluate(`window.__detailCalls.calls`)) as number
            await window.waitForTimeout(10)
            return ((await window.evaluate(`window.__detailCalls.calls`)) as number) - a
          },
          { timeout: 15_000, intervals: [10] }
        )
        .toBeGreaterThan(0)
      // Zoom step and the calls counted in the window before the settle, in one task each side.
      const grown = (await window.evaluate(`(async () => {
        const state = window.__detailCalls
        document.activeElement && document.activeElement.blur && document.activeElement.blur()
        window.dispatchEvent(new KeyboardEvent('keydown', { key: '-', code: 'Minus', ctrlKey: true, bubbles: true }))
        await new Promise((resolve) => setTimeout(resolve, 25))
        const before = state.calls
        await new Promise((resolve) => setTimeout(resolve, 50))
        return state.calls - before
      })()`)) as number
      expect(grown, 'detail drawing calls between 25 and 75 ms after the zoom step').toBe(0)
      await expect.poll(async () => (await getZoom(window)).percent).toBe(300)
    }
    await expectSharpAfter(window, 'after the zoom step', Date.now() + 10_000)
    await expectNoPageErrors(launched)
  })

  // ---- AC-9: a page that fails to render shows only the placeholder -------------------------------
  // Wrong implementation: a detail or backdrop canvas laid over F-002's error placeholder (or a missing detail on the good page).
  test('F032_AC9_brokenPageShowsPlaceholderOnly', async () => {
    test.setTimeout(300_000)
    const launched = await launch()
    const { window } = launched
    await openZoomed(launched, generated('broken-page.pdf'), { page: 7, percent: 200 }).catch(async (error: unknown) => {
      // The wait for every shown page's detail can't succeed for the broken one: continue with what is drawn.
      if (!String(error).includes('page 7')) throw error
    })
    await expect.poll(() => shownNumbers(window), { timeout: 15_000 }).toEqual([6, 7])
    await expect(window.locator('[data-testid="spread-page"][data-page="7"] [data-testid="page-error"]')).toHaveCount(1, { timeout: 30_000 })
    await scrollToBottom(window)
    await expectDetailSharp(window, 6, 'the good page of the spread', 20_000)
    expect(await pageDrawing(window, 7)).toEqual({ placeholder: true, backdrop: null, detail: null })
    const good = await pageDrawing(window, 6)
    expect(good.placeholder).toBe(false)
    expect(good.backdrop, 'the other page has a backdrop').not.toBeNull()
    expect(good.detail, 'the other page has a detail').not.toBeNull()
    expect(
      await window.locator('[data-testid="spread-page"][data-page="7"] canvas').evaluateAll((all) =>
        all.filter((c) => (c as unknown as { width: number }).width > 0 && c.getAttribute('data-testid') !== 'stale-canvas').length
      ),
      'no backdrop or detail canvas with pixels on the broken page'
    ).toBe(0)
  })
})

