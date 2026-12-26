// Helpers for F-050's e2e (the Notebook). The UI's test contract (the builder gives the elements these names):
//   rail buttons `Library`, `Notebook`  F-061: they show the shelves and the Notebook (aria-pressed)
//   h1 `Notebook`                       the Notebook's heading; the shelves' is `Library`
//   [data-testid="notebook"]            the Notebook body, only while the Notebook is shown
//   [data-testid="notebook-count"]      the count line (`3 highlights in 2 books`)
//   [data-testid="notebook-group"]      a group header; inside it
//       [data-testid="notebook-group-title"]  the title, [data-testid="notebook-group-count"] `2 highlights`,
//       [data-testid="notebook-badge"]  `Missing` or `Network drive` (absent for 'ok')
//   [data-testid="notebook-row"]        a row; inside it
//       [data-testid="notebook-row-dot"] with data-color="mint", [data-testid="notebook-row-page"],
//       [data-testid="notebook-row-text"], [data-testid="notebook-row-note"] (with an svg icon; absent without a note)
//   [data-testid="notebook-footer"]     one per quiet last line (`1 book's highlights couldn't be read.`)
//   [data-testid="notebook-empty"]      the empty state; [data-testid="notebook-failed"] the failure text with a
//                                       `Try again` button; [data-testid="notebook-shimmer"] one per shimmer group
import { expect, type Locator, type Page } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import type { BookReaderTestHook } from '../../src/shared/e2e'
import { highlightsFilePath, highlightsFolder, sampleHighlight } from './highlights-file'
import { railButton } from './view-menu'

type HookHost = { __bookReaderTest: BookReaderTestHook }

/** The rail's "Library" button. With the shelves already shown and a book open, it goes back to the book. */
export const booksTab = (window: Page): Locator => railButton(window, 'Library')
/** The rail's "Notebook" button. */
export const notebookTab = (window: Page): Locator => railButton(window, 'Notebook')
export const notebookHeading = (window: Page): Locator =>
  window.getByRole('heading', { name: 'Notebook', exact: true, level: 1 })
/** The old two tabs, which must not come back: for a test that says they are absent. */
export const tablist = (window: Page): Locator => window.getByRole('tablist')
export const notebookBody = (window: Page): Locator => window.locator('[data-testid="notebook"]')
export const countLine = (window: Page): Locator => window.locator('[data-testid="notebook-count"]')
export const groups = (window: Page): Locator => window.locator('[data-testid="notebook-group"]')
export const rows = (window: Page): Locator => window.locator('[data-testid="notebook-row"]')
export const footers = (window: Page): Locator => window.locator('[data-testid="notebook-footer"]')
export const emptyState = (window: Page): Locator => window.locator('[data-testid="notebook-empty"]')
export const failedState = (window: Page): Locator => window.locator('[data-testid="notebook-failed"]')
export const shimmers = (window: Page): Locator => window.locator('[data-testid="notebook-shimmer"]')
export const tryAgain = (window: Page): Locator => failedState(window).getByRole('button', { name: 'Try again', exact: true })

export const NOTEBOOK_EMPTY = 'No highlights yet. Highlights and notes from all your books will be listed here.'

export function notebookState(window: Page): Promise<ReturnType<BookReaderTestHook['notebookState']>> {
  return window.evaluate(() => (globalThis as unknown as HookHost).__bookReaderTest.notebookState())
}
export function notebookRows(window: Page): Promise<ReturnType<BookReaderTestHook['notebookRows']>> {
  return window.evaluate(() => (globalThis as unknown as HookHost).__bookReaderTest.notebookRows())
}
export function setNotebookDelay(window: Page, ms: number): Promise<void> {
  return window.evaluate((n) => (globalThis as unknown as HookHost).__bookReaderTest.setNotebookDelay(n), ms)
}
export function failNextNotebookLoad(window: Page, reason?: string): Promise<void> {
  return window.evaluate((r) => (globalThis as unknown as HookHost).__bookReaderTest.failNextNotebookLoad(r), reason)
}

/** Presses the rail's `Notebook` button and waits until the load has ended (status ok). */
export async function showNotebook(window: Page): Promise<void> {
  await notebookTab(window).click()
  await expect.poll(async () => (await notebookState(window)).status, { timeout: 15_000 }).toBe('ok')
}

/** The titles of the group headers in the DOM, in order. */
export function groupTitles(window: Page): Promise<string[]> {
  return window.locator('[data-testid="notebook-group-title"]').allTextContents()
}

/** Group headers and rows in document order: `['notebook-group', 'notebook-row', ...]`. */
export function listShape(window: Page): Promise<string[]> {
  return window
    .locator('[data-testid="notebook-group"], [data-testid="notebook-row"]')
    .evaluateAll((elements) => elements.map((element) => element.getAttribute('data-testid') ?? ''))
}

// ---- saved files written before a launch ------------------------------------------------

/** A text highlight; `at` is the stored `createdAt`. */
export function textHl(
  index: number,
  page: number,
  text: string,
  extra: Record<string, unknown> = {}
): Record<string, unknown> {
  return { ...sampleHighlight(index, page), text, ...extra }
}

export function areaHl(index: number, page: number, extra: Record<string, unknown> = {}): Record<string, unknown> {
  const { id, createdAt } = sampleHighlight(index, page)
  return { id, createdAt, kind: 'area', page, rects: [[10, 20, 110, 220]], ...extra }
}

/** The two items of a cross-page highlight (F-029): page and page + 1, one groupId. */
export function pairHl(
  index: number,
  page: number,
  texts: [string, string],
  extra: Record<string, unknown> = {}
): Record<string, unknown>[] {
  const groupId = `22222222-2222-4222-8222-${index.toString(16).padStart(12, '0')}`
  return [
    textHl(index, page, texts[0], { groupId, rects: [[72, 100, 300, 114]], ...extra }),
    textHl(index + 1, page + 1, texts[1], { groupId, rects: [[72, 700, 300, 714]], ...extra })
  ]
}

/**
 * Writes `highlights\<key>.json` for a path that needs no PDF on disk (`pageCount` is the saved identity's).
 * `raw` writes that text as is. Returns the file's path.
 */
export async function writeSyntheticHighlights(
  userDataDir: string,
  bookPath: string,
  highlights: unknown[],
  options: { pageCount?: number; schemaVersion?: number; raw?: string } = {}
): Promise<string> {
  await mkdir(highlightsFolder(userDataDir), { recursive: true })
  const file = highlightsFilePath(userDataDir, bookPath)
  const text =
    options.raw ??
    JSON.stringify({
      schemaVersion: options.schemaVersion ?? 1,
      book: { path: bookPath, fingerprint: `fp-${bookPath}`, pageCount: options.pageCount ?? 100, fileSize: 1234 },
      highlights
    })
  await writeFile(file, text, 'utf8')
  return file
}

/** `count` text highlights of `chars` characters each, 100 pages, for the many-highlights tests. */
export function manyHighlights(count: number, chars = 200, seed = 0): Record<string, unknown>[] {
  const text = 'word '.repeat(Math.ceil(chars / 5)).slice(0, chars)
  return Array.from({ length: count }, (_, i) => textHl(seed + i + 1, 1 + (i % 100), `${text.slice(0, chars - 8)}${String(i).padStart(8, '0')}`))
}

// ---- scrolling and measuring --------------------------------------------------------------

/**
 * Scrolls the Library's scroll area (the nearest scrollable ancestor of the Notebook body) to `top`
 * (`'end'`: the bottom) and returns the scrollTop reached; -1 when nothing scrolls.
 */
export function scrollNotebook(window: Page, top: number | 'end'): Promise<number> {
  return window.evaluate(`(() => {
    let el = document.querySelector('[data-testid="notebook"]')
    while (el) {
      const style = getComputedStyle(el)
      if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && el.scrollHeight > el.clientHeight) {
        el.scrollTop = ${top === 'end' ? 'el.scrollHeight' : String(top)}
        return el.scrollTop
      }
      el = el.parentElement
    }
    return -1
  })()`) as Promise<number>
}

/** How many group headers and rows are mounted right now. */
export function mountedItems(window: Page): Promise<number> {
  return window.locator('[data-testid="notebook-group"], [data-testid="notebook-row"]').count()
}

/** A box that must exist. */
export async function boxOf(locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox()
  if (box === null) throw new Error('the element has no box (not shown)')
  return box
}

// ---- F-051: the filter box and the rows as buttons ------------------------------------------
//   textbox "Filter highlights and notes"   the filter box (Margin only)
//   button "Clear filter"                   the X in the box, only when it isn't empty
//   button "Clear"                          under the no-match line
//   __bookReaderTest.bookOpenCount()        opens that got past the "already open" check

export const filterBox = (window: Page): Locator =>
  window.getByRole('textbox', { name: 'Filter highlights and notes', exact: true })
export const clearFilterX = (window: Page): Locator => window.getByRole('button', { name: 'Clear filter', exact: true })
export const clearButton = (window: Page): Locator => window.getByRole('button', { name: 'Clear', exact: true })
export const groupCounts = (window: Page): Promise<string[]> =>
  window.locator('[data-testid="notebook-group-count"]').allTextContents()

/** The open count, or null while the app has no such hook. */
export function bookOpenCount(window: Page): Promise<number | null> {
  return window.evaluate(() => {
    const hook = (globalThis as unknown as { __bookReaderTest: { bookOpenCount?: () => number } }).__bookReaderTest
    return typeof hook.bookOpenCount === 'function' ? hook.bookOpenCount() : null
  })
}
