import { expect, test, type Page } from '@playwright/test'
import { SERIAL } from './helpers/serial'
import {
  expectInnerSize,
  expectNoPageErrors,
  expectShown,
  setContentSize,
  shownPages,
  waitRendered
} from './helpers/book-spread'
import { BOOK_PAGES, book, generated } from './helpers/fixtures'
import { launchApp, requests, type LaunchedApp } from './helpers/launch'
import {
  backKey,
  blur,
  dispatchKeys,
  forwardKey,
  goToInput,
  indicator,
  setDirection
} from './helpers/navigation'
import { getOpenBook, openPath, setCurrentPage } from './helpers/open-book'
import {
  canvasLog,
  logMark,
  openUntilCoverRendered,
  pageKind,
  pressEnterTimed,
  renderedMax,
  waitShownRendered,
  waitWindowIdle,
  watchCanvasLog,
  watchRenderedMax,
  workingSetByType,
  workingSetMB,
  writeResult,
  type WorkingSetByType,
  type CoverTiming
} from './helpers/render-window'

const DEEPWORK = 'DeepWork.pdf'
const JAVABOOK = 'javabook.pdf'
const BUDDHA = 'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf'
const JAVA_PRECISELY = 'java precisely.pdf'
const DIRECTIONS = ['ltr', 'rtl'] as const
type Direction = (typeof DIRECTIONS)[number]

const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i)

/** A fresh app, device scale factor 1 (launchApp's default), a 1600 x 900 content area. */
async function launchSized(): Promise<LaunchedApp> {
  // F-020: the default is 'auto'; these tests don't test OCR, so it stays off
  const launched = await launchApp({ ocr: 'off' })
  await setContentSize(launched.app, 1600, 900)
  await expectInnerSize(launched.window, 1600, 900)
  return launched
}

/** Every test ends with these: no blocked request, no error placeholder, no console error. */
async function expectCleanFinish(launched: LaunchedApp) {
  expect((await requests(launched.app)).blocked).toEqual([])
  await expectNoPageErrors(launched)
}

/**
 * One key press that turns to `pages`. The canvases of `pages` were already rendered at the mark
 * (before the press), and the log after the mark never records `loading` for them. Then waits so
 * that presses are at least 500 ms apart.
 */
async function pressToPrerendered(window: Page, key: string, pages: number[], gapMs = 500) {
  const mark = await logMark(window)
  for (const page of pages) {
    expect(mark.last[page], `page ${page} before pressing ${key}`).toBe('rendered')
  }
  await window.keyboard.press(key)
  await expectShown(window, pages)
  await window.waitForTimeout(gapMs)
  const after = await canvasLog(window, mark.length)
  for (const page of pages) {
    const entries = after.filter((entry) => entry.page === page)
    expect(
      entries.map((entry) => entry.state),
      `page ${page} after pressing ${key}`
    ).not.toContain('loading')
    // The observer did see the page shown and rendered: this is not an empty log.
    expect(
      entries.some((entry) => entry.shown && entry.state === 'rendered'),
      `page ${page} was seen shown and rendered`
    ).toBe(true)
  }
}

test.describe('smooth paging and memory', SERIAL, () => {
  let launched: LaunchedApp

  test.beforeEach(async () => {
    launched = await launchSized()
  })
  test.afterEach(async () => {
    await launched.close()
  })

  test('F024_AC1_turnsArePrerendered_bothDirections', async () => {
    test.setTimeout(180_000)
    const { window } = launched
    expect(await openPath(window, book(DEEPWORK))).toBe('opened')
    await waitRendered(window, 1)
    await watchCanvasLog(window)

    for (const direction of DIRECTIONS) {
      await setDirection(window, direction)
      await setCurrentPage(window, 2)
      await expectShown(window, [2, 3])
      await waitWindowIdle(window, range(1, 5))

      const forward = forwardKey(direction)
      const back = backKey(direction)
      for (const pages of [[4, 5], [6, 7], [8, 9], [10, 11], [12, 13], [14, 15]]) {
        await pressToPrerendered(window, forward, pages)
      }
      for (const pages of [[12, 13], [10, 11], [8, 9], [6, 7], [4, 5], [2, 3]]) {
        await pressToPrerendered(window, back, pages)
      }
    }
    await expectCleanFinish(launched)
  })

  // Every text measurement lays the document out again if the page changed since the last one. A
  // layer built in the page froze the app for seconds on a busy PC (one layout per piece of text).
  test('F024_textLayerIsMeasuredOffThePage', async () => {
    test.setTimeout(120_000)
    const { window } = launched
    expect(await openPath(window, book(DEEPWORK))).toBe('opened')
    await waitRendered(window, 1)
    await window.evaluate(`(() => {
      const counts = (window.__measured = { calls: 0, halfBuilt: 0 })
      const measureText = CanvasRenderingContext2D.prototype.measureText
      CanvasRenderingContext2D.prototype.measureText = function (text) {
        counts.calls += 1
        // A finished layer ends with .endOfContent.
        for (const layer of document.querySelectorAll('.textLayer')) {
          if (layer.childElementCount > 0 && layer.querySelector('.endOfContent') === null) counts.halfBuilt += 1
        }
        return measureText.call(this, text)
      }
    })()`)
    await setCurrentPage(window, 20)
    await expectShown(window, [20, 21])
    await expect(window.locator('.textLayer .endOfContent')).toHaveCount(2)
    const measured = (await window.evaluate('window.__measured')) as { calls: number; halfBuilt: number }
    expect(measured.calls).toBeGreaterThan(10)
    expect(measured.halfBuilt).toBe(0)
    await expectCleanFinish(launched)
  })

  test('F024_AC2_atMostSixRenderedShownFirstAndFreed', async () => {
    test.setTimeout(120_000)
    const { window } = launched
    expect(await openPath(window, book(JAVABOOK))).toBe('opened')
    await waitRendered(window, 1)
    await watchRenderedMax(window)
    await watchCanvasLog(window)

    // A handle to page 1's canvas element.
    await window.evaluate(`window.__page1Canvas = document.querySelector(
      '[data-testid="book-view"] [data-page-number="1"] canvas')`)
    expect(await window.evaluate(`!!window.__page1Canvas`)).toBe(true)

    for (let press = 0; press < 4; press++) {
      await window.keyboard.press('ArrowRight')
      await window.waitForTimeout(300)
    }
    await expectShown(window, [8, 9])
    const freed = await window.evaluate(`(() => {
      const canvas = window.__page1Canvas
      return !canvas.isConnected || (canvas.width === 0 && canvas.height === 0)
    })()`)
    expect(freed, 'page 1 left the window: its canvas is removed or 0 x 0').toBe(true)

    // A jump: the shown spread renders before any neighbour.
    const mark = await logMark(window)
    await setCurrentPage(window, 700)
    await expectShown(window, [700, 701])
    await waitWindowIdle(window, range(698, 703))
    const log = await canvasLog(window, mark.length)
    const firstRendered = (page: number): number => {
      const times = log
        .filter((entry) => entry.page === page && entry.state === 'rendered')
        .map((entry) => entry.t)
      if (times.length === 0) throw new Error(`page ${page} never rendered after the jump`)
      return Math.min(...times)
    }
    const shownDone = Math.max(firstRendered(700), firstRendered(701))
    for (const neighbour of [698, 699, 702, 703]) {
      expect(
        firstRendered(neighbour) - shownDone,
        `page ${neighbour} rendered before the shown spread was done`
      ).toBeGreaterThanOrEqual(0)
    }

    expect(await renderedMax(window), 'most pages rendered at once').toBeLessThanOrEqual(6)
    await expectCleanFinish(launched)
  })

  test('F024_AC2_returnJumpShownFirst', async () => {
    test.setTimeout(120_000)
    const { window } = launched
    expect(await openPath(window, book(DEEPWORK))).toBe('opened')
    await waitRendered(window, 1)
    await watchCanvasLog(window)
    await blur(window)

    /** After the mark: each neighbour's render starts after the shown pages have rendered. */
    const expectNeighboursAfterShown = async (
      from: number,
      shown: number[],
      neighbours: number[]
    ) => {
      const log = await canvasLog(window, from)
      const times = (page: number, state: string) =>
        log.filter((entry) => entry.page === page && entry.state === state).map((entry) => entry.t)
      const shownDone = Math.max(
        ...shown.map((page) => {
          const rendered = times(page, 'rendered')
          if (rendered.length === 0) throw new Error(`page ${page} never rendered`)
          return Math.min(...rendered)
        })
      )
      for (const page of neighbours) {
        const started = times(page, 'started')
        expect(started.length, `page ${page} was rendered again`).toBeGreaterThan(0)
        expect(
          Math.min(...started) - shownDone,
          `page ${page} started ${shownDone - Math.min(...started)} ms before the shown spread was rendered`
        ).toBeGreaterThanOrEqual(0)
      }
    }

    // End, then Home: the cover and its neighbours were visited before.
    await window.keyboard.press('End')
    await waitWindowIdle(window, [188, 189, 190])
    let mark = await logMark(window)
    await window.keyboard.press('Home')
    await expectShown(window, [1])
    await waitWindowIdle(window, range(1, 3))
    await expectNeighboursAfterShown(mark.length, [1], [2, 3])

    // A mid-book spread visited, left, and come back to.
    await setCurrentPage(window, 100)
    await waitWindowIdle(window, range(98, 103))
    await window.keyboard.press('End')
    await waitWindowIdle(window, [188, 189, 190])
    mark = await logMark(window)
    await setCurrentPage(window, 100)
    await expectShown(window, [100, 101])
    await waitWindowIdle(window, range(98, 103))
    await expectNeighboursAfterShown(mark.length, [100, 101], [98, 99, 102, 103])
    await expectCleanFinish(launched)
  })

  test('F024_AC3_memoryFlatOver300Spreads @slow', async () => {
    test.setTimeout(15 * 60_000)
    const { app, window } = launched
    expect(await openPath(window, book(JAVABOOK))).toBe('opened')
    await waitRendered(window, 1)
    await blur(window)

    const samples: Array<{ spread: number; page: number; mb: number; byType: WorkingSetByType }> = []
    const offsets: number[] = []
    let done = 0
    try {
      for (const target of [10, 50, 100, 150, 200, 250, 300]) {
        const events = Array.from({ length: target - done }, (_, i) => ({
          key: 'ArrowRight',
          repeat: false,
          atMs: i * 250
        }))
        offsets.push(...(await dispatchKeys(window, events)))
        done = target
        await expect
          .poll(async () => (await getOpenBook(window))?.currentPage, { timeout: 15_000 })
          .toBe(2 * target)
        await waitWindowIdle(window, range(2 * (target - 1), 2 * (target + 1) + 1))
        const { total, byType } = await workingSetByType(app) // F-032 AC-6: the per-process split
        samples.push({ spread: target, page: 2 * target, mb: total, byType })
      }
    } finally {
      await writeResult('memory', { samples, pressOffsetsMs: offsets })
    }

    for (const sample of samples) {
      expect(sample.mb, `working set after spread ${sample.spread}`).toBeLessThan(1024)
    }
    // Memory levels off: Chromium's graphics process warms up once (about 180 MB by spread 100),
    // so the baseline is spread 100, not spread 10.
    const at100 = samples.find((sample) => sample.spread === 100)
    if (!at100) throw new Error('no sample at spread 100')
    const growth = samples[samples.length - 1].mb - at100.mb
    expect(
      growth,
      `growth from spread 100 to spread 300 (MB): ${JSON.stringify(samples)}`
    ).toBeLessThanOrEqual(50)
    await expectCleanFinish(launched)
  })

  test('F024_edge_productionCspAllowsWasmNotEval', async () => {
    test.setTimeout(60_000)
    const { window } = launched
    const policy = (await window.evaluate(
      `document.querySelector('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')`
    )) as string
    const scriptSrc = policy.split(';').map((part) => part.trim()).find((part) => part.startsWith('script-src '))
    expect(scriptSrc).toBeDefined()
    expect(scriptSrc).toContain("'wasm-unsafe-eval'")
    expect(policy).not.toMatch(/(?<!wasm-)'unsafe-eval'/)

    // Probes run from page code (a timer callback): code run straight from the DevTools protocol
    // is let past the CSP and would say nothing. WebAssembly compiles; eval and Function stay blocked.
    const probes = (await window.evaluate(`new Promise((resolve) => setTimeout(() => {
      const attempt = (fn) => { try { fn(); return 'ok' } catch (error) { return error.name } }
      resolve({
        wasm: attempt(() => new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]))),
        eval: attempt(() => (0, eval)('1 + 1')),
        newFunction: attempt(() => new Function('return 1')())
      })
    }, 0))`)) as { wasm: string; eval: string; newFunction: string }
    expect(probes).toEqual({ wasm: 'ok', eval: 'EvalError', newFunction: 'EvalError' })

    // JPX pages decode through WebAssembly: the Spring cover renders (no time limit here).
    expect(await openPath(window, book('Build+Your+API+with+Spring.pdf'))).toBe('opened')
    await waitShownRendered(window, 1, 30_000)
    await expectCleanFinish(launched)
  })

  test('F024_AC4_goTo1200Within1s', async () => {
    test.setTimeout(120_000)
    const { app, window } = launched
    expect(await openPath(window, book(JAVABOOK))).toBe('opened')
    await waitRendered(window, 1)
    await watchCanvasLog(window)

    // The indicator shows once the page labels have arrived (go-to tries labels first, D19).
    await expect(indicator(window)).toBeVisible()
    await window.keyboard.press('Control+g')
    await expect(goToInput(window)).toBeFocused()
    await goToInput(window).fill('1200')
    const enterAt = await pressEnterTimed(window)

    // The label "1200" is page 1235 of javabook.pdf; the spread shown is [1234, 1235].
    await expectShown(window, [1234, 1235])
    expect((await getOpenBook(window))?.currentPage).toBe(1235)
    await waitRendered(window, 2)

    const log = await canvasLog(window)
    const fromEnter: Record<number, number> = {}
    for (const page of [1234, 1235]) {
      const first = log.find(
        (entry) => entry.page === page && entry.state === 'rendered' && entry.t >= enterAt
      )
      if (!first) throw new Error(`page ${page} has no rendered entry after the Enter key`)
      fromEnter[page] = first.t - enterAt
    }
    const mb = await workingSetMB(app)
    await writeResult('goto', { msFromEnter: fromEnter, workingSetMB: mb })
    for (const page of [1234, 1235]) {
      expect(fromEnter[page], `page ${page}: ms from Enter to rendered`).toBeLessThanOrEqual(1000)
    }
    expect(mb, 'working set (MB)').toBeLessThan(1024)
    await expectCleanFinish(launched)
  })

  test('F024_AC6_pageKindsThroughHook', async () => {
    test.setTimeout(120_000)
    const { window } = launched
    const kinds = async (count: number) => {
      const result: string[] = []
      for (let n = 1; n <= count; n++) result.push(await pageKind(window, n))
      return result
    }
    await watchCanvasLog(window)

    expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
    expect(await kinds(2)).toEqual(['text', 'text'])

    expect(await openPath(window, generated('mixed-scanned.pdf'))).toBe('opened')
    expect(await kinds(6)).toEqual(['text', 'text', 'scanned', 'scanned', 'text', 'scanned'])

    // scanned.pdf: every page is scanned, and a canvas is never rendered without that kind (the
    // first-paint hand-off to F-005's filter).
    // The previous book's neighbours must be done, or their entries land after the mark.
    await waitWindowIdle(window, range(1, 3))
    const mark = await logMark(window)
    expect(await openPath(window, generated('scanned.pdf'))).toBe('opened')
    expect((await getOpenBook(window))?.pageCount).toBe(6)
    expect(await kinds(6)).toEqual(Array(6).fill('scanned'))
    await waitRendered(window, 1)
    await setCurrentPage(window, 2)
    await waitWindowIdle(window, range(1, 5))
    const rendered = (await canvasLog(window, mark.length)).filter(
      (entry) => entry.state === 'rendered'
    )
    expect(rendered.length).toBeGreaterThan(0)
    for (const entry of rendered) {
      expect(entry.kind, `page ${entry.page} was rendered with its kind`).toBe('scanned')
    }
    await expectCleanFinish(launched)
  })

  test('F024_AC7_scannedTurnsPrerendered_bothDirections', async () => {
    test.setTimeout(180_000)
    const { window } = launched
    await watchCanvasLog(window)
    for (const name of ['scanned.pdf', 'mixed-scanned.pdf']) {
      expect(await openPath(window, generated(name)), name).toBe('opened')
      await waitRendered(window, 1)
      for (const direction of DIRECTIONS) {
        await setDirection(window, direction)
        await setCurrentPage(window, 2)
        await expectShown(window, [2, 3])
        await waitWindowIdle(window, range(1, 5))
        await pressToPrerendered(window, forwardKey(direction), [4, 5])
        await pressToPrerendered(window, backKey(direction), [2, 3])
      }
    }
    await expectCleanFinish(launched)
  })
})

interface BookTiming extends CoverTiming {
  book: string
  direction: Direction
}

/**
 * AC-5 for one book and one direction, in a fresh app: page 1 rendered within 3 s of the open
 * call; End shows the last page rendered with no error placeholder; Home shows [1] rendered; no
 * blocked request. A missed time is recorded and fails the test at its end, so a full run lists
 * every slow book.
 */
async function coverEndHome(
  name: string,
  direction: Direction,
  timings: BookTiming[]
): Promise<void> {
  const pageCount = BOOK_PAGES[name]
  const app = await launchSized()
  try {
    const { window } = app
    const cover = await openUntilCoverRendered(window, book(name))
    timings.push({ book: name, direction, ...cover })
    expect(cover.outcome, `${name} (${direction}): open outcome`).toBe('opened')
    expect.soft(cover.coverMs, `${name} (${direction}): page 1 rendered within 10 s`).not.toBeNull()
    expect
      .soft(
        cover.coverMs ?? Infinity,
        `${name} (${direction}): ms from the open call to page 1 rendered ` +
          `(open ${cover.openMs}, layout ${cover.layoutMs})`
      )
      .toBeLessThanOrEqual(3000)

    await waitShownRendered(window, 1)
    // F-022: every open resets the direction to the default, so the toggle is set after the open.
    await setDirection(window, direction)
    await blur(window)
    await window.keyboard.press('End')
    await waitShownRendered(window, pageCount)
    const last = (await shownPages(window)).map((p) => p.page)
    expect(last, `${name} (${direction}): End shows the last page`).toContain(pageCount)
    await expect(
      window.locator('[data-testid="spread-page"] [data-testid="page-error"]'),
      `${name} (${direction}): no error placeholder at the end`
    ).toHaveCount(0)

    await window.keyboard.press('Home')
    await expectShown(window, [1])
    await waitShownRendered(window, 1)
    await expectCleanFinish(app)
  } finally {
    await app.close()
  }
}

test.describe('every book opens quickly, End and Home', SERIAL, () => {
  test('F024_AC5_quickBooksCoverEndHome_bothDirections', async () => {
    test.setTimeout(5 * 60_000)
    const timings: BookTiming[] = []
    try {
      for (const name of [BUDDHA, JAVA_PRECISELY]) {
        for (const direction of DIRECTIONS) await coverEndHome(name, direction, timings)
      }
    } finally {
      await writeResult('timings', timings)
    }
  })

  test('F024_AC5_allBooksCoverEndHome_bothDirections @slow', async () => {
    test.setTimeout(30 * 60_000)
    const timings: BookTiming[] = []
    try {
      for (const name of Object.keys(BOOK_PAGES)) {
        for (const direction of DIRECTIONS) await coverEndHome(name, direction, timings)
      }
    } finally {
      await writeResult('timings-all', timings)
    }
  })
})
