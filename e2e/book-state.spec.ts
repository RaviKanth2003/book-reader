import { expect, test, type Page } from '@playwright/test'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import {
  booksDir,
  booksFolder,
  booksListing,
  bookStateFileName,
  expectCurrentPage,
  expectSavedPage,
  readBookState,
  readBookStateText,
  SAVED_FOR_SURE_MS,
  writeBookState
} from './helpers/book-state'
import { stubOpenDialog } from './helpers/dialog'
import { dropFiles } from './helpers/drop'
import { book } from './helpers/fixtures'
import { bookIdentity } from './helpers/highlights-file'
import { logLines, logText, makeUserDataDir, secondLaunch, storageFolder } from './helpers/launch'
import {
  addFolderFromEmpty,
  bookCard,
  callBridge,
  libraryButton,
  libraryHeading,
  libraryScope,
  recentCards,
  snapshotTree
} from './helpers/library'
import { getOpenBook, openPath, setCurrentPage, toastTexts } from './helpers/open-book'
import { copyToTemp, killApp, readLastBook, readSession } from './helpers/reopen'
import { expectBlocked, writeStorageFile } from './helpers/saved'

const DEEPWORK = 'DeepWork.pdf'
const JAVA = 'java precisely.pdf'
const BUDDHA = 'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf'
const SPRING = 'Build+Your+API+with+Spring.pdf'

const CORRUPT_TOAST = (name: string) =>
  `Couldn't read the reading position and bookmarks for "${name}". They were kept aside and the book opens at the first page.`
const SAVE_FAILED_TOAST = (name: string) =>
  `Couldn't save the reading position and bookmarks for "${name}". Book Reader will keep trying.`

const scope = libraryScope()
const tempDirs: string[] = []
test.afterEach(async () => {
  await scope.cleanup()
  for (const dir of tempDirs) await rm(dir, { recursive: true, force: true })
  tempDirs.length = 0
})

/** A copy of a fixture under its own name in a new temp folder; the test may delete or replace it. */
async function copyOf(name: string): Promise<string> {
  const copy = await copyToTemp(book(name), name)
  tempDirs.push(copy.dir)
  return copy.path
}

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Turns to `page` and waits until F-026's saver and main's file save have written it: the book's
 * file holds `page`. Without `saved` (a file that is never written) it waits a fixed time instead.
 */
async function turnAndSettle(
  window: Page,
  page: number,
  saved?: { userDataDir: string; bookPath: string }
): Promise<void> {
  await setCurrentPage(window, page)
  await expectCurrentPage(window, page)
  if (saved === undefined) await pause(SAVED_FOR_SURE_MS)
  else await expectSavedPage(saved.userDataDir, saved.bookPath, page)
}

test.describe('reading progress: every route opens at the saved page', () => {
  test('F012_AC1_booksDirHookIsTheStorageFolder', async () => {
    const launched = await scope.launch()
    expect(await booksDir(launched.app)).toBe(join(storageFolder(launched.userDataDir), 'books'))
    await expectBlocked(launched.app, 0)
  })

  test('F012_AC1_everyRouteOpensAtTheSavedPage', async () => {
    test.setTimeout(240_000)
    const folder = await scope.folder({ [DEEPWORK]: book(DEEPWORK), [JAVA]: book(JAVA) })
    const deepWork = folder.path(DEEPWORK)
    const java = folder.path(JAVA)
    const launched = await scope.launch()
    const { app, window } = launched
    await addFolderFromEmpty(app, window, folder.dir)

    // DeepWork to page 120, then java precisely to page 50
    expect(await openPath(window, deepWork)).toBe('opened')
    await turnAndSettle(window, 120, { userDataDir: launched.userDataDir, bookPath: deepWork })
    expect(await openPath(window, java)).toBe('opened')
    expect(await getOpenBook(window)).toMatchObject({ fileName: JAVA, currentPage: 1 })
    await turnAndSettle(window, 50, { userDataDir: launched.userDataDir, bookPath: java })

    const identity = await bookIdentity(deepWork)
    const routes: Array<{ name: string; run: () => Promise<void> }> = [
      {
        name: 'file dialog',
        run: async () => {
          await stubOpenDialog(app, deepWork)
          await window.keyboard.press('Control+o')
        }
      },
      {
        name: 'library card',
        run: async () => {
          await libraryButton(window).click()
          await bookCard(window, 'DeepWork').click()
        }
      },
      {
        name: 'Recent card',
        run: async () => {
          await libraryButton(window).click()
          await window
            .locator('[data-recent-books] [data-book-card]')
            .and(window.locator('[data-file-stem="DeepWork"]'))
            .click()
        }
      },
      { name: 'drop', run: () => dropFiles(launched, [deepWork]) },
      { name: 'second launch', run: () => secondLaunch(launched, [deepWork]) }
    ]
    for (const route of routes) {
      // the other book is open on its own page, so the route really switches books
      expect(['opened', 'unchanged'], `${route.name}: java opens`).toContain(await openPath(window, java))
      await expectCurrentPage(window, 50)
      await route.run()
      await expect
        .poll(async () => (await getOpenBook(window))?.fileName, { message: `${route.name}: switched`, timeout: 10_000 })
        .toBe(DEEPWORK)
      await expectCurrentPage(window, 120)
      // the open patch is sent after currentPage is set: the file still says 120
      await pause(SAVED_FOR_SURE_MS)
      expect(await readBookState(launched.userDataDir, deepWork), `${route.name}: file`).toEqual({
        schemaVersion: 1,
        book: identity,
        page: 120,
        direction: null,
        pageOffset: 0,
        bookmarks: []
      })
    }
    // java kept its own page all along
    expect(await openPath(window, java)).toBe('opened')
    await expectCurrentPage(window, 50)
    await expectBlocked(app, 0)
  })

  test('F012_AC1_turnThenOpenOtherWithin100msKeepsTurnedPage', async () => {
    test.setTimeout(120_000)
    const deepWork = await copyOf(DEEPWORK)
    const java = await copyOf(JAVA)
    const launched = await scope.launch()
    const { app, window } = launched

    expect(await openPath(window, deepWork)).toBe('opened')
    await turnAndSettle(window, 10, { userDataDir: launched.userDataDir, bookPath: deepWork })
    // a page turn and the other book's open in one go: well inside the saver's 300 ms
    const outcome = await window.evaluate(
      async ({ other }) => {
        const hook = (globalThis as unknown as { __bookReaderTest: { setCurrentPage(n: number): void; openPath(p: string): Promise<string> } }).__bookReaderTest
        hook.setCurrentPage(77)
        return hook.openPath(other)
      },
      { other: java }
    )
    expect(outcome).toBe('opened')
    expect(await getOpenBook(window)).toMatchObject({ fileName: JAVA, currentPage: 1 })

    await expectSavedPage(launched.userDataDir, deepWork, 77)
    expect(await openPath(window, deepWork)).toBe('opened')
    await expectCurrentPage(window, 77)
    await expectBlocked(app, 0)
  })

  test('F012_AC1_killAfterTurnReopensAtPageAndOtherBookKeepsItsPage', async () => {
    test.setTimeout(120_000)
    const deepWork = await copyOf(DEEPWORK)
    const java = await copyOf(JAVA)
    const first = await scope.launch()

    expect(await openPath(first.window, java)).toBe('opened')
    await turnAndSettle(first.window, 50, { userDataDir: first.userDataDir, bookPath: java })
    expect(await openPath(first.window, deepWork)).toBe('opened')
    await turnAndSettle(first.window, 120, { userDataDir: first.userDataDir, bookPath: deepWork })
    await killApp(first.app)
    await first.close({ keepUserData: true })

    const second = await scope.launch({ userDataDir: first.userDataDir, reload: false })
    // D20: the start shows the Library; the reader opens the last book again, at its saved page
    expect(await openPath(second.window, deepWork)).toBe('opened')
    await expect
      .poll(async () => getOpenBook(second.window), { timeout: 15_000 })
      .toMatchObject({ fileName: DEEPWORK, currentPage: 120 })
    // the other book shows its page
    expect(await openPath(second.window, java)).toBe('opened')
    await expectCurrentPage(second.window, 50)
    expect(await readBookState(first.userDataDir, java)).toMatchObject({ page: 50, book: await bookIdentity(java) })
    await expectBlocked(second.app, 0)
  })

  test('F012_AC1_v02SessionWithoutBooksFolderWritesBooksFile', async () => {
    test.setTimeout(120_000)
    const deepWork = await copyOf(DEEPWORK)
    const identity = await bookIdentity(deepWork)
    const userDataDir = await makeUserDataDir()
    const lastBook = {
      path: deepWork,
      page: 120,
      pageCount: identity.pageCount,
      fingerprint: identity.fingerprint,
      fileSize: identity.fileSize
    }
    await writeStorageFile(userDataDir, 'session.json', JSON.stringify({ schemaVersion: 1, lastBook }))
    expect(await booksListing(userDataDir)).toEqual([])

    const launched = await scope.launch({ userDataDir, reload: false })

    // D20: the start shows the Library and opens nothing, but the v0.2 page is kept: main writes
    // the book's file from `lastBook` at start (no page turned) and lists the book first in Recent.
    await expect
      .poll(() => readBookState(userDataDir, deepWork), { timeout: 10_000 })
      .toEqual({ schemaVersion: 1, book: identity, page: 120, direction: null, pageOffset: 0, bookmarks: [] })
    await expect(libraryHeading(launched.window)).toBeVisible()
    expect(await getOpenBook(launched.window)).toBeNull()
    await expect(recentCards(launched.window).first()).toHaveAttribute('data-file-stem', DEEPWORK.replace(/\.pdf$/i, ''))
    // the reader opens it from its Recent card, at the session's page
    await recentCards(launched.window).first().click()
    await expect
      .poll(async () => getOpenBook(launched.window), { timeout: 15_000 })
      .toMatchObject({ fileName: DEEPWORK, currentPage: 120 })
    expect(await readBookState(userDataDir, deepWork)).toEqual({
      schemaVersion: 1,
      book: identity,
      page: 120,
      direction: null,
      pageOffset: 0,
      bookmarks: []
    })
    await expectBlocked(launched.app, 0)
  })
})

test.describe('reading progress: damaged, newer and failing files', () => {
  test('F012_AC4_damagedFileKeptAsideToastPageOne', async () => {
    test.setTimeout(120_000)
    const buddha = await copyOf(BUDDHA)
    const deepWork = await copyOf(DEEPWORK)
    const userDataDir = await makeUserDataDir()
    await writeBookState(userDataDir, buddha, 1, { raw: '{broken' })
    await writeBookState(userDataDir, deepWork, 9)
    const launched = await scope.launch({ userDataDir })
    const { app, window } = launched

    expect(await openPath(window, buddha)).toBe('opened')

    await expectCurrentPage(window, 1)
    await expect.poll(() => toastTexts(window), { timeout: 10_000 }).toEqual([CORRUPT_TOAST(BUDDHA)])
    const listing = await booksListing(userDataDir)
    const aside = listing.filter((name) => /\.corrupt-\d{8}-\d{6}\.json$/.test(name))
    expect(aside).toHaveLength(1)
    expect(aside[0]?.startsWith(`${bookStateFileName(buddha).replace('.json', '')}.corrupt-`)).toBe(true)
    expect(await readFile(join(booksFolder(userDataDir), aside[0] ?? ''), 'utf8')).toBe('{broken')

    // another book's position is unaffected
    expect(await openPath(window, deepWork)).toBe('opened')
    await expectCurrentPage(window, 9)
    expect((await toastTexts(window)).filter((text) => text !== CORRUPT_TOAST(BUDDHA))).toEqual([])
    await expectBlocked(app, 0)
  })

  test('B11_damagedRecentFileAndToastWaitUntilItsBookOpens', async () => {
    test.setTimeout(120_000)
    const buddha = await copyOf(BUDDHA)
    const userDataDir = await makeUserDataDir()
    await writeStorageFile(
      userDataDir,
      'session.json',
      JSON.stringify({ schemaVersion: 1, lastBook: null, recentBooks: [{ path: buddha, openedAt: '2026-11-20T10:00:00.000Z' }] })
    )
    await writeBookState(userDataDir, buddha, 1, { raw: '{broken' })
    // no test reload: the first page load is the one that browses the library, as for the reader
    const { app, window } = await scope.launch({ userDataDir, reload: false })

    // only browsing the library: the damaged file is left for the book's open, and no toast
    const corrupt = async (): Promise<string[]> =>
      (await booksListing(userDataDir)).filter((name) => /\.corrupt-\d{8}-\d{6}\.json$/.test(name))
    await expect(recentCards(window)).toHaveCount(1)
    await pause(1_000)
    expect(await toastTexts(window)).toEqual([])
    expect(await corrupt()).toEqual([])

    // opening the book keeps the file aside and shows the toast
    expect(await openPath(window, buddha)).toBe('opened')
    await expectCurrentPage(window, 1)
    await expect.poll(() => toastTexts(window), { timeout: 10_000 }).toEqual([CORRUPT_TOAST(BUDDHA)])
    await expect.poll(corrupt, { timeout: 10_000 }).toHaveLength(1)
    await expectBlocked(app, 0)
  })

  test('F012_AC4_newerVersionUsesPageNeverWrites', async () => {
    test.setTimeout(120_000)
    const buddha = await copyOf(BUDDHA)
    const userDataDir = await makeUserDataDir()
    const bytes = await writeBookState(userDataDir, buddha, 30, { schemaVersion: 999 })
    const launched = await scope.launch({ userDataDir })
    const { app, window } = launched

    expect(await openPath(window, buddha)).toBe('opened')
    await expectCurrentPage(window, 30)

    await turnAndSettle(window, 31)
    await turnAndSettle(window, 40)
    expect(await readBookStateText(userDataDir, buddha)).toBe(bytes)
    expect(await booksListing(userDataDir)).toEqual([bookStateFileName(buddha)])
    await expectBlocked(app, 0)
  })

  test('F012_AC4_saveFailedToastOncePerBook', async () => {
    test.setTimeout(120_000)
    const buddha = await copyOf(BUDDHA)
    const userDataDir = await makeUserDataDir()
    // the temp file of the save is a folder, so every save of this book fails
    await mkdir(join(booksFolder(userDataDir), `${bookStateFileName(buddha)}.tmp`), {
      recursive: true
    })
    const launched = await scope.launch({ userDataDir })
    const { app, window } = launched

    expect(await openPath(window, buddha)).toBe('opened')
    await expect.poll(() => toastTexts(window), { timeout: 10_000 }).toEqual([SAVE_FAILED_TOAST(BUDDHA)])

    // many page turns, each long enough to be a save of its own
    for (const page of [2, 3, 4, 5, 6]) {
      await setCurrentPage(window, page)
      await pause(450)
    }
    // reading continues, and still one toast
    await expectCurrentPage(window, 6)
    expect(await toastTexts(window)).toEqual([SAVE_FAILED_TOAST(BUDDHA)])
    expect(await readBookStateText(userDataDir, buddha)).toBeNull()
    await expectBlocked(app, 0)
  })

  test('F012_AC4_badCallsRejectNothingChanges', async () => {
    test.setTimeout(120_000)
    const buddha = await copyOf(BUDDHA)
    const launched = await scope.launch()
    const { window, userDataDir } = launched

    expect(await openPath(window, buddha)).toBe('opened')
    await turnAndSettle(window, 12, { userDataDir, bookPath: buddha })
    const unchosen = book(SPRING)
    const unchosenIdentity = { path: unchosen, fingerprint: 'fp', pageCount: 106, fileSize: 1000 }
    const booksBefore = await snapshotTree(booksFolder(userDataDir))
    await expect.poll(() => readLastBook(userDataDir), { timeout: 10_000 }).toMatchObject({ path: buddha, page: 12 })
    const sessionBefore = await readSession(userDataDir)
    expect(Object.keys(booksBefore)).toHaveLength(1)
    const refusedLines = async (): Promise<string[]> =>
      (await logLines(launched, '[book-state]')).filter((line) => line.includes('refused'))
    expect(await refusedLines()).toEqual([])

    expect(await callBridge(window, 'loadBookState', [unchosenIdentity])).toBe('rejected')
    expect(await callBridge(window, 'loadBookState', [5])).toBe('rejected')
    expect(await callBridge(window, 'removeRecent', [5])).toBe('rejected')

    // one log line each, naming the channel
    await expect.poll(async () => (await refusedLines()).length, { timeout: 10_000 }).toBe(3)
    const lines = await refusedLines()
    expect(lines.filter((line) => line.includes('book-state:load'))).toHaveLength(2)
    expect(lines.filter((line) => line.includes('recent:remove'))).toHaveLength(1)
    // nothing changed, and no path in main.log
    await pause(500)
    expect(await snapshotTree(booksFolder(userDataDir))).toEqual(booksBefore)
    expect(await readSession(userDataDir)).toEqual(sessionBefore)
    expect(await getOpenBook(window)).toMatchObject({ fileName: BUDDHA, currentPage: 12 })
    const log = await logText(launched)
    expect(log).not.toContain('Build+Your+API')
    expect(log).not.toContain(unchosen)
    await expectBlocked(launched.app, 0)
  })
})
