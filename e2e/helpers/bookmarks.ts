// F-039 helpers: the ribbon, the bookmarks panel, the test hooks and the saved `bookmarks` field.
// e2e code has no DOM types: page-side code is a string.
//
// The UI's test contract (the builder must give the elements these names):
//   the ribbon         button "Bookmark this page (B)" / "Remove bookmark (B)" (aria-label and title),
//                      aria-pressed, with an svg icon (filled when on)
//   toolbar            button "Bookmarks (Ctrl+Shift+B)", aria-pressed while the panel is open
//   [data-testid="bookmarks-panel"]        the docked panel (320 px, right edge)
//   heading "Bookmarks (<n>)"              ("Bookmarks" while loading)
//   button "Close bookmarks"
//   [data-testid="bookmarks-row"]          one row, data-page="<pdf page>", holds the two buttons below
//   [data-testid="bookmarks-row-button"]   textContent is exactly the label; aria-current="true" when shown
//   [data-testid="bookmarks-delete"]       the row's "Remove bookmark" button
//   [data-testid="bookmarks-empty"]        AC-3's empty state (sentence + svg icon)
//   [data-testid="bookmarks-shimmer"]      a loading row
//   [data-testid="scrubber-flag"]          one flag of the scrubber (8 x 8 px)
//   __bookReaderTest.getBookmarks() / setBookStateLoadDelay(ms) / bookmarksRows()
import { expect, type Locator, type Page } from '@playwright/test'
import { readBookState } from './book-state'

export const BOOKMARKS_BUTTON_LABEL = 'Bookmarks (Ctrl+Shift+B)'
export const PANEL_SHORTCUT = 'Control+Shift+B'
export const ADD_LABEL = 'Bookmark this page (B)'
export const REMOVE_LABEL = 'Remove bookmark (B)'
export const READ_ONLY_TITLE = 'Saved by a newer version of Book Reader'
export const EMPTY_SENTENCE = "No bookmarks yet. Press B to mark the page you're on."

export const ribbon = (window: Page): Locator =>
  window.getByRole('button', { name: /^(Bookmark this page|Remove bookmark) \(B\)$/ })
export const bookmarksButton = (window: Page): Locator =>
  // The toolbar's button, or the Margin rail's (F-061: its name is plain).
  window.getByRole('button', { name: /^Bookmarks( \(Ctrl\+Shift\+B\))?$/ })
export const bookmarksPanel = (window: Page): Locator => window.getByTestId('bookmarks-panel')
export const panelHeading = (window: Page): Locator =>
  bookmarksPanel(window).getByRole('heading', { name: /^Bookmarks( \(\d+\))?$/ })
export const closeBookmarks = (window: Page): Locator =>
  bookmarksPanel(window).getByRole('button', { name: 'Close bookmarks', exact: true })
export const rowButtons = (window: Page): Locator => window.getByTestId('bookmarks-row-button')
export const rowOf = (window: Page, page: number): Locator =>
  window.locator(`[data-testid="bookmarks-row"][data-page="${page}"]`)
export const deleteOf = (window: Page, page: number): Locator => rowOf(window, page).getByTestId('bookmarks-delete')

export interface BookmarksSnapshot {
  status: 'none' | 'loading' | 'ok'
  readOnly: boolean
  pages: number[]
}

/** `__bookReaderTest.getBookmarks()`, or null while the hook has no such function. */
export function getBookmarks(window: Page): Promise<BookmarksSnapshot | null> {
  return window.evaluate(`(() => {
    const hook = globalThis.__bookReaderTest
    return typeof hook.getBookmarks === 'function' ? hook.getBookmarks() : null
  })()`) as Promise<BookmarksSnapshot | null>
}

export interface BookmarkRow {
  page: number
  label: string
  current: boolean
}

export function bookmarkRows(window: Page): Promise<BookmarkRow[] | null> {
  return window.evaluate(`(() => {
    const hook = globalThis.__bookReaderTest
    return typeof hook.bookmarksRows === 'function' ? hook.bookmarksRows() : null
  })()`) as Promise<BookmarkRow[] | null>
}

/** Delays the NEXT book's bookmarks by `ms`. */
export function setBookStateLoadDelay(window: Page, ms: number): Promise<void> {
  return window.evaluate(`globalThis.__bookReaderTest.setBookStateLoadDelay(${ms})`) as Promise<void>
}

/** Waits until the store is loaded and holds exactly these pages. */
export async function expectPages(window: Page, pages: number[]): Promise<void> {
  await expect
    .poll(() => getBookmarks(window), { timeout: 10_000, message: 'the bookmarks' })
    .toMatchObject({ status: 'ok', pages })
}

/** The pages of the saved file's items, or null while the file or the field is missing. */
export async function savedPages(userDataDir: string, bookPath: string): Promise<unknown[] | null> {
  const items = (await readBookState(userDataDir, bookPath))?.bookmarks
  return Array.isArray(items) ? items.map((item) => (item as { page?: unknown } | null)?.page) : null
}

/** AC-1: the file holds exactly these pages within 1,000 ms. */
export async function expectSavedWithin1s(userDataDir: string, bookPath: string, pages: number[]): Promise<void> {
  await expect
    .poll(() => savedPages(userDataDir, bookPath), { timeout: 1_000, intervals: [20, 50, 100], message: 'saved bookmarks' })
    .toEqual(pages)
}

/** The ribbon's state: pressed, label, title and the look of its icon. */
export async function expectRibbon(window: Page, on: boolean): Promise<void> {
  const label = on ? REMOVE_LABEL : ADD_LABEL
  await expect(ribbon(window)).toHaveCount(1)
  await expect(ribbon(window)).toHaveAttribute('aria-pressed', String(on))
  await expect(ribbon(window)).toHaveAttribute('aria-label', label)
  await expect(ribbon(window)).toHaveAttribute('title', label)
}

/** The icon's colour and whether it is filled. */
export function ribbonIcon(window: Page): Promise<{ color: string; filled: boolean }> {
  return ribbon(window).evaluate((button) => {
    const host = globalThis as unknown as { getComputedStyle(el: unknown): { color: string; fill: string } }
    const svg = (button as unknown as { querySelector(s: string): unknown }).querySelector('svg')
    const style = host.getComputedStyle(svg)
    return { color: style.color, filled: style.fill !== 'none' && style.fill !== 'rgba(0, 0, 0, 0)' }
  })
}

/** The data-page of the row that holds the focus, or null. */
export function focusedRowPage(window: Page): Promise<string | null> {
  return window.evaluate(
    `document.activeElement?.closest('[data-testid="bookmarks-row"]')?.getAttribute('data-page') ?? null`
  ) as Promise<string | null>
}
