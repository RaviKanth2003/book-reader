// Helpers for F-013's e2e: the contents panel's elements, the contentsRows() test hook, and the
// outline of a book as PDF.js reads it. e2e code has no DOM types: page-side code is a string, or
// reads through globalThis.
//
// The panel's test contract (the builder must give the elements these ids and names):
//   button "Contents (Ctrl+Shift+C)"      the toolbar button (aria-pressed while the panel is open)
//   [data-testid="contents-panel"]        the docked panel (320 px wide, on the right edge)
//   heading "Contents"                    its title
//   button "Close contents"               the close button
//   [data-testid="contents-list"]         the scrolling list of rows
//   [data-testid="contents-row"]          one row (wrapper), holds the chevron and the row button
//   [data-testid="contents-chevron"]      the row's collapse button (aria-expanded), only with children
//   [data-testid="contents-row-button"]   the row's button: aria-current="true" when current,
//                                         aria-disabled="true" and title (tooltip) when it points to no page
//   [data-testid="contents-row-title"]    the title text (dir="auto")
//   [data-testid="contents-row-label"]    the page label (absent for broken and web entries)
//   [data-testid="contents-row-external"] the ExternalLink icon of a web entry
//   [data-testid="contents-empty"]        AC-3's empty state (sentence + an svg icon)
//   [data-testid="contents-error"]        AC-4's error state (sentence + an svg icon coloured with --danger)
//   [data-testid="contents-shimmer"]      one of the 6 loading rows
import { expect, type Locator, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import type { BookReaderTestHook } from '../../src/shared/e2e'
import { generated } from './fixtures'

type HookHost = { __bookReaderTest: BookReaderTestHook }

export const CONTENTS_BUTTON_LABEL = 'Contents (Ctrl+Shift+C)'
export const SHORTCUT = 'Control+Shift+C'
export const OUTLINE_PDF = 'outline.pdf'
export const SPRING = 'Build+Your+API+with+Spring.pdf'
export const NO_OUTLINE_BOOK = 'buffalo-nationalism-1.pdf'
export const EMPTY_SENTENCE = 'This book has no table of contents.'
export const BROKEN_TOOLTIP = "This entry doesn't point to a page"
export const errorSentence = (fileName: string): string => `Couldn't read the table of contents of "${fileName}".`

export const outlinePdf = (): string => generated(OUTLINE_PDF)

/** outline.pdf's rows with every entry expanded (spec AC-1). */
export const OUTLINE_ROWS = [
  { title: 'Preface', level: 0, label: 'i', current: false, disabled: false },
  { title: 'Part One', level: 0, label: '1', current: false, disabled: false },
  { title: 'Chapter 1 Lantern', level: 1, label: '1', current: false, disabled: false },
  { title: 'Chapter 2 Orchid', level: 1, label: '3', current: false, disabled: false },
  { title: 'Section 2.1', level: 2, label: '4', current: false, disabled: false },
  { title: 'Broken entry', level: 0, label: '', current: false, disabled: true },
  { title: 'Website', level: 0, label: '', current: false, disabled: false },
  { title: 'Part Two', level: 0, label: '5', current: false, disabled: false }
]

// ---- elements ------------------------------------------------------------------------------

/** The toolbar's button, or the Margin rail's (F-061: its name is plain). */
export const contentsButton = (window: Page): Locator =>
  window.getByRole('button', { name: /^Contents( \(Ctrl\+Shift\+C\))?$/ })
export const contentsPanel = (window: Page): Locator => window.getByTestId('contents-panel')
export const contentsTitle = (window: Page): Locator =>
  contentsPanel(window).getByRole('heading', { name: 'Contents', exact: true })
export const closeContents = (window: Page): Locator =>
  contentsPanel(window).getByRole('button', { name: 'Close contents', exact: true })
export const contentsList = (window: Page): Locator => window.getByTestId('contents-list')
export const shimmerRows = (window: Page): Locator => window.getByTestId('contents-shimmer')

/** The row (wrapper) whose title is exactly `title`. */
export const rowOf = (window: Page, title: string): Locator =>
  window.getByTestId('contents-row').filter({
    has: window.getByTestId('contents-row-title').getByText(title, { exact: true })
  })
export const rowButton = (window: Page, title: string): Locator =>
  rowOf(window, title).getByTestId('contents-row-button')
export const chevronOf = (window: Page, title: string): Locator =>
  rowOf(window, title).getByTestId('contents-chevron')

// ---- hook ----------------------------------------------------------------------------------

export type ContentsRow = ReturnType<BookReaderTestHook['contentsRows']>[number]

export function contentsRows(window: Page): Promise<ContentsRow[]> {
  return window.evaluate(() => (globalThis as unknown as HookHost).__bookReaderTest.contentsRows())
}
export function setOutlineDelay(window: Page, ms: number): Promise<void> {
  return window.evaluate((value) => (globalThis as unknown as HookHost).__bookReaderTest.setOutlineDelay(value), ms)
}
export function failNextOutline(window: Page): Promise<void> {
  return window.evaluate(() => (globalThis as unknown as HookHost).__bookReaderTest.failNextOutline())
}

/** The titles of the rows marked as current. */
export async function currentTitles(window: Page): Promise<string[]> {
  return (await contentsRows(window)).filter((r) => r.current).map((r) => r.title)
}

// ---- opening and waiting -------------------------------------------------------------------

/** Opens the panel with the toolbar button or the shortcut and waits until it is shown. */
export async function openContents(window: Page, via: 'button' | 'key' = 'button'): Promise<void> {
  if (via === 'button') {
    await expect(contentsButton(window), 'the toolbar has a "Contents" button').toHaveCount(1)
    await contentsButton(window).click()
  } else {
    await window.keyboard.press(SHORTCUT)
  }
  await expect(contentsPanel(window)).toBeVisible()
}

/** Waits until the panel shows exactly `count` rows in the hook. */
export async function expectRowCount(window: Page, count: number): Promise<void> {
  await expect.poll(async () => (await contentsRows(window)).length, { timeout: 15_000 }).toBe(count)
}

/** Ctrl+G, type `text`, Enter (focus must not be in a text input). */
export async function goToPage(window: Page, text: string): Promise<void> {
  await window.keyboard.press('Control+g')
  const input = window.getByRole('textbox', { name: 'Go to page' })
  await expect(input).toBeFocused()
  await input.fill(text)
  await window.keyboard.press('Enter')
}

// ---- PDF.js's own outline of a book --------------------------------------------------------

/** How many entries PDF.js's getOutline gives for the file: `top` at the first level, `total` at all levels. */
export async function pdfjsOutlineCount(file: string): Promise<{ top: number; total: number }> {
  const { openPdf } = await import('../../scripts/lib/pdfjs-node.mjs')
  const pdf = await openPdf(await readFile(file))
  try {
    const count = (items: ReadonlyArray<unknown> | null | undefined): number =>
      (items ?? []).reduce<number>((sum, item) => {
        const children = (item as { items?: unknown[] }).items
        return sum + 1 + count(children)
      }, 0)
    const outline = await pdf.getOutline()
    return { top: outline?.length ?? 0, total: count(outline) }
  } finally {
    await pdf.cleanup?.()
  }
}

/** Every outline entry of the file in document order, with the 1-based page it points to (null: none). */
export async function pdfjsOutlinePages(file: string): Promise<Array<number | null>> {
  const { openPdf } = await import('../../scripts/lib/pdfjs-node.mjs')
  const pdf = await openPdf(await readFile(file))
  try {
    type Raw = { dest?: unknown; items?: Raw[] }
    const pageOf = async (item: Raw): Promise<number | null> => {
      try {
        let dest = item.dest
        if (typeof dest === 'string') dest = await pdf.getDestination(dest)
        if (!Array.isArray(dest)) return null
        const first: unknown = dest[0]
        if (typeof first === 'number') return first >= 0 && first < pdf.numPages ? first + 1 : null
        if (typeof first === 'object' && first !== null) {
          const index = await pdf.getPageIndex(first as { num: number; gen: number })
          return index >= 0 && index < pdf.numPages ? index + 1 : null
        }
        return null
      } catch {
        return null
      }
    }
    const walk = async (items: Raw[] | null | undefined): Promise<Array<number | null>> => {
      const pages: Array<number | null> = []
      for (const item of items ?? []) {
        pages.push(await pageOf(item))
        pages.push(...(await walk(item.items)))
      }
      return pages
    }
    return await walk((await pdf.getOutline()) as Raw[] | null)
  } finally {
    await pdf.cleanup?.()
  }
}
