import { expect, test } from '@playwright/test'
import { join } from 'node:path'
import {
  bookViewMode,
  canvasOf,
  chooseRightToLeft,
  expectDirectionPressed,
  expectHorizontallyCentered,
  expectInnerSize,
  expectInside,
  expectNoPageErrors,
  expectShown,
  expectVerticallyCentered,
  pageOf,
  readingArea,
  screenshot,
  setContentSize,
  shownPages,
  waitRendered,
  withinPx
} from './helpers/book-spread'
import { inViewMenu } from './helpers/view-menu'
import { ALLA_PRIMA, book, generated } from './helpers/fixtures'
import { openHarness, launchApp, type LaunchedApp } from './helpers/launch'
import { harness } from './helpers/harness'
import { getOpenBook, openPath, setCurrentPage } from './helpers/open-book'

const SPRING = 'Build+Your+API+with+Spring.pdf'
const BUFFALO = 'buffalo-nationalism-1.pdf'
const DEEPWORK = 'DeepWork.pdf'
const THEMES = ['light', 'sepia', 'dark']

test.describe('book spread', () => {
  let launched: LaunchedApp

  test.beforeEach(async () => {
    launched = await launchApp()
  })
  test.afterEach(async () => {
    await launched.close()
  })

  test('F003_AC3_allLandscapeOneCentered', async () => {
    test.setTimeout(180_000)
    const { window } = launched
    expect(await openPath(window, book(ALLA_PRIMA))).toBe('opened')

    for (const n of [1, 2]) {
      if (n > 1) await setCurrentPage(window, n)
      await expectShown(window, [n])
      await waitRendered(window, 1)
      const shown = await shownPages(window)
      expect(shown).toHaveLength(1)
      expect(pageOf(shown, n).side).toBe('center')
      const area = await readingArea(window)
      expectHorizontallyCentered([pageOf(shown, n).box], area, `page ${n}`)
      if (n === 1) await screenshot(window, join('test-results', 'f003', 'ac3.png'))
    }
    await expectNoPageErrors(launched)
  })

  test('F003_AC4_sidesAndDirectionToggle', async () => {
    test.setTimeout(120_000)
    const { window } = launched
    const outDir = join('test-results', 'f003')
    expect(await openPath(window, book(SPRING))).toBe('opened')

    // Left to right is the starting direction.
    await expectDirectionPressed(window, 'Left to right')

    // The cover is on the right half.
    await expectShown(window, [1])
    await waitRendered(window, 1)
    let area = await readingArea(window)
    let shown = await shownPages(window)
    expect(pageOf(shown, 1).side).toBe('right')
    expect(pageOf(shown, 1).box.x).toBeGreaterThanOrEqual(area.x + area.width / 2 + 4 - 1)

    // The lone last page is on the left half.
    await setCurrentPage(window, 106)
    await expectShown(window, [106])
    await waitRendered(window, 1)
    area = await readingArea(window)
    shown = await shownPages(window)
    expect(pageOf(shown, 106).side).toBe('left')
    const lone = pageOf(shown, 106).box
    expect(lone.x + lone.width).toBeLessThanOrEqual(area.x + area.width / 2 - 4 + 1)

    // [2, 3]: page 2 on the left, page 3 on the right.
    await setCurrentPage(window, 2)
    await expectShown(window, [2, 3])
    await waitRendered(window, 2)
    shown = await shownPages(window)
    expect(pageOf(shown, 2).side).toBe('left')
    expect(pageOf(shown, 3).side).toBe('right')
    expect(pageOf(shown, 2).box.x).toBeLessThan(pageOf(shown, 3).box.x)
    await screenshot(window, join(outDir, 'ltr.png'))

    // Switching to right to left keeps the same pages and the same current page.
    await chooseRightToLeft(window)
    await expectShown(window, [2, 3])
    await waitRendered(window, 2)
    shown = await shownPages(window)
    expect(pageOf(shown, 2).side).toBe('right')
    expect(pageOf(shown, 3).side).toBe('left')
    expect(pageOf(shown, 2).box.x).toBeGreaterThan(pageOf(shown, 3).box.x)
    expect((await getOpenBook(window))?.currentPage).toBe(2)
    await screenshot(window, join(outDir, 'rtl.png'))

    await expectNoPageErrors(launched)
  })

  test('F003_AC5_mixedHeightsFit', async () => {
    const { app, window } = launched
    await setContentSize(app, 1600, 900)
    await expectInnerSize(window, 1600, 900)
    expect(await openPath(window, generated('mixed-sizes.pdf'))).toBe('opened')

    await expectShown(window, [1])
    const area = await readingArea(window)
    withinPx(area.x, 56, 1, 'reading area x')
    withinPx(area.y, 0, 1, 'reading area y')
    withinPx(area.width, 1544, 1, 'reading area width')
    withinPx(area.height, 852, 1, 'reading area height')

    const check = async (label: string) => {
      await setCurrentPage(window, 2)
      await expectShown(window, [2, 3])
      await waitRendered(window, 2)
      const shown = await shownPages(window)
      const a = canvasOf(shown, 2)
      const b = canvasOf(shown, 3)
      withinPx(a.height, b.height, 1, `${label}: page heights`)
      expectInside(a, area, `${label}: page 2`)
      expectInside(b, area, `${label}: page 3`)
      expectHorizontallyCentered([a, b], area, label)
    }
    await check('ltr')
    await chooseRightToLeft(window)
    await check('rtl')

    await expectNoPageErrors(launched)
  })

  test('F003_AC6_landscapePageFits', async () => {
    test.setTimeout(120_000)
    // The page's true size, read with the render harness in its own launch.
    const reader = await launchApp()
    let truth: { width: number; height: number }
    try {
      await openHarness(reader.window)
      const h = harness(reader.window)
      const opened = await h.open(book(BUFFALO))
      if (!opened.ok) throw new Error(`the harness could not open ${BUFFALO}`)
      truth = (await h.pageSizes()).sizes[167]
    } finally {
      await reader.close()
    }
    expect(truth.width).toBeGreaterThan(truth.height)

    const { app, window } = launched
    await setContentSize(app, 1600, 900)
    await expectInnerSize(window, 1600, 900)
    expect(await openPath(window, book(BUFFALO))).toBe('opened')

    const check = async (label: string) => {
      await setCurrentPage(window, 168)
      await expectShown(window, [168])
      await waitRendered(window, 1)
      const shown = await shownPages(window)
      expect(shown).toHaveLength(1)
      expect(pageOf(shown, 168).side).toBe('center')
      const area = await readingArea(window)
      const canvas = canvasOf(shown, 168)
      expectInside(canvas, area, label)
      expectHorizontallyCentered([canvas], area, label)
      expectVerticallyCentered([canvas], area, label)
      const ratio = canvas.width / canvas.height / (truth.width / truth.height)
      expect(Math.abs(ratio - 1), `${label}: aspect ratio`).toBeLessThan(0.01)
    }
    await check('ltr')
    await screenshot(window, join('test-results', 'f003', 'ac6-ltr.png'))
    await chooseRightToLeft(window)
    await check('rtl')
    await screenshot(window, join('test-results', 'f003', 'ac6-rtl.png'))

    await expectNoPageErrors(launched)
  })

  /** The narrow / wide / narrow walk of AC-7; `rtl` clicks "Right to left" first. */
  async function narrowWideNarrow(rtl: boolean) {
    test.setTimeout(120_000)
    const { app, window } = launched
    expect(await openPath(window, book(DEEPWORK))).toBe('opened')
    if (rtl) await chooseRightToLeft(window)
    await setCurrentPage(window, 3)

    const step = async (width: number, mode: 'single' | 'spread') => {
      await setContentSize(app, width, 800)
      await expectInnerSize(window, width, 800)
      await expect.poll(() => bookViewMode(window)).toBe(mode)
      if (mode === 'single') {
        await expectShown(window, [3])
        expect(pageOf(await shownPages(window), 3).side).toBe('center')
      } else {
        await expectShown(window, [2, 3])
        const shown = await shownPages(window)
        const left = rtl ? 3 : 2
        const right = rtl ? 2 : 3
        expect(pageOf(shown, left).box.x).toBeLessThan(pageOf(shown, right).box.x)
      }
      await waitRendered(window, mode === 'single' ? 1 : 2)
      expect((await getOpenBook(window))?.currentPage).toBe(3)
    }
    await step(896, 'single') // reading area 840: the window less the 56 px rail
    await step(1400, 'spread')
    await step(896, 'single')
    await expectNoPageErrors(launched)
  }

  test('F003_AC7_singlePageWhenNarrow_ltr', async () => {
    await narrowWideNarrow(false)
  })

  test('F003_AC7_singlePageWhenNarrow_rtl', async () => {
    await narrowWideNarrow(true)
  })

  test('F003_ui_spreadInThemes', async () => {
    test.setTimeout(120_000)
    const { window } = launched
    await window.emulateMedia({ reducedMotion: 'reduce' })
    const outDir = join('test-results', 'f003-ui')
    expect(await openPath(window, book(SPRING))).toBe('opened')
    await setCurrentPage(window, 2)
    await expectShown(window, [2, 3])
    await waitRendered(window, 2)

    for (const theme of THEMES) {
      await window.evaluate(
        `document.documentElement.setAttribute('data-theme', ${JSON.stringify(theme)})`
      )
      // The direction buttons are in the page only while the View menu is open.
      const frames = (await inViewMenu(window, () => window.evaluate(`(() => {
        const probe = document.createElement('span')
        probe.style.color = 'var(--focus-ring)'
        document.body.appendChild(probe)
        const ring = getComputedStyle(probe).color
        probe.remove()
        const buttons = [...document.querySelectorAll('[role="group"][aria-label="Reading direction"] button')]
        const shadows = (pressed) =>
          buttons.filter((b) => b.getAttribute('aria-pressed') === pressed).map((b) => getComputedStyle(b).boxShadow)
        return { ring, pressed: shadows('true'), other: shadows('false') }
      })()`))) as { ring: string; pressed: string[]; other: string[] }
      expect(frames.pressed, `${theme}: the frame of the choice in force`).toEqual([`${frames.ring} 0px 0px 0px 2px inset`])
      expect(frames.other, `${theme}: no frame on the other`).toEqual(['none'])
      await screenshot(window, join(outDir, `${theme}-spread.png`))
    }
    await expectNoPageErrors(launched)
  })
})
