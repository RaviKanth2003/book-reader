// F-063: the Margin look's panels on the left and the one Search panel. Fixtures: outline.pdf (8
// pages; labels Cover, i, ii, 1-5; chapters Preface 2-3, Part One 4-7, Part Two 8), highlight-text.pdf,
// rtl.pdf, mixed-scanned.pdf (pages 3, 4, 6 are images), two-pages.pdf. e2e code has no DOM types:
// page-side code is a string.
//
// Test contract (docs/plans/F-063-plan.md section 3; the builder gives the elements these):
//   every panel <aside> has data-dock; testids as before
//   the Search panel: [data-testid="search-results"]#search-box, heading "Search", button
//     "Close search", <label> "Find in this book", search-count, search-note, the two arrow buttons,
//     rows [data-row-index] holding a search-result-button; a row's title is its full page text
//   Highlights and Bookmarks headings: the number in [data-panel-count]
import { expect, test, type Locator, type Page } from '@playwright/test'
import { loadImage, createCanvas } from '@napi-rs/canvas'
import { rm } from 'node:fs/promises'
import { altLeft, expectHistory, jumpHistory } from './helpers/back-after-jump'
import {
  bookmarksPanel,
  closeBookmarks,
  deleteOf as bookmarkDelete,
  rowOf as bookmarkRow
} from './helpers/bookmarks'
import { expectInnerSize, expectShown, setContentSize, shownPages, waitRendered, type Box } from './helpers/book-spread'
import { writeBookState } from './helpers/book-state'
import { closeContents, contentsPanel, outlinePdf, rowButton as contentsRowButton, rowOf as contentsRow } from './helpers/contents-panel'
import { generated } from './helpers/fixtures'
import { enterFullscreen, expectHidden, expectSeen, pointerToMiddle, seen, takesClicks } from './helpers/fullscreen'
import { sampleHighlight, writeHighlightsFile } from './helpers/highlights-file'
import { closeButton as closeHighlights, colourButton, panel as highlightsPanel, rowButtonOf, rowDeleteOf, rowOf as highlightRow } from './helpers/highlights-panel'
import { launchApp, makeUserDataDir, type LaunchedApp } from './helpers/launch'
import { htmlLook } from './helpers/look'
import { blur } from './helpers/navigation'
import { getOpenBook, openPath, setCurrentPage } from './helpers/open-book'
import {
  closeSearchButton,
  countText,
  focusedRow,
  listButton,
  mountedRows,
  nextButton,
  offNote,
  openSearch,
  previousButton,
  resultButton,
  resultRow,
  resultsPanel,
  rowInView,
  floatingBox,
  searchInput,
  searchRows,
  searchState,
  typeQuery,
  waitSearchDone
} from './helpers/search'
import { writeSettingsFile } from './helpers/settings'
import { fixtureHighlight } from './helpers/text-highlighter'

/** Margin Light tokens, as computed styles. */
const INK = 'rgb(20, 23, 26)'
const MUTED = 'rgb(74, 79, 75)'
const PAPER = 'rgb(255, 255, 255)'
const BORDER = 'rgb(185, 188, 182)'
const CONTROL_BORDER = 'rgb(111, 115, 109)'
const MONO = 'Atkinson Hyperlegible Mono Variable'
const CLEAR = 'rgba(0, 0, 0, 0)'
/** F-059's Light mark colours. */
const MARK: Record<string, string> = {
  Sunny: 'rgb(163, 122, 0)',
  Pink: 'rgb(217, 63, 124)',
  Sky: 'rgb(42, 127, 208)',
  Mint: 'rgb(23, 138, 99)',
  Lavender: 'rgb(138, 92, 240)'
}
const PANEL_IDS = ['contents-panel', 'highlights-panel', 'bookmarks-panel', 'search-results'] as const
const AT = '2026-11-20T10:00:00.000Z'

const launches: LaunchedApp[] = []
const folders: string[] = []

test.afterEach(async () => {
  for (const launched of launches.splice(0).reverse()) await launched.close({ keepUserData: true })
  for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true })
})

/** The app in Margin, Light, 1280 x 800. `seed` writes saved files before the launch. */
async function launchMargin(seed?: (userDataDir: string) => Promise<unknown>): Promise<LaunchedApp> {
  const userDataDir = await makeUserDataDir()
  folders.push(userDataDir)
  await writeSettingsFile(userDataDir, { schemaVersion: 1, theme: 'light', look: 'margin', ocr: 'off' })
  await seed?.(userDataDir)
  const launched = await launchApp({ userDataDir })
  launches.push(launched)
  await expect.poll(() => htmlLook(launched.window), { message: 'the saved look is Margin' }).toBe('margin')
  await resize(launched, 1280, 800)
  return launched
}

async function resize({ app, window }: LaunchedApp, width: number, height: number): Promise<void> {
  await setContentSize(app, width, height)
  await expectInnerSize(window, width, height)
}

/** Opens `file` and waits for the spread `pages` drawn. */
async function openOn(window: Page, file: string, pages: number[] = [2, 3]): Promise<void> {
  expect(await openPath(window, file)).toBe('opened')
  await setCurrentPage(window, pages[0]!)
  await expectShown(window, pages)
  await waitRendered(window, pages.length)
}

const rail = (window: Page): Locator => window.locator('nav[aria-label="Tools"]')
const railButton = (window: Page, name: string): Locator => rail(window).locator(`button[aria-label="${name}"]`)
const anyPanel = (window: Page): Locator => window.locator(PANEL_IDS.map((id) => `[data-testid="${id}"]`).join(', '))
const marksOnPages = (window: Page): Locator => window.getByTestId('search-mark')

const css = (locator: Locator, property: string): Promise<string> =>
  locator.evaluate(
    (el, name) =>
      (
        globalThis as unknown as { getComputedStyle(e: unknown): { getPropertyValue(n: string): string } }
      ).getComputedStyle(el).getPropertyValue(name),
    property
  )

async function expectCss(locator: Locator, values: Record<string, string>, what: string): Promise<void> {
  for (const [property, value] of Object.entries(values)) {
    await expect.poll(() => css(locator, property), { message: `${what}: ${property}` }).toBe(value)
  }
}

async function boxOf(target: Locator, what: string): Promise<Box> {
  await expect(target, what).toBeVisible()
  return (await target.boundingBox())!
}

/**
 * Waits for the panel's slide to end. The <aside> stands at x = 56 from the start and only its
 * content slides, so a position inside it read before this is a mid-slide one. Endless animations
 * (loading pulses, spinners) are not waited for.
 */
async function slidIn(panel: Locator): Promise<void> {
  await expect(panel).toBeVisible()
  await expect
    .poll(
      () =>
        panel.evaluate((el) =>
          (el as unknown as { getAnimations(o: { subtree: boolean }): { playState: string; effect: { getTiming(): { iterations?: number } } }[] })
            .getAnimations({ subtree: true })
            .filter((a) => a.effect.getTiming().iterations !== Infinity && a.playState !== 'finished').length
        ),
      { message: 'the slide has ended' }
    )
    .toBe(0)
}

const near = (actual: number, expected: number, what: string, slack = 1): void =>
  expect(Math.abs(actual - expected), `${what}: ${actual} is about ${expected}`).toBeLessThanOrEqual(slack)

/** A 2 px ink frame (border, inset shadow or solid outline). */
async function framed(locator: Locator): Promise<boolean> {
  const [style, width, color, shadow, outlineStyle, outlineWidth, outlineColor] = await Promise.all(
    ['border-top-style', 'border-top-width', 'border-top-color', 'box-shadow', 'outline-style', 'outline-width', 'outline-color'].map(
      (p) => css(locator, p)
    )
  )
  return (
    (style === 'solid' && width === '2px' && color === INK) ||
    shadow!.includes(`${INK} 0px 0px 0px 2px inset`) ||
    (outlineStyle === 'solid' && outlineWidth === '2px' && outlineColor === INK)
  )
}

const pageBoxes = async (window: Page): Promise<Box[]> => (await shownPages(window)).map((p) => p.box)
const roundedBoxes = async (window: Page): Promise<number[][]> =>
  (await pageBoxes(window)).map((b) => [b.x, b.y, b.width, b.height].map(Math.round))

/** The page sizes once two reads 300 ms apart agree (the fit follows the area; nothing signals "done"). */
async function settledSizes(window: Page): Promise<number[][]> {
  let previous = ''
  await expect
    .poll(
      async () => {
        const now = JSON.stringify(await roundedBoxes(window))
        const same = now === previous
        previous = now
        return same
      },
      { intervals: [300] }
    )
    .toBe(true)
  return (JSON.parse(previous) as number[][]).map((b) => [b[2]!, b[3]!])
}

/** The colour of one pixel of an element's picture. */
async function pixel(target: Locator, x: number, y: number): Promise<number[]> {
  const image = await loadImage(await target.screenshot())
  const canvas = createCanvas(image.width, image.height)
  const context = canvas.getContext('2d')
  context.drawImage(image, 0, 0)
  return Array.from(context.getImageData(x, y, 1, 1).data.slice(0, 3))
}

/** The panel's header: the heading's nearest ancestor with a 1 px bottom line. */
const headerOf = (panel: Locator): Promise<{ height: number; line: string } | null> =>
  panel.getByRole('heading').first().evaluate((heading) => {
    interface Node {
      parentElement: Node | null
      getBoundingClientRect(): { height: number }
    }
    const style = (globalThis as unknown as { getComputedStyle(e: unknown): Record<string, string> }).getComputedStyle
    for (let node = (heading as unknown as Node).parentElement; node; node = node.parentElement) {
      const s = style(node)
      if (s['borderBottomWidth'] === '1px') return { height: node.getBoundingClientRect().height, line: s['borderBottomColor']! }
    }
    return null
  })

/** Whether the focus is on the page: not on the rail, a panel or the bar's controls. */
const focusOnPage = (window: Page): Promise<boolean> =>
  window.evaluate(`(() => { const el = document.activeElement
    if (!el || el === document.body) return true
    return !el.closest('nav, aside') && !!el.closest('main') })()`) as Promise<boolean>

/** No element of the list reaches under its scrollbar. */
const overflowing = (panel: Locator): Promise<string[]> =>
  panel.evaluate((el) => {
    interface Node {
      clientWidth: number
      scrollHeight: number
      clientHeight: number
      textContent: string | null
      getBoundingClientRect(): { left: number; right: number; width: number }
      querySelectorAll(s: string): ArrayLike<Node>
    }
    const style = (globalThis as unknown as { getComputedStyle(e: unknown): { overflowY: string } }).getComputedStyle
    const list = Array.from((el as unknown as Node).querySelectorAll('div')).find(
      (d) => /(auto|scroll)/.test(style(d).overflowY) && d.scrollHeight > d.clientHeight
    )
    if (!list) return ['no list that scrolls']
    const limit = list.getBoundingClientRect().left + list.clientWidth
    return Array.from(list.querySelectorAll('button, span, p'))
      .filter((n) => n.getBoundingClientRect().width > 1 && n.getBoundingClientRect().right > limit + 0.5)
      .map((n) => (n.textContent ?? '').slice(0, 40))
  })

/** Whether a 1 px line in the border colour lies between the two heights, inside the panel. */
const hairlineBetween = (panel: Locator, top: number, bottom: number): Promise<boolean> =>
  panel.evaluate(
    (el, { top, bottom, colour }) => {
      interface Node {
        getBoundingClientRect(): { top: number; bottom: number; width: number; height: number }
        querySelectorAll(s: string): ArrayLike<Node>
      }
      const style = (globalThis as unknown as { getComputedStyle(e: unknown): Record<string, string> }).getComputedStyle
      return Array.from((el as unknown as Node).querySelectorAll('*')).some((node) => {
        const s = style(node)
        const r = node.getBoundingClientRect()
        const inside = (y: number): boolean => y >= top - 0.5 && y <= bottom + 0.5
        if (r.width < 200) return false
        return (
          (s['borderBottomWidth'] === '1px' && s['borderBottomColor'] === colour && inside(r.bottom)) ||
          (s['borderTopWidth'] === '1px' && s['borderTopColor'] === colour && inside(r.top)) ||
          (r.height === 1 && s['backgroundColor'] === colour && inside(r.top))
        )
      })
    },
    { top, bottom, colour: BORDER }
  )

const bookmarkSeed = (file: string, ...pages: number[]) => (userDataDir: string): Promise<string> =>
  writeBookState(userDataDir, file, 2, { bookmarks: pages.map((page) => ({ page, createdAt: AT })) })

const searchFor = async (window: Page, query: string): Promise<void> => {
  await openSearch(window)
  await typeQuery(window, query)
  await waitSearchDone(window)
}

// Catches: a panel left on the right or under the rail, another width, a shadow or a left border,
// a header at the old height or size, pages sized as if the panel were not there, the page lost,
// two panels at once, and an rtl book moving the panel to the right.
test('F063_AC1_panelOnLeft', async () => {
  test.setTimeout(180_000)
  const launched = await launchMargin(async (dir) => {
    await bookmarkSeed(outlinePdf(), 2)(dir)
    await writeHighlightsFile(dir, outlinePdf(), [sampleHighlight(1, 2)])
  })
  const { window } = launched
  await openOn(window, outlinePdf())

  // The fit size an area 904 px wide gives, with no panel.
  await resize(launched, 960, 800)
  const fitted = await settledSizes(window)
  await resize(launched, 1280, 800)

  const cases = [
    { id: 'contents-panel', rail: 'Contents', key: null, title: 'Contents', count: null, close: 'Close contents' },
    { id: 'highlights-panel', rail: 'Highlights', key: 'Control+Shift+H', title: 'Highlights (1)', count: '1', close: 'Close highlights' },
    { id: 'bookmarks-panel', rail: 'Bookmarks', key: 'Control+Shift+B', title: 'Bookmarks (1)', count: '1', close: 'Close bookmarks' },
    { id: 'search-results', rail: 'Search', key: 'Control+f', title: 'Search', count: null, close: 'Close search' }
  ]
  for (const item of cases) {
    if (item.key === null) await railButton(window, item.rail).click()
    else {
      await blur(window)
      await window.keyboard.press(item.key)
    }
    const panel = window.getByTestId(item.id)
    await expect(panel, `${item.rail} opens`).toBeVisible()
    await expect(anyPanel(window), 'one panel at a time').toHaveCount(1)
    await slidIn(panel)
    await expect.poll(async () => (await panel.boundingBox())?.x, { message: `${item.rail}: beside the rail` }).toBe(56)
    const box = await boxOf(panel, item.rail)
    expect([box.x, box.y, box.width, box.height], `${item.rail}: x, y, width, height`).toEqual([56, 0, 320, 800])
    await expectCss(panel, { 'background-color': PAPER, 'box-shadow': 'none', 'border-right-width': '1px', 'border-right-color': BORDER, 'border-left-width': '0px' }, item.rail)

    const heading = panel.getByRole('heading', { name: item.title, exact: true })
    await expect(heading).toHaveCount(1)
    await expectCss(heading, { 'font-size': '15px', 'font-weight': '600' }, `${item.rail} title`)
    near((await boxOf(heading, 'the title')).x, 72, `${item.rail}: title 16 px from the left`)
    await expect.poll(() => headerOf(panel), { message: `${item.rail}: 56 px header with a hairline` }).toEqual({ height: 56, line: BORDER })
    if (item.count !== null) {
      const count = panel.locator('[data-panel-count]')
      await expect(count).toContainText(item.count)
      await expectCss(count, { color: MUTED }, `${item.rail} count`)
      expect(await css(count, 'font-family')).toContain(MONO)
    }
    const close = await boxOf(panel.getByRole('button', { name: item.close, exact: true }), 'Close')
    expect([close.width, close.height], `${item.rail}: Close`).toEqual([36, 36])
    near(box.x + box.width - (close.x + close.width), 6, `${item.rail}: Close from the right`)

    await expect.poll(async () => (await window.getByRole('main', { name: 'Reading area' }).boundingBox())?.x).toBe(376)
    await expect.poll(() => settledSizes(window), { message: `${item.rail}: fit size` }).toEqual(fitted)
    await expectShown(window, [2, 3])
    expect((await getOpenBook(window))?.currentPage).toBe(2)
    expect(await framed(railButton(window, item.rail)), `${item.rail}: the rail button is framed`).toBe(true)
  }

  expect(await openPath(window, generated('rtl.pdf'))).toBe('opened')
  await blur(window)
  await window.keyboard.press('Control+Shift+C')
  await expect.poll(async () => (await contentsPanel(window).boundingBox())?.x, { message: 'rtl: still left' }).toBe(56)
})

// Catches: Contents rows left at the old sizes, a filled current row, round 20 px colour swatches in
// the page tints, the old key line, rows with the page on top, no ring on the selected row, delete or
// remove always shown or never, and a scrollbar lying over the rows' text.
test('F063_AC2_rowStyles', async () => {
  test.setTimeout(240_000)
  const file = generated('highlight-text.pdf')
  const s1 = { ...(await fixtureHighlight(1, 'S1')), color: 'pink' as const }
  const s2 = { ...(await fixtureHighlight(2, 'S2')), color: 'sky' as const, note: 'A note on two lines of text' }
  const many = Array.from({ length: 12 }, (_, i) => sampleHighlight(i + 1, 1 + (i % 8)))
  const launched = await launchMargin(async (dir) => {
    await writeHighlightsFile(dir, file, [s1, s2])
    await writeHighlightsFile(dir, outlinePdf(), many)
    await bookmarkSeed(outlinePdf(), 2, 4, 8)(dir)
    // 12 rows: more than a 480 px window holds.
    await bookmarkSeed(generated('rtl.pdf'), 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12)(dir)
  })
  const { window } = launched

  // Contents.
  await openOn(window, outlinePdf())
  await railButton(window, 'Contents').click()
  await slidIn(contentsPanel(window))
  const current = contentsRow(window, 'Preface')
  const plain = contentsRow(window, 'Part Two')
  near((await boxOf(plain, 'a row')).height, 36, 'Contents row')
  const title = plain.getByTestId('contents-row-title')
  await expectCss(title, { 'font-size': '15px' }, 'Contents title')
  const pageLabel = plain.getByTestId('contents-row-label')
  await expectCss(pageLabel, { 'font-size': '13px', color: MUTED }, 'Contents page')
  expect(await css(pageLabel, 'font-family')).toContain(MONO)
  const level0 = await boxOf(contentsRow(window, 'Part One').getByTestId('contents-row-title'), 'level 0')
  const level1 = await boxOf(contentsRow(window, 'Chapter 2 Orchid').getByTestId('contents-row-title'), 'level 1')
  const level2 = await boxOf(contentsRow(window, 'Section 2.1').getByTestId('contents-row-title'), 'level 2')
  expect([level1.x - level0.x, level2.x - level1.x], '16 px per level').toEqual([16, 16])
  await blur(window)
  await pointerToMiddle(window)
  await expectCss(current.getByTestId('contents-row-title'), { 'font-weight': '600' }, 'the current row')
  await expectCss(current, { 'background-color': CLEAR }, 'the current row has no fill')
  await expect.poll(() => pixel(current, 0, 18), { message: 'the ink bar, pixel 1' }).toEqual([20, 23, 26])
  expect(await pixel(current, 1, 18), 'the ink bar, pixel 2').toEqual([20, 23, 26])
  expect(await pixel(current, 3, 18), 'and no wider').toEqual([255, 255, 255])
  expect(await pixel(plain, 0, 18), 'no bar on another row').toEqual([255, 255, 255])

  // Highlights: the colour line, the rows, the ring and delete.
  await closeContents(window).click()
  await openOn(window, file)
  await railButton(window, 'Highlights').click()
  const panel = highlightsPanel(window)
  await slidIn(panel)
  let previous: Box | null = null
  for (const [name, colour] of Object.entries(MARK)) {
    const button = colourButton(window, name)
    const box = await boxOf(button, name)
    expect([box.width, box.height], `${name} button`).toEqual([36, 36])
    const square = button.locator('span').first()
    const inner = await boxOf(square, `${name} square`)
    expect([inner.width, inner.height], `${name} square`).toEqual([16, 16])
    await expectCss(square, { 'background-color': colour }, `${name} square`)
    if (previous) {
      // The order of the five is F-048's; only the gap is new.
      if (box.x > previous.x) expect(box.x - (previous.x + previous.width), `4 px before ${name}`).toBeGreaterThanOrEqual(3.5)
    }
    previous = box
  }
  const boxes = await Promise.all(Object.keys(MARK).map((name) => boxOf(colourButton(window, name), name)))
  boxes.sort((a, b) => a.x - b.x)
  expect(boxes.slice(1).map((b, i) => b.x - (boxes[i]!.x + boxes[i]!.width)), '4 px apart').toEqual([4, 4, 4, 4])
  const hint = panel.getByText('J / K to move', { exact: true })
  const hintBox = await boxOf(hint, 'the hint')
  expect(hintBox.x, 'right of the buttons').toBeGreaterThanOrEqual(boxes[4]!.x + boxes[4]!.width)
  near(hintBox.y + hintBox.height / 2, boxes[0]!.y + 18, 'on the buttons line', 6)
  await expect(panel.getByText('J / K: next / previous highlight')).toHaveCount(0)
  await colourButton(window, 'Pink').click()
  await pointerToMiddle(window)
  await expect.poll(() => framed(colourButton(window, 'Pink')), { message: 'the chosen colour is framed' }).toBe(true)
  expect(await framed(colourButton(window, 'Sky')), 'only the chosen one').toBe(false)
  await colourButton(window, 'Pink').click()

  const dot = highlightRow(window, s1.id).getByTestId('panel-row-dot')
  const dotBox = await boxOf(dot, 'the square')
  expect([dotBox.width, dotBox.height]).toEqual([12, 12])
  await expectCss(dot, { 'background-color': MARK['Pink']! }, 'the row square')
  const noted = highlightRow(window, s2.id)
  await expect(noted.getByTestId('panel-row-note')).toContainText('A note on two lines of text')
  const text = await boxOf(noted.getByTestId('panel-row-text'), 'the text')
  const where = noted.getByTestId('panel-row-label')
  const whereBox = await boxOf(where, 'the page')
  expect(whereBox.x, 'the page is right of the text').toBeGreaterThanOrEqual(text.x + text.width - 0.5)
  await expectCss(where, { color: MUTED }, 'the page')
  expect(await css(where, 'font-family')).toContain(MONO)

  await blur(window)
  await pointerToMiddle(window)
  await expectCss(rowDeleteOf(window, s2.id), { opacity: '0' }, 'delete at rest')
  await highlightRow(window, s2.id).hover()
  await expectCss(rowDeleteOf(window, s2.id), { opacity: '1' }, 'delete on hover')
  await pointerToMiddle(window)
  await rowButtonOf(window, s2.id).focus()
  await expectCss(rowDeleteOf(window, s2.id), { opacity: '1' }, 'delete on focus')
  await rowButtonOf(window, s1.id).click()
  await pointerToMiddle(window)
  await expect.poll(() => framed(highlightRow(window, s1.id)), { message: 'the selected row is ringed' }).toBe(true)
  await expectCss(highlightRow(window, s1.id), { 'border-top-left-radius': '4px' }, 'the ring')
  expect(await framed(highlightRow(window, s2.id)), 'only the selected one').toBe(false)

  // Chapter headers, the scrollbar (a short window), Highlights then Bookmarks.
  await closeHighlights(window).click()
  await resize(launched, 1280, 480)
  await openOn(window, outlinePdf())
  await railButton(window, 'Highlights').click()
  await slidIn(panel)
  await expectCss(panel.getByTestId('panel-header').first(), { 'font-size': '13px', 'font-weight': '600' }, 'a chapter header')
  await expect.poll(() => overflowing(panel), { message: 'nothing under the scrollbar' }).toEqual([])
  expect((await boxOf(panel, 'Highlights')).width).toBe(320)

  await closeHighlights(window).click()
  await railButton(window, 'Bookmarks').click()
  const marked = bookmarkRow(window, 2)
  await expect(marked).toBeVisible()
  await slidIn(bookmarksPanel(window))
  expect((await boxOf(bookmarkRow(window, 4), 'a row')).height).toBeGreaterThanOrEqual(44)
  const labelled = bookmarkRow(window, 4).getByTestId('bookmarks-row-button')
  await expect(labelled).toHaveText('1 · page 4')
  await expectCss(labelled, { 'font-size': '15px' }, 'the bookmark label')
  await expect(bookmarkRow(window, 4).locator('svg'), 'the ribbon icon and the remove icon').toHaveCount(2)
  await blur(window)
  await pointerToMiddle(window)
  await expect.poll(() => framed(marked), { message: 'the current bookmark is ringed' }).toBe(true)
  await expectCss(bookmarkDelete(window, 4), { opacity: '0' }, 'remove at rest')
  await bookmarkRow(window, 4).hover()
  await expectCss(bookmarkDelete(window, 4), { opacity: '1' }, 'remove on hover')

  await closeBookmarks(window).click()
  await openOn(window, generated('rtl.pdf'))
  await railButton(window, 'Bookmarks').click()
  await expect.poll(() => overflowing(bookmarksPanel(window)), { message: 'nothing under the scrollbar' }).toEqual([])
  expect((await boxOf(bookmarksPanel(window), 'Bookmarks')).width).toBe(320)
})

// Catches: the floating box or the list button left over, a second field, no visible label, a count
// or note said twice, no arrows, rows with the page on top, a tinted match in the list.
test('F063_AC3_oneSearchPanel', async () => {
  test.setTimeout(180_000)
  const { window } = await launchMargin()
  await openOn(window, outlinePdf())
  const panel = resultsPanel(window)

  for (const open of ['key', 'rail'] as const) {
    if (open === 'key') {
      await blur(window)
      await window.keyboard.press('Control+f')
    } else {
      await railButton(window, 'Search').click()
    }
    await expect(panel, `${open} opens the panel`).toBeVisible()
    await expect(window.getByRole('textbox', { name: 'Find in this book', exact: true })).toBeFocused()
    await expect(floatingBox(window), 'no floating box').toHaveCount(0)
    await expect(listButton(window), 'no list button').toHaveCount(0)
    if (open === 'key') {
      await closeSearchButton(window).click()
      await expect(panel).toHaveCount(0)
    }
  }

  await slidIn(panel)
  const label = panel.getByText('Find in this book', { exact: true })
  await expectCss(label, { 'font-size': '13px', color: MUTED }, 'the label')
  const field = await boxOf(searchInput(window), 'the field')
  near(field.height, 36, 'field height')
  near(field.x, 72, 'field 16 px from the left')
  near(field.width, 287.5, 'field width', 1.5)
  await expectCss(searchInput(window), { 'border-top-width': '1px', 'border-top-color': CONTROL_BORDER, 'border-top-left-radius': '4px' }, 'the field')
  await expect(panel.getByText('Type in the search box to see results here.')).toBeVisible()

  await typeQuery(window, 'Page')
  await waitSearchDone(window)
  await expect.poll(() => countText(window)).toBe('2 of 8')
  const count = await boxOf(window.getByTestId('search-count'), 'the count')
  for (const button of [previousButton(window), nextButton(window)]) {
    const box = await boxOf(button, 'an arrow')
    expect([box.width, box.height]).toEqual([36, 36])
    expect(box.x, 'right of the count').toBeGreaterThanOrEqual(count.x + count.width - 0.5)
    near(box.y + box.height / 2, count.y + count.height / 2, 'on the count line', 6)
    expect(box.y, 'under the field').toBeGreaterThanOrEqual(field.y + field.height)
  }

  await expect(mountedRows(window).first()).toBeVisible()
  const rows = await searchRows(window)
  expect(rows).toHaveLength(8)
  const row = resultRow(window, 3) // page 4: label "1"
  expect((await boxOf(row, 'a row')).height).toBeGreaterThanOrEqual(44)
  await expect(row.locator('xpath=descendant-or-self::*[@title]').first()).toHaveAttribute('title', rows[3]!.pageText)
  const short = row.locator('[aria-hidden="true"]').filter({ hasText: /^1$/ })
  const shortBox = await boxOf(short, 'the short label')
  expect(shortBox.width).toBeGreaterThanOrEqual(24)
  expect(await css(short, 'font-family')).toContain(MONO)
  const mark = row.locator('mark')
  await expectCss(mark, { 'background-color': CLEAR, color: INK, 'text-decoration-line': 'underline' }, 'the match')
  const snippet = mark.locator('xpath=..')
  await expectCss(snippet, { color: MUTED, '-webkit-line-clamp': '2' }, 'the snippet')
  expect((await boxOf(snippet, 'the snippet')).x, 'right of the label').toBeGreaterThanOrEqual(shortBox.x + shortBox.width - 0.5)

  await typeQuery(window, 'zzzqqq')
  await waitSearchDone(window)
  await expect(panel.getByText('No matches', { exact: true })).toHaveCount(1)

  expect(await openPath(window, generated('mixed-scanned.pdf'))).toBe('opened')
  await expect(panel).toHaveCount(0)
  await searchFor(window, 'Page')
  const note = panel.getByText(offNote(3))
  await expect(note, 'the note, once').toHaveCount(1)
  await expect(window.getByTestId('search-note')).toContainText(offNote(3))
  const noteBox = await boxOf(window.getByTestId('search-note'), 'the note')
  const first = await boxOf(resultRow(window, 0), 'the first row')
  expect(noteBox.y + noteBox.height, 'the note is above the results').toBeLessThanOrEqual(first.y + 0.5)
  expect(await hairlineBetween(panel, noteBox.y + noteBox.height, first.y), 'a hairline below the note').toBe(true)
})

// Catches: Enter dead on the page, a step the wrong way, a current row not ringed or left out of
// view, a row click that adds two jumps, Ctrl+F not selecting, arrows turning pages from the list,
// Escape in the list closing the panel, a close that leaves marks or loses the focus, page keys
// dead beside the panel, and a panel or marks surviving another book.
test('F063_AC4_keysFocusClose', async () => {
  test.setTimeout(240_000)
  const launched = await launchMargin()
  const { window } = launched
  await openOn(window, outlinePdf())
  await searchFor(window, 'Page')
  const panel = resultsPanel(window)
  const current = async (): Promise<number> => (await searchState(window)).current
  await expect.poll(current).toBe(2)

  async function step(key: string, from: 'field' | 'page', expected: number): Promise<void> {
    if (from === 'field') await searchInput(window).focus()
    else await blur(window)
    await window.keyboard.press(key)
    await expect.poll(current, { message: `${key} from the ${from}` }).toBe(expected)
    await expect
      .poll(async () => (await framed(resultRow(window, expected - 1))) || framed(resultButton(window, expected - 1)), {
        message: 'the current row is ringed'
      })
      .toBe(true)
  }
  for (const from of ['field', 'page'] as const) {
    await step('Enter', from, 3)
    await step('Shift+Enter', from, 2)
    await step('F3', from, 3)
    await step('Shift+F3', from, 2)
  }

  // The two arrow buttons step too.
  await nextButton(window).click()
  await expect.poll(current, { message: 'the Next match button' }).toBe(3)
  await previousButton(window).click()
  await expect.poll(current, { message: 'the Previous match button' }).toBe(2)

  // A short list: the current row is kept in view.
  await resize(launched, 1280, 480)
  await step('Shift+F3', 'page', 1)
  await step('Shift+F3', 'page', 8)
  await expect.poll(() => rowInView(window, 7), { message: 'the current row is in view' }).toBe(true)
  await step('F3', 'page', 1)
  await expect.poll(() => rowInView(window, 0)).toBe(true)
  await resize(launched, 1280, 800)

  // A row click is one jump.
  await step('F3', 'page', 2)
  await expectShown(window, [2, 3])
  const before = (await jumpHistory(window))!
  await resultButton(window, 5).click()
  await expectShown(window, [6, 7])
  await expect.poll(current).toBe(6)
  await expectHistory(window, [...before, 2])
  await altLeft(window)
  await expectShown(window, [2, 3])
  await expectHistory(window, before)
  await resultButton(window, 3).focus()
  await window.keyboard.press('Enter')
  await expectShown(window, [4, 5])
  await expect.poll(current).toBe(4)

  // Ctrl+F again selects the text; the list's keys; Escape goes back to the field.
  await blur(window)
  await window.keyboard.press('Control+f')
  await expect(searchInput(window)).toBeFocused()
  expect(await window.evaluate('[document.activeElement.selectionStart, document.activeElement.selectionEnd]')).toEqual([0, 4])
  await resultButton(window, 3).focus()
  for (const [key, row] of [['ArrowDown', 4], ['ArrowUp', 3], ['End', 7], ['Home', 0]] as const) {
    await window.keyboard.press(key)
    await expect.poll(() => focusedRow(window), { message: key }).toBe(row)
  }
  await window.keyboard.press('Escape')
  await expect(searchInput(window), 'Escape in the list goes to the field').toBeFocused()
  await expect(panel).toBeVisible()

  // Page keys and Ctrl+G beside the panel.
  await blur(window)
  const page = (await getOpenBook(window))!.currentPage
  await window.keyboard.press('PageDown')
  await expect.poll(async () => (await getOpenBook(window))?.currentPage).toBeGreaterThan(page)
  await window.keyboard.press('Control+g')
  await expect(window.getByRole('textbox', { name: 'Go to page' })).toBeFocused()
  await window.keyboard.press('Escape')
  await expect(panel).toBeVisible()

  // The four ways to close.
  const closers: Array<[string, () => Promise<void>, 'page' | 'rail' | 'other']> = [
    ['Escape in the field', async () => { await searchInput(window).focus(); await window.keyboard.press('Escape') }, 'page'],
    ['Close', () => closeSearchButton(window).click(), 'page'],
    ['the rail', () => railButton(window, 'Search').click(), 'rail'],
    ['another panel', () => railButton(window, 'Contents').click(), 'other']
  ]
  for (const [how, close, focus] of closers) {
    if ((await panel.count()) === 0) await searchFor(window, 'Page')
    await expect(marksOnPages(window).first(), 'matches are marked').toBeVisible()
    await close()
    await expect(panel, how).toHaveCount(0)
    await expect(marksOnPages(window), `${how}: no mark left`).toHaveCount(0)
    await expect(floatingBox(window), `${how}: no box`).toHaveCount(0)
    if (focus === 'page') await expect.poll(() => focusOnPage(window), { message: `${how}: focus on the page` }).toBe(true)
    if (focus === 'rail') await expect(railButton(window, 'Search')).toBeFocused()
  }
  await expect(contentsRowButton(window, 'Preface')).toBeVisible()

  await searchFor(window, 'Page')
  await expect(marksOnPages(window).first()).toBeVisible()
  expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
  await expect(anyPanel(window), 'no panel over the new book').toHaveCount(0)
  await expect(marksOnPages(window)).toHaveCount(0)
  await blur(window)
  await window.keyboard.press('Control+f')
  await expect(searchInput(window), 'search opens again').toBeFocused()
})

// Catches: the tint left on the page, the coral outline, and a current match no thicker.
test('F063_AC5_outlineMarks', async () => {
  test.setTimeout(120_000)
  const { window } = await launchMargin()
  await openOn(window, outlinePdf())
  await searchFor(window, 'Page')
  const current = window.locator('[data-testid="search-mark"][data-current="true"]').first()
  const other = window.locator('[data-testid="search-mark"][data-current="false"]').first()
  for (const [mark, width] of [[other, '1px'], [current, '2px']] as const) {
    await expect(mark).toBeVisible()
    await expectCss(mark, { 'background-color': CLEAR, 'outline-style': 'solid', 'outline-width': width, 'outline-color': INK }, width)
  }
})

// Catches: a narrow window pushing the page aside, the panel covering the rail or left on the right,
// and in fullscreen a panel under the rail, or a rail or bar that hide beside it or never step back.
test('F063_AC6_narrowAndFullscreen', async () => {
  test.setTimeout(180_000)
  const launched = await launchMargin()
  const { window } = launched
  await openOn(window, outlinePdf())
  const panel = contentsPanel(window)

  await resize(launched, 860, 800)
  await settledSizes(window)
  const pages = await roundedBoxes(window)
  await railButton(window, 'Contents').click()
  await expect.poll(async () => (await panel.boundingBox())?.x, { message: 'right of the rail' }).toBe(56)
  expect((await boxOf(panel, 'Contents')).width).toBe(320)
  await settledSizes(window)
  expect(await roundedBoxes(window), 'the page does not change').toEqual(pages)
  expect(await takesClicks(railButton(window, 'Library')), 'the rail is not covered').toBe(true)
  expect(await takesClicks(railButton(window, 'Contents'))).toBe(true)
  await closeContents(window).click()
  await expect(panel).toHaveCount(0)
  expect(await roundedBoxes(window)).toEqual(pages)

  // F-067, for F013_AC1, F010_AC1 and F014_AC3 at 640 x 480.
  await resize(launched, 640, 480)
  await settledSizes(window)
  const small = await roundedBoxes(window)
  const area = await boxOf(window.getByTestId('book-view'), 'the reading area')
  for (const [name, side] of [
    ['Contents', contentsPanel(window)],
    ['Highlights', window.getByTestId('highlights-panel')],
    ['Search', resultsPanel(window)]
  ] as const) {
    await railButton(window, name).click()
    await slidIn(side)
    const box = await boxOf(side, name)
    near(box.x, 56, `${name}: beside the rail`)
    near(box.width, 320, `${name}: width`)
    await settledSizes(window)
    near((await boxOf(window.getByTestId('book-view'), 'the reading area')).width, area.width, `${name}: the reading area keeps its width`)
    expect(await roundedBoxes(window), `${name} lies over the page`).toEqual(small)
    if (name === 'Search') {
      await typeQuery(window, 'Page')
      await waitSearchDone(window)
      for (const [what, control] of [
        ['the field', searchInput(window)],
        ['Previous match', previousButton(window)],
        ['Next match', nextButton(window)],
        ['Close', closeSearchButton(window)]
      ] as const) {
        const inside = await boxOf(control, what)
        expect(inside.x, `${what}: left`).toBeGreaterThanOrEqual(56 - 1)
        expect(inside.y, `${what}: top`).toBeGreaterThanOrEqual(-1)
        expect(inside.x + inside.width, `${what}: right`).toBeLessThanOrEqual(640 + 1)
        expect(inside.y + inside.height, `${what}: bottom`).toBeLessThanOrEqual(480 + 1)
        expect(await takesClicks(control), `${what} takes clicks`).toBe(true)
      }
    }
    await railButton(window, name).click()
    await expect(side).toHaveCount(0)
  }

  await resize(launched, 1280, 800)
  await enterFullscreen(window)
  await expectHidden(rail(window), 'the rail')
  await blur(window)
  await window.keyboard.press('Control+Shift+C')
  await expect.poll(async () => (await panel.boundingBox())?.x, { message: 'beside the rail, not under it' }).toBe(56)
  await pointerToMiddle(window)
  // A fixed wait: "it stays" has no state to wait for (the hide delay is under 2 s).
  await window.waitForTimeout(2_000)
  expect((await seen(rail(window))).opacity, 'the rail stays').toBe(1)
  await expectSeen(window.getByTestId('margin-bar'), 'the bar')
  await closeContents(window).click()
  await pointerToMiddle(window)
  await blur(window)
  await expectHidden(rail(window), 'the rail')
  await expectHidden(window.getByTestId('margin-bar'), 'the bar')
  await window.keyboard.press('F11')
})

// Catches: a panel that is not on the left, and saves the pictures for the ui-designer.
test('F063_AC7_classicBackAndPictures', async () => {
  test.setTimeout(180_000)
  const file = generated('highlight-text.pdf')
  const s1 = { ...(await fixtureHighlight(1, 'S1')), color: 'pink' as const }
  const s2 = { ...(await fixtureHighlight(2, 'S2')), color: 'sky' as const, note: 'A note' }
  const { window } = await launchMargin(async (dir) => {
    await writeHighlightsFile(dir, file, [s1, s2])
    await writeBookState(dir, outlinePdf(), 2, { bookmarks: [2, 6].map((page) => ({ page, createdAt: AT })) })
  })

  async function picture(name: string, id: string): Promise<void> {
    await expect.poll(async () => (await window.getByTestId(id).boundingBox())?.x, { message: `${name}: on the left` }).toBe(56)
    await settledSizes(window)
    await window.screenshot({ path: `test-results/margin-panel-${name}.png` })
  }
  await openOn(window, file)
  await railButton(window, 'Highlights').click()
  await picture('highlights', 'highlights-panel')
  await openOn(window, outlinePdf())
  await blur(window)
  await window.keyboard.press('Control+Shift+C')
  await picture('contents', 'contents-panel')
  await railButton(window, 'Bookmarks').click()
  await picture('bookmarks', 'bookmarks-panel')
  await searchFor(window, 'Page')
  await picture('search', 'search-results')
})
