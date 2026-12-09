// Helpers for F-014's e2e: the search box's elements, the three search test hooks, and a few
// step/read routines. e2e code has no DOM types: page-side code is a string, or reads through
// globalThis.
//
// The test contract (the builder must give the elements these ids and names):
//   button "Search (Ctrl+F)"              the toolbar button (disabled with no book, aria-pressed while the box is open)
//   [data-testid="search-box"]            the floating box (absent from the page while closed)
//   textbox "Search in book"              its input (maxlength 200)
//   [data-testid="search-count"]          the count "<i> of <n>" ("" or absent with an empty query)
//   [data-testid="search-note"]           the second line: "3 scanned pages weren't searched." (all notes, in one element)
//   button "Previous match (Shift+F3)"    prev / next / close buttons (the accessible name starts with the first words)
//   button "Next match (F3)"
//   button "Close search"
//   "No matches" and the scanned-only sentence are plain text inside the box
//   [data-testid="search-mark"]           one drawn box of a match, with data-page="<n>" and data-current="true|false";
//                                         its `background-color` is the fill (--search-hit / --search-hit-current)
// The hooks (`window.__bookReaderTest`): searchState(), searchMarkBoxes(), pageTextRequests().
import { expect, type Locator, type Page } from '@playwright/test'
import { shownPages } from './book-spread'
import { blur } from './navigation'

export const SEARCH_BUTTON_LABEL = 'Search (Ctrl+F)'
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

export const searchButton = (window: Page): Locator =>
  window.getByRole('button', { name: SEARCH_BUTTON_LABEL, exact: true })
export const searchBox = (window: Page): Locator => window.getByTestId('search-box')
export const searchInput = (window: Page): Locator => window.getByRole('textbox', { name: 'Search in book', exact: true })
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

// ---- driving the box -----------------------------------------------------------------------

/** Ctrl+F; waits until the box is shown with the focus in its input. */
export async function openSearch(window: Page): Promise<void> {
  await window.keyboard.press('Control+f')
  await expect(searchBox(window), 'Ctrl+F opens the search box').toBeVisible()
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
    // F3 works with any focus: take it out of the box.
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
