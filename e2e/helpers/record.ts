// Helpers for F-062 (the book record). e2e code has no DOM types: page-side code is a string.
//
// Test contract (the builder gives the elements these names):
//   [data-book-record]            the record, only while a book is selected
//     [data-record-title]         the title (line-clamp 3)
//     img                         the cover (no other img in the Library)
//     [data-record-highlight]     one row per latest highlight; inside it an element labelled with the
//                                 colour's name (`Mint`)
//     [data-record-shimmer]       every shimmer; its value is `cover` or `highlights`
//     buttons by name             `Close`, `Continue on page N`, `Start reading`, `Remove from recent`,
//                                 `Relocate book…`, `All N highlights in the Notebook`
import type { Locator, Page } from '@playwright/test'

export const record = (window: Page): Locator => window.locator('[data-book-record]')
export const recordTitle = (window: Page): Locator => record(window).locator('[data-record-title]')
export const recordCover = (window: Page): Locator => record(window).locator('img')
export const recordHighlights = (window: Page): Locator => record(window).locator('[data-record-highlight]')
export const recordShimmers = (window: Page): Locator => record(window).locator('[data-record-shimmer]')
export const recordButton = (window: Page, name: string | RegExp): Locator =>
  record(window).getByRole('button', { name, exact: typeof name === 'string' })
export const closeRecord = (window: Page): Locator => recordButton(window, 'Close')

async function centre(locator: Locator): Promise<{ x: number; y: number }> {
  await locator.scrollIntoViewIfNeeded()
  const found = await locator.boundingBox()
  if (found === null) throw new Error('element has no box')
  return { x: found.x + found.width / 2, y: found.y + found.height / 2 }
}

/**
 * A real double-click at one point (click counts 1 and 2), whatever lies there by the second click:
 * `locator.dblclick()` would check the hit target again after the record has opened.
 */
export async function doubleClickAt(window: Page, locator: Locator): Promise<void> {
  const { x, y } = await centre(locator)
  await window.mouse.dblclick(x, y)
}
