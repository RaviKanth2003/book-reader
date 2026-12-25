import { expect, test } from '@playwright/test'
import { SERIAL } from './helpers/serial'
import { expectInnerSize, expectShown, setContentSize } from './helpers/book-spread'
import {
  BROKEN_TOOLTIP,
  CONTENTS_BUTTON_LABEL,
  EMPTY_SENTENCE,
  NO_OUTLINE_BOOK,
  OUTLINE_PDF,
  OUTLINE_ROWS,
  SHORTCUT,
  SPRING,
  chevronOf,
  closeContents,
  contentsButton,
  contentsPanel,
  contentsRows,
  contentsTitle,
  currentTitles,
  errorSentence,
  expectRowCount,
  failNextOutline,
  goToPage,
  openContents,
  outlinePdf,
  pdfjsOutlineCount,
  pdfjsOutlinePages,
  rowButton,
  rowOf,
  setOutlineDelay,
  shimmerRows
} from './helpers/contents-panel'
import { book } from './helpers/fixtures'
import { highlightsButton, panel as highlightsPanel } from './helpers/highlights-panel'
import { launchApp, logLines, logText, requests, type LaunchedApp } from './helpers/launch'
import {
  expectDialogClosed,
  expectDialogOpen,
  linkDialogState,
  openedUrls,
  sendLinkDialogInput,
  stubOpenExternal
} from './helpers/links'
import { arrow, blur, goToInput, setDirection } from './helpers/navigation'
import { firstAppearance, loadingSince, recordFirstAppearance } from './helpers/shimmer'
import { zoomText } from './helpers/zoom'
import { getOpenBook, openPath, setCurrentPage } from './helpers/open-book'
import { toolbarLayout } from './helpers/settings'
import { computed, tokenValue } from './helpers/themes'

const DIRECTIONS = ['ltr', 'rtl'] as const

test.describe('contents panel', () => {
  const launches: LaunchedApp[] = []
  test.afterEach(async () => {
    for (const launched of launches.reverse()) await launched.close()
    launches.length = 0
  })

  /** Launches the app at `width` x `height`; opens `path` when given and waits until a page is drawn. */
  async function start(path: string | null, size: { width?: number; height?: number } = {}) {
    const launched = await launchApp()
    launches.push(launched)
    const { app, window } = launched
    const { width = 1600, height = 900 } = size
    await setContentSize(app, width, height)
    await expectInnerSize(window, width, height)
    if (path !== null) {
      expect(await openPath(window, path)).toBe('opened')
      await expect(window.getByTestId('page-canvas').first()).toHaveAttribute('data-state', 'rendered', {
        timeout: 60_000
      })
    }
    return launched
  }

  /** Docked (wide): still open after a jump. Overlay (under 900 px): closed by it, so open it again. */
  async function expectDockState(window: LaunchedApp['window'], width: number) {
    if (width < 900) {
      await expect(contentsPanel(window)).toBeHidden()
      await openContents(window)
    } else {
      await expect(contentsPanel(window)).toBeVisible()
    }
  }

  const currentPageOf = async (window: LaunchedApp['window']) => (await getOpenBook(window))?.currentPage

  // ---- AC-1 ------------------------------------------------------------------------------

  test('F013_AC1_buttonAndShortcutListEntriesAndCollapse', async () => {
    test.setTimeout(120_000)
    const { window } = await start(outlinePdf())

    // Closed at start: an enabled, unpressed button, no panel and no rows.
    const button = contentsButton(window)
    await expect(button, 'the toolbar has a "Contents" button').toHaveCount(1)
    await expect(button).toBeEnabled()
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await expect(contentsPanel(window)).toBeHidden()
    expect(await contentsRows(window)).toEqual([])

    await button.click()
    await expect(contentsPanel(window)).toBeVisible()
    await expect(contentsTitle(window)).toBeVisible()
    await expect(button).toHaveAttribute('aria-pressed', 'true')

    // The 8 entries in order with their levels and page labels (F-004's labels); none is current on page 1.
    await expect.poll(() => contentsRows(window), { timeout: 15_000 }).toEqual(OUTLINE_ROWS)
    await expect(rowButton(window, 'Website').getByTestId('contents-row-external')).toHaveCount(1)

    // The chevron icon is drawn in --text-muted, not the button's --text.
    const muted = await tokenValue(window, 'color', '--text-muted')
    expect(await computed(window, '[data-testid="contents-chevron"] svg', 'color')).toBe(muted)
    await expect(rowButton(window, 'Preface').getByTestId('contents-row-label')).toHaveText('i')

    // "Part One"'s chevron collapses its three descendants and expands them again.
    const chevron = chevronOf(window, 'Part One')
    await expect(chevronOf(window, 'Preface')).toHaveCount(0)
    await expect(chevron).toHaveAttribute('aria-expanded', 'true')
    await chevron.click()
    await expect(chevron).toHaveAttribute('aria-expanded', 'false')
    await expect
      .poll(async () => (await contentsRows(window)).map((r) => r.title))
      .toEqual(['Preface', 'Part One', 'Broken entry', 'Website', 'Part Two'])
    await chevron.click()
    await expect(chevron).toHaveAttribute('aria-expanded', 'true')
    await expect.poll(() => contentsRows(window)).toEqual(OUTLINE_ROWS)

    // The button closes it; the shortcut opens and closes it, also with focus in the go-to input.
    await button.click()
    await expect(contentsPanel(window)).toBeHidden()
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await blur(window)
    await window.keyboard.press('Control+g')
    await expect(goToInput(window)).toBeFocused()
    await window.keyboard.press(SHORTCUT)
    await expect(contentsPanel(window)).toBeVisible()
    await blur(window)
    await window.keyboard.press(SHORTCUT)
    await expect(contentsPanel(window)).toBeHidden()

    // One panel at a time: highlights closes contents and the reverse.
    await openContents(window)
    await highlightsButton(window).click()
    await expect(highlightsPanel(window)).toBeVisible()
    await expect(contentsPanel(window)).toBeHidden()
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await button.click()
    await expect(contentsPanel(window)).toBeVisible()
    await expect(highlightsPanel(window)).toBeHidden()
    await expect.poll(() => contentsRows(window)).toEqual(OUTLINE_ROWS)
  })

  test('F013_AC1_springEntryCountMatchesPdfjs', async () => {
    test.setTimeout(120_000)
    const file = book(SPRING)
    // FIXTURES.md's 69 outline entries are the first level; the book's tree has more entries below them.
    const { top, total } = await pdfjsOutlineCount(file)
    expect(top, 'FIXTURES.md: 69 outline entries at the first level').toBe(69)
    expect(total).toBeGreaterThanOrEqual(top)
    const pages = await pdfjsOutlinePages(file)

    const { window } = await start(file)
    await openContents(window, 'key')
    // Every entry of the tree is listed (all expanded), as many as PDF.js's getOutline has.
    await expectRowCount(window, total)
    expect((await contentsRows(window)).filter((r) => r.level === 0)).toHaveLength(top)

    // The book has no page labels: every entry with a page shows its number, the others nothing.
    const labels = (await contentsRows(window)).map((r) => r.label)
    expect(labels).toEqual(pages.map((p) => (p === null ? '' : String(p))))
  })

  test('F013_AC1_toolbarOneRowAt640x480WithPanel', async () => {
    test.setTimeout(120_000)
    const { app, window } = await start(outlinePdf(), { width: 1280, height: 900 })
    const sizeOf = (item: { left: number; right: number; top: number; bottom: number }) => ({
      width: item.right - item.left,
      height: item.bottom - item.top
    })
    const THEME_LABELS = ['Theme', 'Light', 'Sepia', 'Dark']

    // At 1280 px: the Theme group is there and the Contents button is a 40 px icon button.
    const wide = await toolbarLayout(window)
    const wideLabels = wide.items.map((item) => item.label)
    expect(wideLabels).toContain('Theme')
    const wideContents = wide.items.find((item) => item.label === CONTENTS_BUTTON_LABEL)
    expect(wideContents, 'the Contents button is in the toolbar at 1280 px').toBeDefined()
    expect(Math.abs(sizeOf(wideContents!).width - 40)).toBeLessThanOrEqual(0.5)

    await setContentSize(app, 640, 480)
    await expectInnerSize(window, 640, 480)
    await openContents(window)

    const { header, items } = await toolbarLayout(window)
    const labels = items.map((item) => item.label)
    for (const wanted of [CONTENTS_BUTTON_LABEL, 'Highlights (Ctrl+Shift+H)', 'Settings (Ctrl+,)', 'Zoom', 'Reading direction']) {
      expect(labels, `the toolbar still has "${wanted}"`).toContain(wanted)
    }
    // Learner decision (spike R1): below 800 px the Theme group leaves the toolbar.
    for (const gone of THEME_LABELS) expect(labels, `no "${gone}" control below 800 px`).not.toContain(gone)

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

    // F-010's 32 px buttons stay, the new one included.
    const contents = items.find((item) => item.label === CONTENTS_BUTTON_LABEL)
    expect(Math.abs(sizeOf(contents!).width - 32), `the Contents button is 32 px wide`).toBeLessThanOrEqual(0.5)
    expect(Math.abs(sizeOf(contents!).height - 32)).toBeLessThanOrEqual(0.5)

    // Back at 1280 px the Theme group is back and the Contents button is 40 px again.
    await setContentSize(app, 1280, 900)
    await expectInnerSize(window, 1280, 900)
    const back = await toolbarLayout(window)
    expect(back.items.map((item) => item.label)).toContain('Theme')
    const backContents = back.items.find((item) => item.label === CONTENTS_BUTTON_LABEL)
    expect(Math.abs(sizeOf(backContents!).width - 40)).toBeLessThanOrEqual(0.5)
  })

  // ---- AC-2 ------------------------------------------------------------------------------

  test('F013_AC2_clickAndEnterJumpAndMarkCurrent', async () => {
    test.setTimeout(240_000)
    const { app, window } = await start(outlinePdf())
    await openContents(window)
    await expect.poll(() => contentsRows(window)).toEqual(OUTLINE_ROWS)

    for (const direction of DIRECTIONS) {
      await setDirection(window, direction)
      // 1600 px: two-page spreads, docked panel; 800 px: single pages and (ADV-07) the panel lies over
      // the page and closes once an entry is chosen, so it is opened again after each jump.
      for (const [width, around6, around8] of [
        [1600, [6, 7], [8]],
        [800, [6], [8]]
      ] as const) {
        const what = `${direction}, ${width} px`
        await setContentSize(app, width, 900)
        await expectInnerSize(window, width, 900)
        await setCurrentPage(window, 1)
        await expectShown(window, [1])
        expect(await currentTitles(window), `${what}: nothing is current on page 1`).toEqual([])

        // Click: the spread with page 6 is shown, the current page is 6, the panel stays open, the row is marked.
        await rowButton(window, 'Chapter 2 Orchid').click()
        await expectShown(window, [...around6])
        expect(await currentPageOf(window), `${what}: current page after the click`).toBe(6)
        await expectDockState(window, width)
        await expect.poll(() => currentTitles(window), { message: what }).toEqual(['Chapter 2 Orchid'])
        await expect(rowButton(window, 'Chapter 2 Orchid')).toHaveAttribute('aria-current', 'true')
        await expect(rowButton(window, 'Preface')).not.toHaveAttribute('aria-current', 'true')

        // Focus a row and press Enter: the same.
        await setCurrentPage(window, 1)
        await expectShown(window, [1])
        await rowButton(window, 'Chapter 2 Orchid').focus()
        await window.keyboard.press('Enter')
        await expectShown(window, [...around6])
        expect(await currentPageOf(window), `${what}: current page after Enter`).toBe(6)
        await expectDockState(window, width)

        // A named destination: "Part Two" goes to page 8.
        await rowButton(window, 'Part Two').click()
        await expectShown(window, [...around8])
        expect(await currentPageOf(window), `${what}: current page of "Part Two"`).toBe(8)
        await expectDockState(window, width)
        await expect.poll(() => currentTitles(window), { message: what }).toEqual(['Part Two'])
      }
    }
  })

  test('F013_AC2_currentMarkFollowsNavigation', async () => {
    test.setTimeout(180_000)
    const { app, window } = await start(outlinePdf())
    await openContents(window)
    await expect.poll(() => contentsRows(window)).toEqual(OUTLINE_ROWS)

    // Go to page 7 with Ctrl+G: "Section 2.1" is marked.
    await blur(window)
    await goToPage(window, '7')
    await expect.poll(() => currentPageOf(window)).toBe(7)
    await expect.poll(() => currentTitles(window)).toEqual(['Section 2.1'])
    await expect(rowButton(window, 'Section 2.1')).toHaveAttribute('aria-current', 'true')
    await expect(contentsPanel(window)).toBeVisible()

    // Single-page mode: from page 6 the right arrow marks "Section 2.1", and the mark follows the page.
    await setContentSize(app, 800, 900)
    await expectInnerSize(window, 800, 900)
    await setCurrentPage(window, 6)
    await expectShown(window, [6])
    await expect.poll(() => currentTitles(window)).toEqual(['Chapter 2 Orchid'])
    await blur(window)
    await window.keyboard.press('ArrowRight')
    await expectShown(window, [7])
    await expect.poll(() => currentTitles(window)).toEqual(['Section 2.1'])
    await window.keyboard.press('ArrowRight')
    await expectShown(window, [8])
    await expect.poll(() => currentTitles(window)).toEqual(['Part Two'])
    await window.keyboard.press('ArrowLeft')
    await window.keyboard.press('ArrowLeft')
    await expectShown(window, [6])
    await expect.poll(() => currentTitles(window)).toEqual(['Chapter 2 Orchid'])
  })

  // ---- AC-3 ------------------------------------------------------------------------------

  test('F013_AC3_noOutlineEmptyStateAndEscape', async () => {
    test.setTimeout(120_000)
    const { window } = await start(book(NO_OUTLINE_BOOK))
    await openContents(window, 'key')

    const empty = window.getByTestId('contents-empty')
    await expect(empty).toBeVisible()
    await expect(empty).toContainText(EMPTY_SENTENCE)
    await expect(empty.locator('svg')).toHaveCount(1)
    expect(await contentsRows(window)).toEqual([])

    // Something that does happen: with focus in the panel, Escape closes it and the button has focus.
    await closeContents(window).focus()
    await expect(closeContents(window)).toBeFocused()
    await window.keyboard.press('Escape')
    await expect(contentsPanel(window)).toBeHidden()
    await expect(contentsButton(window)).toBeFocused()
    await expect(contentsButton(window)).toHaveAttribute('aria-pressed', 'false')
  })

  test('F013_AC3_shimmerAfter300msAndNoBook', SERIAL, async () => {
    test.setTimeout(120_000)
    const launched = await start(null)
    const { window } = launched

    // No book: the Library is the start screen, so the button is hidden and the shortcut opens nothing.
    await expect(contentsButton(window), 'the toolbar has no "Contents" button on the start screen').toHaveCount(0)
    await window.keyboard.press(SHORTCUT)
    await window.waitForTimeout(300)
    await expect(contentsPanel(window)).toHaveCount(0)

    // F-038 reads the outline when the book opens: make that first read fail, so the panel's retry is
    // the request measured below.
    await failNextOutline(window)
    expect(await openPath(window, outlinePdf())).toBe('opened')
    await expect(contentsButton(window), 'the button appears with the book').toBeEnabled()
    await expect.poll(async () => (await logLines(launched, 'FormatError')).length, { timeout: 15_000 }).toBe(1)
    await setOutlineDelay(window, 1500)
    // Timed with the page's own clock (a clock read from the test process shifted under load):
    // from the app's request for the outline to the first frame with a shimmer row.
    await recordFirstAppearance(window, 'contents-shimmer')
    const { installedAt } = await firstAppearance(window)
    await openContents(window)

    // Nothing to see before 300 ms; then 6 shimmer rows; then the rows replace them.
    await expect.poll(async () => (await firstAppearance(window)).shownAt, { timeout: 5000 }).not.toBeNull()
    const since = (await loadingSince(window)).contents
    const seen = await firstAppearance(window)
    expect(since, 'the app requested this outline after the recorder started').toBeGreaterThan(installedAt)
    expect(seen.shownAt! - since, 'no shimmer before 300 ms').toBeGreaterThanOrEqual(295)
    expect(seen.shownAt! - since, 'the shimmer shows while the outline is still loading').toBeLessThan(1500)
    expect(seen.firstCount, '6 shimmer rows').toBe(6)
    await expect.poll(() => contentsRows(window), { timeout: 15_000 }).toEqual(OUTLINE_ROWS)
    await expect(shimmerRows(window)).toHaveCount(0)
  })

  // ---- AC-4 ------------------------------------------------------------------------------

  test('F013_AC4_brokenEntryDisabledAndWebEntryAsksFirst', async () => {
    test.setTimeout(120_000)
    const { app, window } = await start(outlinePdf())
    await stubOpenExternal(app) // no browser can ever open
    await openContents(window)
    await expect.poll(() => contentsRows(window)).toEqual(OUTLINE_ROWS)

    // "Broken entry": dimmed and disabled with a tooltip; a click changes nothing.
    const broken = rowButton(window, 'Broken entry')
    await expect(broken).toHaveAttribute('aria-disabled', 'true')
    await expect(broken).toHaveAttribute('title', BROKEN_TOOLTIP)
    await setCurrentPage(window, 4)
    await broken.click({ force: true })
    await window.waitForTimeout(500)
    expect(await currentPageOf(window)).toBe(4)
    expect((await linkDialogState(app)).open).toBe(false)
    expect(await currentTitles(window)).toEqual(['Chapter 1 Lantern'])

    // "Website": F-028's question with the address; "Cancel" opens nothing.
    await rowButton(window, 'Website').click()
    await expectDialogOpen(app, 'https://example.com/')
    await sendLinkDialogInput(app, 'click-cancel')
    await expectDialogClosed(app)
    await window.waitForTimeout(500)
    expect(await openedUrls(app)).toEqual([])
    expect(await currentPageOf(window)).toBe(4)
    expect((await requests(app)).blocked).toEqual([])
  })

  test('F013_AC4_unreadableOutlineShowsErrorAndLogsName', async () => {
    test.setTimeout(120_000)
    const launched = await start(null)
    const { window } = launched
    // F-038: the outline is read when the book opens, and again when Contents opens.
    await failNextOutline(window)
    expect(await openPath(window, outlinePdf())).toBe('opened')
    await expect.poll(async () => (await logLines(launched, 'FormatError')).length, { timeout: 15_000 }).toBe(1)
    await failNextOutline(window)
    await openContents(window)

    const error = window.getByTestId('contents-error')
    await expect(error).toBeVisible({ timeout: 15_000 })
    await expect(error).toContainText(errorSentence(OUTLINE_PDF))
    expect(await contentsRows(window)).toEqual([])

    // The icon has the --danger colour.
    const danger = await tokenValue(window, 'color', '--danger')
    expect(await computed(window, '[data-testid="contents-error"] svg', 'color')).toBe(danger)

    // One log line with the error name per failed read; no title (D10).
    await expect.poll(async () => (await logLines(launched, 'FormatError')).length, { timeout: 15_000 }).toBe(2)
    const log = await logText(launched)
    expect(log).not.toContain('Lantern')
    expect(log).not.toContain('Orchid')
  })

  test('F013_AC4_mainLogHasNoOutlineTitles', async () => {
    test.setTimeout(120_000)
    const launched = await start(outlinePdf())
    const { app, window } = launched
    await stubOpenExternal(app)
    await openContents(window)
    await expect.poll(() => contentsRows(window)).toEqual(OUTLINE_ROWS)

    // The steps of AC-4: a jump, the broken entry, the web entry.
    await rowButton(window, 'Chapter 1 Lantern').click()
    await expect.poll(() => currentPageOf(window)).toBe(4)
    await rowButton(window, 'Broken entry').click({ force: true })
    await rowButton(window, 'Website').click()
    await expectDialogOpen(app, 'https://example.com/')
    await sendLinkDialogInput(app, 'click-cancel')
    await expectDialogClosed(app)
    await rowOf(window, 'Chapter 2 Orchid').waitFor()
    await window.waitForTimeout(500)

    // Something was logged (the log exists), but no outline title is in it.
    const log = await logText(launched)
    expect(log.length).toBeGreaterThan(0)
    expect(log).not.toContain('Lantern')
    expect(log).not.toContain('Orchid')
    expect(log).not.toContain('Section 2.1')
  })

  // ---- ADV-03 / ADV-07 (backlog) -----------------------------------------------------------

  test('ADV03_keyboardOpensFocusesRowArrowsEnterAndEscapeReturnsFocus', async () => {
    test.setTimeout(120_000)
    const { window } = await start(outlinePdf())
    const zoomBefore = await zoomText(window)
    const pages = await pdfjsOutlinePages(outlinePdf())

    // Opening gives the focus to a row (no entry is current on page 1: the first one).
    await blur(window)
    await openContents(window, 'key')
    await expect.poll(() => contentsRows(window)).toEqual(OUTLINE_ROWS)
    await expect(rowButton(window, 'Preface')).toBeFocused()

    // ArrowDown moves to the second entry, Enter jumps there; the zoom is untouched.
    await window.keyboard.press('ArrowDown')
    await expect(rowButton(window, 'Part One')).toBeFocused()
    await window.keyboard.press('Enter')
    await expect.poll(() => currentPageOf(window)).toBe(pages[1])
    expect(await zoomText(window)).toBe(zoomBefore)

    // ArrowUp goes back; Escape closes the panel and the toolbar button has the focus.
    await window.keyboard.press('ArrowUp')
    await expect(rowButton(window, 'Preface')).toBeFocused()
    await window.keyboard.press('Escape')
    await expect(contentsPanel(window)).toBeHidden()
    await expect(contentsButton(window)).toBeFocused()
  })

  test('ADV07_smallWindowPanelLiesOverPageAndClosesAfterChoosing', async () => {
    test.setTimeout(120_000)
    const launched = await start(outlinePdf(), { width: 640, height: 480 })
    const { app, window } = launched
    const reading = window.getByRole('main', { name: 'Reading area' })
    const widthOf = async () => (await reading.boundingBox())?.width ?? 0

    // The panel lies over the page: the reading area keeps its width, the big arrows are hidden.
    await expect(arrow(window, 'Next spread')).toBeVisible()
    await openContents(window)
    await expect.poll(() => contentsRows(window)).toEqual(OUTLINE_ROWS)
    expect(await widthOf()).toBeGreaterThanOrEqual(400)
    await expect(arrow(window, 'Next spread')).toBeHidden()

    // One side tool at a time: Search closes the panel.
    await blur(window)
    await window.keyboard.press('Control+f')
    await expect(window.getByTestId('search-box')).toBeVisible()
    await expect(contentsPanel(window)).toBeHidden()
    await window.keyboard.press('Escape')
    await expect(window.getByTestId('search-box')).toBeHidden()

    // Choosing a chapter closes the panel; the page is at least 400 px wide.
    await openContents(window)
    await rowButton(window, 'Chapter 1 Lantern').click()
    await expect.poll(() => currentPageOf(window)).toBe(4)
    await expect(contentsPanel(window)).toBeHidden()
    expect(await widthOf()).toBeGreaterThanOrEqual(400)
    await expect(arrow(window, 'Next spread')).toBeVisible()

    // A wide window keeps the docked panel open after a jump.
    await setContentSize(app, 1600, 900)
    await expectInnerSize(window, 1600, 900)
    await openContents(window)
    await rowButton(window, 'Part Two').click()
    await expect(contentsPanel(window)).toBeVisible()
  })
})
