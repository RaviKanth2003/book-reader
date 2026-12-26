// Helpers for F-030's e2e: a book that was moved after the app saved its data, and the checks on
// the files a relocate writes. e2e code has no DOM types: page-side code is a string.
import { expect, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { copyFile, mkdir, mkdtemp, readdir, readFile, rename } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { booksFolder, bookStatePath, writeBookState } from './book-state'
import { generated } from './fixtures'
import { highlightsFilePath, highlightsFolder, sampleHighlight, writeHighlightsFile } from './highlights-file'
import { makeUserDataDir } from './launch'
import { recentCard, recentWrapper, selectBook } from './library'
import { readSession } from './reopen'
import { writeStorageFile } from './saved'

/** D1 (decided 2026-11-28): the one fixed failure text. */
export const FAILED_TOAST = (name: string): string =>
  `Couldn't reconnect "${name}": a saved file couldn't be written. Its highlights and reading position are safe. Please try again.`
export const SUCCESS_TOAST = (name: string): string =>
  `Reconnected "${name}" to its highlights and reading position.`
export const DIFFERENT_BOOK_TOAST = (newName: string, oldName: string): string =>
  `"${newName}" isn't the same book as "${oldName}" (its pages or size differ), so nothing was changed.`
export const HAS_HIGHLIGHTS_TOAST = (name: string): string =>
  `"${name}" already has highlights of its own, so nothing was changed.`
export const NEWER_DATA_TOAST = (name: string): string =>
  `The saved data for "${name}" is from a newer version of Book Reader, so it can't be moved.`

export const OLD_NAME = 'book.pdf'
export const NEW_NAME = 'renamed book.pdf'
export const OLD_OPENED_AT = '2026-11-20T10:00:00.000Z'

/** The two highlights AC-1 saves: the first has a note. */
export function savedHighlights(): unknown[] {
  return [
    { ...sampleHighlight(1, 2), color: 'mint', note: 'a note to keep' },
    { ...sampleHighlight(2, 2), color: 'sky' }
  ]
}

export interface MovedBook {
  /** The temp folder that holds `a\` and `b\` (remove it afterwards). */
  dir: string
  userDataDir: string
  oldPath: string
  newPath: string
  /** Bytes of the old files as written before the launch. */
  oldHighlightsText: string
  oldBooksText: string
}

export interface MovedBookOptions {
  /** `schemaVersion` of the old highlights file (default 1). */
  highlightsSchemaVersion?: number
  /** Extra Recent entries after the old book's. */
  extraRecent?: Array<{ path: string; openedAt: string }>
  /** Runs after the old files exist and the file is moved, before the launch. */
  beforeLaunch?(book: MovedBook): Promise<void>
}

/**
 * AC-1's start: a copy of highlight-text.pdf at `<tmp>\a\book.pdf` with 2 highlights (one with a
 * note), a books file at page 3 and a Recent entry, then moved to `<tmp>\b\renamed book.pdf`.
 * Nothing is launched yet.
 */
export async function makeMovedBook(options: MovedBookOptions = {}): Promise<MovedBook> {
  const dir = await mkdtemp(join(tmpdir(), 'book-reader-relocate-'))
  await mkdir(join(dir, 'a'), { recursive: true })
  await mkdir(join(dir, 'b'), { recursive: true })
  const oldPath = join(dir, 'a', OLD_NAME)
  const newPath = join(dir, 'b', NEW_NAME)
  await copyFile(generated('highlight-text.pdf'), oldPath)
  const userDataDir = await makeUserDataDir()
  await writeHighlightsFile(userDataDir, oldPath, savedHighlights(), {
    schemaVersion: options.highlightsSchemaVersion ?? 1
  })
  await writeBookState(userDataDir, oldPath, 3)
  await writeStorageFile(
    userDataDir,
    'session.json',
    JSON.stringify({
      schemaVersion: 1,
      lastBook: null,
      recentBooks: [{ path: oldPath, openedAt: OLD_OPENED_AT }, ...(options.extraRecent ?? [])]
    })
  )
  const book: MovedBook = {
    dir,
    userDataDir,
    oldPath,
    newPath,
    oldHighlightsText: await readFile(highlightsFilePath(userDataDir, oldPath), 'utf8'),
    oldBooksText: await readFile(bookStatePath(userDataDir, oldPath), 'utf8')
  }
  await rename(oldPath, newPath)
  await options.beforeLaunch?.(book)
  return book
}

/** The "Relocate book…" button: `wrapper` is the book record (F-062), see `selectMissing`. */
export const relocateButton = (wrapper: Locator): Locator =>
  wrapper.getByRole('button', { name: 'Relocate book…', exact: true })

export const oldWrapper = (window: Page): Locator => recentWrapper(window, 'book')
export const newWrapper = (window: Page): Locator => recentWrapper(window, 'renamed book')

/** Selects the moved book in Recent; returns its "Relocate book…" button. */
export async function selectMissing(window: Page): Promise<Locator> {
  return relocateButton(await selectBook(window, recentCard(window, 'book')))
}

/** Presses Tab from the card (at most 3 times) until `button` has focus. */
export async function tabFromCardTo(window: Page, card: Locator, button: Locator): Promise<void> {
  await card.focus()
  for (let presses = 0; presses < 3; presses++) {
    if (await button.evaluate((el) => el === el.ownerDocument.activeElement)) break
    await window.keyboard.press('Tab')
  }
  await expect(button).toBeFocused()
}

/** main's test hook `setRelocateFailure(step)` (the hook type has no member yet: called by name). */
export function setRelocateFailure(app: ElectronApplication, step: 'new-books' | 'session' | null): Promise<void> {
  return app.evaluate((_electron, value) => {
    const hook = (
      globalThis as unknown as { __bookReaderMainTest: { setRelocateFailure(step: string | null): void } }
    ).__bookReaderMainTest
    hook.setRelocateFailure(value)
  }, step)
}

/** The folders a relocate writes into. */
export const bookFolders = (userDataDir: string): { highlights: string; books: string } => ({
  highlights: highlightsFolder(userDataDir),
  books: booksFolder(userDataDir)
})

/** `<key>.relocated-<YYYYMMDD-HHmmss>[-n].json` */
export const relocatedName = (key: string): RegExp => new RegExp(`^${key}\\.relocated-\\d{8}-\\d{6}(-\\d+)?\\.json$`)
export const replacedName = (key: string): RegExp => new RegExp(`^${key}\\.replaced-\\d{8}-\\d{6}(-\\d+)?\\.json$`)

/** The names in `folder` that match `pattern`, sorted. */
export async function namesMatching(folder: string, pattern: RegExp): Promise<string[]> {
  try {
    return (await readdir(folder)).filter((name) => pattern.test(name)).sort()
  } catch {
    return []
  }
}

/** The Recent paths in session.json, in order (`[]` while there is no file). */
export async function recentPaths(userDataDir: string): Promise<string[]> {
  const session = await readSession(userDataDir)
  const list = (session?.['recentBooks'] ?? []) as Array<{ path: string }>
  return list.map((entry) => entry.path)
}
