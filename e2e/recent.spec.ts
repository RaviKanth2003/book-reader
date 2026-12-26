import { expect, test, type Page } from '@playwright/test'
import { copyFile, readFile, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import {
  booksFolder,
  booksListing,
  bookStateFileName,
  expectCurrentPage,
  expectSavedPage,
  readBookState,
  readBookStateText,
  writeBookState
} from './helpers/book-state'
import { stubOpenDialog } from './helpers/dialog'
import { book, generated } from './helpers/fixtures'
import { bookIdentity } from './helpers/highlights-file'
import {
  addFolderButton,
  addFolderFromEmpty,
  bookCard,
  coversDir,
  expectedCoverName,
  libraryButton,
  libraryHeading,
  libraryScope,
  libraryState,
  expectRecentPage,
  openRecentBook,
  recentCard,
  recentCards,
  recentSection,
  recentWrapper,
  removeFromRecentButton,
  rescanButton,
  selectBook,
  waitForAllCovers
} from './helpers/library'
import { record, recordCover } from './helpers/record'
import { getOpenBook, openPath, setCurrentPage, toastTexts } from './helpers/open-book'
import { copyToTemp } from './helpers/reopen'
import { makeUserDataDir } from './helpers/launch'
import { continueButton } from './helpers/piles'
import { expectBlocked, writeStorageFile } from './helpers/saved'

const DEEPWORK = 'DeepWork.pdf'
const JAVA = 'java precisely.pdf'

const UNREADABLE = (name: string) =>
  `"${name}" couldn't be read. It may have been moved, deleted or opened by another program.`
const CHANGED = (name: string) =>
  `"${name}" has changed since you last read it, so it opened at the first page.`

const scope = libraryScope()
const tempDirs: string[] = []
test.afterEach(async () => {
  await scope.cleanup()
  for (const dir of tempDirs) await rm(dir, { recursive: true, force: true })
  tempDirs.length = 0
})

async function copyOf(source: string, name: string): Promise<string> {
  const copy = await copyToTemp(source, name)
  tempDirs.push(copy.dir)
  return copy.path
}

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** Turns to `page` and waits until the book's file holds it (the saver and main's save are done). */
async function turnAndSettle(window: Page, page: number, userDataDir: string, bookPath: string): Promise<void> {
  await setCurrentPage(window, page)
  await expectCurrentPage(window, page)
  await expectSavedPage(userDataDir, bookPath, page)
}

/** Opens the library over the open book and waits for its Recent section. */
async function showLibrary(window: Page): Promise<void> {
  await libraryButton(window).click()
  await expect(libraryHeading(window)).toBeVisible()
  await expect(recentSection(window)).toBeVisible()
}

test.describe('Recent books', () => {
  test('F012_AC2_recentOrderLabelsBarsAndClick', async () => {
    test.setTimeout(180_000)
    const folder = await scope.folder({ 'two-pages.pdf': generated('two-pages.pdf'), [DEEPWORK]: book(DEEPWORK) })
    const outside = await copyOf(generated('one-page.pdf'), 'one-page.pdf')
    const launched = await scope.launch()
    const { app, window } = launched
    await addFolderFromEmpty(app, window, folder.dir)
    await waitForAllCovers(window)

    // opened in the order A, B, C
    expect(await openPath(window, folder.path('two-pages.pdf'))).toBe('opened')
    expect(await openPath(window, folder.path(DEEPWORK))).toBe('opened')
    await turnAndSettle(window, 120, launched.userDataDir, folder.path(DEEPWORK))
    expect(await openPath(window, outside)).toBe('opened')
    await showLibrary(window)

    // C, B, A with their labels
    await expect
      .poll(async () => (await libraryState(window)).recent, { timeout: 10_000 })
      .toMatchObject([
        { fileName: 'one-page.pdf', page: 1, pageCount: 1, exists: true },
        { fileName: DEEPWORK, page: 120, pageCount: 190, exists: true },
        { fileName: 'two-pages.pdf', page: 1, pageCount: 2, exists: true }
      ])
    await expect(recentCards(window)).toHaveCount(3)
    await expectRecentPage(window, 'one-page', 1, 1)
    await expectRecentPage(window, 'DeepWork', 120, 190)
    await expectRecentPage(window, 'two-pages', 1, 2)
    // The book being read lies open with its page written beside it.
    await expect(window.locator('[data-reading-now]').getByText('Page 120 of 190', { exact: true })).toBeVisible()

    // a double-click on a Recent book opens it at its page
    await openRecentBook(window, 'DeepWork')
    await expect.poll(async () => (await getOpenBook(window))?.fileName, { timeout: 10_000 }).toBe(DEEPWORK)
    await expectCurrentPage(window, 120)

    // opening A moves it to the front
    await showLibrary(window)
    await openRecentBook(window, 'two-pages')
    await expect.poll(async () => (await getOpenBook(window))?.fileName, { timeout: 10_000 }).toBe('two-pages.pdf')
    await showLibrary(window)
    await expect
      .poll(async () => (await libraryState(window)).recent.map((entry) => entry.fileName), { timeout: 10_000 })
      .toEqual(['two-pages.pdf', DEEPWORK, 'one-page.pdf'])
    await expectRecentPage(window, 'two-pages', 1, 2)
    // "All books" lists the two library books once each: Recent cards are not counted there
    await expect(bookCard(window, 'DeepWork')).toHaveCount(1)
    await expectBlocked(app, 0)
  })

  test('F012_AC2_cap12OldestGoneButKeepsItsPage', async () => {
    test.setTimeout(240_000)
    const names = Array.from({ length: 13 }, (_, i) => `copy-${String(i + 1).padStart(2, '0')}.pdf`)
    const folder = await scope.folder(Object.fromEntries(names.map((name) => [name, generated('two-pages.pdf')])))
    const launched = await scope.launch()
    const { app, window } = launched
    await addFolderFromEmpty(app, window, folder.dir)
    await waitForAllCovers(window)

    // the first book is turned to its last page; then twelve others are opened after it
    expect(await openPath(window, folder.path(names[0] ?? ''))).toBe('opened')
    await turnAndSettle(window, 2, launched.userDataDir, folder.path(names[0] ?? ''))
    for (const name of names.slice(1)) expect(await openPath(window, folder.path(name))).toBe('opened')
    await showLibrary(window)

    await expect
      .poll(async () => (await libraryState(window)).recent.map((entry) => entry.fileName), { timeout: 10_000 })
      .toEqual([...names.slice(1)].reverse())
    await expect(recentCards(window)).toHaveCount(12)
    await expect(recentCard(window, 'copy-01')).toHaveCount(0)

    // the oldest book opens at its saved page: its file was never dropped
    expect(await readBookState(launched.userDataDir, folder.path(names[0] ?? ''))).toMatchObject({ page: 2 })
    expect(await openPath(window, folder.path(names[0] ?? ''))).toBe('opened')
    await expectCurrentPage(window, 2)
    await showLibrary(window)
    await expect(recentCards(window)).toHaveCount(12)
    await expect(recentCard(window, 'copy-01')).toHaveCount(1)
    await expect(recentCard(window, 'copy-02')).toHaveCount(0)
    await expectBlocked(app, 0)
  })

  test('B11_clickingTheMissingOpenBookStaysInTheLibraryWithAMessage', async () => {
    test.setTimeout(120_000)
    const java = await copyOf(book(JAVA), JAVA)
    const launched = await scope.launch()
    const { window, userDataDir } = launched

    expect(await openPath(window, java)).toBe('opened')
    await turnAndSettle(window, 50, userDataDir, java)
    await expectSavedPage(userDataDir, java, 50)
    // the open book's file moves away while it stays open
    await rm(java)
    await showLibrary(window)
    await expect(recentWrapper(window, 'java precisely').getByText('Missing', { exact: true })).toBeVisible()
    await expect
      .poll(async () => (await libraryState(window)).recent.find((entry) => entry.fileName === JAVA)?.exists, {
        timeout: 10_000
      })
      .toBe(false)

    await openRecentBook(window, 'java precisely')
    await expect
      .poll(() => toastTexts(window), { timeout: 10_000 })
      .toEqual([
        `"java precisely" can't be found at its old place. It is still open; reopen it from its new folder to keep reading there.`
      ])
    // the library stays; the book is still open
    await expect(libraryHeading(window)).toBeVisible()
    expect((await libraryState(window)).shown).toBe(true)
    expect((await getOpenBook(window))?.fileName).toBe(JAVA)
  })

  test('F012_AC3_missingBadgeMessageAndRemoveKeepsFile', async () => {
    test.setTimeout(120_000)
    const java = await copyOf(book(JAVA), JAVA)
    const launched = await scope.launch()
    const { app, window, userDataDir } = launched

    expect(await openPath(window, java)).toBe('opened')
    await turnAndSettle(window, 50, userDataDir, java)
    expect(await openPath(window, generated('one-page.pdf'))).toBe('opened')
    await expectSavedPage(userDataDir, java, 50)
    // one-page.pdf's file is written by the same atomic save: wait for it, so the baseline
    // listing is not taken while its .tmp file exists
    await expectSavedPage(userDataDir, generated('one-page.pdf'), 1)
    const bytes = await readBookStateText(userDataDir, java)
    const listing = await booksListing(userDataDir)
    await rm(java)
    await showLibrary(window)

    // the deleted book: a Missing badge, still clickable
    const wrapper = recentWrapper(window, 'java precisely')
    await expect(wrapper).toBeVisible()
    await expect(wrapper.getByText('Missing', { exact: true })).toBeVisible()
    // a lying book says its page in its accessible name
    await expect(recentCard(window, 'java precisely')).toHaveAttribute('aria-label', /page 50 of 119, missing$/i)
    await expect
      .poll(async () => (await libraryState(window)).recent.find((entry) => entry.fileName === JAVA)?.exists, {
        timeout: 10_000
      })
      .toBe(false)
    await openRecentBook(window, 'java precisely')
    await expect.poll(() => toastTexts(window), { timeout: 10_000 }).toEqual([UNREADABLE(JAVA)])
    expect((await getOpenBook(window))?.fileName).toBe('one-page.pdf')

    // "Remove from recent" is reachable with Tab and removes only the card
    const remove = removeFromRecentButton(record(window))
    await selectBook(window, recentCard(window, 'java precisely'))
    await recentCard(window, 'java precisely').focus()
    for (let presses = 0; presses < 8; presses++) {
      if (await remove.evaluate((el) => el === el.ownerDocument.activeElement)) break
      await window.keyboard.press('Tab')
    }
    await expect(remove).toBeFocused()
    await window.keyboard.press('Enter')

    await expect(recentCards(window)).toHaveCount(1)
    await expect(recentCard(window, 'java precisely')).toHaveCount(0)
    expect((await libraryState(window)).recent.map((entry) => entry.fileName)).toEqual(['one-page.pdf'])
    expect(await readBookStateText(userDataDir, java)).toBe(bytes)
    expect(await booksListing(userDataDir)).toEqual(listing)
    await expectBlocked(app, 0)
  })

  test('F012_AC3_replacedFileOpensPageOneToastOldFileKept', async () => {
    test.setTimeout(120_000)
    const java = await copyOf(book(JAVA), JAVA)
    const launched = await scope.launch()
    const { app, window, userDataDir } = launched

    expect(await openPath(window, java)).toBe('opened')
    await turnAndSettle(window, 50, userDataDir, java)
    expect(await openPath(window, generated('one-page.pdf'))).toBe('opened')
    await expectSavedPage(userDataDir, java, 50)
    const oldBytes = await readBookStateText(userDataDir, java)
    expect(oldBytes).not.toBeNull()

    // the copy is replaced by another book under the same name, then opened with the dialog
    await copyFile(generated('one-page.pdf'), java)
    await stubOpenDialog(app, java)
    await window.keyboard.press('Control+o')

    await expect.poll(async () => (await getOpenBook(window))?.fileName, { timeout: 10_000 }).toBe(JAVA)
    await expectCurrentPage(window, 1)
    await expect.poll(() => toastTexts(window), { timeout: 10_000 }).toEqual([CHANGED(JAVA)])

    // after the first page save: the old file is kept aside unchanged, the new one holds the new identity
    const key = bookStateFileName(java).replace('.json', '')
    await expect
      .poll(async () => (await booksListing(userDataDir)).filter((name) => /\.changed-\d{8}-\d{6}\.json$/.test(name)), {
        timeout: 10_000
      })
      .toHaveLength(1)
    const aside = (await booksListing(userDataDir)).find((name) => name.startsWith(`${key}.changed-`)) ?? ''
    expect(await readFile(join(booksFolder(userDataDir), aside), 'utf8')).toBe(oldBytes)
    await expect
      .poll(() => readBookState(userDataDir, java), { timeout: 10_000 })
      .toEqual({ schemaVersion: 1, book: await bookIdentity(java), page: 1, direction: null, pageOffset: 0, bookmarks: [], shelfIds: [] })
    await expectBlocked(app, 0)
  })

  test('F012_AC3_reopenOfReplacedFileShowsOnlyF026Toast', async () => {
    test.setTimeout(120_000)
    const java = await copyOf(book(JAVA), JAVA)
    const first = await scope.launch()

    expect(await openPath(first.window, java)).toBe('opened')
    await turnAndSettle(first.window, 50, first.userDataDir, java)
    await first.close({ keepUserData: true })
    await copyFile(generated('one-page.pdf'), java)

    const second = await scope.launch({ userDataDir: first.userDataDir, reload: false })

    // D20: the start shows the Library and opens nothing; the reader opens the changed book from
    // its Recent card: page 1 and its own toast, not a second one from the book state
    await expect(libraryHeading(second.window)).toBeVisible()
    expect(await getOpenBook(second.window)).toBeNull()
    await expect(recentCards(second.window).first()).toHaveAttribute('data-file-stem', JAVA.replace(/\.pdf$/, ''))
    await openRecentBook(second.window, 'java precisely')
    await expect.poll(() => toastTexts(second.window), { timeout: 15_000 }).toEqual([CHANGED(JAVA)])
    await expectCurrentPage(second.window, 1)
    await pause(1500)
    expect(await toastTexts(second.window)).toEqual([CHANGED(JAVA)])
    await expect
      .poll(async () => (await booksListing(first.userDataDir)).filter((name) => name.includes('.changed-')), {
        timeout: 10_000
      })
      .toHaveLength(1)
    await expectBlocked(second.app, 0)
  })

  test('F012_backlog_undecodableCachedCoverIsMadeAgain', async () => {
    test.setTimeout(120_000)
    const folder = await scope.folder({ 'two-pages.pdf': generated('two-pages.pdf') })
    const launched = await scope.launch()
    const { app, window } = launched
    await addFolderFromEmpty(app, window, folder.dir)
    await waitForAllCovers(window)

    const coverFile = join(await coversDir(app), await expectedCoverName(folder.path('two-pages.pdf')))
    await expect.poll(() => existsSync(coverFile), { timeout: 10_000 }).toBe(true)
    const isWebp = async (): Promise<boolean> => {
      const bytes = await readFile(coverFile)
      return (
        bytes.length > 12 &&
        bytes.subarray(0, 4).toString('latin1') === 'RIFF' &&
        bytes.subarray(8, 12).toString('latin1') === 'WEBP'
      )
    }
    expect(await isWebp()).toBe(true)

    // the cached file can't be decoded; a rescan shows the card again
    await writeFile(coverFile, Buffer.from('this is not an image '.repeat(8)))
    expect(await isWebp()).toBe(false)
    await rescanButton(window).click()

    await selectBook(window, bookCard(window, 'two-pages'))
    await expect
      .poll(() => recordCover(window).evaluate((el) => (el as unknown as { naturalWidth: number }).naturalWidth), {
        timeout: 15_000
      })
      .toBeGreaterThan(0)
    await expect.poll(isWebp, { timeout: 15_000 }).toBe(true)
    await expectBlocked(app, 0)
  })

  // A share path on this PC that isn't there: nothing outside is contacted. Catches: a share book
  // nobody looked at drawn as "Can't be read", and a gone one that never shows Missing (no Relocate).
  test('F012_backlog_goneShareBookIsPlainThenMissingAfterOpening', async () => {
    test.setTimeout(120_000)
    const share = '\\\\127.0.0.1\\book-reader-no-such-share\\far.pdf'
    const userDataDir = await makeUserDataDir()
    await writeStorageFile(
      userDataDir,
      'session.json',
      JSON.stringify({ schemaVersion: 1, lastBook: null, recentBooks: [{ path: share, openedAt: '2026-11-20T10:00:00.000Z' }] })
    )
    const { app, window } = await scope.launch({ userDataDir })
    const card = window.locator('[data-recent-card]')
    const body = window.locator('[data-record-body]')
    await expect(card).toHaveCount(1, { timeout: 15_000 })

    await card.locator('[data-book-card]').click()
    await expect(body).toBeVisible()
    // the cover was asked for and stays plain: no error, and no endless shimmer
    await expect(body.locator('[data-record-shimmer="cover"]')).toHaveCount(0)
    await expect(window.getByText("Can't be read")).toHaveCount(0)
    await expect(window.getByText('Missing', { exact: true })).toHaveCount(0)

    await body.locator('[data-record-main]').click()

    await expect(card.getByText('Missing', { exact: true })).toBeVisible({ timeout: 30_000 })
    expect(await toastTexts(window)).toEqual([UNREADABLE('far.pdf')])
    await expect(body.getByRole('button', { name: 'Relocate book…' })).toBeVisible()
    await expectBlocked(app, 0)
  })

  test('F021_Backlog_openAFileButtonAndRecentWithoutFolders', async () => {
    test.setTimeout(120_000)
    // no library folders, no book open, one recent book (named in session.json before launch)
    const userDataDir = await makeUserDataDir()
    await writeStorageFile(
      userDataDir,
      'session.json',
      JSON.stringify({
        schemaVersion: 1,
        lastBook: null,
        recentBooks: [{ path: generated('one-page.pdf'), openedAt: '2026-11-20T10:00:00.000Z' }]
      })
    )
    const launched = await scope.launch({ userDataDir })
    const { app, window } = launched

    // the library shows, with its Recent row, and "Open a file" (not "Open a book") in the header
    await expect(libraryHeading(window)).toBeVisible()
    await expect(recentSection(window)).toBeVisible()
    await expect(recentCards(window)).toHaveCount(1)
    await expect(recentCard(window, 'one-page')).toHaveCount(1)
    await expect(window.getByRole('button', { name: 'Open a file', exact: true })).toHaveCount(1)
    await expect(window.getByRole('button', { name: 'Open a book', exact: true })).toHaveCount(0)
    // the way to add a folder stands in the same header
    await expect(addFolderButton(window)).toBeVisible()
    await expect(window.getByText('Your shelf is empty.', { exact: true })).toHaveCount(0)
    await expect(window.getByText('Pick a book to start reading')).toHaveCount(0)
    // "Open a file" still shows the file dialog
    await stubOpenDialog(app, generated('one-page.pdf'))
    await window.getByRole('button', { name: 'Open a file', exact: true }).click()
    await expect.poll(async () => (await getOpenBook(window))?.fileName, { timeout: 10_000 }).toBe('one-page.pdf')
    await expectBlocked(app, 0)
  })

  test('ADV12_startFocusesFirstRecentCardAndEnterOpensIt', async () => {
    test.setTimeout(120_000)
    const userDataDir = await makeUserDataDir()
    await writeStorageFile(
      userDataDir,
      'session.json',
      JSON.stringify({
        schemaVersion: 1,
        lastBook: null,
        recentBooks: [{ path: book(JAVA), openedAt: '2026-11-20T10:00:00.000Z' }]
      })
    )
    // a multi-page book with a saved page: Enter must open it there, not on page 1
    await writeBookState(userDataDir, book(JAVA), 40)
    const { app, window } = await scope.launch({ userDataDir })
    await expect(recentCards(window)).toHaveCount(1)
    // F-069: the first focus is Continue reading
    await expect(continueButton(window)).toBeFocused()
    await window.keyboard.press('Enter')
    await expect.poll(async () => (await getOpenBook(window))?.fileName, { timeout: 10_000 }).toBe(JAVA)
    await expectCurrentPage(window, 40)
    await expectBlocked(app, 0)
  })

  test('F021_Backlog_noFoldersAndNoRecentBooksStillShowsEmptyState', async () => {
    const { window } = await scope.launch()

    await expect(window.getByText('Your shelf is empty.', { exact: true })).toBeVisible()
    await expect(window.getByRole('button', { name: 'Open a file', exact: true })).toHaveCount(1)
    await expect(window.getByRole('button', { name: 'Open a book', exact: true })).toHaveCount(0)
    await expect(recentSection(window)).toHaveCount(0)
  })
})
