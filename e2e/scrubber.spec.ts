// F-038: the page scrubber and the chapter progress in the page indicator. Fixtures: outline.pdf
// (8 pages; labels Cover, i, ii, 1-5; chapters Preface 2-3, Part One 4-7, Part Two 8), links.pdf,
// highlight-text.pdf, one-page.pdf and the real books named in each test.
import { expect, test, type Page } from '@playwright/test'
import { backButton, closeLaunched, expectHistory, jumpHistory, launchTracked, sendKey } from './helpers/back-after-jump'
import { expectInnerSize, expectShown, setContentSize, shownPages } from './helpers/book-spread'
import {
  closeContents,
  contentsPanel,
  contentsRows,
  failNextOutline,
  goToPage,
  openContents,
  outlinePdf,
  OUTLINE_ROWS,
  setOutlineDelay
} from './helpers/contents-panel'
import { book, BOOK_PAGES, generated } from './helpers/fixtures'
import { addViaStore, getHighlights, settledHighlights } from './helpers/highlights'
import { sampleHighlight, writeHighlightsFile } from './helpers/highlights-file'
import { openPanel, rowDeleteOf } from './helpers/highlights-panel'
import { logLines, makeUserDataDir, type LaunchedApp } from './helpers/launch'
import { libraryButton, libraryHeading } from './helpers/library'
import {
  expectDialogClosed,
  expectDialogOpen,
  openLinksBook,
  openedUrls,
  sendLinkDialogInput,
  stubOpenExternal
} from './helpers/links'
import { arrow, blur, expectIndicator, expectPageText, goToInput, indicator, setDirection } from './helpers/navigation'
import { getOpenBook, openPath, setCurrentPage, setReadDelay, toastTexts } from './helpers/open-book'
import { renderedPages, waitShownRendered } from './helpers/render-window'
import {
  barOpacity,
  clickPage,
  drawnBar,
  expectPreview,
  hideDelay,
  hoverBar,
  markPages,
  pagePart,
  pdfjsChapters,
  previewPage,
  readyScrubber,
  scrubber,
  slider,
  trackY,
  watchHideDelay,
  xOfPage,
  type BookChapter,
  type Direction,
  type TrackBox
} from './helpers/scrubber'
import { SERIAL } from './helpers/serial'
import { htmlLook } from './helpers/look'
import { chooseSetting, openSettingsWithKey, settingsDialog, toolbarLayout } from './helpers/settings'
import { chooseTheme, expectThemeApplied, THEME_NAMES, tokenValue, type ThemeName } from './helpers/themes'

const ATOMIC = 'Atomic Habits by James Clear.pdf'
const BUFFALO = 'buffalo-nationalism-1.pdf'
const JAVA_PRECISELY = 'java precisely.pdf'
const SPRING = 'Build+Your+API+with+Spring.pdf'
const JAVABOOK = 'javabook.pdf'

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
const currentPage = async (window: Page): Promise<number | undefined> => (await getOpenBook(window))?.currentPage
const expectPage = (window: Page, page: number): Promise<void> =>
  expect.poll(() => currentPage(window), { timeout: 10_000, message: 'the current page' }).toBe(page)

test.afterEach(closeLaunched)

async function start(path: string | null, size = { width: 1600, height: 900 }): Promise<LaunchedApp> {
  const launched = await launchTracked()
  await setContentSize(launched.app, size.width, size.height)
  await expectInnerSize(launched.window, size.width, size.height)
  if (path !== null) expect(await openPath(launched.window, path)).toBe('opened')
  return launched
}

/** Puts the keyboard focus on the bar. */
async function focusBar(window: Page): Promise<void> {
  await expect(slider(window), 'the book has a "Position in book" slider').toHaveCount(1, { timeout: 10_000 })
  await slider(window).focus()
  await expect(slider(window)).toBeFocused()
}

/** The rendered pages once they stay the same for a second. */
async function stableRendered(window: Page, mustInclude: number): Promise<number[]> {
  await waitShownRendered(window, mustInclude)
  let last = await renderedPages(window)
  let since = Date.now()
  const limit = Date.now() + 60_000
  while (Date.now() - since < 1000) {
    if (Date.now() > limit) throw new Error(`the rendered pages never settled: ${last.join(', ')}`)
    await pause(100)
    const now = await renderedPages(window)
    if (now.join() !== last.join()) {
      last = now
      since = Date.now()
    }
  }
  return last
}

// ---- AC-1 ------------------------------------------------------------------------------------

test('F038_AC1_indicatorPerSpread', async () => {
  test.setTimeout(180_000)
  const { app, window } = await start(outlinePdf())

  await setCurrentPage(window, 4)
  await expectIndicator(window, 'Part One · 2 pages left · 1–2 (4–5 of 8)')
  await expectPageText(window, '1–2 (4–5 of 8)')
  await setCurrentPage(window, 6)
  await expectIndicator(window, 'Part One · ends here · 3–4 (6–7 of 8)')
  await setCurrentPage(window, 2)
  await expectIndicator(window, 'Preface · ends here · i–ii (2–3 of 8)')
  await setCurrentPage(window, 1)
  await expectIndicator(window, 'Cover (1 of 8)')

  // Clicking the indicator and Ctrl+G still open go-to-page.
  await setCurrentPage(window, 4)
  await indicator(window).click()
  await expect(goToInput(window)).toBeVisible()
  await window.keyboard.press('Escape')
  await expect(goToInput(window)).toHaveCount(0)
  await blur(window)
  await window.keyboard.press('Control+g')
  await expect(goToInput(window)).toBeVisible()
  await window.keyboard.press('Escape')

  // Single-page mode.
  await setContentSize(app, 800, 900)
  await expectInnerSize(window, 800, 900)
  await setCurrentPage(window, 4)
  await expectShown(window, [4])
  await expectIndicator(window, 'Part One · 3 pages left · 1 (4 of 8)')

  // A book without a chapter level (buffalo) keeps formatIndicator's text.
  await setContentSize(app, 1600, 900)
  await expectInnerSize(window, 1600, 900)
  expect(await openPath(window, book(BUFFALO))).toBe('opened')
  await setCurrentPage(window, 4)
  await expectIndicator(window, '4–5 of 239')
  await expectPageText(window, '4–5 of 239')
  // One root Contents entry: the level below holds the chapters, and the first starts on page 4.
  expect(await openPath(window, book(JAVA_PRECISELY))).toBe('opened')
  await setCurrentPage(window, 1)
  await expectIndicator(window, '1 of 119')
  await setCurrentPage(window, 2)
  await expectIndicator(window, '2–3 of 119')
  await setCurrentPage(window, 4)
  await expectPageText(window, '4–5 of 119')
  await expect(indicator(window)).toHaveText(/\S · 4–5 of 119$/)
})

// ---- AC-2 ------------------------------------------------------------------------------------

interface PillLayout {
  pill: TrackBox
  previousRight: number
  nextLeft: number
  back: TrackBox | null
  pageScroll: number
  pageClient: number
  pageBox: TrackBox
  /** Elements in the pill that are cut with an ellipsis now. */
  cut: string[]
}

async function pillLayout(window: Page): Promise<PillLayout> {
  const pill = await indicator(window).boundingBox()
  const previous = await arrow(window, 'Previous spread').boundingBox()
  const next = await arrow(window, 'Next spread').boundingBox()
  const back = (await backButton(window).count()) === 0 ? null : await backButton(window).boundingBox()
  const pageBox = await pagePart(window).boundingBox()
  if (!pill || !previous || !next || !pageBox) throw new Error('the indicator row is not on screen')
  const inside = (await window.evaluate(`(() => {
    const pill = document.querySelector('[data-testid="page-indicator"]')
    const page = document.querySelector('[data-testid="indicator-page"]')
    const cut = Array.from(pill.querySelectorAll('*'))
      .filter((el) => getComputedStyle(el).textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth)
      .map((el) => el.textContent)
    return { pageScroll: page.scrollWidth, pageClient: page.clientWidth, cut }
  })()`)) as { pageScroll: number; pageClient: number; cut: string[] }
  return { pill, previousRight: previous.x + previous.width, nextLeft: next.x, back, pageBox, ...inside }
}

test('F038_AC2_smallWindowNeverCutsPagePart', async () => {
  test.setTimeout(600_000)
  const spring = await pdfjsChapters(book(SPRING))
  const books: Array<{ path: string; pages: number; chapters: BookChapter[]; type(page: number): string; shown(page: number): string }> = [
    {
      path: book(SPRING),
      pages: BOOK_PAGES[SPRING]!,
      chapters: spring,
      type: (page) => String(page),
      shown: (page) => `${page} of ${BOOK_PAGES[SPRING]}`
    },
    {
      path: outlinePdf(),
      pages: 8,
      chapters: [
        { title: 'Preface', page: 2 },
        { title: 'Part One', page: 4 },
        { title: 'Part Two', page: 8 }
      ],
      // go-to takes labels first
      type: (page) => ({ 2: 'i', 4: '1', 8: '5' })[page]!,
      shown: (page) => `${{ 2: 'i', 4: '1', 8: '5' }[page]} (${page} of 8)`
    }
  ]
  let cutSomewhere = 0
  for (const b of books) {
    const { window } = await start(b.path, { width: 640, height: 480 })
    for (const withBack of [false, true]) {
      for (const [i, chapter] of b.chapters.entries()) {
        const what = `${b.path.split(/[\\/]/).pop()} page ${chapter.page}, ${withBack ? 'with' : 'without'} Back`
        if (withBack) {
          // From a far page, so the go-to is always a jump.
          await blur(window)
          await goToPage(window, b.type(chapter.page))
        } else {
          await setCurrentPage(window, chapter.page)
        }
        await expectPage(window, chapter.page)
        await expectPageText(window, b.shown(chapter.page))
        const end = (b.chapters[i + 1]?.page ?? b.pages + 1) - 1
        const left = end - chapter.page
        const progress = left <= 0 ? 'ends here' : left === 1 ? '1 page left' : `${left} pages left`
        await expectIndicator(window, `${chapter.title} · ${progress} · ${b.shown(chapter.page)}`)
        await expect(indicator(window), what).toHaveAttribute('title', `${chapter.title} — Go to page (Ctrl+G)`)

        const l = await pillLayout(window)
        expect(l.pill.x, `${what}: right of the previous strip`).toBeGreaterThanOrEqual(l.previousRight - 0.5)
        expect(l.pill.x + l.pill.width, `${what}: left of the next strip`).toBeLessThanOrEqual(l.nextLeft + 0.5)
        expect(l.pill.height, `${what}: one line`).toBeLessThan(48)
        expect(l.pageBox.height, `${what}: the page part is one line`).toBeLessThan(28)
        expect(l.pageScroll, `${what}: the page part is not cut`).toBeLessThanOrEqual(l.pageClient)
        expect(l.pageBox.x + l.pageBox.width, `${what}: the page part is inside the pill`).toBeLessThanOrEqual(
          l.pill.x + l.pill.width + 0.5
        )
        for (const text of l.cut) expect(chapter.title, `${what}: only the chapter title is shortened`).toContain(text)
        cutSomewhere += l.cut.length
        if (l.back !== null) {
          expect(l.back.x + l.back.width, `${what}: Back does not overlap the pill`).toBeLessThanOrEqual(l.pill.x + 0.5)
          expect(l.back.x, `${what}: Back is inside the row`).toBeGreaterThanOrEqual(l.previousRight - 0.5)
        }
      }
      if (withBack) await expect(backButton(window)).toHaveCount(1)
      else await expect(backButton(window)).toHaveCount(0)
    }
    const { header, items } = await toolbarLayout(window)
    expect(header.scrollWidth, 'no clipped toolbar control').toBeLessThanOrEqual(header.clientWidth)
    for (const item of items) {
      expect(Math.abs(item.centerY - items[0]!.centerY), `toolbar is one row: ${item.label}`).toBeLessThanOrEqual(2)
      expect(item.right, `toolbar: ${item.label} inside`).toBeLessThanOrEqual(header.right + 0.5)
    }
  }
  expect(cutSomewhere, 'at least one long chapter title was shortened with an ellipsis').toBeGreaterThan(0)
})

// ---- AC-3 ------------------------------------------------------------------------------------

/** Every mark, and the position, sit at (p − 0.5) / pageCount from the reading-start end. */
async function expectMarkPlaces(window: Page, direction: Direction, pageCount: number): Promise<void> {
  const snapshot = await readyScrubber(window)
  const width = snapshot.trackBox.width
  const at = (page: number): number => {
    const offset = ((page - 0.5) / pageCount) * width
    return direction === 'ltr' ? offset : width - offset
  }
  for (const mark of snapshot.marks) {
    expect(Math.abs(mark.x - at(mark.page)), `${direction}: ${mark.kind} of page ${mark.page}`).toBeLessThanOrEqual(1)
  }
  const page = (await currentPage(window))!
  expect(Math.abs(snapshot.position - at(page)), `${direction}: position of page ${page}`).toBeLessThanOrEqual(1)
}

/**
 * The drawn track, fill, ticks, dots and knob: in place (±1 px from the reading-start end), seen,
 * and the fill running from the start end to the knob.
 */
async function expectDrawnBar(
  window: Page,
  direction: Direction,
  pageCount: number,
  chapterPages: number[],
  dotPages: number[]
): Promise<void> {
  const box = (await readyScrubber(window)).trackBox
  const page = (await currentPage(window))!
  const at = (p: number): number => xOfPage(box, p, pageCount, direction)
  const near = (got: number, want: number, what: string): void =>
    expect(Math.abs(got - want), `${direction}: ${what} (${got}, wanted ${want})`).toBeLessThanOrEqual(1)

  await expect(async () => {
    const bar = await drawnBar(window)
    expect(bar.track, 'the track is drawn').not.toBeNull()
    expect(bar.fill, 'the fill is drawn').not.toBeNull()
    expect(bar.ticks.length, 'one tick per chapter').toBe(chapterPages.length)
    expect(bar.dots.length, 'one dot per highlighted page').toBe(dotPages.length)
    expect(bar.knobs.length, 'one knob').toBe(1)
    const track = bar.track!
    const fill = bar.fill!
    const knob = bar.knobs[0]!
    for (const shape of [track, fill, knob, ...bar.ticks, ...bar.dots]) {
      expect(shape.seen, `${direction}: the ${shape.kind} at x ${shape.cx} can be seen`).toBe(true)
      near(shape.cy, track.cy, `the ${shape.kind} is centred on the track`)
    }
    near(track.left, box.x, 'the track starts with the bar')
    near(track.right, box.x + box.width, 'the track ends with the bar')
    near(knob.cx, at(page), `the knob at page ${page}`)
    if (direction === 'ltr') {
      near(fill.left, box.x, 'the fill starts at the left end')
      near(fill.right, knob.cx, 'the fill ends at the knob')
    } else {
      near(fill.right, box.x + box.width, 'the fill starts at the right end')
      near(fill.left, knob.cx, 'the fill ends at the knob')
    }
    const places = (shapes: { cx: number }[]): number[] => shapes.map((s) => s.cx).sort((a, b) => a - b)
    const wanted = (pages: number[]): number[] => pages.map(at).sort((a, b) => a - b)
    places(bar.ticks).forEach((x, i) => near(x, wanted(chapterPages)[i]!, `tick ${i}`))
    places(bar.dots).forEach((x, i) => near(x, wanted(dotPages)[i]!, `dot ${i}`))
  }).toPass({ timeout: 5_000 })
}

/**
 * The current page is the higher page of the shown spread 4–5, so a knob, fill or value taken from
 * the spread's lowest page shows up as wrong.
 */
async function expectHigherPageOfSpread(window: Page): Promise<void> {
  await expectShown(window, [4, 5])
  expect(await currentPage(window), 'the current page is the higher page of the spread').toBe(5)
  await expect(slider(window)).toHaveAttribute('aria-valuenow', '5')
}

/** The longest opacity fade (delay + duration, s) over the slider, its ancestors and descendants. */
function fadeSeconds(window: Page): Promise<number> {
  return window.evaluate(`(() => {
    const bar = document.querySelector('[role="slider"][aria-label="Position in book"]')
    const all = [bar, ...bar.querySelectorAll('*')]
    for (let el = bar.parentElement; el; el = el.parentElement) all.push(el)
    const list = (value) => value.split(',').map((v) => v.trim())
    let longest = 0
    for (const el of all) {
      const style = getComputedStyle(el)
      const durations = list(style.transitionDuration)
      const delays = list(style.transitionDelay)
      list(style.transitionProperty).forEach((property, i) => {
        if (property !== 'opacity' && property !== 'all') return
        const seconds = parseFloat(durations[i % durations.length]) + parseFloat(delays[i % delays.length])
        longest = Math.max(longest, seconds)
      })
      if (style.animationName !== 'none') {
        longest = Math.max(longest, parseFloat(style.animationDuration) + parseFloat(style.animationDelay))
      }
    }
    return longest
  })()`) as Promise<number>
}

test('F038_AC3_marksShownMirroredAndRemoved', SERIAL, async () => {
  test.setTimeout(180_000)
  const userDataDir = await makeUserDataDir()
  // The cross-page pair (6-7) as main writes it: two items with one groupId.
  const groupId = '11111111-1111-4111-8111-111111111111'
  await writeHighlightsFile(userDataDir, outlinePdf(), [
    { ...sampleHighlight(1, 6), groupId },
    { ...sampleHighlight(2, 7), groupId }
  ])
  const launched = await launchTracked({ userDataDir })
  const { window, app } = launched
  await setContentSize(app, 1600, 900)
  await expectInnerSize(window, 1600, 900)
  expect(await openPath(window, outlinePdf())).toBe('opened')
  await settledHighlights(window)
  const ids: Record<number, string> = {}
  for (const page of [2, 5]) {
    const added = await addViaStore(window, { kind: 'text', page, rects: [[72, 500, 300, 514]], text: `Mark ${page}` })
    ids[page] = added.id
  }
  await setCurrentPage(window, 5)
  await blur(window)
  await window.emulateMedia({ reducedMotion: 'no-preference' })

  // Hidden until the pointer is in the row; shown within 200 ms of entering it.
  const box = (await readyScrubber(window)).trackBox
  expect((await scrubber(window))!.visible, 'hidden before the pointer enters').toBe(false)
  await expect.poll(() => barOpacity(window)).toBe(0)
  await window.evaluate(`(() => {
    globalThis.__shown = { moved: null, shown: null }
    window.addEventListener('pointermove', () => {
      if (globalThis.__shown.moved === null) globalThis.__shown.moved = performance.now()
    }, true)
    const timer = setInterval(() => {
      const s = globalThis.__shown
      if (s.moved !== null && globalThis.__bookReaderTest.scrubber().visible) {
        s.shown = performance.now()
        clearInterval(timer)
      }
    }, 5)
  })()`)
  // Into the row, above the track itself (the row is 48 px, its bottom 12 px are the bar).
  await window.mouse.move(box.x + 20, box.y - 20)
  await expect.poll(() => window.evaluate(`globalThis.__shown.shown`), { timeout: 5_000 }).not.toBeNull()
  const times = (await window.evaluate(`globalThis.__shown`)) as { moved: number; shown: number }
  expect(times.shown - times.moved, 'shown within 200 ms').toBeLessThanOrEqual(200)
  // Fully opaque within 200 ms too. The fade's declared length is read, not timed: a quiet test
  // window draws its frames late, so a stopwatch on the opacity measures the machine.
  expect(await fadeSeconds(window), 'fully opaque within 200 ms: the fade with its delay').toBeLessThanOrEqual(0.2)
  await expect.poll(() => barOpacity(window)).toBe(1)

  await expect.poll(async () => markPages(await scrubber(window), 'chapter')).toEqual([2, 4, 8])
  await expect.poll(async () => markPages(await scrubber(window), 'highlight')).toEqual([2, 5, 6, 7])
  await expectHigherPageOfSpread(window)
  await expectMarkPlaces(window, 'ltr', 8)
  await expectDrawnBar(window, 'ltr', 8, [2, 4, 8], [2, 5, 6, 7])

  // Right to left: mirrored, page 1's slot at the right end.
  await setDirection(window, 'rtl')
  await hoverBar(window)
  await expect.poll(async () => markPages(await scrubber(window), 'chapter')).toEqual([2, 4, 8])
  await expectHigherPageOfSpread(window)
  await expectMarkPlaces(window, 'rtl', 8)
  await expectDrawnBar(window, 'rtl', 8, [2, 4, 8], [2, 5, 6, 7])
  await setDirection(window, 'ltr')

  // Deleting a highlight removes its dot without a reload.
  await openPanel(window, 'button', 3)
  await rowDeleteOf(window, ids[5]!).click()
  await expect.poll(async () => markPages(await scrubber(window), 'highlight')).toEqual([2, 6, 7])
  expect(markPages(await scrubber(window), 'chapter')).toEqual([2, 4, 8])
  await blur(window)

  // The pill is part of the row: moving onto it is not leaving.
  await hoverBar(window)
  await indicator(window).hover()
  await pause(2000)
  expect((await scrubber(window))!.visible, 'still shown with the pointer on the pill').toBe(true)

  // Leaving the row: hidden 1,500 ms later, not at once.
  // Timed inside the page, so a slow test process can't stretch it; the room above 1,500 ms is for
  // the browser's timer throttling in a quiet window.
  await watchHideDelay(window)
  await window.mouse.move(400, 300)
  await expect.poll(() => hideDelay(window), { timeout: 8_000, message: 'the bar is hidden' }).not.toBeNull()
  const delay = (await hideDelay(window))!
  expect(delay, 'not hidden before 1,500 ms').toBeGreaterThanOrEqual(1_450)
  expect(delay, 'hidden soon after 1,500 ms').toBeLessThanOrEqual(3_000)
  await expect.poll(() => barOpacity(window)).toBe(0)
})

test('F038_AC3_noBarWithoutUse', async () => {
  test.setTimeout(120_000)
  const { window } = await start(outlinePdf())
  await expect(slider(window), 'a book with several spreads has the bar').toHaveCount(1, { timeout: 10_000 })
  await hoverBar(window)

  await libraryButton(window).click()
  await expect(libraryHeading(window)).toBeVisible()
  await expect(slider(window), 'no bar with the Library open').toHaveCount(0)
  expect((await scrubber(window))?.visible).toBe(false)

  expect(await openPath(window, generated('one-page.pdf'))).toBe('opened')
  await expectIndicator(window, '1 of 1')
  await expect(slider(window), 'no bar for one spread').toHaveCount(0)
  expect((await scrubber(window))?.visible).toBe(false)
  await window.mouse.move(800, 880)
  await pause(500)
  expect((await scrubber(window))?.visible, 'hovering the row shows nothing').toBe(false)

  expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
  await expect(slider(window), 'two spreads: the bar works').toHaveCount(1)

  // No book at all (the Library is the start screen).
  const fresh = await start(null)
  await expect(slider(fresh.window)).toHaveCount(0)
  expect((await scrubber(fresh.window))?.visible).toBe(false)
})

test('F038_AC3_noBarWhileBookLoads', async () => {
  test.setTimeout(120_000)
  const { app, window } = await start(outlinePdf())
  await hoverBar(window)

  await setReadDelay(app, 3000)
  const opening = openPath(window, generated('highlight-text.pdf'))
  opening.catch(() => undefined) // reported by the await below
  await expect(window.getByTestId('loading-indicator')).toBeVisible({ timeout: 2500 })
  await expect(slider(window)).toHaveCount(0)
  // The old track's place shows nothing on hover either.
  await window.mouse.move(800, 880)
  await expect(slider(window)).toHaveCount(0)
  expect((await scrubber(window))?.visible ?? false).toBe(false)
  await expect(window.getByTestId('loading-indicator'), 'still loading during the checks').toBeVisible()

  // Control: the new book has its bar.
  expect(await opening).toBe('opened')
  await expect(slider(window)).toHaveCount(1)
})

// ---- AC-4 ------------------------------------------------------------------------------------

test('F038_AC4_dragJumpsOnceOnRelease', SERIAL, async () => {
  test.setTimeout(300_000)
  const chapters = await pdfjsChapters(book(ATOMIC))
  const pages = BOOK_PAGES[ATOMIC]!
  const labelOf = (page: number): string => {
    const chapter = [...chapters].reverse().find((c) => c.page <= page)
    return `${chapter === undefined ? '' : `${chapter.title} · `}${page} of ${pages}`
  }
  const { window } = await start(book(ATOMIC))
  for (const direction of ['ltr', 'rtl'] as const) {
    await setDirection(window, direction)
    await setCurrentPage(window, 20)
    await expectPage(window, 20)
    const before = await stableRendered(window, 20)
    const history = (await jumpHistory(window))!
    const { trackBox } = await hoverBar(window)
    const y = trackY(trackBox)
    const pageAt = (fraction: number): number => Math.floor(fraction * pages) + 1
    await window.mouse.move(xOfPage(trackBox, pageAt(0.1), pages, direction), y)
    await window.mouse.down()
    let target = 0
    for (let i = 1; i <= 40; i++) {
      target = pageAt(0.1 + (0.8 * i) / 40)
      await window.mouse.move(xOfPage(trackBox, target, pages, direction), y)
      await expectPreview(window, target, labelOf(target))
      expect(await currentPage(window), `${direction} step ${i}: the page does not move`).toBe(20)
      expect(await renderedPages(window), `${direction} step ${i}: no render`).toEqual(before)
    }
    await expect(window.getByText(labelOf(target), { exact: true }), 'the label is drawn').toBeVisible()
    // Before the first chapter: the page part alone.
    await window.mouse.move(xOfPage(trackBox, 1, pages, direction), y)
    await expectPreview(window, 1, `1 of ${pages}`)
    await window.mouse.move(xOfPage(trackBox, target, pages, direction), y)
    await expectPreview(window, target, labelOf(target))
    expect(await jumpHistory(window)).toEqual(history)

    await window.mouse.up()
    await expectPage(window, target)
    await expect.poll(async () => (await shownPages(window)).map((p) => p.page)).toContain(target)
    await expectHistory(window, [...history, 20])
    await blur(window)
    await backButton(window).click()
    await expectPage(window, 20)
    await expectHistory(window, history)
  }
})

test('F038_AC4_escapeCancelsDrag', async () => {
  test.setTimeout(180_000)
  const pages = BOOK_PAGES[ATOMIC]!
  const { app, window } = await start(book(ATOMIC))
  await openContents(window)
  await setCurrentPage(window, 20)
  await expectPage(window, 20)
  await window.evaluate(`(() => {
    globalThis.__escapes = 0
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') globalThis.__escapes += 1 })
  })()`)
  // The panel closes on Escape only with the focus inside it: keep it there, so an Escape that is
  // not consumed closes it. A press on the bar takes no focus.
  // Wait for the rows first: the panel may move its focus when they arrive.
  await expect.poll(async () => (await contentsRows(window)).length, { timeout: 15_000 }).toBeGreaterThan(0)
  const inPanel = closeContents(window)

  const press = async (): Promise<void> => {
    await inPanel.focus()
    const { trackBox } = await hoverBar(window)
    const y = trackY(trackBox)
    await window.mouse.move(xOfPage(trackBox, 29, pages), y)
    await window.mouse.down()
    await window.mouse.move(xOfPage(trackBox, 200, pages), y, { steps: 5 })
    await expect.poll(() => previewPage(window)).toBe(200)
    expect(
      await window.evaluate(`!!document.activeElement?.closest('[data-testid="contents-panel"]')`),
      'the focus stays in the panel: the press takes none'
    ).toBe(true)
  }

  await press()
  await window.keyboard.press('Escape')
  await expectPreview(window, null)
  expect(await window.evaluate(`globalThis.__escapes`), 'the Escape reaches no other handler').toBe(0)
  await expect(contentsPanel(window), 'Escape was consumed: the panel stays').toBeVisible()
  await window.mouse.up()
  await pause(300)
  expect(await currentPage(window)).toBe(20)
  expect(await jumpHistory(window)).toEqual([])

  // A window resize during a drag cancels it too.
  await press()
  await setContentSize(app, 1400, 900)
  await expectInnerSize(window, 1400, 900)
  await expectPreview(window, null)
  await window.mouse.up()
  await pause(300)
  expect(await currentPage(window)).toBe(20)
  expect(await jumpHistory(window)).toEqual([])

  // The same press without a cancel does jump.
  await press()
  await window.mouse.up()
  await expectPage(window, 200)
  await expectHistory(window, [20])

  // With no drag the same Escape is seen, and closes the panel: both checks above can fail.
  await inPanel.focus()
  await window.keyboard.press('Escape')
  expect(await window.evaluate(`globalThis.__escapes`)).toBe(1)
  await expect(contentsPanel(window)).toBeHidden()
})

test('F038_AC4_clickAndShownSpread', async () => {
  test.setTimeout(180_000)
  const pages = BOOK_PAGES[ATOMIC]!
  const { window } = await start(book(ATOMIC))
  await setCurrentPage(window, 20)
  await expectPage(window, 20)

  await clickPage(window, 200, pages)
  await expectPage(window, 200)
  await expectHistory(window, [20])

  await expect.poll(async () => (await shownPages(window)).map((p) => p.page)).toContain(200)
  const shown = (await shownPages(window)).map((p) => p.page)
  expect(shown.length).toBe(2)
  const other = shown.find((p) => p !== 200)!
  await clickPage(window, other, pages)
  await pause(500)
  expect(await currentPage(window), 'a release on a shown page changes nothing').toBe(200)
  await expectHistory(window, [20])

  // Also after a drag from far away back onto the shown spread.
  const { trackBox } = await hoverBar(window)
  await window.mouse.move(xOfPage(trackBox, 50, pages), trackY(trackBox))
  await window.mouse.down()
  await window.mouse.move(xOfPage(trackBox, other, pages), trackY(trackBox), { steps: 5 })
  await expect.poll(() => previewPage(window)).toBe(other)
  await window.mouse.up()
  await pause(500)
  expect(await currentPage(window)).toBe(200)
  await expectHistory(window, [20])
})

// ---- AC-5 ------------------------------------------------------------------------------------

test('F038_AC5_tabSliderAndPreview', async () => {
  test.setTimeout(180_000)
  const { window } = await start(outlinePdf())
  await setCurrentPage(window, 2)
  await expectIndicator(window, 'Preface · ends here · i–ii (2–3 of 8)')
  await indicator(window).focus()
  await window.keyboard.press('Tab')
  const bar = slider(window)
  await expect(bar).toBeFocused()
  await expect.poll(async () => (await scrubber(window))?.visible).toBe(true)
  await expect.poll(() => barOpacity(window)).toBe(1)
  const ring = (await window.evaluate(`(() => {
    const s = getComputedStyle(document.activeElement)
    return [s.outlineStyle, s.outlineColor, s.outlineWidth]
  })()`)) as string[]
  expect(ring[0], 'a focus ring is drawn').not.toBe('none')
  expect(ring[1]).toBe(await tokenValue(window, 'color', '--focus-ring'))
  expect(parseFloat(ring[2]!)).toBeGreaterThan(0)

  await expect(bar).toHaveAttribute('aria-valuemin', '1')
  await expect(bar).toHaveAttribute('aria-valuemax', '8')
  await expect(bar).toHaveAttribute('aria-valuenow', '2')
  await expect(bar).toHaveAttribute('aria-valuetext', 'Preface · ends here · i–ii (2–3 of 8)')
  await expect(bar).toHaveAttribute('aria-orientation', 'horizontal')
  await expect(bar).toHaveAttribute('title', 'Position in book — drag or use the arrow keys')

  // The value is the current page, also when that is not the lowest page of the spread.
  await setCurrentPage(window, 5)
  await expectHigherPageOfSpread(window)
  await setCurrentPage(window, 2)
  await expect(bar).toHaveAttribute('aria-valuenow', '2')

  await window.keyboard.press('ArrowRight')
  await expectPreview(window, 4, 'Part One · 1 (4 of 8)')
  await expect(window.getByText('Part One · 1 (4 of 8)', { exact: true }), 'the label is drawn').toBeVisible()
  expect(await currentPage(window)).toBe(2)
  await expectShown(window, [2, 3])
  await window.keyboard.press('ArrowRight')
  await expectPreview(window, 8, 'Part Two · 5 (8 of 8)')
  await window.keyboard.press('ArrowRight')
  await expectPreview(window, 8, 'Part Two · 5 (8 of 8)')
  await window.keyboard.press('ArrowLeft')
  await expectPreview(window, 4, 'Part One · 1 (4 of 8)')
  await window.keyboard.press('Home')
  await expectPreview(window, 1, 'Cover (1 of 8)')
  await window.keyboard.press('End')
  await expectPreview(window, 8, 'Part Two · 5 (8 of 8)')
  expect(await currentPage(window), 'previews move nothing').toBe(2)
  await window.keyboard.press('Enter')
  await expectPage(window, 8)
  await expectHistory(window, [2])

  // The first Escape drops the preview and goes no further; the second reaches the global handlers.
  await setCurrentPage(window, 2)
  await focusBar(window)
  await window.evaluate(`(() => {
    globalThis.__escapes = 0
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') globalThis.__escapes += 1 })
  })()`)
  await window.keyboard.press('ArrowRight')
  await expect.poll(() => previewPage(window)).toBe(4)
  await window.keyboard.press('Escape')
  await expectPreview(window, null)
  await expect(bar).toBeFocused()
  expect(await window.evaluate(`globalThis.__escapes`), 'the first Escape is consumed').toBe(0)
  await window.keyboard.press('Escape')
  expect(await window.evaluate(`globalThis.__escapes`), 'the second Escape is global').toBe(1)

  // Moving the focus away drops the preview.
  await focusBar(window)
  await window.keyboard.press('ArrowRight')
  await expect.poll(() => previewPage(window)).toBe(4)
  await blur(window)
  await expectPreview(window, null)

  // No chapters: 5% of 239 pages is 12.
  expect(await openPath(window, book(BUFFALO))).toBe('opened')
  await setCurrentPage(window, 1)
  await focusBar(window)
  await window.keyboard.press('ArrowRight')
  await expectPreview(window, 13, '13 of 239')
  await window.keyboard.press('ArrowLeft')
  await expectPreview(window, 1, '1 of 239')
  await window.keyboard.press('ArrowLeft')
  await expectPreview(window, 1, '1 of 239')
  expect(await currentPage(window)).toBe(1)
})

test('F038_AC5_rtlArrowKeys', async () => {
  test.setTimeout(120_000)
  const { window } = await start(outlinePdf())
  await setDirection(window, 'rtl')
  await setCurrentPage(window, 2)
  await focusBar(window)
  await window.keyboard.press('ArrowLeft')
  await expect.poll(() => previewPage(window)).toBe(4)
  await window.keyboard.press('ArrowLeft')
  await expect.poll(() => previewPage(window)).toBe(8)
  await window.keyboard.press('ArrowRight')
  await expect.poll(() => previewPage(window)).toBe(4)
  expect(await currentPage(window)).toBe(2)
})

test('F038_AC5_pointerLeaveKeepsKeyboardPreview', async () => {
  test.setTimeout(120_000)
  const { window } = await start(outlinePdf())
  await setCurrentPage(window, 2)
  await focusBar(window)
  await window.keyboard.press('ArrowRight')
  await expectPreview(window, 4, 'Part One · 1 (4 of 8)')

  // The pointer previews its own page while it is on the bar; leaving gives the keyboard's back.
  const { trackBox } = await readyScrubber(window)
  await window.mouse.move(xOfPage(trackBox, 7, 8), trackY(trackBox))
  await expect.poll(() => previewPage(window)).toBe(7)
  await window.mouse.move(xOfPage(trackBox, 7, 8), trackBox.y - 200)
  await expect(slider(window)).toBeFocused()
  await expectPreview(window, 4, 'Part One · 1 (4 of 8)')

  // Without a keyboard preview, leaving drops the pointer's.
  await window.keyboard.press('Escape')
  await expectPreview(window, null)
  await window.mouse.move(xOfPage(trackBox, 7, 8), trackY(trackBox))
  await expect.poll(() => previewPage(window)).toBe(7)
  await window.mouse.move(xOfPage(trackBox, 7, 8), trackBox.y - 200)
  await expectPreview(window, null)
  expect(await currentPage(window), 'previews move nothing').toBe(2)
})

test('F038_AC5_otherKeysGlobalAndModalBlocks', async () => {
  test.setTimeout(180_000)
  const launched = await start(outlinePdf())
  const { app, window } = launched
  const setModal = (open: boolean): Promise<unknown> =>
    window.evaluate(`globalThis.__bookReaderTest.setModalOpen(${open})`)

  await setCurrentPage(window, 2)
  await focusBar(window)
  await window.keyboard.press('PageDown')
  await expectPage(window, 4)
  await window.keyboard.press('Space')
  await expectPage(window, 6)
  await window.keyboard.press('PageUp')
  await expectPage(window, 4)
  await expect(slider(window)).toBeFocused()

  await setModal(true)
  for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End', 'Enter']) await window.keyboard.press(key)
  const { trackBox } = await readyScrubber(window)
  await window.mouse.click(xOfPage(trackBox, 8, 8), trackY(trackBox))
  await pause(500)
  expect((await scrubber(window))!.preview, 'no preview while a dialog is open').toBeNull()
  expect(await currentPage(window)).toBe(4)
  await setModal(false)
  await focusBar(window)
  await window.keyboard.press('End')
  await expect.poll(() => previewPage(window)).toBe(8)

  // The link question (links.pdf: 5 pages, no outline).
  await openLinksBook(launched)
  await stubOpenExternal(app)
  await focusBar(window)
  // A click from the page's script, so the bar keeps the focus.
  await window.evaluate(`document.querySelector('[data-testid="page-link"][data-target="web"]').click()`)
  await expectDialogOpen(app, 'https://example.com/')
  for (const key of ['ArrowRight', 'End', 'Enter']) await sendKey(window, { key })
  await pause(500)
  expect((await scrubber(window))!.preview, 'no preview while the link question is open').toBeNull()
  expect(await currentPage(window)).toBe(1)
  await sendLinkDialogInput(app, 'click-cancel')
  await expectDialogClosed(app)
  expect(await openedUrls(app)).toEqual([])
  await focusBar(window)
  await window.keyboard.press('End')
  await expect.poll(() => previewPage(window)).toBe(5)
})

// ---- AC-6 ------------------------------------------------------------------------------------

const formatErrors = async (launched: LaunchedApp): Promise<number> => (await logLines(launched, 'FormatError')).length

test('F038_AC6_outlineFailsOnceThenContentsRetries', async () => {
  test.setTimeout(120_000)
  const launched = await start(null)
  const { window } = launched
  await failNextOutline(window)
  expect(await openPath(window, outlinePdf())).toBe('opened')
  await expect.poll(() => formatErrors(launched), { timeout: 15_000 }).toBe(1)
  await setCurrentPage(window, 4)
  await expectIndicator(window, '1–2 (4–5 of 8)')
  await hoverBar(window)
  expect(markPages(await scrubber(window), 'chapter')).toEqual([])
  await clickPage(window, 8, 8)
  await expectPage(window, 8)
  await expect(window.getByRole('dialog')).toHaveCount(0)
  expect(await toastTexts(window)).toEqual([])
  expect(await formatErrors(launched), 'the failed read is not retried by the bar').toBe(1)

  await setCurrentPage(window, 4)
  await openContents(window)
  await expect.poll(() => contentsRows(window), { timeout: 15_000 }).toHaveLength(OUTLINE_ROWS.length)
  await expectIndicator(window, 'Part One · 2 pages left · 1–2 (4–5 of 8)')
  await expect.poll(async () => markPages(await scrubber(window), 'chapter')).toEqual([2, 4, 8])
  expect(await formatErrors(launched)).toBe(1)
})

test('F038_AC6_outlineFailsTwiceOrLate', async () => {
  test.setTimeout(180_000)
  const launched = await start(null)
  const { window } = launched
  await failNextOutline(window)
  expect(await openPath(window, outlinePdf())).toBe('opened')
  await expect.poll(() => formatErrors(launched), { timeout: 15_000 }).toBe(1)
  await failNextOutline(window)
  await setCurrentPage(window, 4)
  await openContents(window)
  await expect(window.getByTestId('contents-error')).toBeVisible({ timeout: 15_000 })
  await expectIndicator(window, '1–2 (4–5 of 8)')
  await expect.poll(() => formatErrors(launched), { timeout: 15_000 }).toBe(2)
  await pause(500)
  expect(await formatErrors(launched), 'no further retry').toBe(2)

  const slow = await start(null)
  await setOutlineDelay(slow.window, 1500)
  expect(await openPath(slow.window, outlinePdf())).toBe('opened')
  await setCurrentPage(slow.window, 4)
  await expectIndicator(slow.window, '1–2 (4–5 of 8)')
  await expectIndicator(slow.window, 'Part One · 2 pages left · 1–2 (4–5 of 8)')
  expect(await currentPage(slow.window)).toBe(4)
  await expect(contentsPanel(slow.window)).toBeHidden()
  await expect(backButton(slow.window)).toHaveCount(0)
  expect(await toastTexts(slow.window)).toEqual([])
})

test('F038_AC6_highlightsLoadFails', async () => {
  test.setTimeout(120_000)
  const file = generated('highlight-text.pdf')
  const userDataDir = await makeUserDataDir()
  await writeHighlightsFile(userDataDir, file, [sampleHighlight(1, 2), sampleHighlight(2, 3)])
  const launched = await launchTracked({ userDataDir })
  const { window, app } = launched
  await setContentSize(app, 1600, 900)
  await expectInnerSize(window, 1600, 900)
  await window.evaluate(`globalThis.__bookReaderTest.failNextHighlightsLoad()`)
  expect(await openPath(window, file)).toBe('opened')
  await expect.poll(async () => (await getHighlights(window)).status, { timeout: 15_000 }).toBe('none')
  await hoverBar(window)
  expect(markPages(await scrubber(window), 'highlight')).toEqual([])
  await clickPage(window, 4, 4)
  await expectPage(window, 4)

  // The same book loaded normally has its dots, so the empty list above means something.
  expect(await openPath(window, outlinePdf())).toBe('opened')
  expect(await openPath(window, file)).toBe('opened')
  await settledHighlights(window)
  await hoverBar(window)
  await expect.poll(async () => markPages(await scrubber(window), 'highlight')).toEqual([2, 3])
})

// ---- AC-7 ------------------------------------------------------------------------------------

/** The transition durations (s) over the slider, its descendants and its ancestors. */
function barDurations(window: Page): Promise<number> {
  return window.evaluate(`(() => {
    const bar = document.querySelector('[role="slider"][aria-label="Position in book"]')
    const all = [bar, ...bar.querySelectorAll('*')]
    for (let el = bar.parentElement; el; el = el.parentElement) all.push(el)
    return Math.max(...all.map((el) => Math.max(...getComputedStyle(el).transitionDuration.split(',').map(parseFloat))))
  })()`) as Promise<number>
}

// Catches: a missing element, or one drawn with another token (the palette unit test reads only
// styles.css).
test('F038_AC7_drawnBarUsesTokens', async () => {
  test.setTimeout(180_000)
  const { window } = await start(outlinePdf())
  await settledHighlights(window)
  await addViaStore(window, { kind: 'text', page: 6, rects: [[72, 500, 300, 514]], text: 'Mark 6' })
  await setCurrentPage(window, 4)

  const check = async (theme: ThemeName, look: 'classic' | 'japanese'): Promise<void> => {
    await blur(window)
    await hoverBar(window)
    await expect(async () => {
      const bar = await drawnBar(window)
      const token = (name: string): Promise<string> => tokenValue(window, 'backgroundColor', name)
      const surface = await token('--surface')
      const ring = `${surface} 0px 0px 0px 1px`
      const where = `${theme}, ${look}`
      expect(bar.track?.color, `${where}: track`).toBe(await token('--border'))
      expect(bar.fill?.color, `${where}: fill`).toBe(await token('--accent'))
      expect(bar.knobs.map((k) => k.color), `${where}: knob`).toEqual([await token('--accent')])
      expect(bar.knobs[0]!.shadow, `${where}: knob ring`).toContain(ring)
      const muted = await token('--text-muted')
      expect(bar.ticks.map((t) => t.color), `${where}: ticks`).toEqual([muted, muted, muted])
      expect(bar.dots.map((d) => d.color), `${where}: dot`).toEqual([await token('--text')])
      expect(bar.dots[0]!.shadow, `${where}: dot ring`).toContain(ring)
      expect(bar.label?.text, `${where}: the hover label is drawn`).toContain('of 8')
      expect(bar.label!.color, `${where}: label text`).toBe(await token('--text'))
      expect(bar.label!.background, `${where}: label background`).toBe(await token('--surface-raised'))
    }).toPass({ timeout: 5_000 })
  }

  for (const theme of THEME_NAMES) {
    await chooseTheme(window, theme)
    await expectThemeApplied(window, theme)
    await check(theme, 'classic')
  }
  await openSettingsWithKey(window)
  await chooseSetting(window, 'Look', 'Japanese')
  await window.keyboard.press('Escape')
  await expect(settingsDialog(window)).toBeHidden()
  await expect.poll(() => htmlLook(window)).toBe('japanese')
  await check('Dark', 'japanese')
})

test('F038_AC7_reducedMotionAndManyPages', SERIAL, async () => {
  test.setTimeout(300_000)
  const { app, window } = await start(outlinePdf())
  await window.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(slider(window)).toHaveCount(1, { timeout: 10_000 })
  expect(await barDurations(window), 'without reduced motion the bar fades').toBeGreaterThan(0.1)
  await window.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(() => barDurations(window), { message: 'no transition with reduced motion' }).toBeLessThan(0.001)
  await hoverBar(window)
  expect(await barOpacity(window), 'shown at once').toBe(1)
  await window.emulateMedia({ reducedMotion: 'no-preference' })

  // 1,313 pages on a track with fewer columns than pages.
  await setContentSize(app, 1000, 700)
  await expectInnerSize(window, 1000, 700)
  expect(await openPath(window, book(JAVABOOK))).toBe('opened')
  await settledHighlights(window)
  const pages = BOOK_PAGES[JAVABOOK]!
  const marked = Array.from({ length: 20 }, (_, i) => 600 + i)
  for (const page of marked) {
    await addViaStore(window, { kind: 'text', page, rects: [[72, 500, 300, 514]], text: `Mark ${page}` })
  }
  const { trackBox } = await hoverBar(window)
  expect(trackBox.width, 'several pages per pixel').toBeLessThan(pages)
  const column = (page: number): number => Math.floor(((page - 0.5) / pages) * trackBox.width)
  const wanted = marked.filter((page, i) => i === 0 || column(page) !== column(marked[i - 1]!))
  expect(wanted.length, 'the marks do merge at this width').toBeLessThan(marked.length)
  await expect.poll(async () => markPages(await scrubber(window), 'highlight')).toEqual(wanted)
  const marks = (await scrubber(window))!.marks
  expect(marks.filter((m) => m.kind === 'chapter').length).toBeGreaterThan(1)
  const columns = marks.map((m) => `${m.kind}:${Math.floor(m.x)}`)
  expect(new Set(columns).size, 'at most one mark per kind per pixel column').toBe(columns.length)

  await setCurrentPage(window, 20)
  await expectPage(window, 20)
  const before = await stableRendered(window, 20)
  const box = (await hoverBar(window)).trackBox
  const y = trackY(box)
  await window.mouse.move(box.x + 1, y)
  await window.mouse.down()
  for (let i = 1; i <= 40; i++) {
    const page = Math.floor((i / 40) * (pages - 1)) + 1
    await window.mouse.move(xOfPage(box, page, pages), y)
    await expect.poll(async () => Math.abs(((await previewPage(window)) ?? -100) - page)).toBeLessThanOrEqual(2)
    expect(await renderedPages(window), `step ${i}: no render`).toEqual(before)
  }
  expect(await currentPage(window)).toBe(20)
  await window.mouse.up()
  await expect.poll(async () => ((await currentPage(window)) ?? 0) > 1300).toBe(true)
})
