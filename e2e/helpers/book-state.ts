// Helpers for F-012's e2e: read and write `books\<key>.json` (the reading position of each book).
// The identity comes from the same values the app uses (see highlights-file.ts).
import { expect, type ElectronApplication, type Page } from '@playwright/test'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { MainTestHook } from '../../src/shared/e2e'
import { bookKey } from '../../src/main/highlights/book-key'
import { bookIdentity } from './highlights-file'
import { storageFolder } from './launch'
import { getOpenBook } from './open-book'

/** `<userData>\BookReader\books`. */
export function booksFolder(userDataDir: string): string {
  return join(storageFolder(userDataDir), 'books')
}

/** main's test hook `booksDir()`: `<storage dir>\books`. */
export function booksDir(app: ElectronApplication): Promise<string> {
  return app.evaluate(() => (globalThis as unknown as { __bookReaderMainTest: MainTestHook }).__bookReaderMainTest.booksDir())
}

/** `<userData>\BookReader\books\<key>.json` for the book at `bookPath`. */
export function bookStatePath(userDataDir: string, bookPath: string): string {
  return join(booksFolder(userDataDir), `${bookKey(bookPath)}.json`)
}

/** The text of the book's file, or null while it doesn't exist. */
export async function readBookStateText(userDataDir: string, bookPath: string): Promise<string | null> {
  try {
    return await readFile(bookStatePath(userDataDir, bookPath), 'utf8')
  } catch {
    return null
  }
}

/** The book's file as an object, or null while it doesn't exist (or isn't JSON). */
export async function readBookState(
  userDataDir: string,
  bookPath: string
): Promise<{ schemaVersion: number; book: unknown; page: number; direction?: unknown; pageOffset?: unknown; bookmarks?: unknown } | null> {
  const text = await readBookStateText(userDataDir, bookPath)
  if (text === null) return null
  try {
    return JSON.parse(text) as {
      schemaVersion: number
      book: unknown
      page: number
      direction?: unknown
      pageOffset?: unknown
      bookmarks?: unknown
    }
  } catch {
    return null
  }
}

/**
 * Writes the book's file before a launch: `{ schemaVersion: 1, book, page }` plus `direction` when
 * `options.direction` is given (F-021) and `pageOffset` when `options.pageOffset` is given (F-040), `bookmarks` when `options.bookmarks` is given (F-039) (`book` = the book's
 * identity unless `options.book` says otherwise), or `options.raw` as is (a damaged file).
 * Returns the text written.
 */
export async function writeBookState(
  userDataDir: string,
  bookPath: string,
  page: number,
  options: { schemaVersion?: number; raw?: string; book?: unknown; direction?: unknown; pageOffset?: unknown; bookmarks?: unknown } = {}
): Promise<string> {
  await mkdir(booksFolder(userDataDir), { recursive: true })
  const text =
    options.raw ??
    JSON.stringify(
      {
        schemaVersion: options.schemaVersion ?? 1,
        book: 'book' in options ? options.book : await bookIdentity(bookPath),
        page,
        ...('direction' in options ? { direction: options.direction } : {}),
        ...('pageOffset' in options ? { pageOffset: options.pageOffset } : {}),
        ...('bookmarks' in options ? { bookmarks: options.bookmarks } : {})
      },
      null,
      2
    )
  await writeFile(bookStatePath(userDataDir, bookPath), text, 'utf8')
  return text
}

/** The file names in `books\` (empty while the folder doesn't exist), sorted. */
export async function booksListing(userDataDir: string): Promise<string[]> {
  try {
    return (await readdir(booksFolder(userDataDir))).sort()
  } catch {
    return []
  }
}

/** Waits until the book's file holds `page`. */
export async function expectSavedPage(userDataDir: string, bookPath: string, page: number): Promise<void> {
  await expect
    .poll(async () => (await readBookState(userDataDir, bookPath))?.page, { timeout: 10_000 })
    .toBe(page)
}

/** Waits until the open book is on `page`. */
export async function expectCurrentPage(window: Page, page: number): Promise<void> {
  await expect
    .poll(async () => (await getOpenBook(window))?.currentPage, { timeout: 10_000, intervals: [10, 20, 50, 100] })
    .toBe(page)
}

/** The saver waits 300 ms after the last page change; this is "long enough for it to have saved". */
export const SAVED_FOR_SURE_MS = 1000

/** `<key>.json`: the file name of the book's state. */
export function bookStateFileName(bookPath: string): string {
  return `${bookKey(bookPath)}.json`
}
