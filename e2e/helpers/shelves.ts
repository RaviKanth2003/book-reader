// F-057: helpers for shelves of my own (margin-shelves). e2e code has no DOM types.
//
// Test contract (the builder gives the elements these names, beside F-069's in helpers/piles.ts):
//   section[data-shelf-row][data-own-shelf]   a shelf of mine: h3 name, [data-shelf-count], boards,
//                                             [data-board-message] "Drag a book here."; buttons
//                                             "Rename shelf", "Delete shelf"; its CSS outline is the frame
//   button "New shelf"                        in the header's group, first
//   dialog "New shelf" / "Rename shelf"       one textbox (messages tied by aria-describedby), "Save", "Cancel"
//   [data-new-shelf-drop]                     the header's drop place, only during a drag
//   [data-dragged]                            the source book's box, at 40%
//   [data-drag-copy]                          the copy that hangs on the pointer (aria-hidden)
//   [data-drag-plus]                          the "+" on the copy while Ctrl is held
//   [data-drop-gap]                           the 34 px dashed place inside the target shelf
//   [data-record-shelves]                     the record's "Shelves" block: [data-shelf-chip] per shelf,
//                                             button "Add to a shelf", a checkbox per shelf (its name),
//                                             button "New shelf…"
import { expect, type Locator, type Page } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { booksFolder, bookStatePath, readBookState } from './book-state'
import { bookIdentity } from './highlights-file'
import { makeUserDataDir } from './launch'
import { box } from './piles'
import { writeStorageFile } from './saved'
import { readSettingsFile, writeSettingsFile } from './settings'

export const JAVA = { id: '11111111-1111-4111-8111-111111111111', name: 'Java' }
export const REFERENCE = { id: '22222222-2222-4222-8222-222222222222', name: 'Reference' }

export const DRAG_HERE = 'Drag a book here.'
export const BOOK_REFUSED = "Couldn't put this book on the shelf. Rescan the library and try again."

/** A user-data folder in the Margin look, Light, with these folders, shelves and Recent books. */
export async function shelfData(
  folders: string[],
  shelves: unknown[] = [],
  recent: string[] = []
): Promise<string> {
  const dir = await makeUserDataDir()
  await writeSettingsFile(dir, {
    schemaVersion: 1,
    look: 'margin',
    theme: 'light',
    libraryFolders: folders,
    ...(shelves.length > 0 ? { shelves } : {})
  })
  if (recent.length > 0) {
    await writeStorageFile(
      dir,
      'session.json',
      JSON.stringify({
        schemaVersion: 1,
        lastBook: null,
        recentBooks: recent.map((path, i) => ({ path, openedAt: `2026-11-2${9 - i}T10:00:00.000Z` }))
      })
    )
  }
  return dir
}

/** A book's file with these shelf ids: never opened, or (with `page`) saved at that page. */
export async function putOnShelves(userDataDir: string, path: string, ids: string[], page?: number): Promise<void> {
  await mkdir(booksFolder(userDataDir), { recursive: true })
  const saved = page === undefined ? {} : { book: await bookIdentity(path), page }
  await writeFile(bookStatePath(userDataDir, path), JSON.stringify({ schemaVersion: 1, ...saved, shelfIds: ids }), 'utf8')
}

/** The stored `shelfIds` of a book, sorted; [] without a file or field. */
export async function shelfIdsOf(userDataDir: string, path: string): Promise<string[]> {
  const state = (await readBookState(userDataDir, path)) as { shelfIds?: string[] } | null
  return [...(state?.shelfIds ?? [])].sort()
}

export async function expectShelfIds(userDataDir: string, path: string, ids: string[]): Promise<void> {
  await expect.poll(() => shelfIdsOf(userDataDir, path)).toEqual([...ids].sort())
}

export async function savedShelves(userDataDir: string): Promise<Array<{ id: string; name: unknown }>> {
  const settings = await readSettingsFile(userDataDir)
  return (settings?.['shelves'] ?? []) as Array<{ id: string; name: unknown }>
}

export const savedNames = async (userDataDir: string): Promise<unknown[]> =>
  (await savedShelves(userDataDir)).map((shelf) => shelf.name)

export async function fileText(path: string): Promise<string> {
  return readFile(path, 'utf8')
}

// ---- locators ---------------------------------------------------------------------------

export const ownShelves = (window: Page): Locator => window.locator('[data-shelf-row][data-own-shelf]')
export const ownShelf = (window: Page, name: string): Locator =>
  ownShelves(window).filter({ has: window.getByRole('heading', { level: 3, name, exact: true }) })
export const ownNames = (window: Page): Locator => ownShelves(window).locator('h3')
export const shelfCountOf = (shelf: Locator): Locator => shelf.locator('[data-shelf-count]')
export const shelfLabel = (shelf: Locator): Locator => shelf.locator('[data-shelf-label]').first()

export const newShelfButton = (window: Page): Locator => window.getByRole('button', { name: 'New shelf', exact: true })
export const nameDialog = (window: Page, title: 'New shelf' | 'Rename shelf' = 'New shelf'): Locator =>
  window.getByRole('dialog', { name: title, exact: true })

export const dropPlaceInHeader = (window: Page): Locator => window.locator('[data-new-shelf-drop]')
export const dragCopy = (window: Page): Locator => window.locator('[data-drag-copy]')
export const dragged = (window: Page): Locator => window.locator('[data-dragged]')
export const dropGap = (scope: Locator | Page): Locator => scope.locator('[data-drop-gap]')

export const recordShelves = (window: Page): Locator => window.locator('[data-book-record] [data-record-shelves]')
export const chips = (window: Page): Locator => recordShelves(window).locator('[data-shelf-chip]')
export const addToShelf = (window: Page): Locator =>
  recordShelves(window).getByRole('button', { name: 'Add to a shelf', exact: true })
export const recordNewShelf = (window: Page): Locator =>
  recordShelves(window).getByRole('button', { name: 'New shelf…', exact: true })
export const shelfTick = (window: Page, name: string): Locator =>
  recordShelves(window).getByRole('checkbox', { name, exact: true })

// ---- driving ----------------------------------------------------------------------------

/** Types a name in the header's name box and waits for the shelf. */
export async function makeShelf(window: Page, name: string, shown = name): Promise<void> {
  await newShelfButton(window).click()
  await nameDialog(window).getByRole('textbox').fill(name)
  await window.keyboard.press('Enter')
  await expect(nameDialog(window)).toBeHidden()
  await expect(ownShelf(window, shown)).toHaveCount(1)
}

export async function centreOf(locator: Locator): Promise<{ x: number; y: number }> {
  await locator.scrollIntoViewIfNeeded()
  const found = await box(locator)
  return { x: found.x + found.width / 2, y: found.y + found.height / 2 }
}

/** Presses on `from` and moves far enough to start a drag; returns where the pointer is. */
export async function startDrag(window: Page, from: Locator): Promise<{ x: number; y: number }> {
  const at = await centreOf(from)
  await window.mouse.move(at.x, at.y)
  await window.mouse.down()
  const to = { x: at.x + 14, y: at.y + 6 }
  await window.mouse.move(to.x, to.y, { steps: 4 })
  return to
}

export async function moveOver(window: Page, target: Locator): Promise<{ x: number; y: number }> {
  const to = await centreOf(target)
  await window.mouse.move(to.x, to.y, { steps: 8 })
  return to
}

export async function dragOnto(window: Page, from: Locator, to: Locator): Promise<void> {
  await startDrag(window, from)
  await moveOver(window, to)
  await window.mouse.up()
}

/** Tab until `target` has the focus. */
export async function tabTo(window: Page, target: Locator): Promise<void> {
  for (let presses = 0; presses < 60; presses++) {
    await window.keyboard.press('Tab')
    if ((await target.count()) === 1 && (await target.evaluate((el) => el === el.ownerDocument.activeElement))) return
  }
  await expect(target, 'reachable with Tab').toBeFocused()
}

/** `window.bookReader[name](...args)` in the page: what it answered, or that it rejected. */
export function callShelves(
  window: Page,
  name: string,
  ...args: unknown[]
): Promise<{ reply?: unknown; rejected?: string }> {
  return window.evaluate(
    async ({ method, values }) => {
      const api = (globalThis as unknown as { bookReader: Record<string, (...a: unknown[]) => Promise<unknown>> })
        .bookReader
      try {
        return { reply: await api[method]!(...values) }
      } catch (error) {
        return { rejected: String(error) }
      }
    },
    { method: name, values: args }
  )
}
