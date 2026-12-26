import { expect, test, type Page } from '@playwright/test'
import { SERIAL } from './helpers/serial'
import {
  expectInnerSize,
  expectNoPageErrors,
  expectShown,
  setContentSize,
  waitRendered
} from './helpers/book-spread'
import { book, generated } from './helpers/fixtures'
import { launchApp, type LaunchedApp } from './helpers/launch'
import {
  arrow,
  blur,
  dispatchWheel,
  focusByTab,
  goToInput,
  indicator,
  setDirection,
  type WheelEventSpec
} from './helpers/navigation'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { chooseTheme } from './helpers/themes'
import { getOpenBook, openPath, setCurrentPage } from './helpers/open-book'
import { holdOcr } from './helpers/ocr'
import { expectBlocked } from './helpers/saved'
import { inViewMenu } from './helpers/view-menu'
import { getZoom, scrollState, setModalOpen, zoomButton, zoomToPercent } from './helpers/zoom'

const DEEPWORK = 'DeepWork.pdf'
const ATOMIC = 'Atomic Habits by James Clear.pdf'
const DIRECTIONS = ['ltr', 'rtl'] as const

const currentPageOf = async (window: Page) => (await getOpenBook(window))?.currentPage
/** Time for a wrongly started change to show up, and for the 200 ms rate limit to end. */
const settle = (window: Page, ms = 250) => window.waitForTimeout(ms)

test.describe('zoom input', () => {
  let launched: LaunchedApp

  test.beforeEach(async () => {
    launched = await launchApp()
    // The books here have scanned pages, so the background OCR (F-019) would start; Tesseract's own
    // stderr ("Detected 22 diacritics") then reached the console check of F006_AC5 under load. OCR
    // isn't what this spec tests, and holding it keeps the console check about zoom input.
    await holdOcr(launched.window, true)
  })
  test.afterEach(async () => {
    await launched.close()
  })

  test('F006_AC4_scrollAndPageWhenZoomed_bothDirections', async () => {
    test.setTimeout(300_000)
    const { app, window } = launched
    await setContentSize(app, 1600, 900)
    await expectInnerSize(window, 1600, 900)
    expect(await openPath(window, book(DEEPWORK))).toBe('opened')
    await inViewMenu(window, () => expect(zoomButton(window, 'Zoom in')).toBeVisible({ timeout: 10_000 }))

    const wheel = (extra: Partial<WheelEventSpec> = {}): WheelEventSpec => ({ deltaY: 100, atMs: 0, ...extra })
    const press = async (key: string) => {
      await blur(window)
      await window.keyboard.press(key)
    }

    for (const direction of DIRECTIONS) {
      await setDirection(window, direction)
      await window.keyboard.press('Control+0')
      await setCurrentPage(window, 2)
      await expectShown(window, [2, 3])
      await blur(window)
      await zoomToPercent(window, 200)
      expect(await getZoom(window)).toEqual({ mode: 'percent', percent: 200 })
      const zoomed = await scrollState(window)
      expect(zoomed.scrollHeight, `${direction}: scrolls vertically`).toBeGreaterThan(zoomed.clientHeight)
      expect(zoomed.scrollWidth, `${direction}: scrolls sideways`).toBeGreaterThan(zoomed.clientWidth)

      // Wheel deltaY 100: the view scrolls down by 100 and stays on [2, 3].
      const top0 = (await scrollState(window)).scrollTop
      await dispatchWheel(window, [wheel()])
      await expect
        .poll(async () => (await scrollState(window)).scrollTop - top0, { message: `${direction}: wheel scroll` })
        .toBeGreaterThan(0)
      const afterWheel = (await scrollState(window)).scrollTop - top0
      expect(Math.abs(afterWheel - 100), `${direction}: scrolled by deltaY`).toBeLessThanOrEqual(1)
      await settle(window)
      await expectShown(window, [2, 3])
      expect(await currentPageOf(window), `${direction}: wheel stays on the spread`).toBe(2)

      // Up and down arrows scroll by 10 % of the area's height.
      const step = (await scrollState(window)).clientHeight / 10
      const before = await scrollState(window)
      await press('ArrowDown')
      await expect.poll(async () => (await scrollState(window)).scrollTop).toBeGreaterThan(before.scrollTop)
      const down = (await scrollState(window)).scrollTop - before.scrollTop
      expect(Math.abs(down - step), `${direction}: ↓ step`).toBeLessThanOrEqual(1)
      await press('ArrowUp')
      await expect.poll(async () => (await scrollState(window)).scrollTop).toBeLessThan(before.scrollTop + 1)
      expect(Math.abs((await scrollState(window)).scrollTop - before.scrollTop), `${direction}: ↑ back`).toBeLessThanOrEqual(1)

      // Left and right arrows scroll in screen direction and stop at both edges. The last sweep
      // ends away from the start edge (LTR: the right end; RTL: the left end), so PageDown's
      // reset to the start edge is visible.
      const sweep = async (key: 'ArrowLeft' | 'ArrowRight') => {
        const toRight = key === 'ArrowRight'
        let last = (await scrollState(window)).scrollLeft
        let moved = 0
        for (let i = 0; i < 80; i++) {
          await press(key)
          await window.waitForTimeout(30)
          const now = (await scrollState(window)).scrollLeft
          if (now === last) break
          expect(toRight ? now > last : now < last, `${direction}: ${key} moves ${toRight ? 'right' : 'left'}`).toBe(true)
          last = now
          moved++
        }
        const state = await scrollState(window)
        const edge = toRight ? state.scrollWidth - state.clientWidth : 0
        expect(Math.abs(state.scrollLeft - edge), `${direction}: ${key} stops at the edge`).toBeLessThanOrEqual(1)
        expect(moved, `${direction}: ${key} took steps`).toBeGreaterThan(1)
        // One more press changes nothing, and the page stays 2.
        await press(key)
        await window.waitForTimeout(100)
        expect((await scrollState(window)).scrollLeft, `${direction}: ${key} at the edge`).toBe(state.scrollLeft)
        expect(await currentPageOf(window), `${direction}: ${key} never turns the page`).toBe(2)
      }
      const first = direction === 'ltr' ? 'ArrowLeft' : 'ArrowRight'
      const second = direction === 'ltr' ? 'ArrowRight' : 'ArrowLeft'
      await sweep(first)
      await sweep(second)
      await expectShown(window, [2, 3])

      // Down a little, then PageDown: [4, 5] at the top and the reading-start edge.
      await press('ArrowDown')
      await press('ArrowDown')
      await expect.poll(async () => (await scrollState(window)).scrollTop).toBeGreaterThan(0)
      await press('PageDown')
      await expectShown(window, [4, 5])
      expect(await currentPageOf(window)).toBe(4)
      await expect
        .poll(async () => (await scrollState(window)).scrollTop, { message: `${direction}: new spread starts at the top` })
        .toBe(0)
      await expect
        .poll(
          async () => {
            const s = await scrollState(window)
            return direction === 'ltr' ? s.scrollLeft : s.scrollWidth - s.clientWidth - s.scrollLeft
          },
          { message: `${direction}: new spread starts at the ${direction === 'ltr' ? 'left' : 'right'} edge` }
        )
        .toBeLessThanOrEqual(1)

      // modalOpen: keys, wheel and Ctrl+= do nothing; once it is off they work again.
      await setModalOpen(window, true)
      const frozen = await scrollState(window)
      const frozenZoom = await getZoom(window)
      for (const key of ['ArrowDown', 'ArrowRight', 'ArrowLeft', 'PageDown', ' ', 'End', 'Control+=', 'Control+-']) {
        await press(key)
      }
      await dispatchWheel(window, [wheel()])
      await dispatchWheel(window, [wheel({ ctrlKey: true, deltaY: -100 })])
      await dispatchWheel(window, [wheel({ deltaX: 100, deltaY: 0 })])
      await settle(window, 400)
      const still = await scrollState(window)
      expect(still.scrollTop, `${direction}: modal: scrollTop`).toBe(frozen.scrollTop)
      expect(still.scrollLeft, `${direction}: modal: scrollLeft`).toBe(frozen.scrollLeft)
      expect(await currentPageOf(window), `${direction}: modal: page`).toBe(4)
      expect(await getZoom(window), `${direction}: modal: zoom`).toEqual(frozenZoom)

      await setModalOpen(window, false)
      await press('ArrowDown')
      await expect
        .poll(async () => (await scrollState(window)).scrollTop, { message: `${direction}: ↓ works again` })
        .toBeGreaterThan(frozen.scrollTop)
      await press('Control+=')
      await expect
        .poll(async () => (await getZoom(window)).percent, { message: `${direction}: Ctrl+= works again` })
        .toBe(250)
      await window.keyboard.press('Control+0')
      await expect.poll(async () => (await getZoom(window)).mode).toBe('fit-spread')
    }
    await expectNoPageErrors(launched)
    await expectBlocked(app)
  })

  test('F006_AC4_rtlLeftArrowForwardAtFitSpread', async () => {
    test.setTimeout(120_000)
    const { app, window } = launched
    expect(await openPath(window, generated('rtl.pdf'))).toBe('opened')
    await inViewMenu(window, () => expect(zoomButton(window, 'Fit spread')).toBeVisible({ timeout: 10_000 }))
    await setDirection(window, 'rtl')
    await expectShown(window, [1])
    await waitRendered(window, 1)
    expect((await getZoom(window)).mode).toBe('fit-spread')

    // ← moves forward one spread, → moves back (criterion 5), and nothing scrolls.
    await window.keyboard.press('ArrowLeft')
    await expectShown(window, [2, 3])
    expect(await currentPageOf(window)).toBe(2)
    await settle(window)
    await window.keyboard.press('ArrowLeft')
    await expectShown(window, [4, 5])
    await settle(window)
    await window.keyboard.press('ArrowRight')
    await expectShown(window, [2, 3])
    await settle(window)
    await window.keyboard.press('ArrowRight')
    await expectShown(window, [1])
    // ↑ and ↓ are not used at fit spread.
    await window.keyboard.press('ArrowDown')
    await window.keyboard.press('ArrowUp')
    await settle(window)
    expect(await currentPageOf(window)).toBe(1)
    const state = await scrollState(window)
    expect(state.scrollTop).toBe(0)
    expect(state.scrollLeft).toBe(0)
    await expectNoPageErrors(launched)
    await expectBlocked(app)
  })

  test('F006_AC5_wheelAccumulation', SERIAL, async () => {
    test.setTimeout(240_000)
    const { app, window } = launched
    expect(await openPath(window, book(ATOMIC))).toBe('opened')

    const wheel = (atMs: number, extra: Partial<WheelEventSpec> = {}): WheelEventSpec => ({
      deltaY: 2,
      atMs,
      ...extra
    })
    /** A gap of 300 ms or more inside a burst restarts the total: that is the machine, not the app. */
    const expectBurstTiming = (offsets: number[], from: number, to: number, label: string) => {
      for (let i = from + 1; i <= to; i++) {
        const gap = offsets[i] - offsets[i - 1]
        expect(gap, `timing: ${label}: events ${i - 1} and ${i} were ${gap.toFixed(0)} ms apart (offsets ${offsets.map((o) => o.toFixed(0)).join(', ')})`).toBeLessThan(300)
      }
    }

    for (const direction of DIRECTIONS) {
      await setDirection(window, direction)
      const fresh = async () => {
        await setCurrentPage(window, 2)
        await expectShown(window, [2, 3])
        // Longer than the accumulator's 300 ms, so every case starts from a total of 0.
        await settle(window, 450)
      }

      // 50 events of deltaY 2 within 500 ms add up to 100: exactly one spread change.
      await fresh()
      const burst = await dispatchWheel(
        window,
        Array.from({ length: 50 }, (_, i) => wheel(i * 10))
      )
      expectBurstTiming(burst, 0, 49, `${direction}: 50 x 2`)
      await expectShown(window, [4, 5])
      await settle(window, 300)
      expect(await currentPageOf(window), `${direction}: 50 x 2 changes once`).toBe(4)

      // 3 x 30, a 400 ms pause, 3 x 30: no change.
      await fresh()
      const paused = await dispatchWheel(window, [
        wheel(0, { deltaY: 30 }),
        wheel(10, { deltaY: 30 }),
        wheel(20, { deltaY: 30 }),
        wheel(420, { deltaY: 30 }),
        wheel(430, { deltaY: 30 }),
        wheel(440, { deltaY: 30 })
      ])
      expectBurstTiming(paused, 0, 2, `${direction}: first three`)
      expectBurstTiming(paused, 3, 5, `${direction}: last three`)
      expect(paused[3] - paused[2], `${direction}: the pause`).toBeGreaterThan(300)
      await settle(window, 300)
      await expectShown(window, [2, 3])
      expect(await currentPageOf(window), `${direction}: 3 x 30 twice`).toBe(2)

      // Control: the same six events without the pause do turn one spread.
      await fresh()
      const quick = await dispatchWheel(
        window,
        [0, 10, 20, 30, 40, 50].map((t) => wheel(t, { deltaY: 30 }))
      )
      expectBurstTiming(quick, 0, 5, `${direction}: six x 30`)
      await expectShown(window, [4, 5])

      // One event in lines (deltaMode 1) with deltaY 3 is 120 px: one spread.
      await fresh()
      await dispatchWheel(window, [wheel(0, { deltaY: 3, deltaMode: 1 })])
      await expectShown(window, [4, 5])
      await settle(window, 300)
      expect(await currentPageOf(window), `${direction}: deltaMode lines`).toBe(4)
    }
    await expectNoPageErrors(launched)
    await expectBlocked(app)
  })

  test('F006_AC7_goToKeysAndFocusedArrows', SERIAL, async () => {
    test.setTimeout(180_000)
    const { app, window } = launched
    expect(await openPath(window, book(DEEPWORK))).toBe('opened')
    await setCurrentPage(window, 2)
    await expectShown(window, [2, 3])
    await expect(indicator(window)).toBeVisible()
    await blur(window)

    // Keys typed in the go-to box (keyboard.press, not fill) leave the page alone.
    await window.keyboard.press('Control+g')
    await expect(goToInput(window)).toBeVisible()
    await expect(goToInput(window)).toBeFocused()
    for (const key of ['Home', 'End', ' ', 'ArrowRight', 'PageDown']) {
      await window.keyboard.press(key)
      await settle(window, 100)
      expect(await currentPageOf(window), `go-to open: ${key === ' ' ? 'Space' : key}`).toBe(2)
    }
    await expectShown(window, [2, 3])
    // Something did happen: the Space was typed into the box.
    await expect(goToInput(window)).toHaveValue(' ')
    await window.keyboard.press('Escape')
    await expect(goToInput(window)).toHaveCount(0)

    // Space on a focused "Previous spread" moves exactly one spread.
    await setCurrentPage(window, 6)
    await expectShown(window, [6, 7])
    await focusByTab(window, 'Previous spread')
    await window.keyboard.press(' ')
    await expectShown(window, [4, 5])
    await settle(window, 400)
    expect(await currentPageOf(window), 'Space on Previous spread').toBe(4)
    // And on "Next spread", one spread forward.
    await focusByTab(window, 'Next spread')
    await window.keyboard.press(' ')
    await expectShown(window, [6, 7])
    await settle(window, 400)
    expect(await currentPageOf(window), 'Space on Next spread').toBe(6)

    // Holding Enter on a focused "Next spread" for 1 s: at most 6 spreads (one per 200 ms).
    await setCurrentPage(window, 2)
    await expectShown(window, [2, 3])
    await settle(window, 400)
    await blur(window)
    await focusByTab(window, 'Next spread')
    const startedAt = Date.now()
    while (Date.now() - startedAt < 1000) {
      await window.keyboard.down('Enter') // from the second call on, Playwright sends repeat
      await window.waitForTimeout(33)
    }
    const elapsed = Date.now() - startedAt
    await window.keyboard.up('Enter')
    await settle(window, 500)
    const page = (await currentPageOf(window)) ?? 0
    const spreads = (page - 2) / 2
    expect(spreads, 'held Enter moved at least one spread').toBeGreaterThanOrEqual(1)
    if (spreads > 6 && elapsed > 1300) {
      throw new Error(`timing: the hold took ${elapsed} ms, so ${spreads} spreads is not a limit failure`)
    }
    expect(spreads, `held Enter for ${elapsed} ms moved ${spreads} spreads`).toBeLessThanOrEqual(6)
    // The arrow buttons still work with the mouse.
    await arrow(window, 'Previous spread').click()
    await expect.poll(async () => await currentPageOf(window)).toBe(page - 2)
    await expectNoPageErrors(launched)
    await expectBlocked(app)
  })
  test('ADV08_darkThemeScrollbarsAndPageDownWhenZoomed', async () => {
    test.setTimeout(120_000)
    const { app, window } = launched
    await setContentSize(app, 1600, 900)
    await expectInnerSize(window, 1600, 900)
    expect(await openPath(window, book(DEEPWORK))).toBe('opened')
    await inViewMenu(window, () => expect(zoomButton(window, 'Zoom in')).toBeVisible({ timeout: 10_000 }))
    await chooseTheme(window, 'Dark')
    await zoomToPercent(window, 90)
    // The percent's tooltip says the page keys turn pages while zoomed.
    await inViewMenu(window, () => expect(window.locator('[title^="Zoom · 90%"]')).toHaveAttribute('title', /PageUp\/PageDown turn pages/))
    await setCurrentPage(window, 2)
    await expectShown(window, [2, 3])
    const state = await scrollState(window)
    expect(state.scrollHeight, 'the spread overflows').toBeGreaterThan(state.clientHeight)

    // The scrollbars' strips: no pixel lighter than the page text (--text, luminance ~234).
    const strips = (await window.evaluate(`(() => {
      const el = document.querySelector('[data-testid="book-view"]')
      const r = el.getBoundingClientRect()
      return { x: r.x, y: r.y, w: el.offsetWidth, h: el.offsetHeight, cw: el.clientWidth, ch: el.clientHeight }
    })()`)) as { x: number; y: number; w: number; h: number; cw: number; ch: number }
    expect(strips.w - strips.cw, 'a vertical scrollbar is shown').toBeGreaterThan(0)
    const png = await window.screenshot({
      clip: { x: Math.floor(strips.x), y: Math.floor(strips.y), width: strips.w, height: strips.h }
    })
    const image = await loadImage(png)
    const canvas = createCanvas(image.width, image.height)
    const context = canvas.getContext('2d')
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, image.width, image.height)
    let lightest = 0
    for (let y = 0; y < image.height; y++) {
      for (let x = Math.min(strips.cw, image.width - 1); x < image.width; x++) {
        const i = (y * image.width + x) * 4
        lightest = Math.max(lightest, 0.2126 * (data[i] ?? 0) + 0.7152 * (data[i + 1] ?? 0) + 0.0722 * (data[i + 2] ?? 0))
      }
    }
    expect(lightest, 'no scrollbar pixel lighter than the page text').toBeLessThan(234)

    // PageDown turns the page at any zoom.
    await setCurrentPage(window, 50)
    await expectShown(window, [50, 51])
    await blur(window)
    await window.keyboard.press('PageDown')
    await expectShown(window, [52, 53])
  })
})
