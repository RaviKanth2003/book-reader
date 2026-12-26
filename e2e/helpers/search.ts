// Helpers for F-014's e2e: the search box's elements, the three search test hooks, and a few
// step/read routines. e2e code has no DOM types: page-side code is a string, or reads through
// globalThis.
//
// The test contract (the builder must give the elements these ids and names):
//   button "Search"                       the rail's button (absent with no book, aria-pressed while the panel is open)
//   [data-testid="search-results"]        F-063: the docked Search panel (absent from the page while closed)
//   textbox "Find in this book"           its input (maxlength 200)
//   [data-testid="search-count"]          the count "<i> of <n>" ("" or absent with an empty query)
//   [data-testid="search-note"]           the second line: "3 scanned pages weren't searched." (all notes, in one element)
//   button "Previous match (Shift+F3)"    prev / next / close buttons (the accessible name starts with the first words)
//   button "Next match (F3)"
//   button "Close search"
//   "No matches" and the scanned-only sentence are plain text inside the panel
//   [data-testid="search-mark"]           one drawn box of a match, with data-page="<n>" and data-current="true|false";
//                                         its `background-color` is the fill (--search-hit / --search-hit-current)
// The hooks (`window.__bookReaderTest`): searchState(), searchMarkBoxes(), pageTextRequests().
import { expect, type Locator, type Page } from '@playwright/test'
import { shownPages } from './book-spread'
import { blur } from './navigation'
import { railButton } from './view-menu'

export const SEARCH_BUTTON_LABEL = 'Search'
// F-020 (replaces F-014's "This book has only scanned pages, so it can't be searched yet.")
export const SCANNED_ONLY_OFF_SENTENCE =
  'This book has only scanned pages. Turn on "Read text on scanned pages" in Settings to search it.'
export const SCANNED_ONLY_AUTO_SENTENCE =
  'This book has only scanned pages, and none has been read yet. Search again in a moment.'
export const unreadNote = (n: number): string =>
  n === 1
    ? "1 scanned page hasn't been read yet, so it wasn't searched."
    : `${n} scanned pages haven't been read yet, so they weren't searched.`
export const offNote = (n: number): string =>
  n === 1
    ? "1 scanned page wasn't searched because reading text on scanned pages is off. Turn it on in Settings."
    : `${n} scanned pages weren't searched because reading text on scanned pages is off. Turn it on in Settings.`

export interface SearchStateSnapshot {
  count: number
  /** 1-based, 0 when none. */
  current: number
  running: boolean
  /** unreadSkipped + offSkipped (F-020 splits F-014's count in two). */
  scannedSkipped: number
  unreadSkipped: number
  offSkipped: number
  failedPages: number
  capped: boolean
}
export interface SearchMarkBox {
  page: number
  current: boolean
  x: number
  y: number
  width: number
  height: number
}
type SearchHook = {
  searchState(): SearchStateSnapshot
  searchMarkBoxes(): SearchMarkBox[]
  pageTextRequests(): number
}
type HookHost = { __bookReaderTest: SearchHook }

// ---- elements ------------------------------------------------------------------------------

export const searchButton = (window: Page): Locator => railButton(window, SEARCH_BUTTON_LABEL)
/** The Search panel (F-063): the field, the count, the notes and the results are all in it. */
export const searchBox = (window: Page): Locator => window.getByTestId('search-results')
/** The old floating box over the page, which must not come back: for a test that says it is absent. */
export const floatingBox = (window: Page): Locator => window.getByTestId('search-box')
export const searchInput = (window: Page): Locator => window.getByRole('textbox', { name: 'Find in this book', exact: true })
export const searchCount = (window: Page): Locator => window.getByTestId('search-count')
export const searchNote = (window: Page): Locator => window.getByTestId('search-note')
export const previousButton = (window: Page): Locator => window.getByRole('button', { name: /^Previous match/ })
export const nextButton = (window: Page): Locator => window.getByRole('button', { name: /^Next match/ })
export const closeSearchButton = (window: Page): Locator => window.getByRole('button', { name: 'Close search', exact: true })

/** The text of the count, or '' when there is none. */
export function countText(window: Page): Promise<string> {
  return window.evaluate(
    `(() => { const el = document.querySelector('[data-testid="search-count"]'); return el ? (el.textContent || '').trim() : '' })()`
  ) as Promise<string>
}

// ---- hooks ---------------------------------------------------------------------------------

export function searchState(window: Page): Promise<SearchStateSnapshot> {
  return window.evaluate(() => (globalThis as unknown as HookHost).__bookReaderTest.searchState())
}
export function searchMarkBoxes(window: Page): Promise<SearchMarkBox[]> {
  return window.evaluate(() => (globalThis as unknown as HookHost).__bookReaderTest.searchMarkBoxes())
}
export function pageTextRequests(window: Page): Promise<number> {
  return window.evaluate(() => (globalThis as unknown as HookHost).__bookReaderTest.pageTextRequests())
}

// ---- driving the panel ---------------------------------------------------------------------

/** Ctrl+F; waits until the panel is shown with the focus in its input. */
export async function openSearch(window: Page): Promise<void> {
  await window.keyboard.press('Control+f')
  await expect(searchBox(window), 'Ctrl+F opens search').toBeVisible()
  await expect(searchInput(window)).toBeFocused()
}

/** Replaces the query. */
export async function typeQuery(window: Page, text: string): Promise<void> {
  await searchInput(window).fill(text)
}

/** Waits for the search to finish: past the 300 ms debounce, then not running. */
export async function waitSearchDone(window: Page, timeout = 60_000): Promise<SearchStateSnapshot> {
  await window.waitForTimeout(450)
  await expect.poll(async () => (await searchState(window)).running, { timeout, message: 'the search ends' }).toBe(false)
  return searchState(window)
}

/** The page of the current match's marks, once they are drawn (a poll). */
export async function currentMarkPage(window: Page): Promise<number> {
  let page = 0
  await expect
    .poll(
      async () => {
        const shown = (await shownPages(window)).map((p) => p.page)
        const current = (await searchMarkBoxes(window)).filter((box) => box.current && shown.includes(box.page))
        page = current.length > 0 ? current[0].page : 0
        return page
      },
      { timeout: 15_000, message: 'the current match is marked on the shown spread' }
    )
    .toBeGreaterThan(0)
  return page
}

export type StepMethod = 'enter' | 'f3' | 'button'

/** One step to the next (`dir` 1) or previous (-1) match by key or button. */
export async function stepBy(window: Page, dir: 1 | -1, method: StepMethod): Promise<void> {
  if (method === 'button') {
    await (dir === 1 ? nextButton(window) : previousButton(window)).click()
  } else if (method === 'enter') {
    await searchInput(window).focus()
    await window.keyboard.press(dir === 1 ? 'Enter' : 'Shift+Enter')
  } else {
    // F3 works with any focus: take it out of the field.
    await blur(window)
    await window.keyboard.press(dir === 1 ? 'F3' : 'Shift+F3')
  }
}

/**
 * Steps `times` times (cycling through the methods), after each step waits for the expected
 * 1-based current index of `count` matches and for the current marks; returns the pages visited.
 */
export async function stepAround(
  window: Page,
  dir: 1 | -1,
  times: number,
  count: number,
  from: number
): Promise<number[]> {
  const methods: StepMethod[] = ['enter', 'f3', 'button']
  const pages: number[] = []
  let index = from
  for (let i = 0; i < times; i++) {
    await stepBy(window, dir, methods[i % methods.length])
    index = ((index - 1 + dir + count) % count) + 1
    await expect
      .poll(async () => (await searchState(window)).current, { message: `current match after step ${i + 1}` })
      .toBe(index)
    pages.push(await currentMarkPage(window))
  }
  return pages
}

// ---- F-049: the result list ----------------------------------------------------------------
//
// The panel's test contract (the builder must give the elements these ids and names):
//   [data-testid="search-results"]        the docked panel, with the field above the rows (F-063)
//   heading "Search"                      its title; the count is in [data-testid="search-count"]
//   button "Close search"                 the panel's close button
//   [data-row-index="<i>"]                one mounted row (role listitem, 76 px), holding a button with
//                                         aria-current, the page text, and the snippet (dir="auto", one <mark>)
//   the list's scroll view                the rows' nearest ancestor with overflow-y auto or scroll
// The hook: searchRows() (one entry per match while the panel is open, [] while it is closed).

export interface SearchRow {
  page: number
  pageText: string
  before: string
  match: string
  after: string
  current: boolean
}
export function searchRows(window: Page): Promise<SearchRow[]> {
  return window.evaluate(() =>
    (globalThis as unknown as { __bookReaderTest: { searchRows(): SearchRow[] } }).__bookReaderTest.searchRows()
  )
}

/** The old button that showed and hid the list. The list is always in the panel now: for a test that says it is absent. */
export const listButton = (window: Page): Locator => window.getByRole('button', { name: /^(Show|Hide) results list/ })
export const resultsPanel = searchBox
export const resultsTitle = (window: Page): Locator =>
  resultsPanel(window).getByRole('heading', { name: 'Search', exact: true })
/** The panel has one close button: it closes the field and the list. */
export const closeResultsButton = closeSearchButton
export const mountedRows = (window: Page): Locator => resultsPanel(window).locator('[data-row-index]')
export const resultRow = (window: Page, index: number): Locator =>
  resultsPanel(window).locator(`[data-row-index="${index}"]`)
export const resultButton = (window: Page, index: number): Locator => resultRow(window, index).locator('button')

/** The list is in the Search panel: opens the panel with Ctrl+F when it is closed. */
export async function openResults(window: Page): Promise<void> {
  if ((await resultsPanel(window).count()) === 0) await openSearch(window)
  await expect(resultsPanel(window), 'the panel with the list is open').toBeVisible()
}

const SCROLLER = `(() => {
  let el = document.querySelector('[data-testid="search-results"] [data-row-index]')
  while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) el = el.parentElement
  return el
})()`

/** Scrolls the result list to `top` px (a large number: the end). */
export async function scrollResults(window: Page, top: number): Promise<void> {
  await window.evaluate(`(() => { const el = ${SCROLLER}; el.scrollTop = ${top} })()`)
}

/** Whether row `index` is mounted and wholly inside the list's scroll view. */
export function rowInView(window: Page, index: number): Promise<boolean> {
  return window.evaluate(`(() => {
    const view = ${SCROLLER}
    const row = document.querySelector('[data-testid="search-results"] [data-row-index="${index}"]')
    if (!view || !row) return false
    const v = view.getBoundingClientRect()
    const r = row.getBoundingClientRect()
    return r.top >= v.top - 1 && r.bottom <= v.bottom + 1
  })()`) as Promise<boolean>
}

/** The row index that holds the focus, or null. */
export function focusedRow(window: Page): Promise<number | null> {
  return window.evaluate(`(() => {
    const row = document.activeElement && document.activeElement.closest('[data-testid="search-results"] [data-row-index]')
    return row ? Number(row.getAttribute('data-row-index')) : null
  })()`) as Promise<number | null>
}
