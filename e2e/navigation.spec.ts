import { expect, test, type Page } from '@playwright/test'
import { SERIAL } from './helpers/serial'
import { join } from 'node:path'
import {
  chooseRightToLeft,
  expectInnerSize,
  expectNoPageErrors,
  expectShown,
  readingArea,
  screenshot,
  setContentSize,
  shownPages,
  waitRendered,
  type Box
} from './helpers/book-spread'
import { dialogCalls, stubOpenDialog } from './helpers/dialog'
import { book, generated } from './helpers/fixtures'
import { launchApp, type LaunchedApp } from './helpers/launch'
import {
  arrow,
  backKey,
  blur,
  dispatchKeys,
  dispatchMixed,
  dispatchWheel,
  expectIndicator,
  expectPageText,
  focusByTab,
  focusedLabel,
  forwardKey,
  goToInput,
  goToMessage,
  indicator,
  setDirection,
  type ArrowName
} from './helpers/navigation'
import { getOpenBook, openPath, setCurrentPage, setReadDelay } from './helpers/open-book'

const DEEPWORK = 'DeepWork.pdf'
const ATOMIC = 'Atomic Habits by James Clear.pdf'
const BUFFALO = 'buffalo-nationalism-1.pdf'
const EFFECTIVE_JAVA = 'Effective Java (2017, Addison-Wesley).pdf'
const JAVA_PRECISELY = 'java precisely.pdf'
const JAVA_SE_17 = 'Java SE 17 BOOK.pdf'
const DIRECTIONS = ['ltr', 'rtl'] as const
const THEMES = ['light', 'sepia', 'dark']

const currentPageOf = async (window: Page) => (await getOpenBook(window))?.currentPage
/** Time for a wrongly started change to show up, and for the 200 ms rate limit to end. */
const settle = (window: Page, ms = 250) => window.waitForTimeout(ms)

/** Ctrl+G, type `text`, Enter. The indicator is visible first, so the labels have arrived. */
async function goTo(window: Page, text: string) {
  await expect(indicator(window)).toBeVisible()
  await window.keyboard.press('Control+g')
  await expect(goToInput(window)).toBeFocused()
  await goToInput(window).fill(text)
  await window.keyboard.press('Enter')
}

/** The plain indicator text of the pages now shown, e.g. "2–3 of 239" or "168 of 239". */
async function plainIndicatorOfShown(window: Page, pageCount: number) {
  const pages = (await shownPages(window)).map((p) => p.page)
  if (pages.length === 0) return 'nothing shown'
  const first = pages[0]
  const last = pages[pages.length - 1]
  return first === last ? `${first} of ${pageCount}` : `${first}–${last} of ${pageCount}`
}

/** Waits until the indicator equals the plain form built from the pages shown. */
async function expectIndicatorMatchesShown(window: Page, pageCount: number) {
  await expect
    .poll(
      async () => {
        const text = ((await indicator(window).textContent()) ?? '').trim()
        const wanted = await plainIndicatorOfShown(window, pageCount)
        return text === wanted ? 'match' : `indicator "${text}" but pages shown give "${wanted}"`
      },
      { timeout: 15_000 }
    )
    .toBe('match')
}

const right = (box: Box) => box.x + box.width
const overlaps = (a: Box, b: Box) =>
  a.x < right(b) && right(a) > b.x && a.y < b.y + b.height && a.y + a.height > b.y

async function arrowBox(window: Page, name: ArrowName): Promise<Box> {
  const box = await arrow(window, name).boundingBox()
  if (!box) throw new Error(`"${name}" is not on screen`)
  return box
}

/** The bottom bar's box and its side padding. */
async function marginBar(window: Page) {
  const bar = window.locator('[data-margin-bar]')
  const padding = await window.evaluate(`(() => {
    const s = getComputedStyle(document.querySelector('[data-margin-bar]'))
    return [parseFloat(s.paddingLeft), parseFloat(s.paddingRight)]
  })()`)
  const [paddingLeft, paddingRight] = padding as [number, number]
  return { box: (await bar.boundingBox())!, paddingLeft, paddingRight }
}

test.describe('navigation', () => {
  let launched: LaunchedApp

  test.beforeEach(async () => {
    launched = await launchApp()
  })
  test.afterEach(async () => {
    await launched.close()
  })

  test('F004_AC1_keysTurnSpreadsLtr', async () => {
    test.setTimeout(120_000)
    const { window } = launched
    expect(await openPath(window, book(DEEPWORK))).toBe('opened')
    await setCurrentPage(window, 2)
    await expectShown(window, [2, 3])
    await waitRendered(window, 2)
    await blur(window)

    const pairs: Array<[string, string]> = [
      ['ArrowRight', 'ArrowLeft'],
      ['PageDown', 'PageUp'],
      ['Space', 'Shift+Space']
    ]
    for (const [forward, backward] of pairs) {
      await window.keyboard.press(forward)
      await expectShown(window, [4, 5])
      expect(await currentPageOf(window), forward).toBe(4)
      await window.keyboard.press(backward)
      await expectShown(window, [2, 3])
      expect(await currentPageOf(window), backward).toBe(2)
    }

    // The arrows stand at the two ends of the bar (F-059 AC-1), 44 px, over no page.
    await waitRendered(window, 2)
    const bar = await marginBar(window)
    const next = await arrowBox(window, 'Next spread')
    const previous = await arrowBox(window, 'Previous spread')
    for (const [name, box] of [['Next spread', next], ['Previous spread', previous]] as const) {
      expect(box.x, `${name} is inside the bar`).toBeGreaterThanOrEqual(bar.box.x - 1)
      expect(right(box), `${name} is inside the bar`).toBeLessThanOrEqual(right(bar.box) + 1)
      expect(box.y, `${name} is inside the bar`).toBeGreaterThanOrEqual(bar.box.y - 1)
      expect(box.y + box.height, `${name} is inside the bar`).toBeLessThanOrEqual(bar.box.y + bar.box.height + 1)
      expect(Math.abs(box.width - 44)).toBeLessThanOrEqual(1)
      expect(Math.abs(box.height - 44)).toBeLessThanOrEqual(1)
    }
    expect(Math.abs(previous.x - bar.box.x - bar.paddingLeft), 'Previous spread is at the left end').toBeLessThanOrEqual(1)
    expect(Math.abs(right(bar.box) - bar.paddingRight - right(next)), 'Next spread is at the right end').toBeLessThanOrEqual(1)
    expect(right(previous)).toBeLessThanOrEqual(next.x)
    for (const control of await window.locator('[data-margin-bar] :is(button, [role="slider"], h1)').all()) {
      const box = (await control.boundingBox())!
      expect(box.x, 'nothing of the bar is left of Previous spread').toBeGreaterThanOrEqual(previous.x - 1)
      expect(right(box), 'nothing of the bar is right of Next spread').toBeLessThanOrEqual(right(next) + 1)
    }
    for (const page of await shownPages(window)) {
      if (!page.canvas) continue
      expect(overlaps(next, page.canvas), 'Next spread covers a page').toBe(false)
      expect(overlaps(previous, page.canvas), 'Previous spread covers a page').toBe(false)
    }
    await expectNoPageErrors(launched)
  })

  test('F004_AC2_rtlKeysAndButtons', async () => {
    test.setTimeout(120_000)
    const { window } = launched
    expect(await openPath(window, generated('rtl.pdf'))).toBe('opened')
    await chooseRightToLeft(window)
    await setCurrentPage(window, 2)
    await expectShown(window, [2, 3])
    await blur(window)

    await window.keyboard.press('ArrowLeft')
    await expectShown(window, [4, 5])
    await window.keyboard.press('ArrowRight')
    await expectShown(window, [2, 3])
    await window.keyboard.press('PageDown')
    await expectShown(window, [4, 5])
    await window.keyboard.press('Space')
    await expectShown(window, [6, 7])

    await waitRendered(window, 2)
    const bar = await marginBar(window)
    const next = await arrowBox(window, 'Next spread')
    const previous = await arrowBox(window, 'Previous spread')
    expect(Math.abs(next.x - bar.box.x - bar.paddingLeft), "Next spread is at the bar's left end").toBeLessThanOrEqual(1)
    expect(Math.abs(right(bar.box) - bar.paddingRight - right(previous)), "Previous spread is at the bar's right end").toBeLessThanOrEqual(1)
    expect(right(next)).toBeLessThanOrEqual(previous.x)

    await arrow(window, 'Next spread').click()
    await expectShown(window, [8, 9])
    await expectNoPageErrors(launched)
  })

  test('F004_AC3_endsAndHomeEnd_bothDirections', async () => {
    test.setTimeout(180_000)
    const { window } = launched
    for (const direction of DIRECTIONS) {
      // two-pages.pdf: spreads [1] and [2].
      expect(await openPath(window, generated('two-pages.pdf')), direction).toMatch(
        /opened|unchanged/
      )
      await setDirection(window, direction)
      await setCurrentPage(window, 1)
      await expectShown(window, [1])
      await expect(arrow(window, 'Previous spread')).toBeDisabled()
      await expect(arrow(window, 'Next spread')).toBeEnabled()

      for (const press of [backKey(direction), 'PageUp', 'Shift+Space']) {
        await window.keyboard.press(press)
        await settle(window, 150)
        expect(await currentPageOf(window), `${direction}: ${press} at the first spread`).toBe(1)
      }
      await dispatchWheel(window, [{ deltaY: -100, atMs: 0 }])
      await settle(window, 150)
      expect(await currentPageOf(window), `${direction}: wheel up at the first spread`).toBe(1)

      await arrow(window, 'Next spread').click()
      await expectShown(window, [2])
      expect(await currentPageOf(window)).toBe(2)
      await expect(arrow(window, 'Next spread')).toBeDisabled()
      await expect(arrow(window, 'Previous spread')).toBeEnabled()

      await blur(window)
      for (const press of [forwardKey(direction), 'PageDown', 'Space']) {
        await window.keyboard.press(press)
        await settle(window, 150)
        expect(await currentPageOf(window), `${direction}: ${press} at the last spread`).toBe(2)
      }
      await dispatchWheel(window, [{ deltaY: 100, atMs: 0 }])
      await settle(window, 150)
      expect(await currentPageOf(window), `${direction}: wheel down at the last spread`).toBe(2)

      // java precisely.pdf: 119 pages; the last spread is [118, 119].
      expect(await openPath(window, book(JAVA_PRECISELY)), direction).toBe('opened')
      await setDirection(window, direction)
      await window.keyboard.press('End')
      await expectShown(window, [118, 119])
      await expect(arrow(window, 'Next spread')).toBeDisabled()
      await window.keyboard.press('Home')
      await expectShown(window, [1])
      await expect(arrow(window, 'Previous spread')).toBeDisabled()

      // one-page.pdf: both arrows are disabled.
      expect(await openPath(window, generated('one-page.pdf')), direction).toBe('opened')
      await expectShown(window, [1])
      await expect(arrow(window, 'Previous spread')).toBeDisabled()
      await expect(arrow(window, 'Next spread')).toBeDisabled()
    }
  })

  test('F004_AC3_noBookOrLoadingDoesNothing', async () => {
    test.setTimeout(120_000)
    const { app, window } = launched
    // No book open.
    for (const press of ['ArrowRight', 'PageDown', 'Home', 'End', 'Control+g']) {
      await window.keyboard.press(press)
    }
    await dispatchWheel(window, [{ deltaY: 100, atMs: 0 }], 'main')
    await settle(window, 150)
    expect(await getOpenBook(window)).toBeNull()
    await expect(window.getByRole('button', { name: 'Previous spread', exact: true })).toHaveCount(0)
    await expect(window.getByRole('button', { name: 'Next spread', exact: true })).toHaveCount(0)
    await expect(indicator(window)).toHaveCount(0)
    await expect(goToInput(window)).toHaveCount(0)
    await expect(window.getByRole('button', { name: 'Open a file', exact: true })).toBeVisible()
    expect(launched.messages.filter((m) => m.type === 'error')).toEqual([])

    // While another book is loading.
    expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
    await expectShown(window, [1])
    // The arrows exist while the book is shown, so the checks below can't pass for lack of them.
    await expect(arrow(window, 'Next spread')).toBeVisible()
    await setReadDelay(app, 2000)
    const opening = openPath(window, book(DEEPWORK))
    opening.catch(() => undefined)
    await expect(window.getByTestId('loading-indicator')).toBeVisible({ timeout: 5_000 })
    await expect(window.getByRole('button', { name: 'Previous spread', exact: true })).toHaveCount(0)
    await expect(window.getByRole('button', { name: 'Next spread', exact: true })).toHaveCount(0)
    await expect(indicator(window)).toHaveCount(0)
    await blur(window)
    await window.keyboard.press('ArrowRight')
    await window.keyboard.press('Control+g')
    await settle(window, 150)
    expect(await currentPageOf(window)).toBe(1)
    await expect(goToInput(window)).toHaveCount(0)
    expect(await opening).toBe('opened')
    await setReadDelay(app, 0)
  })

  test('F004_AC4_wheelAndRepeatRateLimit_bothDirections', SERIAL, async () => {
    test.setTimeout(180_000)
    const { window } = launched
    expect(await openPath(window, book(ATOMIC))).toBe('opened')
    const wheel = (atMs: number, extra: { deltaX?: number; ctrlKey?: boolean; deltaY?: number } = {}) => ({
      deltaY: 100,
      atMs,
      ...extra
    })

    for (const direction of DIRECTIONS) {
      await setDirection(window, direction)
      const forward = forwardKey(direction)
      const fresh = async () => {
        await setCurrentPage(window, 2)
        await expectShown(window, [2, 3])
        await settle(window)
      }
      const key = (atMs: number, repeat: boolean) => ({ key: forward, repeat, atMs })

      // One wheel event.
      await fresh()
      await dispatchWheel(window, [wheel(0)])
      await expectShown(window, [4, 5])

      // Ten wheel events within 150 ms: one change; one more 200 ms after the first.
      await fresh()
      const burst = await dispatchWheel(
        window,
        [0, 15, 30, 45, 60, 75, 90, 105, 120, 135].map((t) => wheel(t))
      )
      expect(burst[burst.length - 1], `${direction}: the burst took too long`).toBeLessThan(200)
      await expectShown(window, [4, 5])
      await settle(window)
      expect(await currentPageOf(window), `${direction}: ten wheel events`).toBe(4)
      await dispatchWheel(window, [wheel(0)])
      await expectShown(window, [6, 7])

      // Ten repeat key events within 150 ms: one change; one more 200 ms after the first.
      await fresh()
      const held = await dispatchKeys(
        window,
        [0, 15, 30, 45, 60, 75, 90, 105, 120, 135].map((t) => key(t, true))
      )
      expect(held[held.length - 1], `${direction}: the key burst took too long`).toBeLessThan(200)
      await expectShown(window, [4, 5])
      await settle(window)
      expect(await currentPageOf(window), `${direction}: ten repeat keys`).toBe(4)
      await dispatchKeys(window, [key(0, true)])
      await expectShown(window, [6, 7])

      // Two separate quick presses move two spreads.
      await fresh()
      await dispatchKeys(window, [key(0, false), key(20, false)])
      await expectShown(window, [6, 7])

      // A wheel and a repeat key share one limit.
      // One in-page run measures the real wheel-to-key gap (F-004 follow-up 3, F-006).
      await fresh()
      const mixed = await dispatchMixed(window, [
        { kind: 'wheel', ...wheel(0) },
        { kind: 'key', ...key(100, true) }
      ])
      const gap = mixed[1] - mixed[0]
      expect(
        gap,
        `timing: the wheel-to-key gap was ${gap.toFixed(0)} ms (offsets ${mixed.map((o) => o.toFixed(0)).join(', ')}), not under 200 ms`
      ).toBeLessThan(200)
      await expectShown(window, [4, 5])
      await settle(window)
      expect(await currentPageOf(window), `${direction}: shared limit`).toBe(4)

      // Ctrl+wheel doesn't turn the page (F-006: it zooms the app's own view one step out;
      // Chromium's zoom never acts), and a sideways wheel does nothing at fit spread.
      await fresh()
      await dispatchWheel(window, [wheel(0, { ctrlKey: true }), wheel(250, { deltaX: 100, deltaY: 0 })])
      await settle(window)
      expect(await currentPageOf(window), `${direction}: ctrl+wheel and deltaX`).toBe(2)
      expect(await window.evaluate(`window.visualViewport.scale`)).toBe(1)
      // F-006: that Ctrl+wheel zoomed out one step; back to fit spread for the next direction.
      await window.keyboard.press('Control+0')
    }
  })

  test('F004_AC5_goToPageByNumber_bothDirections', async () => {
    test.setTimeout(120_000)
    const { window } = launched
    expect(await openPath(window, book(DEEPWORK))).toBe('opened')
    for (const direction of DIRECTIONS) {
      await setDirection(window, direction)
      await setCurrentPage(window, 2)
      await expectShown(window, [2, 3])
      await expect(indicator(window)).toBeVisible()
      await blur(window)

      await window.keyboard.press('Control+g')
      await expect(goToInput(window)).toBeVisible()
      await expect(goToInput(window)).toBeFocused()
      await goToInput(window).fill('120')
      await window.keyboard.press('Enter')
      await expectShown(window, [120, 121])
      expect(await currentPageOf(window)).toBe(120)
      await expect(goToInput(window)).toHaveCount(0)

      await indicator(window).click()
      await expect(goToInput(window)).toBeVisible()
      for (const bad of ['0', '191', 'abc', '12.5']) {
        await goToInput(window).fill(bad)
        await window.keyboard.press('Enter')
        await expect(goToMessage(window), `${direction}: ${bad}`).toHaveText(
          'Enter a page from 1 to 190.'
        )
        await expect(goToInput(window)).toBeVisible()
        expect(await currentPageOf(window), `${direction}: ${bad}`).toBe(120)
      }
      await window.keyboard.press('Escape')
      await expect(goToInput(window)).toHaveCount(0)
      expect(await currentPageOf(window)).toBe(120)
    }
  })

  test('F004_AC6_goToLabelsAndIndicator_bothDirections', async () => {
    test.setTimeout(180_000)
    const { window } = launched
    expect(await openPath(window, book(EFFECTIVE_JAVA))).toBe('opened')
    for (const direction of DIRECTIONS) {
      await setDirection(window, direction)
      await setCurrentPage(window, 1)
      await expectPageText(window, 'Cover (1 of 413)')

      await goTo(window, 'xii')
      await expectShown(window, [12, 13])
      expect(await currentPageOf(window), direction).toBe(13)
      await expectPageText(window, 'xi–xii (12–13 of 413)')

      await window.keyboard.press('Home')
      await expectShown(window, [1])
      await goTo(window, 'XII')
      await expectShown(window, [12, 13])
      await expectPageText(window, 'xi–xii (12–13 of 413)')

      await goTo(window, '1')
      await expectShown(window, [22, 23])
      expect(await currentPageOf(window), direction).toBe(22)
      await expectPageText(window, '1–2 (22–23 of 413)')

      await goTo(window, 'zzz')
      await expect(goToMessage(window)).toHaveText(
        'Enter a printed page number or a page from 1 to 413.'
      )
      await expect(goToInput(window)).toBeVisible()
      await window.keyboard.press('Escape')
      await expect(goToInput(window)).toHaveCount(0)
    }
  })

  test('F004_AC6_labelEdgeCases', async () => {
    test.setTimeout(120_000)
    const { window } = launched
    // Labels equal to the numbers: the plain form.
    expect(await openPath(window, book(JAVA_PRECISELY))).toBe('opened')
    await setCurrentPage(window, 2)
    await expectIndicator(window, '2–3 of 119')
    await setCurrentPage(window, 1)
    await expectIndicator(window, '1 of 119')

    // Labels without a "1": typing "1" goes to page 1.
    expect(await openPath(window, book(JAVA_SE_17))).toBe('opened')
    await setCurrentPage(window, 50)
    await expectShown(window, [50, 51])
    await blur(window)
    await goTo(window, '1')
    await expectShown(window, [1])
    expect(await currentPageOf(window)).toBe(1)
    await expectPageText(window, 'Cover (1 of 243)')
  })

  test('F004_AC7_indicatorFollowsEveryRoute_bothDirections', async () => {
    test.setTimeout(240_000)
    const { app, window } = launched
    await setContentSize(app, 1400, 800)
    await expectInnerSize(window, 1400, 800)
    expect(await openPath(window, book(BUFFALO))).toBe('opened')

    for (const direction of DIRECTIONS) {
      await setDirection(window, direction)
      const forward = forwardKey(direction)
      await setCurrentPage(window, 2)
      await expectShown(window, [2, 3])
      await expectIndicatorMatchesShown(window, 239)
      await settle(window)

      // A key.
      await window.keyboard.press(forward)
      await expectShown(window, [4, 5])
      await expectIndicatorMatchesShown(window, 239)
      await settle(window)

      // A real wheel over the reading area.
      const area = await readingArea(window)
      await window.mouse.move(area.x + area.width / 2, area.y + area.height / 2)
      await window.mouse.wheel(0, 100)
      await expectShown(window, [6, 7])
      await expectIndicatorMatchesShown(window, 239)
      await settle(window)

      // A mouse click on "Next spread"; then the keys still work with that button focused.
      await arrow(window, 'Next spread').click()
      await expectShown(window, [8, 9])
      await expectIndicatorMatchesShown(window, 239)
      await window.keyboard.press(forward)
      await expectShown(window, [10, 11])
      await expectIndicatorMatchesShown(window, 239)
      await arrow(window, 'Next spread').click()
      await window.keyboard.press('Home')
      await expectShown(window, [1])
      await expectIndicatorMatchesShown(window, 239)
      await arrow(window, 'Next spread').click()
      await window.keyboard.press('Control+g')
      await expect(goToInput(window)).toBeFocused()
      await window.keyboard.press('Escape')
      await expect(goToInput(window)).toHaveCount(0)

      // Go to a wide page: one page alone.
      await goTo(window, '168')
      await expectShown(window, [168])
      await expectIndicator(window, '168 of 239')

      // Resize into single-page mode and back.
      await setContentSize(app, 896, 800)
      await expectInnerSize(window, 896, 800)
      await setCurrentPage(window, 5)
      await expect.poll(async () => (await shownPages(window)).length).toBe(1)
      await expectIndicatorMatchesShown(window, 239)
      await expectIndicator(window, '5 of 239')
      await setContentSize(app, 1400, 800)
      await expectInnerSize(window, 1400, 800)
      await expectShown(window, [4, 5])
      await expectIndicatorMatchesShown(window, 239)

      // Ctrl+O still works while go-to-page has focus.
      await stubOpenDialog(app, null)
      await blur(window)
      await window.keyboard.press('Control+g')
      await expect(goToInput(window)).toBeFocused()
      await window.keyboard.press('Control+o')
      await expect.poll(async () => (await dialogCalls(app)).length).toBe(1)
      await window.keyboard.press('Escape')
      await expect(goToInput(window)).toHaveCount(0)
    }
  })

  test('F004_AC7_keyboardOnlyAndFocus_bothDirections', async () => {
    test.setTimeout(180_000)
    const { window } = launched
    expect(await openPath(window, book(BUFFALO))).toBe('opened')

    for (const direction of DIRECTIONS) {
      await setDirection(window, direction)
      await setCurrentPage(window, 2)
      await expectShown(window, [2, 3])
      await blur(window)

      // Tab reaches both arrows, each with a visible focus outline.
      const reached = new Set<string>()
      for (let i = 0; i < 15 && reached.size < 2; i++) {
        await window.keyboard.press('Tab')
        const label = await focusedLabel(window)
        if (label === 'Previous spread' || label === 'Next spread') {
          reached.add(label)
          const outline = (await window.evaluate(
            `(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle + ' ' + s.outlineWidth })()`
          )) as string
          expect(outline, `${direction}: focus outline on "${label}"`).toEqual('dashed 2px')
        }
      }
      expect([...reached].sort(), direction).toEqual(['Next spread', 'Previous spread'])

      // Enter and Space on the focused button move exactly one spread.
      await focusByTab(window, 'Next spread')
      await window.keyboard.press('Enter')
      await expectShown(window, [4, 5])
      await settle(window, 150)
      expect(await currentPageOf(window), `${direction}: Enter`).toBe(4)
      await window.keyboard.press('Space')
      await expectShown(window, [6, 7])
      await settle(window, 150)
      expect(await currentPageOf(window), `${direction}: Space`).toBe(6)

      // The focused button becomes disabled: focus moves to the other arrow.
      await setCurrentPage(window, 236)
      await expectShown(window, [236, 237])
      await blur(window)
      await focusByTab(window, 'Next spread')
      await window.keyboard.press('Enter')
      await expectShown(window, [238, 239])
      await expect(arrow(window, 'Next spread')).toBeDisabled()
      await expect.poll(() => focusedLabel(window)).toBe('Previous spread')

      await setCurrentPage(window, 2)
      await expectShown(window, [2, 3])
      await blur(window)
      await focusByTab(window, 'Previous spread')
      await window.keyboard.press('Enter')
      await expectShown(window, [1])
      await expect(arrow(window, 'Previous spread')).toBeDisabled()
      await expect.poll(() => focusedLabel(window)).toBe('Next spread')
    }
  })

  test('F004_ui_navigationInThemes', async () => {
    test.setTimeout(120_000)
    const { window } = launched
    await window.emulateMedia({ reducedMotion: 'reduce' })
    expect(await openPath(window, book(DEEPWORK))).toBe('opened')
    await setCurrentPage(window, 2)
    await expectShown(window, [2, 3])
    for (const theme of THEMES) {
      await window.evaluate(
        `document.documentElement.setAttribute('data-theme', ${JSON.stringify(theme)})`
      )
      await waitRendered(window, 2)
      await expect(arrow(window, 'Previous spread')).toBeVisible()
      await expect(arrow(window, 'Next spread')).toBeVisible()
      await expect(indicator(window)).toBeVisible()
      await goTo(window, 'abc')
      await expect(goToMessage(window)).toBeVisible()
      await screenshot(window, join('test-results', 'f004-ui', `${theme}.png`))
      await window.keyboard.press('Escape')
      await expect(goToInput(window)).toHaveCount(0)
    }
  })
})
