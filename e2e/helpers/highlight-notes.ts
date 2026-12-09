// Helpers for F-016's e2e: the swatches, the note editor and badge, and the hook fields F-016 adds.
// e2e code has no DOM types: page-side code is a string, or reads through globalThis.
//
// The UI's test contract (the builder must give the elements these names):
//   button "Sunny" | "Mint" | "Sky" | "Pink" | "Lavender"   a swatch (aria-label), in both pills;
//        in the "Highlight" pill the current one holds a Check svg; in the selected-highlight pill
//        the highlight's own color has aria-pressed="true"
//   button "Add note" / "Edit note"                          in the selected-highlight pill
//   [data-testid="note-editor"]                              the popover: textbox "Note", button
//        "Close note", button "Done", the count "1,950 / 2,000" (from 1,800), "Not saved yet"
//   [data-testid="note-badge"]                               a page's badge
//   [data-testid="highlight-rect"][data-highlight-id]        a rect of a highlight (id on the rect)
//   panel row                                                role="img" dot named like the color
//   __bookReaderTest.highlightBoxes(page)                    entries also hold `color`, `hasNote`
//   __bookReaderTest.panelRows()                             rows also hold `color`, `note`
import { expect, type Locator, type Page } from '@playwright/test'
import type { BookReaderTestHook } from '../../src/shared/e2e'
import { savedHighlights } from './area-highlighter'
import type { LaunchedApp } from './launch'
import { centerOf, getHighlightSelection, highlightBoxes } from './text-highlighter'

type HookHost = { __bookReaderTest: BookReaderTestHook }

export const COLORS = ['sunny', 'mint', 'sky', 'pink', 'lavender'] as const
export type ColorId = (typeof COLORS)[number]
export const COLOR_NAMES: Record<ColorId, string> = {
  sunny: 'Sunny',
  mint: 'Mint',
  sky: 'Sky',
  pink: 'Pink',
  lavender: 'Lavender'
}

export const swatch = (window: Page, color: ColorId): Locator =>
  window.getByRole('button', { name: COLOR_NAMES[color], exact: true })
export const addNoteButton = (window: Page): Locator => window.getByRole('button', { name: 'Add note', exact: true })
export const editNoteButton = (window: Page): Locator => window.getByRole('button', { name: 'Edit note', exact: true })
export const noteEditor = (window: Page): Locator => window.getByTestId('note-editor')
export const noteBox = (window: Page): Locator => noteEditor(window).getByRole('textbox', { name: 'Note', exact: true })
export const badges = (window: Page): Locator => window.getByTestId('note-badge')
export const notSavedLine = (window: Page): Locator => noteEditor(window).getByText('Not saved yet', { exact: true })
export const noteCount = (window: Page): Locator => noteEditor(window).getByText(/^[\d,]+ \/ 2,000$/)

export const SAVE_FAILED_TOAST = (fileName: string): string =>
  `Couldn't save the highlights for "${fileName}". Your last change wasn't saved.`

interface DrawnEntry {
  id: string
  color: string
  hasNote: boolean
}
interface RowEntry {
  id: string
  label: string
  text: string
  color: string
  note: string | null
}

/** What the hook says is drawn on a page, with F-016's fields. */
export function drawnHighlights(window: Page, page: number): Promise<DrawnEntry[]> {
  return window.evaluate(
    (p) => (globalThis as unknown as HookHost).__bookReaderTest.highlightBoxes(p) as unknown as DrawnEntry[],
    page
  )
}

/** The panel rows with F-016's fields. */
export function hookRowsWithNotes(window: Page): Promise<RowEntry[]> {
  return window.evaluate(
    () => (globalThis as unknown as HookHost).__bookReaderTest.panelRows() as unknown as RowEntry[]
  )
}

/** A click (no drag) on the highlight selects it. */
export async function selectHighlight(window: Page, page: number, id: string): Promise<void> {
  const entry = (await highlightBoxes(window, page)).find((h) => h.id === id)
  if (entry === undefined) throw new Error(`highlight ${id} is not drawn on page ${page}`)
  const point = await centerOf(window, page, entry.rects[0])
  await window.mouse.click(point.x, point.y)
  await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(id)
}

/** The saved items of the book's file by id (empty while there is no file). */
export async function savedById(launched: LaunchedApp, path: string): Promise<Map<string, Record<string, unknown>>> {
  const items = await savedHighlights(launched, path)
  return new Map(items.map((item) => [String(item['id']), item]))
}

/** The computed background of a probe set to `var(--highlight-<color>)`: the token's final value. */
export function highlightToken(window: Page, color: ColorId): Promise<string> {
  return window.evaluate(`(() => {
    const probe = document.createElement('div')
    probe.style.backgroundColor = 'var(--highlight-${color})'
    document.body.appendChild(probe)
    const value = getComputedStyle(probe).backgroundColor
    probe.remove()
    return value
  })()`) as Promise<string>
}

/** The computed background of the first rect of the page's highlight layer, or null. */
export function rectBackground(window: Page, page: number): Promise<string | null> {
  return window.evaluate(`(() => {
    const layer = document.querySelector('[data-testid="highlight-layer"][data-page="${page}"]')
    const rect = layer && layer.querySelector('[data-testid="highlight-rect"]')
    return rect ? getComputedStyle(rect).backgroundColor : null
  })()`) as Promise<string | null>
}

/**
 * Runs `updateHighlightViaStore`, then measures in the page how long the highlight takes to be
 * redrawn in `color` (hook color and the first rect's computed background equal the token);
 * -1 if it never is within 3 s.
 */
export function recolorAndMeasureRedraw(window: Page, page: number, id: string, color: ColorId): Promise<number> {
  return window.evaluate(`(async () => {
    const hook = globalThis.__bookReaderTest
    await hook.updateHighlightViaStore('${id}', { color: '${color}' })
    const start = performance.now()
    const probe = document.createElement('div')
    probe.style.backgroundColor = 'var(--highlight-${color})'
    document.body.appendChild(probe)
    const want = getComputedStyle(probe).backgroundColor
    probe.remove()
    for (;;) {
      const entry = hook.highlightBoxes(${page}).find((h) => h.id === '${id}')
      const layer = document.querySelector('[data-testid="highlight-layer"][data-page="${page}"]')
      const rect = layer && layer.querySelector('[data-testid="highlight-rect"]')
      if (entry && entry.color === '${color}' && rect && getComputedStyle(rect).backgroundColor === want) {
        return performance.now() - start
      }
      if (performance.now() - start > 3000) return -1
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
  })()`) as Promise<number>
}
