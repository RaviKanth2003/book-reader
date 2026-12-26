// Helpers for F-011's e2e: library folders built from fixture copies, card locators, the library
// test hooks, the cover files, a memory sampler. e2e code has no DOM types: page-side code is a
// string or reads the hooks through globalThis.
import { expect, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { createHash } from 'node:crypto'
import { copyFile, link, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import type { BookReaderTestHook, LibraryCoverState, MainTestHook } from '../../src/shared/e2e'
import { bookKey } from '../../src/main/highlights/book-key'
import { launchApp, type LaunchedApp } from './launch'
import { closeRecord, doubleClickAt, record, recordCover } from './record'
import { workingSetByType, type WorkingSetByType } from './render-window'
import { toolbarLayout } from './settings'
import { railButton } from './view-menu'

type HookHost = { __bookReaderTest: BookReaderTestHook }
type MainHost = { __bookReaderMainTest: MainTestHook }

/** A file of a library folder: the path of a fixture to copy, or literal text. */
export type FolderFile = string | { text: string }

export interface LibraryFolderFixture {
  dir: string
  /** The absolute path of `relative` inside the folder. */
  path(relativePath: string): string
  /** Adds (or replaces) a file after the folder was built. */
  put(relativePath: string, source: FolderFile): Promise<void>
  remove(): Promise<void>
}

async function putFile(dir: string, relativePath: string, source: FolderFile): Promise<void> {
  const target = join(dir, relativePath)
  await mkdir(dirname(target), { recursive: true })
  if (typeof source === 'string') await copyFile(source, target)
  else await writeFile(target, source.text, 'utf8')
}

/** A new temporary folder (under the OS temp folder) holding `files` (relative path → source). */
export async function makeLibraryFolder(
  files: Record<string, FolderFile> = {}
): Promise<LibraryFolderFixture> {
  const dir = await mkdtemp(join(tmpdir(), 'book-reader-lib-'))
  for (const [name, source] of Object.entries(files)) await putFile(dir, name, source)
  return {
    dir,
    path: (relativePath) => join(dir, relativePath),
    put: (relativePath, source) => putFile(dir, relativePath, source),
    remove: () => rm(dir, { recursive: true, force: true })
  }
}

/** The file names of the spec's AC-1 folder: three PDFs, a text file and a "shortcut". */
export function ac1Files(sources: { one: string; two: string; rtl: string }): Record<string, FolderFile> {
  return {
    'a.pdf': sources.one,
    'B.PDF': sources.two,
    'sub\\c.pdf': sources.rtl,
    'notes.txt': { text: 'not a book' },
    'shortcut.lnk': { text: 'not a book either' }
  }
}

// ---- locators ---------------------------------------------------------------------------

/** The rail's "Library" button. */
export const libraryButton = (window: Page): Locator => railButton(window, 'Library')

export const libraryHeading = (window: Page): Locator =>
  window.getByRole('heading', { name: 'Library', exact: true })

/** The spines on the folder shelves: not the Recent ones, so a file name matches one spine. */
const SHELF_SPINE = '[data-book-card]:not([data-recent-card] [data-book-card])'

/** The books of the library folders, in order (the old "All books"; F-062: spines on their shelves). */
export const bookCards = (window: Page): Locator => window.locator(SHELF_SPINE)

/** The Recent shelf (`data-recent-books`), when it is shown. The newest books stand in Reading now. */
export const recentSection = (window: Page): Locator => window.locator('[data-recent-books]')

/** The Recent books, newest first: those in Reading now, then the Recent shelf. */
export const recentCards = (window: Page): Locator => window.locator('[data-recent-card] [data-book-card]')

/**
 * F-027: a card is found by its file name without `.pdf` (`data-file-stem`), not by the text it
 * shows: a card now shows the book's title, which can differ from the file name. `stem` is what
 * F-011's specs called the card's title ("a", "DeepWork", "two-pages").
 */
const stemSelector = (stem: string): string => `[data-file-stem=${JSON.stringify(stem)}]`

/** F-012: the Recent card of the file `<title>.pdf` (found by `data-file-stem`, see `bookCard`). */
export const recentCard = (window: Page, title: string): Locator =>
  recentCards(window).and(window.locator(stemSelector(title)))

/**
 * F-012: the wrapper of a Recent book (`data-recent-card`: its spine and its label), found by the
 * file name stem. Its buttons are in the book record: see `selectBook`.
 */
export const recentWrapper = (window: Page, title: string): Locator =>
  window.locator('[data-recent-card]').filter({ has: window.locator(stemSelector(title)) })

/** F-012: checks the page a Recent book is on: a spine says it in its accessible name ("…, page 3 of 4"). */
export const expectRecentPage = (window: Page, title: string, page: number, pageCount: number): Promise<void> =>
  expect(recentCard(window, title)).toHaveAttribute('aria-label', new RegExp(`page ${page} of ${pageCount}$`, 'i'))

/** F-012: the "Remove from recent" button: `wrapper` is the book record. */
export const removeFromRecentButton = (wrapper: Locator): Locator =>
  wrapper.getByRole('button', { name: 'Remove from recent', exact: true })

/** The card of the file `<title>.pdf` (F-027: found by `data-file-stem`; its text is the book's title). */
export const bookCard = (window: Page, title: string): Locator =>
  bookCards(window).and(window.locator(stemSelector(title)))

/** One click: selects the book and waits for its record. Returns the record (its buttons are in it). */
export async function selectBook(window: Page, spine: Locator): Promise<Locator> {
  await spine.click()
  await expect(record(window), 'one click opens the book record').toBeVisible()
  return record(window)
}

/** A double-click opens the book. */
export const openBookFromLibrary = (window: Page, title: string): Promise<void> =>
  doubleClickAt(window, bookCard(window, title))

/** The same for a Recent book. */
export const openRecentBook = (window: Page, title: string): Promise<void> =>
  doubleClickAt(window, recentCard(window, title))

/** The file name stem (`data-file-stem`) of every card, in order. */
export function cardTitles(window: Page): Promise<string[]> {
  return window.evaluate(`Array.from(document.querySelectorAll('${SHELF_SPINE}')).map((el) =>
    el.getAttribute('data-file-stem') || ''
  )`) as Promise<string[]>
}

/**
 * F-027: the title a single spine shows: the text on it, or the first line of its label where the
 * book has no text of its own (the open book, a spine without a title yet).
 */
export async function cardText(card: Locator): Promise<string> {
  const text = card.locator('[data-spine-title]')
  if ((await text.count()) > 0) return ((await text.textContent()) ?? '').trim()
  const tip = card.locator('xpath=ancestor-or-self::*[.//*[@data-spine-tip]][1]').locator('[data-spine-tip] > span')
  return ((await tip.first().textContent()) ?? '').trim()
}

/** F-027: the file name under the title in a spine's label (the old card's tooltip). */
export async function cardFileName(card: Locator): Promise<string> {
  const tip = card.locator('xpath=ancestor-or-self::*[.//*[@data-spine-tip]][1]').locator('[data-spine-tip] > span')
  return ((await tip.nth(1).textContent()) ?? '').trim()
}

/** F-027: the title every spine of the folder shelves shows, in order. */
export async function cardTexts(window: Page): Promise<string[]> {
  const cards = await bookCards(window).all()
  return Promise.all(cards.map(cardText))
}

export const addFolderFromEmptyState = (window: Page): Locator =>
  window.getByRole('button', { name: 'Add a library folder', exact: true })

export const addFolderButton = (window: Page): Locator =>
  window.getByRole('button', { name: 'Add folder', exact: true })

export const rescanButton = (window: Page): Locator =>
  window.getByRole('button', { name: 'Rescan', exact: true })

export const removeFolderButtons = (window: Page): Locator =>
  window.getByRole('button', { name: 'Remove folder', exact: true })

export const UNREACHABLE_MESSAGE =
  "Can't open this folder. It may have been moved or be on a drive that isn't connected."
export const EMPTY_MESSAGE = 'No PDF files here yet.'

// ---- hooks ------------------------------------------------------------------------------

export function libraryState(window: Page): Promise<ReturnType<BookReaderTestHook['libraryState']>> {
  return window.evaluate(() => (globalThis as unknown as HookHost).__bookReaderTest.libraryState())
}

export function coverStats(window: Page): Promise<{ made: number; maxLoadedAtOnce: number }> {
  return window.evaluate(() => (globalThis as unknown as HookHost).__bookReaderTest.coverStats())
}

/** Main's folder dialog answers `path` (null: cancelled) from now on. */
export function setFolderDialogResult(app: ElectronApplication, path: string | null): Promise<void> {
  return app.evaluate((_electron, answer) => {
    ;(globalThis as unknown as MainHost).__bookReaderMainTest.setFolderDialogResult(answer)
  }, path)
}

export function coversDir(app: ElectronApplication): Promise<string> {
  return app.evaluate(() => (globalThis as unknown as MainHost).__bookReaderMainTest.coversDir())
}

export function libraryReads(app: ElectronApplication): Promise<number> {
  return app.evaluate(() => (globalThis as unknown as MainHost).__bookReaderMainTest.libraryReads())
}

// ---- driving the library ----------------------------------------------------------------

/** No book open, no folders: the dialog answers `dir`, then "Add a library folder" is clicked. */
export async function addFolderFromEmpty(
  app: ElectronApplication,
  window: Page,
  dir: string
): Promise<void> {
  await setFolderDialogResult(app, dir)
  await addFolderFromEmptyState(window).click()
}

/** The library is shown: the dialog answers `dir`, then "Add folder" is clicked. */
export async function addFolderFromLibrary(
  app: ElectronApplication,
  window: Page,
  dir: string
): Promise<void> {
  await setFolderDialogResult(app, dir)
  await addFolderButton(window).click()
}

/** Waits until the cards' titles are exactly `titles`, in that order. */
export async function expectCardTitles(window: Page, titles: string[], timeout = 10_000): Promise<void> {
  await expect.poll(() => cardTitles(window), { timeout }).toEqual(titles)
}

/**
 * Makes every book's cover: F-062 makes one only when a book's record opens, so this selects each
 * book, waits for its cover or error, and closes the record. Returns the final states, where 'shown'
 * is a cover image drawn in the record (the store keeps failures only). An empty list does not count:
 * right after the add-folder click the scan hasn't returned.
 */
export async function waitForAllCovers(
  window: Page,
  timeout = 20_000
): Promise<Array<{ fileName: string; cover: LibraryCoverState }>> {
  await expect
    .poll(
      async () => {
        const { books } = await libraryState(window)
        return books.length > 0 && (await bookCards(window).count()) === books.length
      },
      { timeout, message: 'the shelves show the scan' }
    )
    .toBe(true)
  const { books } = await libraryState(window)
  const drawn = new Set<string>()
  for (const { fileName } of books) {
    const stem = fileName.replace(/\.pdf$/i, '')
    const coverOf = async (): Promise<LibraryCoverState> => {
      const image = recordCover(window)
      const width = (await image.count()) === 0 ? 0 : await image.evaluate((el) => (el as unknown as { naturalWidth: number }).naturalWidth)
      if (width > 0) return 'shown'
      return (await libraryState(window)).books.find((b) => b.fileName === fileName)?.cover ?? 'loading'
    }
    await selectBook(window, bookCard(window, stem).first())
    await expect.poll(coverOf, { timeout, message: `the cover of ${stem}` }).not.toBe('loading')
    if ((await coverOf()) === 'shown') drawn.add(fileName)
    await closeRecord(window).click()
    await expect(record(window)).toHaveCount(0)
  }
  return (await libraryState(window)).books.map((b) => (drawn.has(b.fileName) ? { ...b, cover: 'shown' } : b))
}

/** Records every cover state each book has, from now on (the test hook, at every change of the page). */
export async function watchCovers(window: Page): Promise<void> {
  await window.evaluate(`(() => {
    const seen = {}
    window.__coverLog = seen
    const record = () => {
      window.__bookReaderTest.libraryState().books.forEach((book) => {
        const key = book.fileName.replace(/\\.pdf$/i, '')
        const value = book.cover
        const list = (seen[key] = seen[key] || [])
        if (list[list.length - 1] !== value) list.push(value)
      })
    }
    new MutationObserver(record).observe(document.body, {
      subtree: true, childList: true, attributes: true
    })
    record()
  })()`)
}

/** What `watchCovers` recorded: for each book's file name, its cover states in order. */
export function coverLog(window: Page): Promise<Record<string, string[]>> {
  return window.evaluate(`window.__coverLog || {}`) as Promise<Record<string, string[]>>
}

// ---- the saved files --------------------------------------------------------------------

/** `<covers dir>` file names (only `.webp` files and `.tmp` leftovers), sorted. */
export async function coverFiles(app: ElectronApplication): Promise<string[]> {
  try {
    return (await readdir(await coversDir(app))).sort()
  } catch {
    return []
  }
}

/** `<key>.<size>-<floor(mtimeMs)>.webp`, as the spec names a book's cover file. */
export async function expectedCoverName(bookPath: string): Promise<string> {
  const info = await stat(bookPath)
  return `${bookKey(bookPath)}.${info.size}-${Math.floor(info.mtimeMs)}.webp`
}

export { bookKey }

/** Every file under `root` (relative path → sha256 of its bytes). A missing root is {}. */
export async function snapshotTree(root: string): Promise<Record<string, string>> {
  const result: Record<string, string> = {}
  const walk = async (dir: string): Promise<void> => {
    let names: string[]
    try {
      names = await readdir(dir)
    } catch {
      return
    }
    for (const name of names) {
      const path = join(dir, name)
      const info = await stat(path)
      if (info.isDirectory()) await walk(path)
      else result[relative(root, path)] = createHash('sha256').update(await readFile(path)).digest('hex')
    }
  }
  await walk(root)
  return result
}

/** Hard links `source` to `target` (same drive), or copies it. */
export async function linkOrCopy(source: string, target: string): Promise<void> {
  try {
    await link(source, target)
  } catch {
    await copyFile(source, target)
  }
}

// ---- rail -------------------------------------------------------------------------------

/** Fails unless the rail is one column with every button inside it and nothing overflowing. */
export async function expectOneRowToolbar(window: Page, context: string): Promise<void> {
  const { header, items } = await toolbarLayout(window)
  expect(items.map((item) => item.label), `${context}: the Library button is in the rail`).toContain('Library')
  expect(header.scrollWidth, `${context}: nothing overflows sideways`).toBeLessThanOrEqual(header.clientWidth + 1)
  expect(header.scrollHeight, `${context}: nothing overflows down`).toBeLessThanOrEqual(header.clientHeight + 1)
  for (const item of items) {
    const what = `${context}: ${item.tag} "${item.label}"`
    expect(item.left, `${what}: left edge inside the rail`).toBeGreaterThanOrEqual(header.left - 1)
    expect(item.right, `${what}: right edge inside the rail`).toBeLessThanOrEqual(header.right + 1)
    expect(item.top, `${what}: top inside the rail`).toBeGreaterThanOrEqual(header.top - 1)
    expect(item.bottom, `${what}: bottom inside the rail`).toBeLessThanOrEqual(header.bottom + 1)
  }
  const centers = items.map((item) => item.centerX)
  expect(Math.max(...centers) - Math.min(...centers), `${context}: all buttons in one column`).toBeLessThanOrEqual(1)
}

// ---- memory -----------------------------------------------------------------------------

/**
 * Samples the summed working set of all the app's processes (MB) every `everyMs`, until stopped.
 * F-032 AC-6: `byType` holds the per-process split of each sample (same order as the samples).
 */
export function sampleWorkingSet(
  app: ElectronApplication,
  everyMs = 2000
): { stop(): Promise<number[]>; byType: WorkingSetByType[] } {
  const samples: number[] = []
  const byType: WorkingSetByType[] = []
  let stopped = false
  const take = async (): Promise<void> => {
    const sample = await workingSetByType(app)
    samples.push(sample.total)
    byType.push(sample.byType)
  }
  const loop = (async () => {
    while (!stopped) {
      await take()
      await new Promise((resolve) => setTimeout(resolve, everyMs))
    }
  })()
  return {
    byType,
    stop: async () => {
      stopped = true
      await loop
      await take()
      return samples
    }
  }
}

// ---- calls through the preload ----------------------------------------------------------

type CallName =
  | 'libraryRead'
  | 'libraryOpen'
  | 'libraryGetCover'
  | 'librarySaveCover'
  | 'libraryRemoveFolder'
  | 'libraryRestoreFolder'
  | 'patchSaved'
  | 'loadBookState'
  | 'removeRecent'
  | 'relocateBook'
  | 'setBookDirection'
  | 'setBookPageOffset'
  | 'saveBookTitle'
  | 'dataRestoreConfirm'

/**
 * Calls `window.bookReader[name](...args)` in the page and says whether it resolved or rejected.
 * `args` are JSON values, except `{ $bytes: [...] }` or `{ $webp: n }` (a Uint8Array of `n` bytes
 * that starts with RIFF....WEBP) or `{ $png: true }`, which become byte arrays in the page.
 */
export function callBridge(window: Page, name: CallName, args: unknown[]): Promise<'resolved' | 'rejected'> {
  return window.evaluate(
    async ({ method, values }) => {
      const api = (globalThis as unknown as Record<string, Record<string, (...a: unknown[]) => Promise<unknown>>>)
        .bookReader
      const revive = (value: unknown): unknown => {
        if (typeof value === 'object' && value !== null) {
          const v = value as Record<string, unknown>
          if (typeof v.$webp === 'number') {
            const bytes = new Uint8Array(v.$webp)
            bytes.set([0x52, 0x49, 0x46, 0x46], 0)
            bytes.set([0x57, 0x45, 0x42, 0x50], 8)
            return bytes
          }
          if (v.$png === true) {
            return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0])
          }
          if (Array.isArray(v.$bytes)) return new Uint8Array(v.$bytes as number[])
        }
        return value
      }
      try {
        await api[method](...values.map(revive))
        return 'resolved' as const
      } catch {
        return 'rejected' as const
      }
    },
    { method: name, values: args }
  )
}

// ---- a test's launches and folders ------------------------------------------------------

/**
 * Launches, library folders and user-data folders of one test file: `cleanup()` (in afterEach)
 * closes every app, then removes every folder it made.
 */
export function libraryScope() {
  const launches: LaunchedApp[] = []
  const folders: LibraryFolderFixture[] = []
  const userDirs: string[] = []
  return {
    launch: async (options?: Parameters<typeof launchApp>[0]): Promise<LaunchedApp> => {
      const launched = await launchApp(options)
      launches.push(launched)
      userDirs.push(launched.userDataDir)
      return launched
    },
    folder: async (files: Record<string, FolderFile> = {}): Promise<LibraryFolderFixture> => {
      const fixture = await makeLibraryFolder(files)
      folders.push(fixture)
      return fixture
    },
    cleanup: async (): Promise<void> => {
      for (const launched of launches.reverse()) await launched.close({ keepUserData: true })
      launches.length = 0
      for (const dir of userDirs) await rm(dir, { recursive: true, force: true })
      userDirs.length = 0
      for (const fixture of folders) await fixture.remove()
      folders.length = 0
    }
  }
}
