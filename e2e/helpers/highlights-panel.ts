// Helpers for F-010's e2e: the panel's elements, the panelRows() test hook, and the highlights
// written before launch. e2e code has no DOM types: page-side code is a string, or reads through
// globalThis.
//
// The panel's test contract (the builder must give the elements these ids and names):
//   [data-testid="highlights-panel"]   the docked panel (320 px wide, beside the rail)
//   heading "Highlights (<n>)"         its title; "Highlights" while loading; F-048 "(<m> of <n>)" filtered
//   [data-testid="panel-colours"]      F-048: the five "Show only <Colour> highlights" toggle buttons
//   [data-testid="panel-keys"]         F-048: the J / K line
//   [data-testid="panel-header"]       F-048: a chapter header (heading level 3) in the list
//   [data-testid="panel-no-match"]     F-048: the sentence and the "Show all" button
//   button "Close highlights"          the close button
//   [data-testid="panel-list"]         the scrolling list of rows
//   [data-testid="panel-row"]          one row (data-highlight-id), holds the two buttons below
//   [data-testid="panel-row-button"]   the row's button: [panel-row-label] over [panel-row-text]
//   [data-testid="panel-delete"]       the row's "Delete highlight" button (aria-label too)
//   [data-testid="panel-empty"]        AC-4's empty state (sentence + Highlighter icon)
//   [data-testid="panel-changed"]      AC-4's "changed file" state (message + an svg icon)
//   [data-testid="panel-shimmer"]      one of the 3 loading rows
import { expect, type Locator, type Page } from '@playwright/test'
import type { BookReaderTestHook } from '../../src/shared/e2e'
import type { Box } from './book-spread'
import { sampleHighlight } from './highlights-file'
import { railButton } from './view-menu'

type HookHost = { __bookReaderTest: BookReaderTestHook }

export const HIGHLIGHTS_BUTTON_LABEL = 'Highlights'
export const SHORTCUT = 'Control+Shift+H'
export const EMPTY_SENTENCE = 'No highlights yet. Select text or drag a box on a page, then press Highlight.'
export const READ_ONLY_TOOLTIP = "Highlights for this book can't be changed"

export const EFFECTIVE_JAVA = 'Effective Java (2017, Addison-Wesley).pdf'
export const DEEP_WORK = 'DeepWork.pdf'
export const JAVA_PRECISELY = 'java precisely.pdf'

// ---- elements ------------------------------------------------------------------------------

/** The rail's button. */
export const highlightsButton = (window: Page): Locator => railButton(window, HIGHLIGHTS_BUTTON_LABEL)
export const panel = (window: Page): Locator => window.getByTestId('highlights-panel')
export const panelTitle = (window: Page): Locator =>
  panel(window).getByRole('heading', { name: /^Highlights( \(\d+( of \d+)?\))?$/ })
export const closeButton = (window: Page): Locator =>
  panel(window).getByRole('button', { name: 'Close highlights', exact: true })
export const panelList = (window: Page): Locator => window.getByTestId('panel-list')
export const rowElements = (window: Page): Locator => window.getByTestId('panel-row')
/** The row (wrapper) of one highlight, mounted or not. */
export const rowOf = (window: Page, id: string): Locator => window.locator(`[data-testid="panel-row"][data-highlight-id="${id}"]`)
export const rowButtonOf = (window: Page, id: string): Locator => rowOf(window, id).getByTestId('panel-row-button')
export const rowDeleteOf = (window: Page, id: string): Locator => rowOf(window, id).getByTestId('panel-delete')

/** The floating "Delete highlight" pill on the page (not a row's Trash button). */
export const pagePill = (window: Page): Locator =>
  window
    .getByRole('button', { name: 'Delete highlight', exact: true })
    .and(window.locator('button:not([data-testid="panel-delete"])'))

// ---- hook and DOM --------------------------------------------------------------------------

export interface HookRow {
  id: string
  /** F-029: the ids of the row's items (one, or the two parts of a cross-page highlight), page order. */
  ids: string[]
  label: string
  text: string
  color: string
  note: string | null
}

export function hookRows(window: Page): Promise<HookRow[]> {
  return window.evaluate(
    () => (globalThis as unknown as HookHost).__bookReaderTest.panelRows() as unknown as HookRow[]
  )
}

export interface DomRow {
  id: string | null
  label: string
  text: string
}

/** The mounted rows as the page shows them, in DOM order. */
export function domRows(window: Page): Promise<DomRow[]> {
  return window.evaluate(`Array.from(document.querySelectorAll('[data-testid="panel-row"]')).map((row) => ({
    id: row.getAttribute('data-highlight-id'),
    label: (row.querySelector('[data-testid="panel-row-label"]')?.textContent || '').trim(),
    text: (row.querySelector('[data-testid="panel-row-text"]')?.textContent || '').trim()
  }))`) as Promise<DomRow[]>
}

/** What has the focus: the row (highlight id) and the element's test id or aria-label. */
export function focusInfo(window: Page): Promise<{ rowId: string | null; testId: string | null; label: string | null }> {
  return window.evaluate(`(() => {
    const el = document.activeElement
    if (!el) return { rowId: null, testId: null, label: null }
    const row = el.closest('[data-testid="panel-row"]')
    return {
      rowId: row ? row.getAttribute('data-highlight-id') : null,
      testId: el.getAttribute('data-testid'),
      label: el.getAttribute('aria-label')
    }
  })()`) as Promise<{ rowId: string | null; testId: string | null; label: string | null }>
}

export function setLoadDelay(window: Page, ms: number): Promise<void> {
  return window.evaluate((value) => (globalThis as unknown as HookHost).__bookReaderTest.setHighlightsLoadDelay(value), ms)
}

export function failNextHighlightsLoad(window: Page): Promise<void> {
  return window.evaluate(() => (globalThis as unknown as HookHost).__bookReaderTest.failNextHighlightsLoad())
}

/** The window's inner width. */
export function innerWidth(window: Page): Promise<number> {
  return window.evaluate('window.innerWidth') as Promise<number>
}

/** The reading area (`main`) box. */
export async function mainBox(window: Page): Promise<Box> {
  const box = await window.getByRole('main', { name: 'Reading area' }).boundingBox()
  if (!box) throw new Error('the reading area is not on screen')
  return box
}

export async function panelBox(window: Page): Promise<Box> {
  const box = await panel(window).boundingBox()
  if (!box) throw new Error('the highlights panel is not on screen')
  return box
}

// ---- opening and waiting -------------------------------------------------------------------

/** Opens the panel with the toolbar button or the shortcut, and waits for its title with `count`. */
export async function openPanel(window: Page, via: 'button' | 'key' = 'button', count?: number): Promise<void> {
  if (via === 'button') await highlightsButton(window).click()
  else await window.keyboard.press(SHORTCUT)
  await expect(panel(window)).toBeVisible()
  if (count !== undefined) await expect(panelTitle(window)).toHaveText(`Highlights (${count})`)
}

/** Waits until the panel shows exactly these rows (ids, in order) in the hook and the title. */
export async function expectRowIds(window: Page, ids: string[]): Promise<void> {
  await expect.poll(async () => (await hookRows(window)).map((r) => r.id), { timeout: 15_000 }).toEqual(ids)
  await expect(panelTitle(window)).toHaveText(`Highlights (${ids.length})`)
}

// ---- highlights written before launch ------------------------------------------------------

/** About 220 characters: three or more lines in a 320 px panel. */
export const LONG_TEXT =
  'Immutable classes are easier to design, implement, and use than mutable classes. They are less prone to error and are more secure, and they can be shared freely without any need for defensive copies at all.'
export const SHORT_TEXT = 'A short sentence on page thirteen.'

type SavedItem = ReturnType<typeof sampleHighlight> | ReturnType<typeof savedArea>

function savedArea(n: number, page: number) {
  const hex = n.toString(16).padStart(12, '0')
  return {
    id: `00000000-0000-4000-8000-${hex}`,
    createdAt: '2026-11-20T10:00:00.000Z',
    kind: 'area' as const,
    page,
    rects: [[80, 300, 230, 380]] as Array<[number, number, number, number]>
  }
}

/** AC-1's file for Effective Java: text on 13 and 30, an area on 22 (written in this order on purpose). */
export function effectiveJavaItems(): { h13: SavedItem; a22: SavedItem; h30: SavedItem; items: SavedItem[] } {
  const h30 = { ...sampleHighlight(30, 30), text: LONG_TEXT }
  const h13 = { ...sampleHighlight(13, 13), text: SHORT_TEXT }
  const a22 = savedArea(22, 22)
  return { h13, a22, h30, items: [h30, a22, h13] }
}

// ---- F-048: chapter headers and the colour filter ------------------------------------------

export function hookHeaders(window: Page): Promise<Array<{ title: string; count: number }>> {
  return window.evaluate(() =>
    (globalThis as unknown as { __bookReaderTest: { panelHeaders(): Array<{ title: string; count: number }> } }).__bookReaderTest.panelHeaders()
  )
}

/** The mounted list in DOM order: a header's exact text, or a row's highlight id. */
export function listItems(window: Page): Promise<string[]> {
  return window.evaluate(`Array.from(document.querySelectorAll(
    '[data-testid="panel-list"] [data-testid="panel-header"], [data-testid="panel-list"] [data-testid="panel-row"]'
  )).map((el) => el.getAttribute('data-highlight-id') ?? (el.textContent || '').trim())`) as Promise<string[]>
}

export const colourRow = (window: Page): Locator => panel(window).getByTestId('panel-colours')
export const colourButton = (window: Page, colour: string): Locator =>
  colourRow(window).getByRole('button', { name: `Show only ${colour} highlights`, exact: true })
export const keysLine = (window: Page): Locator => panel(window).getByTestId('panel-keys')
export const noMatch = (window: Page): Locator => panel(window).getByTestId('panel-no-match')
export const showAll = (window: Page): Locator => noMatch(window).getByRole('button', { name: 'Show all', exact: true })

/** Clicks a colour button and waits for its new pressed state. */
export async function pressColour(window: Page, colour: string, pressed: boolean = true): Promise<void> {
  const button = colourButton(window, colour)
  await expect(button, `the panel has a "Show only ${colour} highlights" button`).toHaveCount(1)
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', String(pressed))
}
