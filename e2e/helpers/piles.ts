// F-069: helpers for the Margin Library in piles (margin-library, margin-record, margin-piles).
// e2e code has no DOM types: page-side code is a string.
//
// Test contract (the builder gives the elements these names, beside the plan's):
//   [data-shelf-rows]            F-060's body; its box is the grid (the side padding lies outside it)
//   section[data-shelf-row]      each shelf: [data-reading-now], [data-recent-books] or [data-folder-shelf]
//     [data-board]               one board: its [data-pile]s, then [data-board-line] (inside it)
//     [data-shelf-label]         under a board, with an h3 (the name; `<name>, continued`)
//   a book                       [data-spine-box] > button[data-spine][data-file-stem] + [data-spine-tip]
//     button                     its background colour is the cloth; [data-spine-title] inside it
//     [data-spine-progress]      the 4 px line, only mid-book, inside it [data-spine-fill] (the read part)
//     [data-binding]             on the button: plain | label | stamps
//   the open book                button[data-open-book] (also data-spine) with two [data-sheet]
//   Reading now                  [data-continue], [data-reading-progress] (the 6 px line), [data-numbers]
import { expect, type Locator, type Page } from '@playwright/test'

export const readingNowSection = (window: Page): Locator => window.locator('[data-shelf-row][data-reading-now]')
export const recentShelf = (window: Page): Locator => window.locator('[data-shelf-row][data-recent-books]')
export const folderShelves = (window: Page): Locator => window.locator('[data-shelf-row][data-folder-shelf]')
export const openBookButton = (window: Page): Locator => window.locator('[data-open-book]')
export const continueButton = (window: Page): Locator => window.locator('[data-continue]')
export const spineBlanks = (window: Page): Locator => window.getByTestId('spine-blank')
export const stemSelector = (name: string): string => `[data-spine][data-file-stem=${JSON.stringify(name)}]`
export const spineIn = (scope: Locator, name: string): Locator => scope.locator(stemSelector(name))

export const stemsOf = (scope: Locator): Promise<string[]> =>
  scope.locator('[data-spine]').evaluateAll((all) => all.map((el) => el.getAttribute('data-file-stem') ?? ''))

export const css = (locator: Locator, property: string): Promise<string> =>
  locator.evaluate(
    (el, name) =>
      (
        globalThis as unknown as { getComputedStyle(e: unknown): { getPropertyValue(n: string): string } }
      ).getComputedStyle(el).getPropertyValue(name),
    property
  )

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export async function box(locator: Locator): Promise<Rect> {
  const found = await locator.boundingBox()
  if (found === null) throw new Error('element has no box')
  return found
}

/** The eight cloths of the notes' part 3, and the two dimmer ones of Dark, as computed colours. */
export const CLOTH_COLOURS = [
  'rgb(47, 74, 92)',
  'rgb(122, 46, 58)',
  'rgb(61, 90, 58)',
  'rgb(107, 78, 46)',
  'rgb(75, 63, 114)',
  'rgb(43, 48, 52)',
  'rgb(221, 220, 212)',
  'rgb(183, 196, 201)'
]

export interface HookShelf {
  name: string
  boards: number
  piles: string[][]
}

/** The test hook's `libraryShelves()`. */
export function libraryShelves(window: Page): Promise<HookShelf[]> {
  return window.evaluate(() =>
    (globalThis as unknown as { __bookReaderTest: { libraryShelves(): HookShelf[] } }).__bookReaderTest.libraryShelves()
  )
}

/** The notes' part 2 (FNV-1a, then mixed), written again here so the app's own copy is checked. */
function mixedHash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

/** The piles of a shelf's file names (in shelf order), as stems. */
export function expectedPiles(fileNames: readonly string[]): string[][] {
  const piles: string[][] = []
  let rest = [...fileNames]
  while (rest.length > 8) {
    let at = 5
    for (let i = 6; i <= 8; i++) if (mixedHash(rest[i]!) < mixedHash(rest[at]!)) at = i
    piles.push(rest.slice(0, at))
    rest = rest.slice(at)
  }
  piles.push(rest)
  return piles.map((pile) => pile.map((name) => name.replace(/\.pdf$/i, '')))
}

export interface DomBook {
  stem: string
  x: number
  y: number
  width: number
  height: number
}
export interface DomBoard {
  line: Rect
  piles: { box: Rect; books: DomBook[] }[]
}
export interface DomShelf {
  box: Rect
  boards: DomBoard[]
}

/** Every shelf below Reading now, with the boxes of its boards, piles and books. */
export function shelfBoxes(window: Page): Promise<DomShelf[]> {
  return window.evaluate(`(() => {
    const rect = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } }
    return Array.from(document.querySelectorAll('[data-shelf-row]:not([data-reading-now])')).map((shelf) => ({
      box: rect(shelf),
      boards: Array.from(shelf.querySelectorAll('[data-board]')).map((board) => ({
        line: rect(board.querySelector('[data-board-line]')),
        piles: Array.from(board.querySelectorAll('[data-pile]')).map((pile) => ({
          box: rect(pile),
          books: Array.from(pile.querySelectorAll('[data-spine]')).map((book) => ({
            stem: book.getAttribute('data-file-stem') || '', ...rect(book)
          }))
        }))
      }))
    }))
  })()`) as Promise<DomShelf[]>
}

/** Waits for the first scan's books. */
export async function expectShelves(window: Page, folders: number): Promise<void> {
  await expect(folderShelves(window)).toHaveCount(folders)
  await expect(folderShelves(window).last().locator('[data-spine]').first()).toBeVisible()
}
