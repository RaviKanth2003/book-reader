import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  bookViewMode,
  expectInnerSize,
  expectInside,
  expectHorizontallyCentered,
  expectNoPageErrors,
  expectShown,
  pageOf,
  readingArea,
  setContentSize,
  shownPages,
  waitRendered,
  withinPx
} from './helpers/book-spread'
import { expectDetailSharp, pageDrawing } from './helpers/detail'
import { book, generated } from './helpers/fixtures'
import { launchApp, makeUserDataDir, storageFolder, type LaunchedApp } from './helpers/launch'
import { blur, setDirection } from './helpers/navigation'
import { getOpenBook, openPath, setCurrentPage, setReadDelay } from './helpers/open-book'
import { renderedPages, waitWindowIdle } from './helpers/render-window'
import { expectBlocked, writeStorageFile } from './helpers/saved'
import { inViewMenu, rail, railButton } from './helpers/view-menu'
import {
  ctrlWheel,
  electronZoomFactor,
  expectZoomText,
  getZoom,
  neverBlankReport,
  nextFrames,
  scrollState,
  scrollToBottom,
  shownCanvasSizes,
  spreadBox,
  stepAbove,
  toolbarBox,
  viewOrigin,
  visualViewportScale,
  watchNeverBlank,
  clickZoom,
  expectFitPressed,
  expectZoomEnabled,
  zoomButton,
  zoomGroup,
  zoomToPercent
} from './helpers/zoom'

const DEEPWORK = 'DeepWork.pdf'
const JAVA_PRECISELY = 'java precisely.pdf'
const WALPOLA = 'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf'
const DIRECTIONS = ['ltr', 'rtl'] as const
/** F-006 AC-8: the most device pixels one page canvas may have. */
const CANVAS_CAP = 16_777_216

test.describe('zoom and fit', () => {
  const launches: LaunchedApp[] = []
  const launch = async (options?: Parameters<typeof launchApp>[0]): Promise<LaunchedApp> => {
    const launched = await launchApp(options)
    launches.push(launched)
    return launched
  }
  test.afterEach(async () => {
    for (const launched of launches.reverse()) await launched.close()
    launches.length = 0
  })

  test('F006_AC1_fitWidthAndFitSpread_bothDirections', async () => {
    test.setTimeout(240_000)
    const { app, window } = await launch()
    await setContentSize(app, 1600, 900)
    await expectInnerSize(window, 1600, 900)
    expect(await openPath(window, book(DEEPWORK))).toBe('opened')
    await inViewMenu(window, () => expect(zoomButton(window, 'Fit width')).toBeVisible({ timeout: 10_000 }))
    await expectFitPressed(window, 'Fit spread')

    /** Fit width: the spread is the reading area's width minus 2 x 24, starts at the top, scrolls to its bottom. */
    const checkFitWidth = async (label: string, pages: number[]) => {
      await clickZoom(window, 'Fit width')
      await expectFitPressed(window, 'Fit width')
      await expectShown(window, pages)
      await waitRendered(window, pages.length)
      expect((await getZoom(window)).mode, label).toBe('fit-width')
      const state = await scrollState(window)
      const shown = await shownPages(window)
      withinPx(spreadBox(shown).width, state.clientWidth - 48, 1, `${label}: spread width`)
      expect(state.scrollTop, `${label}: starts at the top`).toBe(0)
      expect(state.scrollHeight, `${label}: tall enough to scroll`).toBeGreaterThan(state.clientHeight)

      await scrollToBottom(window)
      const end = await scrollState(window)
      expect(end.scrollTop, `${label}: scrolled`).toBeGreaterThan(0)
      const origin = await viewOrigin(window)
      const bottom = Math.max(...(await shownPages(window)).map((p) => p.box.y + p.box.height))
      withinPx(bottom - origin.top + origin.scrollTop + 24, end.scrollHeight, 1, `${label}: last page's bottom + 24`)
      await window.evaluate(`document.querySelector('[data-testid="book-view"]').scrollTop = 0`)
    }

    for (const direction of DIRECTIONS) {
      await setDirection(window, direction)
      await setCurrentPage(window, 2)
      await expectShown(window, [2, 3])
      await clickZoom(window, 'Fit spread')
      await waitRendered(window, 2)
      await blur(window)

      // F-003's layout, recorded before: inside the area, centered, nothing to scroll.
      const area = await readingArea(window)
      const fitBefore = await shownPages(window)
      for (const n of [2, 3]) {
        const canvas = pageOf(fitBefore, n).canvas
        expect(canvas, `${direction}: page ${n} has a canvas`).not.toBeNull()
        if (canvas) expectInside(canvas, area, `${direction}: fit spread, page ${n}`)
      }
      expectHorizontallyCentered(fitBefore.map((p) => p.box), area, `${direction}: fit spread`)
      const fitState = await scrollState(window)
      expect(fitState.scrollHeight, `${direction}: fit spread has nothing to scroll`).toBeLessThanOrEqual(
        fitState.clientHeight + 1
      )

      await checkFitWidth(`${direction} wide`, [2, 3])

      // Back to fit spread: the same boxes as before (F-003 AC-5).
      await clickZoom(window, 'Fit spread')
      await expectFitPressed(window, 'Fit spread')
      await expect.poll(async () => (await getZoom(window)).mode).toBe('fit-spread')
      await waitRendered(window, 2)
      const fitAfter = await shownPages(window)
      for (const n of [2, 3]) {
        const before = pageOf(fitBefore, n).box
        const after = pageOf(fitAfter, n).box
        withinPx(after.x, before.x, 1, `${direction}: page ${n} x`)
        withinPx(after.y, before.y, 1, `${direction}: page ${n} y`)
        withinPx(after.width, before.width, 1, `${direction}: page ${n} width`)
        withinPx(after.height, before.height, 1, `${direction}: page ${n} height`)
      }
      const fitAgain = await scrollState(window)
      expect(fitAgain.scrollHeight, `${direction}: nothing to scroll again`).toBeLessThanOrEqual(
        fitAgain.clientHeight + 1
      )
    }

    // A narrow window shows one page: "Fit width" fits that page.
    // 800 x 800, not 900: at 900 the page fits exactly (804 vs 804, plan's stable scrollbar
    // gutter), and the "tall enough to scroll" check would mean nothing.
    await setContentSize(app, 800, 800)
    await expectInnerSize(window, 800, 800)
    for (const direction of DIRECTIONS) {
      await setDirection(window, direction)
      await clickZoom(window, 'Fit spread')
      await setCurrentPage(window, 2)
      await expect.poll(() => bookViewMode(window)).toBe('single')
      await expectShown(window, [2])
      await waitRendered(window, 1)
      await checkFitWidth(`${direction} narrow`, [2])
      const shown = await shownPages(window)
      expect(shown, `${direction}: one page`).toHaveLength(1)
    }
    await expectNoPageErrors(launches[0])
    await expectBlocked(app)
  })

  /** Sizes the window (1700 wide) until the fit-spread effective zoom is `target`. */
  async function sizeWindowForPercent(app: ElectronApplication, window: Page, target: number) {
    let height = 1000
    for (let i = 0; i < 14; i++) {
      await setContentSize(app, 1700, height)
      await expectInnerSize(window, 1700, height)
      await nextFrames(window)
      await waitRendered(window, 2)
      const percent = (await getZoom(window)).percent
      if (percent === target) return
      if (percent === null) throw new Error('no spread is shown')
      const area = await readingArea(window)
      const availableHeight = area.height - 48
      const change = Math.round((availableHeight * (target - percent)) / percent)
      height += change === 0 ? Math.sign(target - percent) : change
    }
    throw new Error(`Could not size the window for an effective ${target}%.`)
  }

  test('F006_AC2_zoomStepsIndicatorAndCanvasPixels', async () => {
    test.setTimeout(480_000)
    const dpr = 1.5
    const { app, window } = await launch({ args: [`--force-device-scale-factor=${dpr}`] })
    expect(await openPath(window, book(JAVA_PRECISELY))).toBe('opened')
    await inViewMenu(window, () => expect(zoomButton(window, 'Zoom in')).toBeVisible({ timeout: 10_000 }))
    await setCurrentPage(window, 2)
    await expectShown(window, [2, 3])
    await sizeWindowForPercent(app, window, 87)

    // Tooltips and the indicator at fit spread.
    await inViewMenu(window, () => expect(zoomButton(window, 'Zoom in')).toHaveAttribute('title', 'Zoom in (Ctrl+=)'))
    await inViewMenu(window, () => expect(zoomButton(window, 'Zoom out')).toHaveAttribute('title', /Ctrl\+-/))
    await inViewMenu(window, () => expect(zoomButton(window, 'Fit spread')).toHaveAttribute('title', /Ctrl\+0/))
    await expectZoomText(window, '87%')
    await inViewMenu(window, () => expect(zoomGroup(window).locator('[title="Fit spread · 87%"]')).toHaveCount(1))
    await inViewMenu(window, () => expect(zoomButton(window, 'Fit spread')).toHaveAttribute('aria-pressed', 'true'))
    expect(await getZoom(window)).toEqual({ mode: 'fit-spread', percent: 87 })
    await waitRendered(window, 2)
    const fitBoxes = await shownPages(window)

    // Above fit (F-032, amended): the first canvas is the zoom-independent backdrop (at most 2 MP) and the
    // detail canvas holds round(region x dpr) pixels, covering what is visible, at most 16 MP.
    const expectCanvasPixels = async (label: string, aboveFit = false) => {
      await waitRendered(window, 2)
      const sizes = await shownCanvasSizes(window)
      expect(sizes, label).toHaveLength(2)
      if (aboveFit) {
        for (const s of sizes) {
          expect(s.pixelWidth * s.pixelHeight, `${label}: page ${s.page} backdrop is at most 2,000,000 pixels`).toBeLessThanOrEqual(2_000_000)
          await expectDetailSharp(window, s.page, label, 30_000)
          const detail = (await pageDrawing(window, s.page)).detail
          expect(detail, `${label}: page ${s.page} has a detail canvas`).not.toBeNull()
          expect((detail?.pixelWidth ?? 0) * (detail?.pixelHeight ?? 0), `${label}: page ${s.page} detail is at most 16,777,216 pixels`).toBeLessThanOrEqual(CANVAS_CAP)
        }
        return
      }
      for (const s of sizes) {
        const wantWidth = Math.max(1, Math.round(s.cssWidth * dpr))
        const wantHeight = Math.max(1, Math.round(s.cssHeight * dpr))
        if (wantWidth * wantHeight <= CANVAS_CAP) {
          // Under the 16 MP cap (AC-8): exactly round(css x dpr).
          expect(s.pixelWidth, `${label}: page ${s.page} pixel width`).toBe(wantWidth)
          expect(s.pixelHeight, `${label}: page ${s.page} pixel height`).toBe(wantHeight)
        } else {
          // Over it: the largest scale under the cap, aspect ratio kept (within a pixel).
          const area = s.pixelWidth * s.pixelHeight
          expect(area, `${label}: page ${s.page} area is capped`).toBeLessThanOrEqual(CANVAS_CAP)
          expect(area, `${label}: page ${s.page} uses the cap`).toBeGreaterThan(CANVAS_CAP * 0.99)
          withinPx(
            s.pixelWidth / s.pixelHeight,
            wantWidth / wantHeight,
            0.001,
            `${label}: page ${s.page} aspect ratio`
          )
        }
      }
    }
    await expectCanvasPixels('fit spread 87%')

    // One step, watched: every shown page is rendered or has a visible stale canvas, never blank.
    await blur(window)
    await watchNeverBlank(window)
    await window.keyboard.press('Control+=')
    await expect.poll(async () => (await getZoom(window)).percent, { timeout: 20_000 }).toBe(90)
    await expectZoomText(window, '90%')
    expect((await getZoom(window)).mode).toBe('percent')
    await expectCanvasPixels('90%', true)
    const report = await neverBlankReport(window)
    expect(report.sawLoading, 'the step went through a loading state').toBe(true)
    expect(report.violations, 'a shown page went blank').toEqual([])
    await inViewMenu(window, () => expect(zoomButton(window, 'Fit spread')).toHaveAttribute('aria-pressed', 'false'))
    await inViewMenu(window, () => expect(zoomButton(window, 'Fit width')).toHaveAttribute('aria-pressed', 'false'))

    // Up to 400 %: each step is the next one, with the right canvas size.
    const up = [100, 110, 125, 150, 175, 200, 250, 300, 400]
    for (const percent of up) {
      await blur(window)
      await window.keyboard.press('Control+=')
      await expect.poll(async () => (await getZoom(window)).percent, { timeout: 20_000 }).toBe(percent)
      await expectZoomText(window, `${percent}%`)
      await expectCanvasPixels(`${percent}%`, true) // the fit spread is 87%: every step up is above fit
    }
    await inViewMenu(window, () => expect(zoomButton(window, 'Zoom in')).toBeDisabled())
    await inViewMenu(window, () => expect(zoomButton(window, 'Zoom out')).toBeEnabled())
    await window.keyboard.press('Control+=')
    await window.waitForTimeout(400)
    expect(await getZoom(window)).toEqual({ mode: 'percent', percent: 400 })
    await expectZoomText(window, '400%')

    // Down to 25 %.
    const down = [300, 250, 200, 175, 150, 125, 110, 100, 90, 75, 67, 50, 33, 25]
    for (const percent of down) {
      await blur(window)
      await window.keyboard.press('Control+-')
      await expect.poll(async () => (await getZoom(window)).percent, { timeout: 20_000 }).toBe(percent)
      await expectZoomText(window, `${percent}%`)
      await expectCanvasPixels(`${percent}%`, percent > 87)
    }
    await inViewMenu(window, () => expect(zoomButton(window, 'Zoom out')).toBeDisabled())
    await inViewMenu(window, () => expect(zoomButton(window, 'Zoom in')).toBeEnabled())
    await window.keyboard.press('Control+-')
    await window.waitForTimeout(400)
    expect(await getZoom(window)).toEqual({ mode: 'percent', percent: 25 })

    // The menu's buttons work like the keys.
    await clickZoom(window, 'Zoom in')
    await expect.poll(async () => (await getZoom(window)).percent).toBe(33)

    // Ctrl+0: back to fit spread, the same layout as before.
    await blur(window)
    await window.keyboard.press('Control+0')
    await expect.poll(async () => (await getZoom(window)).mode).toBe('fit-spread')
    await expectZoomText(window, '87%')
    await inViewMenu(window, () => expect(zoomButton(window, 'Fit spread')).toHaveAttribute('aria-pressed', 'true'))
    await expectCanvasPixels('fit spread again')
    const fitAgain = await shownPages(window)
    for (const n of [2, 3]) {
      const before = pageOf(fitBoxes, n).box
      const after = pageOf(fitAgain, n).box
      withinPx(after.x, before.x, 1, `page ${n} x`)
      withinPx(after.width, before.width, 1, `page ${n} width`)
      withinPx(after.height, before.height, 1, `page ${n} height`)
    }
    expect((await getOpenBook(window))?.currentPage).toBe(2)
    await expectNoPageErrors(launches[0])
    await expectBlocked(app)
  })

  test('F006_AC8_onlyShownSpreadDrawnAndCanvasCappedAt400', async () => {
    test.setTimeout(300_000)
    const dpr = 1.5
    const { app, window } = await launch({ args: [`--force-device-scale-factor=${dpr}`] })
    expect(await openPath(window, book(JAVA_PRECISELY))).toBe('opened')
    await inViewMenu(window, () => expect(zoomButton(window, 'Zoom in')).toBeVisible({ timeout: 10_000 }))
    await setCurrentPage(window, 2)
    await expectShown(window, [2, 3])
    await setContentSize(app, 1700, 1000)
    await expectInnerSize(window, 1700, 1000)

    // Fit spread: the +-1 spread window is on (F-024).
    await waitWindowIdle(window, [1, 2, 3, 4, 5])

    // 100 %: the box size the 400 % box must be 4 times as large as.
    await zoomToPercent(window, 100)
    await waitRendered(window, 2)
    const at100 = await shownCanvasSizes(window)
    expect(at100).toHaveLength(2)

    await zoomToPercent(window, 400)
    await expectZoomText(window, '400%')
    await expectShown(window, [2, 3])
    await waitRendered(window, 2)
    // Only the shown spread is drawn, and it stays so (no late neighbour render).
    await waitWindowIdle(window, [2, 3])
    await window.waitForTimeout(2000)
    expect(await renderedPages(window), 'only the shown spread is drawn at 400%').toEqual([2, 3])

    const at400 = await shownCanvasSizes(window)
    expect(at400).toHaveLength(2)
    for (const s of at400) {
      const before = at100.find((c) => c.page === s.page)
      expect(before, `page ${s.page} was shown at 100%`).toBeDefined()
      if (!before) continue
      withinPx(s.cssWidth, before.cssWidth * 4, 2, `page ${s.page}: box keeps the 400% width`)
      withinPx(s.cssHeight, before.cssHeight * 4, 2, `page ${s.page}: box keeps the 400% height`)
      // F-032 (amended): the first canvas is the backdrop, at most 2 MP and far below css x dpr; the detail
      // canvas holds round(region x dpr) pixels (no 16 MP softening) and at most 16,777,216.
      const pixels = s.pixelWidth * s.pixelHeight
      expect(pixels, `page ${s.page}: backdrop at most 2,000,000 pixels`).toBeLessThanOrEqual(2_000_000)
      expect(s.pixelWidth, `page ${s.page}: backdrop is below css x dpr`).toBeLessThan(s.cssWidth * dpr - 1)
      await expectDetailSharp(window, s.page, `page ${s.page} at 400%`, 30_000)
      const detail = (await pageDrawing(window, s.page)).detail
      expect(detail, `page ${s.page}: a detail canvas`).not.toBeNull()
      expect((detail?.pixelWidth ?? 0) * (detail?.pixelHeight ?? 0), `page ${s.page}: detail at most 16,777,216 pixels`).toBeLessThanOrEqual(CANVAS_CAP)
    }

    // A turn: the next spread draws, never blank (stale drawing rule), still only the shown one.
    await blur(window)
    await watchNeverBlank(window)
    await window.keyboard.press('PageDown')
    await expectShown(window, [4, 5])
    await waitRendered(window, 2)
    await waitWindowIdle(window, [4, 5])
    await window.waitForTimeout(1500)
    expect(await renderedPages(window), 'after the turn only [4, 5] is drawn').toEqual([4, 5])
    const report = await neverBlankReport(window)
    expect(report.violations, 'a shown page went blank on the turn').toEqual([])

    // Back at fit spread: the +-1 window returns.
    await blur(window)
    await window.keyboard.press('Control+0')
    await expect.poll(async () => (await getZoom(window)).mode).toBe('fit-spread')
    await waitWindowIdle(window, [2, 3, 4, 5, 6, 7])
    await expectNoPageErrors(launches[0])
    await expectBlocked(app)
  })

  test('F006_AC3_electronZoomNeverActs', async () => {
    test.setTimeout(240_000)
    const { app, window } = await launch()

    // No book open: the Library is the start screen, the zoom controls are hidden, and nothing zooms.
    await expect(rail(window)).toBeVisible({ timeout: 10_000 })
    await expect(railButton(window, 'View'), 'no book: no View button').toHaveCount(0)
    await expect(zoomButton(window, 'Zoom in')).toHaveCount(0)
    await expect(zoomButton(window, 'Zoom out')).toHaveCount(0)
    await expect(zoomGroup(window)).toHaveCount(0)
    const toolbarBefore = await toolbarBox(window)
    await ctrlWheel(window, -100, 10)
    await window.keyboard.press('Control+=')
    await window.keyboard.press('Control+0')
    await window.waitForTimeout(300)
    expect(await electronZoomFactor(app), 'no book: zoom factor').toBe(1)
    expect(await visualViewportScale(window), 'no book: visual viewport').toBe(1)
    expect(await toolbarBox(window), 'no book: toolbar box').toEqual(toolbarBefore)
    await expect(zoomGroup(window), 'no book: no zoom group, so no indicator').toHaveCount(0)

    // A book open, and a second one loading slowly: the page and the canvas keep their sizes.
    expect(await openPath(window, book(WALPOLA))).toBe('opened')
    await setCurrentPage(window, 2)
    await expectShown(window, [2, 3])
    await waitRendered(window, 2)
    await blur(window)
    const zoomBefore = await getZoom(window)
    expect(zoomBefore.mode).toBe('fit-spread')
    const pagesBefore = await shownPages(window)
    const toolbarWithBook = await toolbarBox(window)

    await setReadDelay(app, 4_000)
    const opening = openPath(window, book(JAVA_PRECISELY))
    await expect(window.getByTestId('loading-indicator')).toBeVisible({ timeout: 10_000 })
    await expectZoomEnabled(window, 'Zoom in', false)
    await ctrlWheel(window, -100, 10)
    await window.keyboard.press('Control+=')
    await window.waitForTimeout(300)
    expect(await electronZoomFactor(app), 'loading: zoom factor').toBe(1)
    expect(await visualViewportScale(window), 'loading: visual viewport').toBe(1)
    expect(await toolbarBox(window), 'loading: toolbar box').toEqual(toolbarWithBook)
    expect(await getZoom(window), 'loading: zoom state').toEqual(zoomBefore)
    const pagesLoading = await shownPages(window)
    expect(pagesLoading.map((p) => p.page)).toEqual(pagesBefore.map((p) => p.page))
    for (const before of pagesBefore) {
      const now = pageOf(pagesLoading, before.page)
      expect(now.box, `loading: page ${before.page} box`).toEqual(before.box)
      expect(now.canvas, `loading: page ${before.page} canvas`).toEqual(before.canvas)
    }
    expect(await opening).toBe('opened')
    await setReadDelay(app, 0)

    // A book open: 3 x Ctrl + wheel of -40 is exactly one step in; Chromium's zoom stays off.
    await expectShown(window, [1])
    await waitRendered(window, 1)
    await blur(window)
    const start = await getZoom(window)
    expect(start.mode).toBe('fit-spread')
    const wantPercent = stepAbove(start.percent ?? Number.NaN)
    expect(wantPercent, 'a step above the start').not.toBeNull()
    await ctrlWheel(window, -40, 3)
    await expect
      .poll(() => getZoom(window), { timeout: 20_000, message: 'one step in after 3 x -40' })
      .toEqual({ mode: 'percent', percent: wantPercent })
    await window.waitForTimeout(300)
    expect(await getZoom(window), 'still exactly one step').toEqual({ mode: 'percent', percent: wantPercent })
    expect(await electronZoomFactor(app), 'open: zoom factor').toBe(1)
    expect(await visualViewportScale(window), 'open: visual viewport').toBe(1)
    await expectNoPageErrors(launches[0])
    await expectBlocked(app)
  })

  test('ADV19_everyScrollingAreaHasTheThemedScrollbar', async () => {
    const { window } = await launch()
    const read = (sel: string): Promise<{ color: string; width: string } | null> =>
      window.evaluate(
        `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null;
          const s = getComputedStyle(e); return { color: s.scrollbarColor, width: s.scrollbarWidth } })()`
      ) as Promise<{ color: string; width: string } | null>
    // One rule on every element: a stand-in scrolling box stands for Library, Contents, Highlights, Settings.
    await window.evaluate(
      `(() => { const d = document.createElement('div'); d.id = 'probe-scroll'; d.style.overflowY = 'auto'; document.body.appendChild(d) })()`
    )
    for (const sel of ['#probe-scroll']) {
      const got = await read(sel)
      expect(got, `${sel} exists`).not.toBeNull()
      expect(got?.width, `${sel}: thin scrollbar`).toBe('thin')
      expect(got?.color, `${sel}: token colours, not the system's`).not.toBe('auto')
    }
  })

  test('F006_AC6_defaultZoomFromSettings', async () => {
    test.setTimeout(240_000)
    const userDataDir = await makeUserDataDir()
    const settingsFile = join(storageFolder(userDataDir), 'settings.json')
    await writeStorageFile(
      userDataDir,
      'settings.json',
      JSON.stringify({ schemaVersion: 1, theme: 'light', defaultZoom: 'fit-width' })
    )
    const first = await launch({ userDataDir })
    expect(await openPath(first.window, generated('two-pages.pdf'))).toBe('opened')
    await inViewMenu(first.window, () => expect(zoomButton(first.window, 'Fit width')).toBeVisible({ timeout: 10_000 }))
    await expect.poll(async () => (await getZoom(first.window)).mode).toBe('fit-width')
    await inViewMenu(first.window, () => expect(zoomButton(first.window, 'Fit width')).toHaveAttribute('aria-pressed', 'true'))

    // Zoom to 150 %, then open another book: fit width again; the file still says "fit-width".
    await blur(first.window)
    await zoomToPercent(first.window, 150)
    expect(await getZoom(first.window)).toEqual({ mode: 'percent', percent: 150 })
    expect(await openPath(first.window, book(JAVA_PRECISELY))).toBe('opened')
    await expect.poll(async () => (await getZoom(first.window)).mode).toBe('fit-width')
    await inViewMenu(first.window, () => expect(zoomButton(first.window, 'Fit width')).toHaveAttribute('aria-pressed', 'true'))
    await first.window.waitForTimeout(500)
    const saved = JSON.parse(await readFile(settingsFile, 'utf8')) as Record<string, unknown>
    expect(saved['defaultZoom']).toBe('fit-width')
    await expectBlocked(first.app)
    await first.close({ keepUserData: true })

    // An invalid value means fit spread.
    await writeFile(
      settingsFile,
      JSON.stringify({ schemaVersion: 1, theme: 'light', defaultZoom: 'huge' }),
      'utf8'
    )
    const second = await launch({ userDataDir })
    expect(await openPath(second.window, generated('two-pages.pdf'))).toBe('opened')
    await inViewMenu(second.window, () => expect(zoomButton(second.window, 'Fit spread')).toBeVisible({ timeout: 10_000 }))
    await expect.poll(async () => (await getZoom(second.window)).mode).toBe('fit-spread')
    await inViewMenu(second.window, () => expect(zoomButton(second.window, 'Fit spread')).toHaveAttribute('aria-pressed', 'true'))
    await expectBlocked(second.app)
  })
})
