import { expect, test, type Page } from '@playwright/test'
import { expectHistory, jumpHistory } from './helpers/back-after-jump'
import { expectInnerSize, expectNoPageErrors, expectShown, setContentSize, shownPages } from './helpers/book-spread'
import { PANEL_SHORTCUT as BOOKMARKS_SHORTCUT } from './helpers/bookmarks'
import { CONTENTS_BUTTON_LABEL, SHORTCUT as CONTENTS_SHORTCUT } from './helpers/contents-panel'
import { book, generated } from './helpers/fixtures'
import { enterFullscreen, expectFullscreen } from './helpers/fullscreen'
import { HIGHLIGHTS_BUTTON_LABEL, SHORTCUT as HIGHLIGHTS_SHORTCUT } from './helpers/highlights-panel'
import { launchApp, logText, type LaunchedApp } from './helpers/launch'
import { blur } from './helpers/navigation'
import { waitOcrDone } from './helpers/ocr'
import { getOpenBook, openPath, setCurrentPage } from './helpers/open-book'
import { renderedPages, waitShownRendered } from './helpers/render-window'
import {
  closeResultsButton,
  closeSearchButton,
  countText,
  currentMarkPage,
  focusedRow,
  listButton,
  mountedRows,
  offNote,
  openResults,
  openSearch,
  resultButton,
  resultRow,
  resultsPanel,
  resultsTitle,
  rowInView,
  scrollResults,
  searchBox,
  searchInput,
  searchRows,
  searchState,
  typeQuery,
  waitSearchDone
} from './helpers/search'
import { openBookAt } from './helpers/text-highlighter'
import { chooseTheme } from './helpers/themes'

const OUTLINE = 'outline.pdf'
const TYPE_SENTENCE = 'Type in the search box to see results here.'
const CAP_SENTENCE = 'Showing the first 1,000 matches.'
const ALL_PAGES = [1, 2, 3, 4, 5, 6, 7, 8]

const pagesOf = async (window: Page): Promise<number[]> => (await searchRows(window)).map((r) => r.page)
const shownNumbers = async (window: Page): Promise<number[]> => (await shownPages(window)).map((p) => p.page)

test.describe('search result list', () => {
  let launches: LaunchedApp[] = []

  async function start(options: Parameters<typeof launchApp>[0] = { ocr: 'off' }): Promise<LaunchedApp> {
    const launched = await launchApp(options)
    launches.push(launched)
    return launched
  }

  test.afterEach(async () => {
    // Newest first: a relaunch shares its folder with the app before it.
    for (const launched of launches.reverse()) await launched.close()
    launches = []
  })

  /** Box open, query typed, search done, list open. */
  async function search(window: Page, query: string): Promise<void> {
    await openSearch(window)
    await typeQuery(window, query)
    await waitSearchDone(window)
    await openResults(window)
  }

  // Wrong implementation caught: a snippet cut from the lowercased text (the mark reads "page 6"), a row
  // without F-040's page label, or a list that stays after it is closed.
  test('F049_AC1_listButtonShowsEveryMatchWithSnippet', async () => {
    const launched = await start()
    const { window } = launched
    await openBookAt(launched, generated(OUTLINE))
    await openSearch(window)
    await typeQuery(window, 'Page 6')
    await waitSearchDone(window)

    await openResults(window)
    await expect(mountedRows(window)).toHaveCount(1)
    await expect.poll(() => countText(window)).toBe('1 of 1')
    await expect(resultRow(window, 0).getByText('3 · page 6', { exact: true })).toBeVisible()
    await expect(resultRow(window, 0).locator('mark')).toHaveText('Page 6')
    await expect(resultRow(window, 0).locator('[dir="auto"]').locator('mark'), 'the snippet has dir="auto"').toHaveCount(1)
    expect(await searchRows(window)).toMatchObject([{ page: 6, pageText: '3 · page 6', match: 'Page 6', current: true }])

    // A second query and back: the page is still spelled with its capital (the cached text keeps case).
    await typeQuery(window, 'Page 7')
    await waitSearchDone(window)
    await expect(resultRow(window, 0).locator('mark')).toHaveText('Page 7')
    await typeQuery(window, 'page 6')
    await waitSearchDone(window)
    await expect(resultRow(window, 0).locator('mark')).toHaveText('Page 6')

    await closeResultsButton(window).click()
    await expect(resultsPanel(window)).toHaveCount(0)
    expect(await searchRows(window), 'no rows while the panel is closed').toEqual([])
    await expectNoPageErrors(launched)
  })

  // Wrong implementation caught: a row that calls jumpToPage itself (two history entries, or one for the
  // spread's other page), or a list that doesn't scroll to the current row on F3.
  test('F049_AC2_rowClickJumpsAndListFollowsSteps', async () => {
    test.setTimeout(120_000)
    const launched = await start()
    const { window } = launched
    // Short window, 8 rows of 76 px: they can't all be in view.
    await openBookAt(launched, generated(OUTLINE), { page: 2, width: 1400, height: 500 })
    await search(window, 'Page')
    await expect.poll(() => pagesOf(window)).toEqual(ALL_PAGES)
    await expectShown(window, [2, 3])
    expect(await jumpHistory(window)).toEqual([])

    await resultButton(window, 5).click() // page 6
    await expectShown(window, [6, 7])
    await expect.poll(async () => (await searchState(window)).current).toBe(6)
    await expect.poll(() => countText(window)).toBe('6 of 8')
    expect(await currentMarkPage(window)).toBe(6)
    await expect(resultButton(window, 5)).toHaveAttribute('aria-current', 'true')
    await expectHistory(window, [2])

    // The spread's other page: the current match moves, no entry.
    await resultButton(window, 6).click()
    await expect.poll(async () => (await searchState(window)).current).toBe(7)
    await expect(resultButton(window, 6)).toHaveAttribute('aria-current', 'true')
    await expect(resultButton(window, 5)).not.toHaveAttribute('aria-current', 'true')
    await expectShown(window, [6, 7])
    await expectHistory(window, [2])

    // F3 to the last row, then around to the first: each is scrolled into view.
    for (const index of [7, 0]) {
      await blur(window)
      await window.keyboard.press('F3')
      await expect.poll(async () => (await searchState(window)).current).toBe(index + 1)
      await expect.poll(() => rowInView(window, index), { message: `row ${index} is scrolled into view` }).toBe(true)
      await expect(resultButton(window, index)).toHaveAttribute('aria-current', 'true')
    }
    await blur(window)
    await window.keyboard.press('Shift+F3')
    await expect.poll(async () => (await searchState(window)).current).toBe(8)
    await expect.poll(() => rowInView(window, 7), { message: 'Shift+F3 scrolls back' }).toBe(true)

    // Enter on a focused row is a click.
    await scrollResults(window, 3 * 76)
    await resultButton(window, 3).focus()
    await window.keyboard.press('Enter')
    await expect.poll(async () => (await searchState(window)).current).toBe(4)
    await expectShown(window, [4, 5])
    await expect(resultButton(window, 3)).toHaveAttribute('aria-current', 'true')
    await expectNoPageErrors(launched)
  })

  // Wrong implementation caught: rows that outlive the query or the book, a query lost by closing the
  // panel, an Escape on a row that closes it at once, or a list saved across restarts.
  test('F049_AC3_listFollowsQueryBoxAndBook', async () => {
    test.setTimeout(180_000)
    const launched = await start()
    const { window } = launched
    await openBookAt(launched, generated(OUTLINE))
    await search(window, 'Page 6')
    await expect.poll(() => pagesOf(window)).toEqual([6])

    await typeQuery(window, 'Page')
    await waitSearchDone(window)
    await expect.poll(() => pagesOf(window), { message: 'a new query fills the list anew' }).toEqual(ALL_PAGES)
    await expect(resultsTitle(window)).toHaveText('Search')
    await expect.poll(() => countText(window)).toBe('6 of 8')
    await expect(listButton(window)).toHaveCount(0)

    await typeQuery(window, 'zzzqqq')
    await waitSearchDone(window)
    await expect(resultsPanel(window).getByText('No matches', { exact: true })).toBeVisible()
    await expect(mountedRows(window)).toHaveCount(0)

    await typeQuery(window, '')
    await expect(resultsPanel(window).getByText(TYPE_SENTENCE, { exact: true })).toBeVisible()
    await expect.poll(() => countText(window)).toBe('')

    const closed = async (): Promise<void> => {
      await expect(resultsPanel(window)).toHaveCount(0)
      await expect(listButton(window)).toHaveCount(0)
    }
    // Closing ended the search (F-063): the panel comes back with an empty, focused field.
    const reopenEmpty = async (): Promise<void> => {
      await openSearch(window)
      await expect(searchInput(window)).toBeFocused()
      await expect(searchInput(window)).toHaveValue('')
      await expect(resultsPanel(window).getByText(TYPE_SENTENCE, { exact: true })).toBeVisible()
      await expect(mountedRows(window)).toHaveCount(0)
      await expect(listButton(window)).toHaveCount(0)
    }
    const typeAgain = async (): Promise<void> => {
      await typeQuery(window, 'Page')
      await waitSearchDone(window)
      await expect.poll(() => pagesOf(window)).toEqual(ALL_PAGES)
    }

    // Escape in the input, and the panel's close button.
    await typeQuery(window, 'Page')
    await waitSearchDone(window)
    await searchInput(window).focus()
    await window.keyboard.press('Escape')
    await closed()
    await reopenEmpty()
    await typeAgain()
    await closeSearchButton(window).click()
    await closed()
    await reopenEmpty()
    await typeAgain()

    // Escape on a row is a step back to the field; the next one closes the panel.
    await resultButton(window, 0).focus()
    await window.keyboard.press('Escape')
    await expect(resultsPanel(window)).toBeVisible()
    await expect.poll(() => pagesOf(window)).toEqual(ALL_PAGES)
    await expect(searchInput(window)).toBeFocused()
    await window.keyboard.press('Escape')
    await closed()

    // Another book, with rows on screen.
    await openResults(window)
    await expect(listButton(window)).toHaveCount(0)
    await typeQuery(window, 'Page')
    await waitSearchDone(window)
    await expect(mountedRows(window).first()).toBeVisible()
    expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
    await closed()
    expect(await searchRows(window)).toEqual([])
    await openSearch(window)
    await expect(resultsPanel(window).getByText(TYPE_SENTENCE, { exact: true })).toBeVisible()
    await expect(mountedRows(window)).toHaveCount(0)
    await expectNoPageErrors(launched)

    // A restart: nothing is kept.
    await launched.close({ keepUserData: true })
    const again = await start({ userDataDir: launched.userDataDir })
    // The first search jumped to page 6, and that is the saved reading position (F-014).
    await openBookAt(again, generated(OUTLINE), { page: 6 })
    await expect(resultsPanel(again.window)).toHaveCount(0)
    await openSearch(again.window)
    await expect(listButton(again.window)).toHaveCount(0)
    await expect(resultsPanel(again.window).getByText(TYPE_SENTENCE, { exact: true })).toBeVisible()
    await expect(mountedRows(again.window)).toHaveCount(0)
    await expectNoPageErrors(again)
  })

  // Wrong implementation caught: a list filled only when the search ends (no row is ever seen beside the
  // spinner), or one that goes past the 1,000-match cap or drops the cap line.
  test('F049_AC3_rowsArriveWhileRunningAndCapAt1000 @slow', async () => {
    test.setTimeout(240_000)
    const launched = await start()
    const { window } = launched
    await openBookAt(launched, book('javabook.pdf'))
    await openSearch(window)
    await openResults(window)

    // One sample, read in the page in a single step, at the first moment a row is beside the spinner.
    await window.evaluate(`(() => {
      globalThis.__sample = null
      const read = () => {
        if (globalThis.__sample) return
        const rows = document.querySelectorAll('[data-testid="search-results"] [data-row-index]')
        const spinner = document.querySelector('[data-testid="search-results"] .lucide-loader-circle')
        const state = globalThis.__bookReaderTest.searchState()
        if (rows.length === 0 || !spinner || !state.running) return
        const all = globalThis.__bookReaderTest.searchRows()
        globalThis.__sample = { count: state.count, rows: all.length, pages: all.map((row) => row.page) }
      }
      new MutationObserver(read).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true })
    })()`)
    await typeQuery(window, 'the')
    await waitSearchDone(window, 120_000)
    const sample = (await window.evaluate('globalThis.__sample')) as { count: number; rows: number; pages: number[] } | null
    expect(sample, 'rows were seen while the search was still running').not.toBeNull()
    expect(sample!.rows).toBe(sample!.count)
    expect(sample!.pages).toEqual([...sample!.pages].sort((a, b) => a - b))

    expect((await searchState(window)).count).toBe(1000)
    expect(await searchRows(window)).toHaveLength(1000)
    await expect.poll(() => countText(window)).toMatch(/ of 1,?000$/)
    await scrollResults(window, 1_000_000)
    await expect(resultRow(window, 999)).toBeVisible()
    await expect(resultRow(window, 999)).toHaveAttribute('aria-posinset', '1000')
    await expect(resultsPanel(window).getByText(CAP_SENTENCE, { exact: true })).toBeVisible()
    await expectNoPageErrors(launched)
  })

  // Wrong implementation caught: a list with its own pass over the pages (scanned or failed pages listed),
  // OCR matches without a snippet, or a panel that says nothing about the pages left out.
  test('F049_AC4_skippedOcrAndFailedPages', async () => {
    test.setTimeout(360_000)
    const launched = await start()
    const { window } = launched
    await openBookAt(launched, generated('mixed-scanned.pdf'))
    await search(window, 'Page')
    await expect.poll(async () => [...new Set(await pagesOf(window))]).toEqual([1, 2, 5])
    await expect(resultsPanel(window).getByText(offNote(3))).toBeVisible()

    expect(await openPath(window, generated('broken-page.pdf'))).toBe('opened')
    await waitShownRendered(window, 1)
    await openSearch(window)
    await typeQuery(window, 'Page')
    await waitSearchDone(window)
    await expect.poll(() => pagesOf(window)).toEqual([1, 2, 3, 4, 5, 6, 8, 9, 10])
    await expect(resultsPanel(window).getByText("1 page couldn't be searched.")).toBeVisible()
    await expectNoPageErrors(launched)

    const auto = await start({ ocr: 'auto' })
    await openBookAt(auto, generated('ocr-text.pdf'), { page: 2 })
    await waitOcrDone(auto.window, 4, 150_000)
    await search(auto.window, 'quick')
    await expect.poll(() => pagesOf(auto.window)).toEqual([2])
    const [row] = await searchRows(auto.window)
    expect(row.match).toMatch(/^quick$/i)
    expect(row.before).toContain('The')
    expect(row.after).toContain('brown fox')
    await expect(resultRow(auto.window, 0).locator('mark')).toHaveText(row.match)
    await expectNoPageErrors(auto)
  })

  // Wrong implementation caught: a second dock beside F-010's, a panel that drops the box or re-renders
  // the pages, rows where Home/End turn the page, or an Escape that also leaves fullscreen.
  test('F049_AC6_oneDockPanelFocusAndKeys', async () => {
    test.setTimeout(240_000)
    const launched = await start()
    const { window } = launched
    await expect(window.getByRole('button', { name: /results list/ }), 'no book, no list button').toHaveCount(0)
    await openBookAt(launched, generated(OUTLINE), { page: 2, width: 1400, height: 500 })

    const highlights = window.getByTestId('highlights-panel')
    await window.keyboard.press(HIGHLIGHTS_SHORTCUT)
    await expect(highlights).toBeVisible()
    await waitShownRendered(window, 2)
    // The prerender goes on after the shown pages: wait until the list of rendered pages stands still.
    await expect
      .poll(async () => {
        const first = String(await renderedPages(window))
        await window.waitForTimeout(700) // "nothing more is rendered" has no state to wait for
        return String(await renderedPages(window)) === first
      })
      .toBe(true)
    const rendered = await renderedPages(window)
    await openSearch(window)
    await typeQuery(window, 'Page')
    await waitSearchDone(window)
    await openResults(window)
    await expect(highlights).toHaveCount(0)
    expect(await renderedPages(window)).toEqual(rendered)

    // The current match is the last row, out of the view at the top of the list.
    for (let i = 0; i < 6; i++) await window.keyboard.press('F3')
    await expect.poll(async () => (await searchState(window)).current).toBe(8)

    const others = [
      { testId: 'highlights-panel', key: HIGHLIGHTS_SHORTCUT, button: HIGHLIGHTS_BUTTON_LABEL },
      { testId: 'contents-panel', key: CONTENTS_SHORTCUT, button: CONTENTS_BUTTON_LABEL },
      { testId: 'bookmarks-panel', key: BOOKMARKS_SHORTCUT, button: 'Bookmarks' }
    ]
    for (const other of others) {
      for (const via of ['key', 'button'] as const) {
        const press = async (): Promise<void> => {
          if (via === 'key') await window.keyboard.press(other.key)
          else await window.getByRole('button', { name: other.button, exact: true }).click()
        }
        await press()
        await expect(window.getByTestId(other.testId), `${other.testId} by ${via}`).toBeVisible()
        await expect(resultsPanel(window)).toHaveCount(0)
        await press()
        await expect(window.getByTestId(other.testId)).toHaveCount(0)
        await openResults(window)
      }
    }

    // Arrows, Home and End move in the list and don't turn the page (away from the first and last page).
    await setCurrentPage(window, 4)
    await expectShown(window, [4, 5])
    // Opening another panel ended the search (F-063 AC-4): the query is typed again.
    await typeQuery(window, 'Page')
    await waitSearchDone(window)
    const shown = await shownNumbers(window)
    await scrollResults(window, 0)
    await resultButton(window, 0).focus()
    for (const [key, row] of [
      ['ArrowDown', 1],
      ['ArrowDown', 2],
      ['ArrowUp', 1],
      ['End', 7],
      ['Home', 0]
    ] as const) {
      await window.keyboard.press(key)
      await expect.poll(() => focusedRow(window), { message: `focus after ${key}` }).toBe(row)
      expect(await shownNumbers(window), `${key} turns no page`).toEqual(shown)
    }
    await window.keyboard.press('ArrowDown')
    await window.keyboard.press('Enter')
    await expect.poll(async () => (await searchState(window)).current).toBe(2)

    // A page key works beside the panel.
    const before = (await getOpenBook(window))!.currentPage
    await window.keyboard.press('ArrowRight')
    await expect.poll(async () => (await getOpenBook(window))!.currentPage).toBeGreaterThan(before)

    await resultButton(window, 1).focus()
    await window.keyboard.press('Escape')
    await expect(resultsPanel(window)).toBeVisible()
    await expect(searchInput(window)).toBeFocused()
    await window.keyboard.press('Escape')
    await expect(searchBox(window)).toHaveCount(0)

    // Fullscreen: Escape on a row goes to the field only.
    await setCurrentPage(window, 2)
    await enterFullscreen(window)
    await openSearch(window)
    await expect(resultsPanel(window)).toBeVisible()
    await typeQuery(window, 'Page')
    await waitSearchDone(window)
    await resultButton(window, 1).focus()
    await window.keyboard.press('Escape')
    await expect(resultsPanel(window)).toBeVisible()
    await expect(searchInput(window)).toBeFocused()
    await window.waitForTimeout(500) // leaving fullscreen is not instant: give a wrong one time to show
    await expectFullscreen(window, true)
    await expectNoPageErrors(launched)
  })

  // Wrong implementation caught: every row mounted, or rows of another height.
  test('F049_AC7_windowedRows @slow', async () => {
    test.setTimeout(240_000)
    const launched = await start()
    const { window } = launched
    await openBookAt(launched, book('javabook.pdf'))
    await openSearch(window)
    await typeQuery(window, 'the')
    await waitSearchDone(window, 120_000)
    await openResults(window)
    expect(await searchRows(window)).toHaveLength(1000)
    for (const [where, top, index] of [
      ['top', 0, 0],
      ['middle', 500 * 76, 500],
      ['end', 1_000_000, 999]
    ] as const) {
      await scrollResults(window, top)
      await expect(resultRow(window, index), `the ${where} row is mounted`).toBeVisible()
      expect(await mountedRows(window).count(), `mounted rows at the ${where}`).toBeLessThanOrEqual(40)
      expect((await resultRow(window, index).boundingBox())!.height).toBeCloseTo(76, 0)
    }
    await expectNoPageErrors(launched)
  })

  // Wrong implementation caught: a box left at the right edge (over the panel's header), one squeezed until
  // the input is unusable, a narrow rule that closes the box for the list too, or a logged query or snippet.
  test('F049_AC7_narrowAndNoTextInLogs', async () => {
    test.setTimeout(120_000)
    const launched = await start()
    const { app, window } = launched
    await openBookAt(launched, generated(OUTLINE), { page: 2 })
    await chooseTheme(window, 'Light')
    await setContentSize(app, 640, 480)
    await expectInnerSize(window, 640, 480)

    await openSearch(window)
    await typeQuery(window, 'zebra-quartz-7')
    await waitSearchDone(window)
    await typeQuery(window, 'Page')
    await waitSearchDone(window)
    await openResults(window)
    await expect(searchBox(window), 'the box and the list are one panel').toBeVisible()
    await expect(mountedRows(window).first()).toBeVisible()

    // Polled: the panel slides in.
    await expect.poll(async () => (await resultsPanel(window).boundingBox())!.x).toBeCloseTo(56, 0)
    const box = (await searchBox(window).boundingBox())!
    const panel = (await resultsPanel(window).boundingBox())!
    const main = (await window.getByRole('main', { name: 'Reading area' }).boundingBox())!
    expect(main.width, 'the panel lies over the page').toBeCloseTo(640 - 56, 0)
    expect(panel.x, 'the panel is beside the rail').toBeCloseTo(56, 0)
    expect(panel.width).toBeCloseTo(320, 0)
    expect(box.x, 'the box is inside the window').toBeGreaterThanOrEqual(-0.5)
    const input = (await searchInput(window).boundingBox())!
    expect(input.width, 'the input is usable').toBeGreaterThanOrEqual(127.5)

    const rows = await searchRows(window)
    expect(rows).toHaveLength(8)
    const logs = (await logText(launched)) + JSON.stringify(launched.messages)
    expect(logs).not.toContain('zebra-quartz-7')
    for (const row of rows) {
      const after = row.after.replace(/…$/, '').trim()
      expect(after.length, 'a snippet long enough to search the log for').toBeGreaterThan(10)
      expect(logs).not.toContain(after)
    }

    // Below 900 px the older rule stays for the other panels: the box goes, and the list with it.
    await window.keyboard.press(CONTENTS_SHORTCUT)
    await expect(window.getByTestId('contents-panel')).toBeVisible()
    await expect(searchBox(window)).toHaveCount(0)
    await expect(resultsPanel(window)).toHaveCount(0)
    await expectNoPageErrors(launched)
  })
})
