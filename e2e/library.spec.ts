import { expect, test, type Page } from '@playwright/test'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { generated } from './helpers/fixtures'
import { makeUserDataDir, storageFolder } from './helpers/launch'
import {
  EMPTY_MESSAGE,
  UNREACHABLE_MESSAGE,
  ac1Files,
  addFolderFromEmpty,
  addFolderFromEmptyState,
  addFolderFromLibrary,
  bookCards,
  cardTitles,
  expectCardTitles,
  libraryHeading,
  libraryScope,
  libraryState,
  openBookFromLibrary,
  openRecentBook,
  recentCard,
  removeFolderButtons,
  rescanButton,
  setFolderDialogResult,
  snapshotTree,
  waitForAllCovers
} from './helpers/library'
import { folderShelves } from './helpers/piles'
import { getOpenBook, openPath, toastTexts } from './helpers/open-book'
import { expectBlocked } from './helpers/saved'
import { readSettingsFile } from './helpers/settings'

const HEADING = 'Your shelf is empty.'
const ONE = generated('one-page.pdf')
const TWO = generated('two-pages.pdf')
const RTL = generated('rtl.pdf')
const THEMES = ['light', 'sepia', 'dark']
/** ADV-04: the message after "Remove folder" (the folder's own name, not its whole path). */
const removedMessage = (dir: string): string =>
  `Removed "${basename(dir)}" from the library. Your files were not deleted.`
const undoButton = (window: Page) => window.getByRole('button', { name: 'Undo', exact: true })

const scope = libraryScope()
test.afterEach(async () => {
  await scope.cleanup()
})

/** The library folders in settings.json (main's own field), once saved. */
const savedFolders = (userDataDir: string) => async (): Promise<unknown> =>
  (await readSettingsFile(userDataDir))?.['libraryFolders']

/** Each folder shelf's count line, in folder order (Margin's "All books (n)"). */
const shelfCounts = (window: Page) => folderShelves(window).locator('[data-shelf-count]')

/** Rescan on an empty folder's own shelf (the heading line has another). */
const shelfRescan = (window: Page) =>
  window.locator('[data-board-message]').getByRole('button', { name: 'Rescan', exact: true })

/** Hides the library by opening a book, then shows it again with Ctrl+L. */
async function showAgain(window: Page): Promise<void> {
  expect(await openPath(window, ONE)).toBe('opened')
  await expect.poll(async () => (await libraryState(window)).shown).toBe(false)
  await window.keyboard.press('Control+l')
  await expect.poll(async () => (await libraryState(window)).shown).toBe(true)
}

test.describe('library', () => {
  test('F011_AC1_noFoldersEmptyStateWithAddFolderButton', async () => {
    const { app, window } = await scope.launch()

    // F-001's empty state, with a second button
    await expect(window.getByText(HEADING)).toBeVisible()
    await expect(window.getByRole('button', { name: 'Open a file', exact: true })).toHaveCount(1)
    await expect(window.getByText('or drop a PDF here')).toBeVisible()
    await expect(addFolderFromEmptyState(window)).toHaveCount(1)
    await expect(addFolderFromEmptyState(window)).toBeVisible()
    expect(await libraryState(window)).toMatchObject({ shown: true, folders: [], books: [] })

    // a cancelled dialog changes nothing
    await setFolderDialogResult(app, null)
    await addFolderFromEmptyState(window).click()
    await expect(window.getByText(HEADING)).toBeVisible()
    expect((await libraryState(window)).folders).toEqual([])
    await expectBlocked(app, 0)
  })

  test('F011_AC1_addFolderListsSortedCards', async () => {
    test.setTimeout(60_000)
    const folder = await scope.folder(ac1Files({ one: ONE, two: TWO, rtl: RTL }))
    const { app, window, userDataDir } = await scope.launch()

    await addFolderFromEmpty(app, window, folder.dir)

    // the library replaces the empty state: heading, the folder, "All books (3)"
    await expect(libraryHeading(window)).toBeVisible()
    await expect(shelfCounts(window)).toHaveText([/^3 books/])
    await expectCardTitles(window, ['a', 'B', 'c'])
    expect((await libraryState(window)).folders).toEqual([folder.dir])
    // the folder's path is shown (middle-truncated at most: its start and end are there)
    const text = await window.evaluate(`document.body.innerText`) as string
    expect(text).toContain(folder.dir.slice(0, 8))
    expect(text).toContain(folder.dir.slice(-6))
    // the text file and the "shortcut" are not books
    expect(await cardTitles(window)).not.toContain('notes')
    expect(await cardTitles(window)).not.toContain('shortcut')
    await expect(window.getByText(HEADING)).toHaveCount(0)

    // settings.json holds the folder
    await expect.poll(savedFolders(userDataDir), { timeout: 5000 }).toEqual([folder.dir])
    await expectBlocked(app, 0)
  })

  test('F011_AC1_libraryReturnsAfterRestart', async () => {
    test.setTimeout(60_000)
    const folder = await scope.folder(ac1Files({ one: ONE, two: TWO, rtl: RTL }))
    const first = await scope.launch()
    await addFolderFromEmpty(first.app, first.window, folder.dir)
    await expectCardTitles(first.window, ['a', 'B', 'c'])
    await expect.poll(savedFolders(first.userDataDir), { timeout: 5000 }).toEqual([folder.dir])
    await first.close({ keepUserData: true })

    // no book was opened, so there is nothing to reopen: the same library is shown
    const second = await scope.launch({ userDataDir: first.userDataDir })
    await expectCardTitles(second.window, ['a', 'B', 'c'])
    expect(await getOpenBook(second.window)).toBeNull()
    expect(await libraryState(second.window)).toMatchObject({ shown: true, folders: [folder.dir] })
    await expect(shelfCounts(second.window)).toHaveText([/^3 books/])
    await expect(second.window.getByText(HEADING)).toHaveCount(0)
    await expectBlocked(second.app, 0)
  })

  test('F011_AC4_addedPdfAppearsAfterRescanAndWhenShownAgain', async () => {
    test.setTimeout(90_000)
    const folder = await scope.folder({ 'two-pages.pdf': TWO })
    const { app, window } = await scope.launch()
    await addFolderFromEmpty(app, window, folder.dir)
    await expectCardTitles(window, ['two-pages'])

    // a file is added, then "Rescan"
    await folder.put('one-page.pdf', ONE)
    await expect(rescanButton(window)).toBeVisible()
    await rescanButton(window).click()
    await expectCardTitles(window, ['one-page', 'two-pages'])
    await expect(shelfCounts(window)).toHaveText([/^2 books/])

    // another file is added, then the library is hidden and shown again
    await folder.put('rtl.pdf', RTL)
    await showAgain(window)
    await expectCardTitles(window, ['one-page', 'rtl', 'two-pages'])
    await expectBlocked(app, 0)
  })

  test('F011_AC4_removeFolderLeavesFilesAndSavedDataUntouched', async () => {
    test.setTimeout(90_000)
    const first = await scope.folder({ 'a.pdf': ONE, 'b.pdf': TWO })
    const second = await scope.folder({ 'c.pdf': RTL })
    // saved data that already exists: a highlights file and a books file
    const userDataDir = await makeUserDataDir()
    const storage = storageFolder(userDataDir)
    await mkdir(join(storage, 'highlights'), { recursive: true })
    await mkdir(join(storage, 'books'), { recursive: true })
    await writeFile(join(storage, 'highlights', `${'a'.repeat(32)}.json`), '{"schemaVersion":1,"highlights":[]}')
    await writeFile(join(storage, 'books', 'saved.json'), '{"schemaVersion":1}')

    const { app, window } = await scope.launch({ userDataDir })
    await addFolderFromEmpty(app, window, first.dir)
    await addFolderFromLibrary(app, window, second.dir)
    await expectCardTitles(window, ['a', 'b', 'c'])
    await expect(removeFolderButtons(window)).toHaveCount(2)
    expect((await libraryState(window)).folders).toEqual([first.dir, second.dir])

    const before = {
      first: await snapshotTree(first.dir),
      second: await snapshotTree(second.dir),
      highlights: await snapshotTree(join(storage, 'highlights')),
      books: await snapshotTree(join(storage, 'books'))
    }
    expect(Object.keys(before.first).sort()).toEqual(['a.pdf', 'b.pdf'])

    // remove the first folder (its pill is first)
    await removeFolderButtons(window).first().click()
    await expectCardTitles(window, ['c'])
    await expect(removeFolderButtons(window)).toHaveCount(1)
    expect((await libraryState(window)).folders).toEqual([second.dir])
    await expect.poll(savedFolders(userDataDir), { timeout: 5000 }).toEqual([second.dir])

    // nothing else changed
    expect(await snapshotTree(first.dir)).toEqual(before.first)
    expect(await snapshotTree(second.dir)).toEqual(before.second)
    expect(await snapshotTree(join(storage, 'highlights'))).toEqual(before.highlights)
    const booksAfter = await snapshotTree(join(storage, 'books'))
    for (const [name, hash] of Object.entries(before.books)) expect(booksAfter[name], name).toBe(hash)
    await expectBlocked(app, 0)
  })

  test('F011_AC4_missingFolderShowsMessageOthersListed', async () => {
    test.setTimeout(90_000)
    const gone = await scope.folder({ 'a.pdf': ONE })
    const kept = await scope.folder({ 'b.pdf': TWO })
    const first = await scope.launch()
    await addFolderFromEmpty(first.app, first.window, gone.dir)
    await addFolderFromLibrary(first.app, first.window, kept.dir)
    await expectCardTitles(first.window, ['a', 'b'])
    await expect.poll(savedFolders(first.userDataDir), { timeout: 5000 }).toEqual([gone.dir, kept.dir])
    await first.close({ keepUserData: true })

    // the first folder is deleted before the next start
    await rm(gone.dir, { recursive: true, force: true })
    const second = await scope.launch({ userDataDir: first.userDataDir })
    await expect(second.window.getByText(UNREACHABLE_MESSAGE)).toHaveCount(1)
    await expectCardTitles(second.window, ['b'])
    // both folders are still listed, the missing one can be removed
    expect((await libraryState(second.window)).folders).toEqual([gone.dir, kept.dir])
    await expect(removeFolderButtons(second.window)).toHaveCount(2)
    await expectBlocked(second.app, 0)
  })

  test('F011_AC4_nestedFoldersOneCardPerBook', async () => {
    test.setTimeout(60_000)
    const outer = await scope.folder({ 'a.pdf': ONE, 'sub\\b.pdf': TWO })
    const { app, window } = await scope.launch()
    await addFolderFromEmpty(app, window, outer.dir)
    await expectCardTitles(window, ['a', 'b'])
    // the inner folder is added as a library folder too
    await addFolderFromLibrary(app, window, outer.path('sub'))
    await expect.poll(async () => (await libraryState(window)).folders.length).toBe(2)
    await rescanButton(window).click()
    // each book still has one card
    await expectCardTitles(window, ['a', 'b'])
    await expect(bookCards(window)).toHaveCount(2)
    await expect(shelfCounts(window)).toHaveText([/^1 book/, /^1 book/])
    await expectBlocked(app, 0)
  })

  test('F011_UI_libraryInThreeThemesWithStates', async () => {
    test.setTimeout(120_000)
    const empty = await scope.folder({})
    const broken = await scope.folder({ 'corrupt.pdf': generated('corrupt.pdf') })
    const { app, window } = await scope.launch()

    // an empty folder: the message and "Rescan"
    await addFolderFromEmpty(app, window, empty.dir)
    await expect(window.getByText(EMPTY_MESSAGE)).toBeVisible()
    await expect(shelfRescan(window)).toBeVisible()
    // then a folder with a book that can't be opened: an error cover
    await addFolderFromLibrary(app, window, broken.dir)
    await expectCardTitles(window, ['corrupt'])
    await waitForAllCovers(window) // a cover (or its failure) is made when the book's record opens
    await expect.poll(async () => (await libraryState(window)).books[0]?.cover, { timeout: 15_000 }).toBe('damaged')
    await expect(window.getByText('Damaged')).toBeVisible()
    // each folder has its own shelf (F-060): the message is on the empty folder's only, not the book's
    await expect(folderShelves(window).nth(1).getByText(EMPTY_MESSAGE)).toHaveCount(0)
    await expect(window.getByText(EMPTY_MESSAGE)).toHaveCount(1)

    /** Does any element in `nodes` (or below one) have `property` equal to `var(token)`? */
    const usesToken = (nodes: string, property: 'backgroundColor' | 'color', token: string) =>
      window.evaluate(`(() => {
        const probe = document.createElement('span')
        probe.style.color = 'var(${token})'
        document.body.appendChild(probe)
        const expected = getComputedStyle(probe).color
        probe.remove()
        const list = (${nodes})
        const hit = list.some((el) => [el, ...el.querySelectorAll('*')].some((n) => getComputedStyle(n).${property} === expected))
        return { expected, count: list.length, hit }
      })()`) as Promise<{ expected: string; count: number; hit: boolean }>

    for (const theme of THEMES) {
      await window.evaluate(`document.documentElement.setAttribute('data-theme', ${JSON.stringify(theme)})`)
      const reading = await usesToken(`Array.from(document.querySelectorAll('main'))`, 'backgroundColor', '--reading-bg')
      expect(reading.expected, `${theme}: --reading-bg is defined`).not.toBe('')
      expect(reading.hit, `${theme}: the reading background is applied`).toBe(true)

      await expect(window.locator('[data-book-card][data-white="error"]'), `${theme}: the damaged sheet`).toHaveCount(1)

      const icon = await usesToken(
        `Array.from(document.querySelectorAll('[data-book-card][data-white="error"] svg'))`,
        'color',
        '--danger'
      )
      expect(icon.count, `${theme}: the error cover's icon`).toBeGreaterThan(0)
      expect(icon.hit, `${theme}: the error icon is in --danger`).toBe(true)
    }

    // the empty folder alone: its message in each theme (remove the broken folder, then restore)
    await removeFolderButtons(window).nth(1).click()
    await expect(window.getByText(EMPTY_MESSAGE)).toBeVisible()
    for (const theme of THEMES) {
      await window.evaluate(`document.documentElement.setAttribute('data-theme', ${JSON.stringify(theme)})`)
      await expect(window.getByText(EMPTY_MESSAGE), theme).toBeVisible()
      await expect(shelfRescan(window), theme).toBeVisible()
    }
    await expectBlocked(app, 0)
  })
})

test.describe('library: undo after removing a folder (ADV-04)', () => {
  test('ADV04_removeTheOnlyFolderThenUndoBringsBackTheFolderAndItsBooks', async () => {
    test.setTimeout(90_000)
    const folder = await scope.folder(ac1Files({ one: ONE, two: TWO, rtl: RTL }))
    const { app, window, userDataDir } = await scope.launch()
    await addFolderFromEmpty(app, window, folder.dir)
    await expectCardTitles(window, ['a', 'B', 'c'])
    await expect(shelfCounts(window)).toHaveText([/^3 books/])

    // one click on the x: the start screen comes back, with a message that says the files are safe
    await removeFolderButtons(window).first().click()
    await expect(window.getByText(HEADING)).toBeVisible()
    await expect.poll(() => toastTexts(window)).toEqual([removedMessage(folder.dir)])
    await expect(undoButton(window)).toBeVisible()
    await expect.poll(savedFolders(userDataDir), { timeout: 5000 }).toEqual([])

    // Undo: the same folder and the same books, saved again; the message is gone
    await undoButton(window).click()
    await expectCardTitles(window, ['a', 'B', 'c'])
    await expect(shelfCounts(window)).toHaveText([/^3 books/])
    expect((await libraryState(window)).folders).toEqual([folder.dir])
    await expect.poll(savedFolders(userDataDir), { timeout: 5000 }).toEqual([folder.dir])
    await expect.poll(() => toastTexts(window)).toEqual([])
    await expectBlocked(app, 0)
  })

  test('ADV04_undoKeepsTheFolderOrderAndTheMessageLeavesByItself', async () => {
    test.setTimeout(90_000)
    const first = await scope.folder({ 'a.pdf': ONE, 'b.pdf': TWO })
    const second = await scope.folder({ 'c.pdf': RTL })
    const { app, window, userDataDir } = await scope.launch()
    await addFolderFromEmpty(app, window, first.dir)
    await addFolderFromLibrary(app, window, second.dir)
    await expectCardTitles(window, ['a', 'b', 'c'])

    // the first folder is removed and put back in its old place
    await removeFolderButtons(window).first().click()
    await expectCardTitles(window, ['c'])
    await expect.poll(() => toastTexts(window)).toEqual([removedMessage(first.dir)])
    await undoButton(window).click()
    await expectCardTitles(window, ['a', 'b', 'c'])
    expect((await libraryState(window)).folders).toEqual([first.dir, second.dir])
    await expect.poll(savedFolders(userDataDir), { timeout: 5000 }).toEqual([first.dir, second.dir])

    // without Undo the message goes by itself after about 8 s, and the folder stays removed
    await removeFolderButtons(window).nth(1).click()
    await expect.poll(() => toastTexts(window)).toEqual([removedMessage(second.dir)])
    await expect.poll(() => toastTexts(window), { timeout: 12_000 }).toEqual([])
    await expect(undoButton(window)).toHaveCount(0)
    await expectCardTitles(window, ['a', 'b'])
    expect((await libraryState(window)).folders).toEqual([first.dir])
    await expectBlocked(app, 0)
  })

  test('ADV04_removeFolderRightAfterClickingAMissingBook', async () => {
    test.setTimeout(90_000)
    const folder = await scope.folder({ 'a.pdf': ONE, 'b.pdf': TWO })
    const { app, window } = await scope.launch()
    await addFolderFromEmpty(app, window, folder.dir)
    await expectCardTitles(window, ['a', 'b'])
    // a.pdf is read (it is in Recent), then b.pdf is the open book; a.pdf's file goes away
    await openBookFromLibrary(window, 'a')
    await expect.poll(async () => (await getOpenBook(window))?.fileName).toBe('a.pdf')
    expect(await openPath(window, folder.path('b.pdf'))).toBe('opened')
    await rm(folder.path('a.pdf'))
    await window.keyboard.press('Control+l')
    await expect.poll(async () => (await libraryState(window)).shown).toBe(true)
    await rescanButton(window).click()
    await expect(recentCard(window, 'a').getByText('Missing', { exact: true })).toBeVisible()

    // the Missing card says why it can't open; the library stays, and Remove folder answers at once
    await openRecentBook(window, 'a')
    await expect.poll(() => toastTexts(window), { timeout: 10_000 }).toHaveLength(1)
    expect((await libraryState(window)).shown).toBe(true)
    await removeFolderButtons(window).first().click({ timeout: 5000 })
    await expect.poll(() => toastTexts(window)).toContain(removedMessage(folder.dir))
    expect((await libraryState(window)).folders).toEqual([])
    await expectBlocked(app, 0)
  })
})
