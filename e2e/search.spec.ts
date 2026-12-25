import { expect, test } from '@playwright/test'
import { SERIAL } from './helpers/serial'
import {
  expectInnerSize,
  expectNoPageErrors,
  expectShown,
  readingArea as readingAreaBox,
  setContentSize,
  shownPages,
  type Box
} from './helpers/book-spread'
import { BOOK_PAGES, book, generated } from './helpers/fixtures'
import { launchApp, logText, requests, type LaunchedApp } from './helpers/launch'
import { arrow, blur, setDirection } from './helpers/navigation'
import { getOpenBook, openPath, setCurrentPage } from './helpers/open-book'
import {
  canvasLog,
  logMark,
  waitShownRendered,
  watchCanvasLog,
  workingSetByType,
  writeResult,
  type WorkingSetByType
} from './helpers/render-window'
import {
  SCANNED_ONLY_OFF_SENTENCE,
  offNote,
  SEARCH_BUTTON_LABEL,
  closeSearchButton,
  countText,
  currentMarkPage,
  nextButton,
  openSearch,
  pageTextRequests,
  previousButton,
  searchBox,
  searchButton,
  searchInput,
  searchMarkBoxes,
  searchNote,
  searchState,
  stepAround,
  typeQuery,
  waitSearchDone
} from './helpers/search'
import { toolbarLayout } from './helpers/settings'
import { THEME_NAMES, chooseTheme, tokenValue, readingArea as readingAreaLocator } from './helpers/themes'
import {
  expectBoxClose,
  highlightTextSpec,
  openBookAt,
  pageRect,
  union,
  waitTextBoxes
} from './helpers/text-highlighter'
import { nextFrames, zoomToPercent } from './helpers/zoom'

const HIGHLIGHT_TEXT_PDF = 'highlight-text.pdf'
const DIRECTIONS = ['ltr', 'rtl'] as const
const JAVABOOK = 'javabook.pdf'

test.describe('search in book', () => {
  let launched: LaunchedApp

  test.beforeEach(async () => {
    launched = await launchApp({ ocr: 'off' }) // F-020: the default is 'auto'; F-014's tests expect no OCR
  })
  test.afterEach(async () => {
    await launched.close()
  })

  test('F014_AC1_ctrlFSearchStepWrapEscape', async () => {
    test.setTimeout(180_000)
    const { window } = launched
    const spec = await highlightTextSpec()
    await openBookAt(launched, generated(HIGHLIGHT_TEXT_PDF), { page: 2 })

    for (const direction of DIRECTIONS) {
      await setDirection(window, direction)
      await setCurrentPage(window, 2)
      await expectShown(window, [2, 3])

      // S2 in capitals (it wraps over two lines of page 2): one match, found 300 ms after typing.
      await openSearch(window)
      await typeQuery(window, spec.sentences.S2.text.toUpperCase())
      await expect.poll(() => countText(window), { timeout: 5_000, message: `${direction}: the count` }).toBe('1 of 1')
      await expectShown(window, [2, 3])
      await expect
        .poll(async () => (await searchMarkBoxes(window)).some((box) => box.current && box.page === 2), {
          message: `${direction}: S2 is marked on page 2`
        })
        .toBe(true)
      await window.keyboard.press('Escape')
      await expect(searchBox(window)).toHaveCount(0)
      await expect.poll(() => searchMarkBoxes(window)).toEqual([])

      // A word with several matches: "the" is on pages 2, 3 and 4.
      await setCurrentPage(window, 2)
      await expectShown(window, [2, 3])
      await openSearch(window)
      await typeQuery(window, 'the')
      const done = await waitSearchDone(window)
      const n = done.count
      expect(n, `${direction}: matches of "the"`).toBeGreaterThanOrEqual(3)
      expect(done.current, `${direction}: a current match is set`).toBeGreaterThan(0)

      // The first match shown is the first on or after the current page (page 2).
      const first = await currentMarkPage(window)
      expect(first, `${direction}: first match shown`).toBe(2)
      await expectShown(window, [2, 3])

      // Forward by Enter, F3 and the button in turn, in page order, wrapping at the end.
      const forward = await stepAround(window, 1, n, n, done.current)
      const cycle = [first, ...forward.slice(0, n - 1)]
      expect(forward[n - 1], `${direction}: n steps forward wrap back to the first match`).toBe(first)
      let descents = 0
      for (let i = 1; i < cycle.length; i++) {
        if (cycle[i] < cycle[i - 1]) {
          descents += 1
          expect(cycle[i], `${direction}: only page 1 follows the wrap`).toBeLessThan(2)
        }
      }
      expect(descents, `${direction}: page order with one wrap`).toBeLessThanOrEqual(1)
      for (const page of [2, 3, 4]) expect(cycle, `${direction}: a match on page ${page}`).toContain(page)

      // Back by Shift+Enter, Shift+F3 and the button: the same cycle in reverse.
      const backward = await stepAround(window, -1, n, n, done.current)
      expect(backward, `${direction}: backward is the cycle reversed`).toEqual(
        Array.from({ length: n }, (_, i) => cycle[(n - 1 - i + n) % n])
      )

      // Escape with the focus in the box closes it and removes every mark.
      await searchInput(window).focus()
      await window.keyboard.press('Escape')
      await expect(searchBox(window)).toHaveCount(0)
      await expect.poll(() => searchMarkBoxes(window)).toEqual([])
    }
    await expectNoPageErrors(launched)
  })

  test('F014_AC1_closingReturnsFocusToSearchButton', async () => {
    const { window } = launched
    await openBookAt(launched, generated(HIGHLIGHT_TEXT_PDF), { page: 2 })
    for (const how of ['button', 'escape'] as const) {
      await openSearch(window)
      if (how === 'button') await closeSearchButton(window).click()
      else await window.keyboard.press('Escape')
      await expect(searchBox(window)).toHaveCount(0)
      await expect(searchButton(window), `closed by ${how}: the Search button has the focus`).toBeFocused()
    }
    await expectNoPageErrors(launched)
  })

  test('F014_AC1_mixedScannedNoteAndRtlEveryPage', async () => {
    test.setTimeout(180_000)
    const { window } = launched

    // mixed-scanned.pdf: pages 1, 2 and 5 have text; 3, 4 and 6 are images.
    await openBookAt(launched, generated('mixed-scanned.pdf'), { page: 1 })
    for (const direction of DIRECTIONS) {
      await setDirection(window, direction)
      await setCurrentPage(window, 1)
      await openSearch(window)
      await typeQuery(window, 'page')
      const done = await waitSearchDone(window)
      expect(done.count, `${direction}: matches of "page"`).toBeGreaterThanOrEqual(3)
      expect(done.scannedSkipped).toBe(3)
      expect(done.offSkipped, `${direction}: pages skipped because OCR is off`).toBe(3)
      expect(done.unreadSkipped).toBe(0)
      await expect(searchNote(window)).toHaveText(offNote(3))
      const pages = new Set<number>([await currentMarkPage(window)])
      for (const page of await stepAround(window, 1, done.count, done.count, done.current)) pages.add(page)
      expect([...pages].sort((a, b) => a - b), `${direction}: pages with a match`).toEqual([1, 2, 5])
      await searchInput(window).focus()
      await window.keyboard.press('Escape')
      await expect(searchBox(window)).toHaveCount(0)
    }

    // rtl.pdf: "פרק" is on each of the 12 pages.
    await openPath(window, generated('rtl.pdf'))
    await waitShownRendered(window, 1)
    for (const direction of DIRECTIONS) {
      await setDirection(window, direction)
      await setCurrentPage(window, 1)
      await openSearch(window)
      await typeQuery(window, 'פרק')
      const done = await waitSearchDone(window)
      expect(done.count, `${direction}: matches of the Hebrew word`).toBeGreaterThanOrEqual(12)
      const pages = new Set<number>([await currentMarkPage(window)])
      for (const page of await stepAround(window, 1, done.count, done.count, done.current)) pages.add(page)
      expect(
        [...pages].sort((a, b) => a - b),
        `${direction}: every page has a match`
      ).toEqual(Array.from({ length: 12 }, (_, i) => i + 1))
      await searchInput(window).focus()
      await window.keyboard.press('Escape')
      await expect(searchBox(window)).toHaveCount(0)
    }
    await expectNoPageErrors(launched)
  })

  test('F014_AC2_marksMatchTextRangeAndScrollAndThemes', async () => {
    test.setTimeout(180_000)
    const { window } = launched
    const spec = await highlightTextSpec()
    const { S1, S3 } = spec.sentences
    await openBookAt(launched, generated(HIGHLIGHT_TEXT_PDF), { page: 2 })
    await expectShown(window, [2, 3])

    /** The union of the current match's boxes on page 2, once drawn. */
    const currentUnion = async (): Promise<Box> => {
      await currentMarkPage(window)
      const boxes = (await searchMarkBoxes(window)).filter((box) => box.current && box.page === 2)
      return union(boxes)
    }
    const expectS1MarkedLikeTextRange = async (what: string) => {
      await typeQuery(window, S1.text)
      await expect.poll(() => countText(window), { timeout: 5_000 }).toBe('1 of 1')
      const expected = union(await waitTextBoxes(window, 2, S1.text))
      await expect
        .poll(async () => (await searchMarkBoxes(window)).some((box) => box.current && box.page === 2), { message: what })
        .toBe(true)
      expectBoxClose(await currentUnion(), expected, 2, `${what}: S1 mark vs text range box`)
    }

    // Fit spread: the current mark is within 2 px of F-008's text-range box.
    await openSearch(window)
    await expectS1MarkedLikeTextRange('fit spread')

    // Other matches on the shown spread have the soft mark.
    await typeQuery(window, 'the')
    await waitSearchDone(window)
    await expect
      .poll(async () => (await searchMarkBoxes(window)).filter((box) => !box.current).length, {
        message: 'soft marks for the other matches on the spread'
      })
      .toBeGreaterThan(0)
    await currentMarkPage(window)
    const marks = await searchMarkBoxes(window)
    expect(marks.some((box) => box.current), 'one current match').toBe(true)
    for (const box of marks) expect([2, 3], 'marks only on the shown spread').toContain(box.page)

    // Themes: the fill is the theme's token, and nothing between the mark and the page filters it.
    for (const theme of THEME_NAMES) {
      await chooseTheme(window, theme)
      const soft = await tokenValue(window, 'backgroundColor', '--search-hit')
      const strong = await tokenValue(window, 'backgroundColor', '--search-hit-current')
      expect(soft, `${theme}: --search-hit is defined`).not.toBe('rgba(0, 0, 0, 0)')
      expect(strong, `${theme}: --search-hit-current is defined`).not.toBe('rgba(0, 0, 0, 0)')
      for (const [current, want] of [
        ['false', soft],
        ['true', strong]
      ] as const) {
        await expect
          .poll(
            () =>
              window.evaluate(
                `(() => { const el = document.querySelector('[data-testid="search-mark"][data-current="${current}"]'); return el ? getComputedStyle(el).backgroundColor : null })()`
              ),
            { message: `${theme}: fill of the ${current === 'true' ? 'current' : 'other'} marks` }
          )
          .toBe(want)
      }
      const filters = (await window.evaluate(`(() => {
        const out = []
        let el = document.querySelector('[data-testid="search-mark"]')
        while (el && !el.hasAttribute('data-page')) {
          out.push(getComputedStyle(el).filter)
          el = el.parentElement
        }
        if (el) out.push(getComputedStyle(el).filter)
        return out
      })()`)) as string[]
      expect(filters.length, `${theme}: the mark sits inside a page box`).toBeGreaterThan(1)
      expect(filters, `${theme}: no filter between the mark and the page box`).toEqual(filters.map(() => 'none'))
    }
    await chooseTheme(window, 'Light')

    // Moving to a match on another spread removes the old spread's marks (and back).
    await searchInput(window).focus()
    await window.keyboard.press('Shift+Enter')
    await expectShown(window, [4])
    await expect
      .poll(async () => (await searchMarkBoxes(window)).map((box) => box.page).filter((page) => page !== 4), {
        message: 'no marks of the old spread'
      })
      .toEqual([])
    await currentMarkPage(window)
    expect((await searchMarkBoxes(window)).length, 'marks on the new spread').toBeGreaterThan(0)
    await searchInput(window).focus()
    await window.keyboard.press('Enter')
    await expectShown(window, [2, 3])
    await expect
      .poll(async () => (await searchMarkBoxes(window)).filter((box) => box.page === 4), { message: 'page 4 marks gone' })
      .toEqual([])
    await currentMarkPage(window)

    // At 200%: the same closeness, and a match outside the view is scrolled into view.
    await window.keyboard.press('Escape')
    await expect(searchBox(window)).toHaveCount(0)
    await zoomToPercent(window, 200)
    await openSearch(window)
    await expectS1MarkedLikeTextRange('200%')

    const view = async () => readingAreaBox(window)
    const inside = (box: Box, area: Box) =>
      box.x >= area.x - 1 &&
      box.y >= area.y - 1 &&
      box.x + box.width <= area.x + area.width + 1 &&
      box.y + box.height <= area.y + area.height + 1
    const resetScroll = async () => {
      await window.evaluate(`document.querySelector('[data-testid="book-view"]').scrollTo(0, 0)`)
      await nextFrames(window)
    }
    const s3Line = S3.lines[0]
    const s3Boxes = await waitTextBoxes(window, 2, s3Line.text)
    const s3Union = union(s3Boxes)
    await resetScroll()
    const page2 = await pageRect(window, 2)
    const before = { x: page2.x + s3Union.x, y: page2.y + s3Union.y, width: s3Union.width, height: s3Union.height }
    expect(inside(before, await view()), 'the S3 line starts outside the view').toBe(false)

    await typeQuery(window, s3Line.text)
    await expect.poll(() => countText(window), { timeout: 5_000 }).toBe('1 of 1')
    await expect
      .poll(
        async () => {
          const current = (await searchMarkBoxes(window)).filter((box) => box.current && box.page === 2)
          if (current.length === 0) return false
          const rect = await pageRect(window, 2)
          const markUnion = union(current)
          return inside(
            { x: rect.x + markUnion.x, y: rect.y + markUnion.y, width: markUnion.width, height: markUnion.height },
            await view()
          )
        },
        { timeout: 10_000, message: 'the reading area scrolled so the current match is fully inside it' }
      )
      .toBe(true)
    await expectNoPageErrors(launched)
  })

  test('F014_AC3_noMatchScannedNoBookLimitsAndLogs', async () => {
    test.setTimeout(120_000)
    const { window } = launched

    // No book: the Library is the start screen, so the button is hidden and Ctrl+F opens nothing.
    await expect(searchButton(window), 'the toolbar has no "Search" button on the start screen').toHaveCount(0)
    await window.keyboard.press('Control+f')
    await window.waitForTimeout(300)
    await expect(searchBox(window)).toHaveCount(0)

    // A book with no match: "No matches", the page doesn't move, an empty query shows no count.
    await openBookAt(launched, generated('two-pages.pdf'))
    await expect(searchButton(window)).toBeEnabled()
    const shownBefore = (await shownPages(window)).map((p) => p.page)
    const pageBefore = (await getOpenBook(window))?.currentPage
    await openSearch(window)
    expect(await countText(window), 'an empty query shows no count').toBe('')
    await typeQuery(window, 'zzzqqq')
    await waitSearchDone(window)
    await expect(searchBox(window).getByText('No matches', { exact: true })).toBeVisible()
    expect((await searchState(window)).count).toBe(0)
    expect((await shownPages(window)).map((p) => p.page)).toEqual(shownBefore)
    expect((await getOpenBook(window))?.currentPage).toBe(pageBefore)
    await typeQuery(window, '')
    await expect.poll(() => countText(window), { message: 'an empty query shows no count' }).toBe('')
    await expect(searchBox(window).getByText('No matches', { exact: true })).toHaveCount(0)

    // At most 200 characters.
    await searchInput(window).click()
    await window.keyboard.type('a'.repeat(250))
    expect((await searchInput(window).inputValue()).length).toBe(200)

    // The query is never logged (D10).
    await typeQuery(window, 'zebra-quartz-7')
    await waitSearchDone(window)
    await window.waitForTimeout(500)
    expect(await logText(launched)).not.toContain('zebra-quartz-7')
    expect(JSON.stringify(launched.messages)).not.toContain('zebra-quartz-7')

    // A book of only scanned pages.
    expect(await openPath(window, generated('scanned.pdf'))).toBe('opened')
    await waitShownRendered(window, 1)
    await openSearch(window)
    await typeQuery(window, 'page')
    const done = await waitSearchDone(window)
    expect(done.count).toBe(0)
    expect(done.scannedSkipped).toBe(6)
    expect(done.offSkipped).toBe(6)
    await expect(searchBox(window).getByText(SCANNED_ONLY_OFF_SENTENCE, { exact: true })).toBeVisible()
    await expect(searchBox(window).getByText("so it can't be searched yet")).toHaveCount(0)
    await expectNoPageErrors(launched)
  })

  test('F014_AC3_boxFitsAt640x480', async () => {
    test.setTimeout(120_000)
    const { app, window } = launched
    await openBookAt(launched, generated(HIGHLIGHT_TEXT_PDF), { page: 2, width: 640, height: 480 })
    await expectInnerSize(window, 640, 480)
    await openSearch(window)
    await typeQuery(window, 'the')
    await waitSearchDone(window)

    const { header, items } = await toolbarLayout(window)
    expect(items.map((item) => item.label), 'the toolbar has the Search button').toContain(SEARCH_BUTTON_LABEL)
    expect(header.scrollWidth, 'nothing in the toolbar overflows sideways').toBeLessThanOrEqual(header.clientWidth + 1)
    for (const item of items) {
      const what = `${item.tag} "${item.label}"`
      expect(item.left, `${what}: left edge inside the window`).toBeGreaterThanOrEqual(-1)
      expect(item.right, `${what}: right edge inside the window`).toBeLessThanOrEqual(641)
      expect(item.left, `${what}: left edge inside the toolbar`).toBeGreaterThanOrEqual(header.left - 1)
      expect(item.right, `${what}: right edge inside the toolbar`).toBeLessThanOrEqual(header.right + 1)
      expect(item.top, `${what}: top inside the toolbar`).toBeGreaterThanOrEqual(header.top - 1)
      expect(item.bottom, `${what}: bottom inside the toolbar`).toBeLessThanOrEqual(header.bottom + 1)
    }
    const centers = items.map((item) => item.centerY)
    expect(Math.max(...centers) - Math.min(...centers), 'all controls on one row').toBeLessThanOrEqual(1)

    const area = await readingAreaLocator(window).boundingBox()
    const box = await searchBox(window).boundingBox()
    expect(area, 'the reading area is on screen').not.toBeNull()
    expect(box, 'the search box is on screen').not.toBeNull()
    expect(box!.width, 'the box is at most the reading area minus 16 px').toBeLessThanOrEqual(area!.width - 16 + 0.5)
    expect(box!.x).toBeGreaterThanOrEqual(area!.x - 0.5)
    expect(box!.x + box!.width).toBeLessThanOrEqual(area!.x + area!.width + 0.5)
    for (const name of ['Previous spread', 'Next spread'] as const) {
      const rect = await arrow(window, name).boundingBox()
      if (rect === null) continue
      const overlaps =
        box!.x < rect.x + rect.width && rect.x < box!.x + box!.width && box!.y < rect.y + rect.height && rect.y < box!.y + box!.height
      expect(overlaps, `the box does not cover "${name}"`).toBe(false)
    }
    // Every control of the box is inside the window, and still usable.
    for (const control of [previousButton(window), nextButton(window), closeSearchButton(window), searchInput(window)]) {
      const rect = await control.boundingBox()
      expect(rect).not.toBeNull()
      expect(rect!.x).toBeGreaterThanOrEqual(-0.5)
      expect(rect!.x + rect!.width).toBeLessThanOrEqual(640.5)
    }
    await setContentSize(app, 1600, 900)
    await expectNoPageErrors(launched)
  })

  // @serial: it measures time (the first count within 1 s).
  test('F014_AC4_javabookSmoothAndCancels', SERIAL, async () => {
    test.setTimeout(240_000)
    const { window } = launched
    expect(BOOK_PAGES[JAVABOOK]).toBe(1313)
    await setContentSize(launched.app, 1600, 900)
    await expectInnerSize(window, 1600, 900)
    expect(await openPath(window, book(JAVABOOK))).toBe('opened')
    await waitShownRendered(window, 1)
    await watchCanvasLog(window)

    // The count starts growing within 1 s of typing.
    await openSearch(window)
    await typeQuery(window, 'class')
    await expect
      .poll(async () => (await searchState(window)).count, { timeout: 1_000, intervals: [50], message: 'the count starts growing' })
      .toBeGreaterThan(0)

    // The first match may turn to another spread; let that settle, then press -> five times.
    await expect.poll(async () => (await searchState(window)).current, { timeout: 30_000 }).toBeGreaterThan(0)
    const settled = (await shownPages(window)).map((p) => p.page)
    await waitShownRendered(window, settled[0])
    await blur(window)
    expect((await searchState(window)).running, 'the search is still running when the presses start').toBe(true)

    for (let press = 0; press < 5; press++) {
      const last = Math.max(...(await shownPages(window)).map((p) => p.page))
      const next = [last + 1, last + 2]
      await expect
        .poll(
          async () => {
            const { last: states } = await logMark(window)
            return next.every((page) => states[page] === 'rendered')
          },
          { timeout: 30_000, message: `pages ${next.join(', ')} are prerendered before press ${press + 1}` }
        )
        .toBe(true)
      const mark = await logMark(window)
      await window.keyboard.press('ArrowRight')
      await expectShown(window, next)
      await window.waitForTimeout(500)
      const after = await canvasLog(window, mark.length)
      for (const page of next) {
        const entries = after.filter((entry) => entry.page === page)
        expect(entries.map((entry) => entry.state), `page ${page} after press ${press + 1}`).not.toContain('loading')
        expect(entries.some((entry) => entry.shown && entry.state === 'rendered'), `page ${page} was seen shown and rendered`).toBe(true)
      }
    }

    // Typing a new query stops the running search (the new one starts 300 ms after the last key).
    await typeQuery(window, 'interface')
    await window.waitForTimeout(450)
    expect((await searchState(window)).running, 'a search is running').toBe(true)
    await typeQuery(window, 'static')
    const afterTyping = await pageTextRequests(window)
    await window.waitForTimeout(200)
    expect(await pageTextRequests(window), 'no page text requested 200 ms after typing a new query').toBe(afterTyping)

    // Escape stops it too.
    await window.waitForTimeout(450)
    expect((await searchState(window)).running, 'the new search is running').toBe(true)
    expect(await pageTextRequests(window)).toBeGreaterThan(afterTyping)
    await searchInput(window).focus()
    await window.keyboard.press('Escape')
    await expect(searchBox(window)).toHaveCount(0)
    const afterEscape = await pageTextRequests(window)
    await window.waitForTimeout(200)
    expect(await pageTextRequests(window), 'no page text requested 200 ms after Escape').toBe(afterEscape)

    expect((await requests(launched.app)).blocked).toEqual([])
    await expectNoPageErrors(launched)
  })

  test('F014_AC4_javabookFullCountMemoryAndSecondSearch @slow', SERIAL, async () => {
    test.setTimeout(10 * 60_000)
    const { app, window } = launched
    await setContentSize(app, 1600, 900)
    await expectInnerSize(window, 1600, 900)
    expect(await openPath(window, book(JAVABOOK))).toBe('opened')
    await waitShownRendered(window, 1)

    await openSearch(window)
    const startedAt = Date.now()
    await typeQuery(window, 'class')
    const samples: number[] = []
    const byTypes: WorkingSetByType[] = [] // F-032 AC-6: the per-process split of each sample
    let state = await searchState(window)
    for (;;) {
      const sampled = await workingSetByType(app)
      samples.push(sampled.total)
      byTypes.push(sampled.byType)
      state = await searchState(window)
      if (Date.now() - startedAt > 1_000 && !state.running) break
      if (Date.now() - startedAt > 30_000) break
      await window.waitForTimeout(2_000)
    }
    const fullCountMs = Date.now() - startedAt
    await writeResult('search-memory', { samples, byType: byTypes })
    expect(state.running, `the full count is reached within 30 s (took ${fullCountMs} ms)`).toBe(false)
    expect(fullCountMs).toBeLessThanOrEqual(30_000)
    expect(state.count).toBeGreaterThan(0)
    for (const mb of samples) expect(mb, 'working set (MB) at every sample').toBeLessThan(1024)

    // The same search again: the full count within 2 s.
    await searchInput(window).focus()
    await window.keyboard.press('Escape')
    await expect(searchBox(window)).toHaveCount(0)
    await openSearch(window)
    await typeQuery(window, 'class')
    await expect
      .poll(
        async () => {
          const again = await searchState(window)
          return !again.running && again.count === state.count
        },
        { timeout: 2_000, intervals: [100], message: 'the second search reaches the same full count within 2 s' }
      )
      .toBe(true)
  })
})

