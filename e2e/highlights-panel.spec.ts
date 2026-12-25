import { expect, test } from '@playwright/test'
import { SERIAL } from './helpers/serial'
import { copyFile, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { savedHighlights } from './helpers/area-highlighter'
import {
  bookViewMode,
  expectInnerSize,
  expectInside,
  expectNoPageErrors,
  expectShown,
  readingArea,
  setContentSize,
  shownPages
} from './helpers/book-spread'
import { book, generated } from './helpers/fixtures'
import { getHighlights, settledHighlights } from './helpers/highlights'
import { sampleHighlight, writeHighlightsFile } from './helpers/highlights-file'
import {
  DEEP_WORK,
  EFFECTIVE_JAVA,
  EMPTY_SENTENCE,
  HIGHLIGHTS_BUTTON_LABEL,
  JAVA_PRECISELY,
  LONG_TEXT,
  READ_ONLY_TOOLTIP,
  SHORT_TEXT,
  SHORTCUT,
  closeButton,
  domRows,
  effectiveJavaItems,
  focusInfo,
  highlightsButton,
  hookRows,
  innerWidth,
  mainBox,
  openPanel,
  pagePill,
  panel,
  panelBox,
  panelList,
  panelTitle,
  rowButtonOf,
  rowDeleteOf,
  rowOf,
  rowElements,
  setLoadDelay,
  failNextHighlightsLoad,
  expectRowIds
} from './helpers/highlights-panel'
import { makeUserDataDir, requests, type LaunchedApp } from './helpers/launch'
import { blur, dispatchWheel, focusedLabel, goToInput } from './helpers/navigation'
import { getOpenBook, openPath } from './helpers/open-book'
import { toolbarLayout } from './helpers/settings'
import { computed, tokenValue } from './helpers/themes'
import { panelLoadFailedMessage } from '../src/renderer/src/lib/highlight-messages'
import {
  centerOf,
  deletedToasts,
  getHighlightSelection,
  highlightBoxes,
  highlightSession,
  highlightText,
  highlightTextSpec,
  openBookAt,
  outlines,
  pageRect,
  undoButton,
  waitTextBoxes,
  waitTextLayers
} from './helpers/text-highlighter'
import { firstAppearance, loadingSince, recordFirstAppearance } from './helpers/shimmer'
import { zoomToPercent } from './helpers/zoom'

const DIRECTIONS = ['ltr', 'rtl'] as const
const PANEL_WIDTH = 320

test.describe('highlights panel', () => {
  const session = highlightSession()
  test.afterEach(() => session.cleanup())

  async function finish(launched: LaunchedApp) {
    expect((await requests(launched.app)).blocked).toEqual([])
    await expectNoPageErrors(launched)
  }

  /** The three highlights of AC-1 saved for Effective Java; the book open at `page`. */
  async function effectiveJava(options: { page?: number; direction?: 'ltr' | 'rtl'; width?: number; height?: number; schemaVersion?: number; items?: unknown[] } = {}) {
    const path = book(EFFECTIVE_JAVA)
    const saved = effectiveJavaItems()
    const launched = await session.launch({
      saved: { book: path, items: options.items ?? saved.items, schemaVersion: options.schemaVersion }
    })
    await openBookAt(launched, path, options)
    return { launched, window: launched.window, path, ...saved }
  }

  const shownNumbers = async (window: LaunchedApp['window']) => (await shownPages(window)).map((p) => p.page)

  // ---- AC-1 ------------------------------------------------------------------------------

  test('F010_AC1_buttonOpensPanelRowsInPageOrder', async () => {
    test.setTimeout(120_000)
    const { launched, window, h13, a22, h30 } = await effectiveJava({ page: 2 })

    // Closed at start: the button is enabled, not pressed, there is no panel and no rows.
    const button = highlightsButton(window)
    await expect(button).toBeEnabled()
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await expect(panel(window)).toBeHidden()
    expect(await hookRows(window)).toEqual([])

    await button.click()
    await expect(panel(window)).toBeVisible()
    await expect(panelTitle(window)).toHaveText('Highlights (3)')
    await expect(button).toHaveAttribute('aria-pressed', 'true')

    // The rows in page order, with the page labels (the book's labels differ from its numbers).
    const wanted = [
      { id: h13.id, label: 'xii · page 13', text: SHORT_TEXT },
      { id: a22.id, label: '1 · page 22', text: 'Area highlight' },
      { id: h30.id, label: '9 · page 30', text: LONG_TEXT }
    ]
    await expect
      .poll(() => hookRows(window), { timeout: 15_000 })
      .toEqual(wanted.map((row) => ({ ...row, ids: [row.id], color: 'sunny', note: null })))
    await expect
      .poll(async () => (await domRows(window)).map(({ id, label, text }) => ({ id, label, text })), { timeout: 15_000 })
      .toEqual(wanted)

    // Text longer than 2 lines ends in "…": two lines clamped with an ellipsis, in CSS.
    const clamp = (await window.evaluate(`(() => {
      const el = document.querySelector('[data-testid="panel-row"][data-highlight-id="${h30.id}"] [data-testid="panel-row-text"]')
      const cs = getComputedStyle(el)
      return { clamp: cs.getPropertyValue('-webkit-line-clamp') || cs.getPropertyValue('line-clamp'), overflows: el.scrollHeight > el.clientHeight }
    })()`)) as { clamp: string; overflows: boolean }
    expect(clamp.clamp).toBe('2')
    expect(clamp.overflows, 'the long text is cut after 2 lines').toBe(true)
    const shortOverflows = (await window.evaluate(`(() => {
      const el = document.querySelector('[data-testid="panel-row"][data-highlight-id="${h13.id}"] [data-testid="panel-row-text"]')
      return el.scrollHeight > el.clientHeight
    })()`)) as boolean
    expect(shortOverflows, 'the short text is not cut').toBe(false)

    // The button closes it again.
    await button.click()
    await expect(panel(window)).toBeHidden()
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    expect(await hookRows(window)).toEqual([])
    await finish(launched)
  })

  test('F010_AC1_shortcutTogglesAlsoFromGoToInput', async () => {
    test.setTimeout(120_000)
    const { launched, window } = await effectiveJava({ page: 2 })
    await blur(window)

    await window.keyboard.press(SHORTCUT)
    await expect(panel(window)).toBeVisible()
    await expect(panelTitle(window)).toHaveText('Highlights (3)')
    await expect(highlightsButton(window)).toHaveAttribute('aria-pressed', 'true')
    await window.keyboard.press(SHORTCUT)
    await expect(panel(window)).toBeHidden()

    // With the focus in the go-to input it works too, both ways.
    await window.keyboard.press('Control+g')
    await expect(goToInput(window)).toBeFocused()
    await window.keyboard.press(SHORTCUT)
    await expect(panel(window)).toBeVisible()
    await expect(panelTitle(window)).toHaveText('Highlights (3)')
    await window.keyboard.press(SHORTCUT)
    await expect(panel(window)).toBeHidden()
    // The input got no "H".
    expect(await goToInput(window).inputValue()).toBe('')
    await finish(launched)
  })

  test('F010_AC1_readingAreaNarrowsBy320AndRefits', async () => {
    test.setTimeout(120_000)
    const { launched, window } = await effectiveJava({ page: 2, width: 1000, height: 900 })
    const mainBefore = await mainBox(window)
    const viewBefore = await readingArea(window)
    const shownBefore = await shownPages(window)
    const modeBefore = await bookViewMode(window)
    const widthOf = (pages: typeof shownBefore) =>
      Math.max(...pages.map((p) => (p.canvas?.x ?? 0) + (p.canvas?.width ?? 0))) - Math.min(...pages.map((p) => p.canvas?.x ?? 0))

    await openPanel(window, 'button', 3)
    const mainAfter = await mainBox(window)
    const viewAfter = await readingArea(window)
    expect(Math.abs(mainBefore.width - mainAfter.width - PANEL_WIDTH), 'the reading area narrows by 320 px').toBeLessThanOrEqual(1)
    expect(Math.abs(viewBefore.width - viewAfter.width - PANEL_WIDTH), 'so does the book view').toBeLessThanOrEqual(1)

    // The panel: 320 px wide, on the right edge, full height under the toolbar.
    const box = await panelBox(window)
    expect(Math.abs(box.width - PANEL_WIDTH)).toBeLessThanOrEqual(1)
    expect(Math.abs(box.x + box.width - (await innerWidth(window)))).toBeLessThanOrEqual(1)
    expect(Math.abs(box.y - mainBefore.y)).toBeLessThanOrEqual(1)
    expect(Math.abs(box.height - mainBefore.height)).toBeLessThanOrEqual(1)

    // The spread refits (F-003): every shown page lies inside the narrower area, and it is
    // smaller than before (or the mode changed to single pages).
    await expect
      .poll(
        async () => {
          const area = await readingArea(window)
          const pages = await shownPages(window)
          return pages.every(
            (p) => p.canvas !== null && p.canvas.x >= area.x - 1 && p.canvas.x + p.canvas.width <= area.x + area.width + 1
          )
        },
        { timeout: 15_000, message: 'the spread fits the narrower reading area' }
      )
      .toBe(true)
    const shownAfter = await shownPages(window)
    expect(widthOf(shownAfter) < widthOf(shownBefore) || (await bookViewMode(window)) !== modeBefore).toBe(true)
    for (const page of shownAfter) expectInside(page.canvas!, await readingArea(window), `page ${page.page} with the panel open`)

    // Closing gives the width back and the spread refits to the old size.
    await highlightsButton(window).click()
    await expect(panel(window)).toBeHidden()
    await expect
      .poll(async () => Math.abs((await mainBox(window)).width - mainBefore.width), { timeout: 10_000 })
      .toBeLessThanOrEqual(1)
    await expect
      .poll(async () => Math.abs(widthOf(await shownPages(window)) - widthOf(shownBefore)), { timeout: 15_000 })
      .toBeLessThanOrEqual(2)
    await finish(launched)
  })

  test('F010_AC1_rowReadsPageNWithoutOrEqualLabels', async () => {
    test.setTimeout(180_000)
    const deepPath = book(DEEP_WORK)
    const precisePath = book(JAVA_PRECISELY)
    const dir = await makeUserDataDir()
    session.track(dir)
    const deep = { ...sampleHighlight(1, 13), text: 'A sentence in Deep Work.' }
    const precise = { ...sampleHighlight(2, 13), text: 'A sentence in Java Precisely.' }
    await writeHighlightsFile(dir, deepPath, [deep])
    await writeHighlightsFile(dir, precisePath, [precise])
    const launched = await session.launch({ userDataDir: dir })
    const { window } = launched

    // DeepWork has no page labels.
    await openBookAt(launched, deepPath, { page: 12 })
    await openPanel(window, 'button', 1)
    await expect
      .poll(() => hookRows(window), { timeout: 15_000 })
      .toEqual([{ id: deep.id, ids: [deep.id], label: 'Page 13', text: 'A sentence in Deep Work.', color: 'sunny', note: null }])
    await expect.poll(async () => (await domRows(window)).map((r) => r.label)).toEqual(['Page 13'])

    // java precisely has labels equal to its page numbers.
    expect(['opened', 'unchanged']).toContain(await openPath(window, precisePath))
    await expect
      .poll(() => hookRows(window), { timeout: 15_000 })
      .toEqual([{ id: precise.id, ids: [precise.id], label: 'Page 13', text: 'A sentence in Java Precisely.', color: 'sunny', note: null }])
    await expect.poll(async () => (await domRows(window)).map((r) => r.label)).toEqual(['Page 13'])
    await finish(launched)
  })

  test('F010_AC1_toolbarOneRowAt640x480WithPanel', async () => {
    test.setTimeout(180_000)
    const { launched, window } = await effectiveJava({ page: 2, width: 1280, height: 900 })
    const { app } = launched
    const sizeOf = (item: { left: number; right: number; top: number; bottom: number }) => ({
      width: item.right - item.left,
      height: item.bottom - item.top
    })

    // At 1280 px the icon buttons are 40 px wide (zoom/theme are 40x32; direction buttons show text; these are the ones that shrink below 800 px).
    const wide = await toolbarLayout(window)
    const icons40 = wide.items
      .filter((item) => item.tag === 'button' && Math.abs(sizeOf(item).width - 40) < 0.5)
      .map((item) => item.label)
    expect(icons40, 'the Highlights button is a 40 px icon button at 1280 px').toContain(HIGHLIGHTS_BUTTON_LABEL)
    expect(icons40).toContain('Settings (Ctrl+,)')
    expect(icons40.length, 'zoom and theme buttons are 40 px wide too').toBeGreaterThanOrEqual(5)

    await setContentSize(app, 640, 480)
    await expectInnerSize(window, 640, 480)
    await openPanel(window, 'button', 3)

    const { header, items } = await toolbarLayout(window)
    const labels = items.map((item) => item.label)
    for (const wanted of [HIGHLIGHTS_BUTTON_LABEL, 'Settings (Ctrl+,)', 'Zoom', 'Reading direction']) {
      expect(labels, `the toolbar still has "${wanted}"`).toContain(wanted)
    }
    // F-013 (learner decision, spike R1): below 800 px the Theme group (3 buttons) leaves the toolbar.
    const themeLabels = ['Theme', 'Light', 'Sepia', 'Dark']
    for (const gone of themeLabels) expect(labels, `no "${gone}" control below 800 px`).not.toContain(gone)
    const staying = icons40.filter((label) => !themeLabels.includes(label))
    for (const label of staying) expect(labels, `no control is hidden: "${label}"`).toContain(label)
    expect(header.scrollWidth, 'nothing in the toolbar overflows sideways').toBeLessThanOrEqual(header.clientWidth + 1)
    for (const item of items) {
      const what = `${item.tag} "${item.label}"`
      expect(item.left, `${what}: left edge inside the toolbar`).toBeGreaterThanOrEqual(header.left - 1)
      expect(item.right, `${what}: right edge inside the toolbar`).toBeLessThanOrEqual(header.right + 1)
      expect(item.top, `${what}: top inside the toolbar`).toBeGreaterThanOrEqual(header.top - 1)
      expect(item.bottom, `${what}: bottom inside the toolbar`).toBeLessThanOrEqual(header.bottom + 1)
    }
    const centers = items.map((item) => item.centerY)
    expect(Math.max(...centers) - Math.min(...centers), 'all controls on one row').toBeLessThanOrEqual(1)

    // Learner decision (spike R1): below 800 px every 40 px icon button is 32 px.
    for (const label of staying) {
      const item = items.find((candidate) => candidate.tag === 'button' && candidate.label === label)
      expect(item, `"${label}" is in the toolbar`).toBeDefined()
      const size = sizeOf(item!)
      expect(Math.abs(size.width - 32), `"${label}" is 32 px wide, got ${size.width}`).toBeLessThanOrEqual(0.5)
      expect(Math.abs(size.height - 32), `"${label}" is 32 px high, got ${size.height}`).toBeLessThanOrEqual(0.5)
    }

    // ADV-07: below 900 px the panel lies over the page, so the reading area keeps the window's 640 px.
    const main = await mainBox(window)
    expect(Math.abs(main.width - 640), `the reading area is ${main.width} px wide`).toBeLessThanOrEqual(1)
    expect(Math.abs((await panelBox(window)).width - PANEL_WIDTH)).toBeLessThanOrEqual(1)

    // Wider windows are unchanged: back at 1280 px the buttons are 40 px again.
    await setContentSize(app, 1280, 900)
    await expectInnerSize(window, 1280, 900)
    const back = await toolbarLayout(window)
    for (const label of icons40) {
      const item = back.items.find((candidate) => candidate.tag === 'button' && candidate.label === label)
      expect(item, `"${label}" is back in the toolbar`).toBeDefined()
      expect(Math.abs(sizeOf(item!).width - 40), `"${label}" is 40 px wide at 1280 px`).toBeLessThanOrEqual(0.5)
    }
    await finish(launched)
  })

  // ---- AC-2 ------------------------------------------------------------------------------

  for (const direction of DIRECTIONS) {
    test(`F010_AC2_clickRowJumpsAndSelects_${direction}`, async () => {
      test.setTimeout(120_000)
      const { launched, window, h30, h13 } = await effectiveJava({ page: 2, direction })
      await openPanel(window, 'button', 3)
      await expect.poll(async () => (await hookRows(window)).length).toBe(3)

      // The panel stays on the right in both reading directions.
      const box = await panelBox(window)
      expect(Math.abs(box.x + box.width - (await innerWidth(window)))).toBeLessThanOrEqual(1)

      await rowButtonOf(window, h30.id).click()
      await expectShown(window, [30, 31])
      expect((await getOpenBook(window))?.currentPage).toBe(30)
      await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(h30.id)
      await expect(outlines(window).first()).toBeVisible()
      await expect(pagePill(window)).toBeVisible()
      // The panel stays open.
      await expect(panelTitle(window)).toHaveText('Highlights (3)')

      // A row on an earlier page jumps back and moves the selection.
      await rowButtonOf(window, h13.id).click()
      await expectShown(window, [12, 13])
      expect((await getOpenBook(window))?.currentPage).toBe(13)
      await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(h13.id)
      await finish(launched)
    })
  }

  test('ADV15_colourDotIsBigAndCentredOnFirstLine', async () => {
    test.setTimeout(120_000)
    const { launched, window, h30 } = await effectiveJava({ page: 2 })
    await openPanel(window, 'button', 3)
    const row = rowOf(window, h30.id)
    const dot = await row.getByTestId('panel-row-dot').boundingBox()
    const label = await row.getByTestId('panel-row-label').boundingBox()
    if (!dot || !label) throw new Error('row parts not found')
    expect(dot.width).toBeGreaterThanOrEqual(10)
    expect(dot.height).toBeGreaterThanOrEqual(10)
    expect(Math.abs(dot.y + dot.height / 2 - (label.y + label.height / 2))).toBeLessThanOrEqual(2)
    await finish(launched)
  })

  test('F010_AC2_clickRowJumpsAndSelects_singlePage800', async () => {
    test.setTimeout(120_000)
    const { launched, window, h30 } = await effectiveJava({ page: 2, width: 800, height: 700 })
    await openPanel(window, 'button', 3)
    await rowButtonOf(window, h30.id).click()
    await expect.poll(() => shownNumbers(window), { timeout: 15_000 }).toEqual([30])
    expect((await getOpenBook(window))?.currentPage).toBe(30)
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(h30.id)
    await expect(outlines(window).first()).toBeVisible()
    await expect(pagePill(window)).toBeVisible()
    await finish(launched)
  })

  test('F010_AC2_enterOnFocusedRowJumps', async () => {
    test.setTimeout(120_000)
    const { launched, window, a22, h30 } = await effectiveJava({ page: 2 })
    await openPanel(window, 'key', 3)
    await expect.poll(async () => (await hookRows(window)).length).toBe(3)

    await rowButtonOf(window, a22.id).focus()
    await window.keyboard.press('Enter')
    await expectShown(window, [22, 23])
    expect((await getOpenBook(window))?.currentPage).toBe(22)
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(a22.id)

    await rowButtonOf(window, h30.id).focus()
    await window.keyboard.press('Enter')
    await expectShown(window, [30, 31])
    expect((await getOpenBook(window))?.currentPage).toBe(30)
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(h30.id)
    await finish(launched)
  })

  test('ADV03_keyboardFirstRowFocusedArrowsEnterEscape', async () => {
    test.setTimeout(120_000)
    const { launched, window, a22, h30 } = await effectiveJava({ page: 2 })
    await blur(window)
    await openPanel(window, 'key', 3)
    await expect.poll(async () => (await hookRows(window)).length).toBe(3)

    // Opening focuses the first row; ArrowDown moves on (page order), Enter jumps.
    const ids = (await hookRows(window)).map((r) => r.id)
    await expect(rowButtonOf(window, ids[0])).toBeFocused()
    await window.keyboard.press('ArrowDown')
    await expect(rowButtonOf(window, ids[1])).toBeFocused()
    await window.keyboard.press('ArrowUp')
    await expect(rowButtonOf(window, ids[0])).toBeFocused()
    await rowButtonOf(window, h30.id).focus()
    await window.keyboard.press('Enter')
    expect((await getOpenBook(window))?.currentPage).toBe(30)
    expect(a22.id).not.toBe(h30.id)

    // Escape (the first one deselects the jumped-to highlight) closes the panel; the toolbar button has the focus.
    await rowButtonOf(window, h30.id).focus()
    await window.keyboard.press('Escape')
    await window.keyboard.press('Escape')
    await expect(panel(window)).toBeHidden()
    await expect(highlightsButton(window)).toBeFocused()
    await finish(launched)
  })

  test('F010_AC2_zoom200ScrollsFirstRectIntoView', async () => {
    test.setTimeout(180_000)
    // The page-30 highlight sits near the bottom of the page: at 200% it is far below the top.
    const low = { ...sampleHighlight(30, 30), rects: [[72, 60, 300, 74]] as Array<[number, number, number, number]>, text: LONG_TEXT }
    const { items } = effectiveJavaItems()
    const { launched, window } = await effectiveJava({ page: 2, items: [low, items[1], items[2]] })
    await zoomToPercent(window, 200)
    await openPanel(window, 'button', 3)
    await rowButtonOf(window, low.id).click()
    await expectShown(window, [30, 31])

    // The reveal runs after the page is shown: the rect ends up fully inside the reading area.
    const insideArea = async () => {
      const drawn = (await highlightBoxes(window, 30)).find((h) => h.id === low.id)
      if (drawn === undefined || drawn.rects.length === 0) return 'not drawn'
      const rect = drawn.rects[0]
      const page = await pageRect(window, 30)
      const area = await readingArea(window)
      const left = page.x + rect.x
      const top = page.y + rect.y
      const ok =
        left >= area.x - 1 &&
        left + rect.width <= area.x + area.width + 1 &&
        top >= area.y - 1 &&
        top + rect.height <= area.y + area.height + 1
      return ok ? 'inside' : `outside: rect ${Math.round(left)},${Math.round(top)} ${Math.round(rect.width)}x${Math.round(rect.height)} in area ${Math.round(area.x)},${Math.round(area.y)} ${Math.round(area.width)}x${Math.round(area.height)}`
    }
    await expect.poll(insideArea, { timeout: 10_000, message: 'the highlight\'s first rect is fully visible' }).toBe('inside')
    const scrollTop = (await window.evaluate(`document.querySelector('[data-testid="book-view"]').scrollTop`)) as number
    expect(scrollTop, 'the view really scrolled').toBeGreaterThan(0)
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(low.id)
    await finish(launched)
  })

  test('F010_AC2_escapeDeselectsThenClosesPanel', async () => {
    test.setTimeout(120_000)
    const { launched, window, h30 } = await effectiveJava({ page: 2 })
    await openPanel(window, 'button', 3)
    await rowButtonOf(window, h30.id).focus()
    await window.keyboard.press('Enter')
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(h30.id)
    await expect(outlines(window).first()).toBeVisible()
    expect((await focusInfo(window)).rowId, 'the focus stays in the panel').toBe(h30.id)

    // First Escape: the highlight is deselected, the panel stays.
    await window.keyboard.press('Escape')
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBeNull()
    await expect(outlines(window)).toHaveCount(0)
    await expect(panel(window)).toBeVisible()

    // Second Escape: the panel closes.
    await window.keyboard.press('Escape')
    await expect(panel(window)).toBeHidden()
    await expect(highlightsButton(window)).toHaveAttribute('aria-pressed', 'false')
    await finish(launched)
  })

  // ---- AC-3 ------------------------------------------------------------------------------

  test('F010_AC3_deleteFromRowUpdatesPageFileTitleToast', async () => {
    test.setTimeout(120_000)
    const { launched, window, path, h13, a22, h30 } = await effectiveJava({ page: 12 })
    await openPanel(window, 'button', 3)
    await expect.poll(async () => (await highlightBoxes(window, 13)).length).toBe(1)

    await rowDeleteOf(window, h13.id).click()
    await expectRowIds(window, [a22.id, h30.id])
    await expect(panelTitle(window)).toHaveText('Highlights (2)')
    await expect(rowOf(window, h13.id)).toHaveCount(0)
    await expect.poll(async () => (await highlightBoxes(window, 13)).length).toBe(0)
    await expect
      .poll(async () => (await savedHighlights(launched, path)).map((h) => h['id']))
      .toEqual([h30.id, a22.id])
    await expect.poll(() => deletedToasts(window)).toEqual(['Highlight deleted.'])
    await finish(launched)
  })

  test('F010_AC3_focusMovesToNextPreviousOrClose', async () => {
    test.setTimeout(120_000)
    const { launched, window, h13, a22, h30 } = await effectiveJava({ page: 2 })
    await openPanel(window, 'button', 3)
    await expect.poll(async () => (await hookRows(window)).length).toBe(3)

    // A middle row: the focus goes to the next row.
    await rowDeleteOf(window, a22.id).click()
    await expectRowIds(window, [h13.id, h30.id])
    await expect.poll(async () => (await focusInfo(window)).rowId).toBe(h30.id)

    // The last row: the focus goes to the previous row.
    await rowDeleteOf(window, h30.id).click()
    await expectRowIds(window, [h13.id])
    await expect.poll(async () => (await focusInfo(window)).rowId).toBe(h13.id)

    // The only row: the focus goes to the close button.
    await rowDeleteOf(window, h13.id).click()
    await expectRowIds(window, [])
    await expect.poll(async () => (await focusInfo(window)).label).toBe('Close highlights')
    await expect(closeButton(window)).toBeFocused()
    await finish(launched)
  })

  test('F010_AC3_undoRestoresRowInOrder', async () => {
    test.setTimeout(120_000)
    const { launched, window, path, h13, a22, h30 } = await effectiveJava({ page: 12 })
    await openPanel(window, 'button', 3)
    await expect.poll(async () => (await highlightBoxes(window, 13)).length).toBe(1)

    await rowDeleteOf(window, h13.id).click()
    await expectRowIds(window, [a22.id, h30.id])
    await expect(undoButton(window)).toBeVisible()

    await undoButton(window).click()
    await expectRowIds(window, [h13.id, a22.id, h30.id])
    await expect(panelTitle(window)).toHaveText('Highlights (3)')
    await expect.poll(async () => (await highlightBoxes(window, 13)).length).toBe(1)
    await expect
      .poll(async () => (await savedHighlights(launched, path)).map((h) => h['id']).sort())
      .toEqual([h13.id, a22.id, h30.id].sort())
    expect(await deletedToasts(window)).toEqual([])
    await finish(launched)
  })

  // ---- AC-4 ------------------------------------------------------------------------------

  test('F010_AC4_emptyState', async () => {
    test.setTimeout(120_000)
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, book(DEEP_WORK), { page: 1 })
    await openPanel(window, 'button')

    await expect(panelTitle(window)).toHaveText('Highlights (0)')
    const empty = window.getByTestId('panel-empty')
    await expect(empty).toBeVisible()
    await expect(empty).toContainText(EMPTY_SENTENCE)
    await expect(empty.locator('svg.lucide-highlighter'), 'the Highlighter icon').toHaveCount(1)
    await expect(rowElements(window)).toHaveCount(0)
    await finish(launched)
  })

  test('F010_AC4_changedFileState', async () => {
    test.setTimeout(120_000)
    const bookDir = await mkdtemp(join(tmpdir(), 'book-reader-f010-'))
    session.track(bookDir)
    const javaPath = join(bookDir, JAVA_PRECISELY)
    await copyFile(book(JAVA_PRECISELY), javaPath)
    const dir = await makeUserDataDir()
    session.track(dir)
    await writeHighlightsFile(dir, javaPath, [1, 2, 3].map((n) => sampleHighlight(n, 10 * n)))
    // The book is replaced under the same name (F-007 AC-4): its 3 old highlights are hidden.
    await copyFile(generated('one-page.pdf'), javaPath)

    const launched = await session.launch({ userDataDir: dir })
    const { window } = launched
    await openBookAt(launched, javaPath, { page: 1 })
    expect((await getHighlights(window)).status).toBe('changed')
    await openPanel(window, 'button')

    const changed = window.getByTestId('panel-changed')
    await expect(changed).toBeVisible()
    await expect(changed).toContainText('This file has changed since you highlighted it, so its 3 old highlights are hidden.')
    await expect(changed.locator('svg'), 'a warning icon').not.toHaveCount(0)
    await expect(rowElements(window)).toHaveCount(0)
    expect(await hookRows(window)).toEqual([])
    await expect(panelTitle(window)).toHaveText('Highlights (0)')
    await finish(launched)
  })

  test('F010_AC4_loadingShimmerAfter300ms', SERIAL, async () => {
    test.setTimeout(120_000)
    const path = book(DEEP_WORK)
    const a = { ...sampleHighlight(1, 20), text: 'First saved sentence.' }
    const b = { ...sampleHighlight(2, 40), text: 'Second saved sentence.' }
    const launched = await session.launch({ saved: { book: path, items: [a, b] } })
    const { window } = launched
    await setContentSize(launched.app, 1600, 900)
    await expectInnerSize(window, 1600, 900)

    // The page's own clocks: the app records when the highlights started loading; a recorder in
    // the page records the first frame with a shimmer row. A clock read from the test process
    // shifted under load (266 ms measured for a correct 300 ms wait).
    await recordFirstAppearance(window, 'panel-shimmer')
    const { installedAt } = await firstAppearance(window)
    await setLoadDelay(window, 2000)
    expect(['opened', 'unchanged']).toContain(await openPath(window, path))
    expect((await getHighlights(window)).status, 'still loading when the panel opens').toBe('loading')
    await openPanel(window, 'key')

    await expect.poll(async () => (await firstAppearance(window)).shownAt, { timeout: 5000 }).not.toBeNull()
    const since = (await loadingSince(window)).highlights
    const seen = await firstAppearance(window)
    expect(since, 'the app saw this load start (after the recorder)').toBeGreaterThan(installedAt)
    expect(seen.shownAt! - since, 'no shimmer before 300 ms of loading').toBeGreaterThanOrEqual(295)
    expect(seen.firstCount, '3 shimmer rows').toBe(3)
    await expect(panelTitle(window)).toHaveText('Highlights')

    // Loaded: the shimmer is gone and the rows are there.
    await settledHighlights(window)
    await expect(window.getByTestId('panel-shimmer')).toHaveCount(0)
    await expectRowIds(window, [a.id, b.id])
    await finish(launched)
  })

  test('F010_AC4_failedLoadShowsErrorState', async () => {
    test.setTimeout(120_000)
    const launched = await session.launch()
    const { window } = launched
    await failNextHighlightsLoad(window)
    expect(['opened', 'unchanged']).toContain(await openPath(window, book(DEEP_WORK)))
    await expect.poll(async () => (await getHighlights(window)).status, { timeout: 15_000 }).toBe('none')
    await highlightsButton(window).click()
    await expect(panel(window)).toBeVisible()

    const error = window.getByTestId('panel-error')
    await expect(error).toBeVisible()
    await expect(error).toContainText(panelLoadFailedMessage(DEEP_WORK))
    await expect(window.getByTestId('panel-empty')).toHaveCount(0)
    await expect(panelTitle(window)).toHaveText('Highlights')
    const danger = await tokenValue(window, 'color', '--danger')
    expect(await computed(window, '[data-testid="panel-error"] svg', 'color')).toBe(danger)
    await finish(launched)
  })

  // D20 / batch-5: with no book open the Library (here its empty state) is the screen and the
  // reading tools are hidden, and no way out of it exists without a book. So AC-4's "no book" half
  // is checked there: the Highlights button isn't shown and Ctrl+Shift+H does nothing.
  test('F010_AC4_noBookButtonHiddenShortcutNothing', async () => {
    test.setTimeout(120_000)
    const launched = await session.launch()
    const { window } = launched
    const button = highlightsButton(window)
    await expect(window.getByText('Pick a book to start reading')).toBeVisible()
    await expect(window.getByRole('button', { name: 'Open', exact: true })).toBeVisible()
    expect(await getOpenBook(window)).toBeNull()
    await expect(button).toHaveCount(0)

    await window.keyboard.press(SHORTCUT)
    await window.waitForTimeout(400)
    await expect(panel(window)).toBeHidden()
    await expect(button).toHaveCount(0)

    // Nothing was remembered: after a book opens the panel is still closed, and now the shortcut works.
    await openBookAt(launched, book(DEEP_WORK), { page: 1 })
    await expect(button).toBeEnabled()
    await expect(panel(window)).toBeHidden()
    await blur(window)
    await window.keyboard.press(SHORTCUT)
    await expect(panel(window)).toBeVisible()
    await expect(panelTitle(window)).toHaveText('Highlights (0)')
    await finish(launched)
  })

  // ---- AC-5 ------------------------------------------------------------------------------

  test('F010_AC5_liveUpdateOnHighlightAndDelete', async () => {
    test.setTimeout(180_000)
    const path = book(DEEP_WORK)
    const saved = { ...sampleHighlight(30, 30), text: 'Saved on page thirty.' }
    const launched = await session.launch({ saved: { book: path, items: [saved] } })
    const { window } = launched
    await openBookAt(launched, path, { page: 20 })
    await expectShown(window, [20, 21])
    await waitTextLayers(window, [20, 21])
    await openPanel(window, 'key', 1)
    await expectRowIds(window, [saved.id])

    // The longest text span on page 20 is the "sentence" to highlight.
    const sentence = (await window.evaluate(`(() => {
      const spans = Array.from(document.querySelectorAll('[data-page="20"] .textLayer span'))
      const texts = spans.slice(0, 40).map((s) => (s.textContent || '').trim()).filter((t) => t.length >= 8)
      texts.sort((x, y) => y.length - x.length)
      return texts[0] || ''
    })()`)) as string
    expect(sentence.length, 'page 20 has text to highlight').toBeGreaterThanOrEqual(8)
    await waitTextBoxes(window, 20, sentence)
    await highlightText(window, 20, sentence, 'key')

    // A row for it appears in page order, without reopening the panel.
    await expect.poll(async () => (await hookRows(window)).length, { timeout: 15_000 }).toBe(2)
    const rows = await hookRows(window)
    expect(rows[0]?.label).toBe('Page 20')
    expect(rows[1]?.id).toBe(saved.id)
    const createdId = rows[0]!.id
    await expect(panelTitle(window)).toHaveText('Highlights (2)')
    await expect(rowOf(window, createdId)).toBeVisible()

    // Deleting it on the page removes its row.
    const drawn = (await highlightBoxes(window, 20)).find((h) => h.id === createdId)
    expect(drawn, 'the new highlight is drawn').toBeDefined()
    const point = await centerOf(window, 20, drawn!.rects[0]!)
    await window.mouse.click(point.x, point.y)
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(createdId)
    await pagePill(window).click()
    await expectRowIds(window, [saved.id])
    await expect(rowOf(window, createdId)).toHaveCount(0)
    await finish(launched)
  })

  test('F010_AC5_keysWheelGoToWorkWhileOpen', async () => {
    test.setTimeout(180_000)
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, book(DEEP_WORK), { page: 20 })
    await expectShown(window, [20, 21])
    await openPanel(window, 'key', 0)
    await blur(window)

    // The panel is not modal: the page keys, the wheel and Ctrl+G keep working.
    await window.keyboard.press('ArrowRight')
    await expectShown(window, [22, 23])
    expect((await getOpenBook(window))?.currentPage).toBe(22)

    await window.waitForTimeout(300)
    await dispatchWheel(window, [{ deltaY: 100, atMs: 0 }])
    await expectShown(window, [24, 25])

    await window.waitForTimeout(300)
    await window.keyboard.press('Control+g')
    await expect(goToInput(window)).toBeFocused()
    await goToInput(window).fill('40')
    await window.keyboard.press('Enter')
    await expectShown(window, [40, 41])
    expect((await getOpenBook(window))?.currentPage).toBe(40)
    await expect(panel(window)).toBeVisible()
    await finish(launched)
  })

  // ---- AC-6 ------------------------------------------------------------------------------

  const many = () => Array.from({ length: 5000 }, (_, i) => sampleHighlight(i))

  test('F010_AC6_5000HighlightsFirstRowsWithin1s', SERIAL, async () => {
    test.setTimeout(240_000)
    const path = book(DEEP_WORK)
    const launched = await session.launch({ saved: { book: path, items: many() } })
    const { window } = launched
    await openBookAt(launched, path, { page: 1 })
    expect((await getHighlights(window)).highlights).toHaveLength(5000)
    await blur(window)

    const started = Date.now()
    await window.keyboard.press(SHORTCUT)
    await expect(rowElements(window).first()).toBeVisible({ timeout: 1000 })
    expect(Date.now() - started, 'the first rows are shown within 1 s of the key press').toBeLessThan(1500)
    await expect(panelTitle(window)).toHaveText('Highlights (5000)')

    // Only a few rows are mounted; all 5000 are in the hook, in order.
    const mounted = (await domRows(window)).length
    expect(mounted).toBeGreaterThan(0)
    expect(mounted, 'rows outside the view are not mounted').toBeLessThan(100)
    await expect.poll(async () => (await hookRows(window)).length, { timeout: 10_000 }).toBe(5000)
    const lastId = sampleHighlight(4979).id // the last row: page 60, the largest id
    expect((await hookRows(window))[4999]?.id).toBe(lastId)
    expect((await hookRows(window))[0]?.label).toBe('Page 1')

    // Scrolled to the end, the last row is there and opens.
    await window.evaluate(`(() => { const l = document.querySelector('[data-testid="panel-list"]'); l.scrollTop = l.scrollHeight })()`)
    await expect(rowButtonOf(window, lastId)).toBeVisible({ timeout: 10_000 })
    expect((await domRows(window)).length).toBeLessThan(100)
    await rowButtonOf(window, lastId).click()
    await expectShown(window, [60, 61])
    expect((await getOpenBook(window))?.currentPage).toBe(60)
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(lastId)
    await expect(panelList(window)).toBeVisible()
    await finish(launched)
  })

  test('F010_AC6_tabOverFirstRowsAndEscapeReturnsFocus', async () => {
    test.setTimeout(240_000)
    const path = book(DEEP_WORK)
    const launched = await session.launch({ saved: { book: path, items: many() } })
    const { window } = launched
    await openBookAt(launched, path, { page: 1 })
    await blur(window)
    await window.keyboard.press(SHORTCUT)
    await expect(rowElements(window).first()).toBeVisible({ timeout: 5000 })
    await expect.poll(async () => (await hookRows(window)).length, { timeout: 10_000 }).toBe(5000)
    const firstIds = (await hookRows(window)).slice(0, 4).map((r) => r.id)
    expect((await getHighlightSelection(window)).selectedId).toBeNull()

    // Tab from the close button: the colour buttons (F-048), then row 1's button, then only row buttons and Trash buttons of
    // the first rows, reaching row 2's button.
    await closeButton(window).focus()
    // F-048: the five colour buttons sit between Close and the list.
    for (const colour of ['Sunny', 'Mint', 'Sky', 'Pink', 'Lavender']) {
      await window.keyboard.press('Tab')
      expect((await focusInfo(window)).label, `the colour button ${colour}`).toBe(`Show only ${colour} highlights`)
    }
    const visited: Array<{ rowId: string | null; testId: string | null }> = []
    for (let i = 0; i < 6; i++) {
      await window.keyboard.press('Tab')
      const info = await focusInfo(window)
      visited.push({ rowId: info.rowId, testId: info.testId })
    }
    expect(visited[0], 'the first Tab reaches the first row').toEqual({ rowId: firstIds[0], testId: 'panel-row-button' })
    for (const step of visited) {
      expect(['panel-row-button', 'panel-delete'], `tab stop ${JSON.stringify(step)}`).toContain(step.testId)
      expect(firstIds, `tab stop ${JSON.stringify(step)} is on one of the first rows`).toContain(step.rowId)
    }
    expect(visited).toContainEqual({ rowId: firstIds[0], testId: 'panel-delete' })
    expect(visited).toContainEqual({ rowId: firstIds[1], testId: 'panel-row-button' })

    // Escape with the focus in the panel closes it; the focus returns to the toolbar button.
    await window.keyboard.press('Escape')
    await expect(panel(window)).toBeHidden()
    await expect.poll(() => focusedLabel(window)).toBe(HIGHLIGHTS_BUTTON_LABEL)
    await expect(highlightsButton(window)).toBeFocused()
    await finish(launched)
  })

  // ---- edge cases ------------------------------------------------------------------------

  test('F010_Edge_readOnlyDeleteDisabledWithTooltip', async () => {
    test.setTimeout(120_000)
    const { launched, window, path, h13, a22, h30 } = await effectiveJava({ page: 2, schemaVersion: 2 })
    expect((await getHighlights(window)).readOnly).toBe(true)
    await openPanel(window, 'button', 3)
    await expectRowIds(window, [h13.id, a22.id, h30.id])

    for (const id of [h13.id, a22.id, h30.id]) {
      await expect(rowDeleteOf(window, id)).toBeDisabled()
      await expect(rowDeleteOf(window, id)).toHaveAttribute('title', READ_ONLY_TOOLTIP)
    }
    // The rows still work, and nothing was written.
    await rowButtonOf(window, h30.id).click()
    await expectShown(window, [30, 31])
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(h30.id)
    expect((await savedHighlights(launched, path)).map((h) => h['id'])).toEqual([h30.id, a22.id, h13.id])
    await finish(launched)
  })

  test('F010_Edge_panelStaysOpenOnNewBook', async () => {
    test.setTimeout(180_000)
    const effective = book(EFFECTIVE_JAVA)
    const deepPath = book(DEEP_WORK)
    const saved = effectiveJavaItems()
    const deep = { ...sampleHighlight(5, 7), text: 'A sentence in Deep Work.' }
    const dir = await makeUserDataDir()
    session.track(dir)
    await writeHighlightsFile(dir, effective, saved.items)
    await writeHighlightsFile(dir, deepPath, [deep])
    const launched = await session.launch({ userDataDir: dir })
    const { window } = launched
    await openBookAt(launched, effective, { page: 2 })
    await openPanel(window, 'key', 3)
    await expectRowIds(window, [saved.h13.id, saved.a22.id, saved.h30.id])

    expect(['opened', 'unchanged']).toContain(await openPath(window, deepPath))
    await expectRowIds(window, [deep.id])
    await expect(panel(window)).toBeVisible()
    await expect(highlightsButton(window)).toHaveAttribute('aria-pressed', 'true')
    await finish(launched)
  })

  test('F010_Edge_oldSplitPairWithoutGroupIdGivesTwoRows', async () => {
    test.setTimeout(180_000)
    // A split pair made before F-029 has no groupId: it stays two highlights, two rows.
    const spec = await highlightTextSpec()
    const [part1, part2] = spec.sentences.S3.lines
    const path = generated('highlight-text.pdf')
    const items = [part1, part2].map((line, i) => ({
      ...sampleHighlight(i + 1, line.page),
      rects: [[...line.box]],
      text: line.text
    }))
    const launched = await session.launch({ saved: { book: path, items } })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await expectShown(window, [2, 3])

    await openPanel(window, 'button', 2)
    await expect.poll(async () => (await hookRows(window)).length).toBe(2)
    const rows = await hookRows(window)
    expect(rows[0]?.label).toMatch(/(^Page 2$)|( · page 2$)/)
    expect(rows[0]?.text).toBe(part1.text)
    expect(rows[1]?.label).toMatch(/(^Page 3$)|( · page 3$)/)
    expect(rows[1]?.text).toBe(part2.text)
    expect(rows.map((r) => r.ids.length)).toEqual([1, 1])
    await finish(launched)
  })
})
