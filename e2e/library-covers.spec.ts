import { expect, test, type Locator, type Page } from '@playwright/test'
import { existsSync } from 'node:fs'
import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { BOOK_PAGES, book, generated } from './helpers/fixtures'
import {
  addFolderFromEmpty,
  addFolderFromLibrary,
  bookCard,
  bookCards,
  cardTitles,
  coverFiles,
  coverStats,
  coversDir,
  expectCardTitles,
  expectedCoverName,
  libraryButton,
  libraryReads,
  libraryScope,
  libraryState,
  linkOrCopy,
  recentCard,
  rescanButton,
  sampleWorkingSet,
  selectBook,
  waitForAllCovers
} from './helpers/library'
import { closeRecord, record, recordCover } from './helpers/record'
import { makeUserDataDir } from './helpers/launch'
import { getOpenBook, openPath } from './helpers/open-book'
import { writeResult } from './helpers/render-window'
import { copyToTemp } from './helpers/reopen'
import { expectBlocked, writeStorageFile } from './helpers/saved'
import { SERIAL } from './helpers/serial'

const DEEPWORK = 'DeepWork.pdf'
const JAVA = 'java precisely.pdf'
const ONE = generated('one-page.pdf')
const TWO = generated('two-pages.pdf')

const scope = libraryScope()
const tempDirs: string[] = []
test.afterEach(async () => {
  await scope.cleanup()
  for (const dir of tempDirs) await rm(dir, { recursive: true, force: true })
  tempDirs.length = 0
})

/** Selects `spine`: its record draws the cover within `ms`. The record stays open. */
async function selectAndSeeCover(window: Page, spine: Locator, ms: number, what: string): Promise<void> {
  await selectBook(window, spine)
  await expect
    .poll(
      async () => {
        const image = recordCover(window)
        if ((await image.count()) !== 1) return 0
        return image.evaluate((el) => (el as unknown as { naturalWidth: number }).naturalWidth)
      },
      { timeout: ms, intervals: [25, 50, 100], message: what }
    )
    .toBeGreaterThan(0)
}

/** Every book of the folder has its cover within `ms` of its record opening. */
async function expectAllShown(window: Page, ms: number): Promise<void> {
  const books = await cardTitles(window)
  expect(books.length).toBeGreaterThan(0)
  for (const stem of books) {
    await selectAndSeeCover(window, bookCard(window, stem), ms, `the cover of ${stem}`)
    await closeRecord(window).click()
    await expect(record(window)).toHaveCount(0)
  }
}

test.describe('library covers', () => {
  test('F011_AC2_shimmerThenCoversOneAtATime', async () => {
    test.setTimeout(120_000)
    const folder = await scope.folder({ [DEEPWORK]: book(DEEPWORK), [JAVA]: book(JAVA), 'two-pages.pdf': TWO })
    const { app, window } = await scope.launch()

    await addFolderFromEmpty(app, window, folder.dir)
    // the cards appear within 1 s, before their covers
    await expect(bookCards(window)).toHaveCount(3, { timeout: 1000 })
    await expectCardTitles(window, ['DeepWork', 'java precisely', 'two-pages'])

    // a cover is made when its book's record opens (F-062); each book ends with its cover
    const books = await waitForAllCovers(window)
    expect(books.map((b) => b.cover)).toEqual(['shown', 'shown', 'shown'])
    // each shows an image of its page 1
    for (const title of ['DeepWork', 'java precisely', 'two-pages']) {
      await selectAndSeeCover(window, bookCard(window, title), 5000, title)
      await closeRecord(window).click()
    }

    // never more than one cover document loaded at a time
    expect(await coverStats(window)).toEqual({ made: 3, maxLoadedAtOnce: 1 })

    // covers\<key>.<size>-<mtime>.webp for each book, and nothing else
    const expected = await Promise.all(
      [DEEPWORK, JAVA, 'two-pages.pdf'].map((name) => expectedCoverName(folder.path(name)))
    )
    expect(await coverFiles(app)).toEqual(expected.sort())
    await expectBlocked(app, 0)
  })

  test('F011_AC2_secondShowAndRestartReadNoBooks', async () => {
    test.setTimeout(180_000)
    const folder = await scope.folder({ [DEEPWORK]: book(DEEPWORK), [JAVA]: book(JAVA), 'two-pages.pdf': TWO })
    const first = await scope.launch()
    await addFolderFromEmpty(first.app, first.window, folder.dir)
    const made = await waitForAllCovers(first.window) // the store never says 'shown' for a record's cover
    expect(made.map((b) => b.cover)).toEqual(['shown', 'shown', 'shown'])
    const readsAfterMaking = await libraryReads(first.app)
    // F-027: a book's title is read too, so covers are counted as covers made, not as all reads
    expect((await coverStats(first.window)).made, 'the covers were made from the three books').toBe(3)

    // shown again: every cover within 1 s and no book file read
    expect(await openPath(first.window, ONE)).toBe('opened')
    await expect.poll(async () => (await libraryState(first.window)).shown).toBe(false)
    await first.window.keyboard.press('Control+l')
    await expect.poll(async () => (await libraryState(first.window)).shown).toBe(true)
    await expectAllShown(first.window, 1000)
    // batch-5: one-page.pdf (outside the folder) is now a Recent book and gets its cover once: one
    // more read, and only that one; no library book is read again
    await selectAndSeeCover(first.window, recentCard(first.window, 'one-page'), 10_000, 'the cover of one-page')
    await closeRecord(first.window).click()
    expect(await libraryReads(first.app)).toBe(readsAfterMaking + 1)
    await first.window.waitForTimeout(1000) // F-026 saves the last book after 300 ms
    await first.close({ keepUserData: true })

    // after a restart: the same, in a new process (its read counter starts at 0)
    const second = await scope.launch({ userDataDir: first.userDataDir })
    await second.window.waitForTimeout(3000)
    if ((await getOpenBook(second.window)) !== null) await second.window.keyboard.press('Control+l')
    await expect.poll(async () => (await libraryState(second.window)).shown).toBe(true)
    await expectAllShown(second.window, 1000)
    expect(await libraryReads(second.app)).toBe(0)
    await expectBlocked(second.app, 0)
  })

  test('F012_backlog_recentBookWithoutFoldersGetsACover', async () => {
    test.setTimeout(90_000)
    // no library folders; one recent book outside every folder (named in session.json)
    const copy = await copyToTemp(TWO, 'two-pages.pdf')
    tempDirs.push(copy.dir)
    const userDataDir = await makeUserDataDir()
    await writeStorageFile(
      userDataDir,
      'session.json',
      JSON.stringify({
        schemaVersion: 1,
        lastBook: null,
        recentBooks: [{ path: copy.path, openedAt: '2026-11-20T10:00:00.000Z' }]
      })
    )
    const { app, window } = await scope.launch({ userDataDir })

    // its cover: an image of page 1 (not a card left blank)
    await selectAndSeeCover(window, recentCard(window, 'two-pages'), 15_000, 'the cover of two-pages')
    // and its cover file in the covers folder
    const coverFile = join(await coversDir(app), await expectedCoverName(copy.path))
    await expect.poll(() => existsSync(coverFile), { timeout: 10_000 }).toBe(true)
    await expectBlocked(app, 0)
  })

  test('F011_AC2_replacedBookGetsNewCoverOldFileGone', async () => {
    test.setTimeout(90_000)
    const folder = await scope.folder({ 'book.pdf': TWO })
    const { app, window } = await scope.launch()
    await addFolderFromEmpty(app, window, folder.dir)
    await waitForAllCovers(window)
    const oldName = await expectedCoverName(folder.path('book.pdf'))
    expect(await coverFiles(app)).toEqual([oldName])

    // the file is replaced by another one under the same name, then "Rescan"
    await folder.put('book.pdf', ONE)
    const newName = await expectedCoverName(folder.path('book.pdf'))
    expect(newName, 'the replaced file has another size or time').not.toBe(oldName)
    await rescanButton(window).click()
    // F-062: the cover is made when the book's record opens
    await selectBook(window, bookCard(window, 'book'))

    // its cover is made again, and the old cover file is gone
    await expect.poll(() => coverFiles(app), { timeout: 15_000 }).toEqual([newName])
    await closeRecord(window).click()
    await expectAllShown(window, 5000)
    expect(await coverStats(window)).toMatchObject({ maxLoadedAtOnce: 1 })
    await expectBlocked(app, 0)
  })

  test('F011_backlog_rescanKeepsTheCoverImageOfAnUnchangedBook', async () => {
    test.setTimeout(90_000)
    const folder = await scope.folder({ 'book.pdf': TWO })
    const { app, window } = await scope.launch()
    await addFolderFromEmpty(app, window, folder.dir)
    await waitForAllCovers(window)
    await selectAndSeeCover(window, bookCard(window, 'book'), 5000, 'the cover of book')
    const image = recordCover(window)
    await expect(image).toHaveCount(1)
    // mark this very <img>: a new element (the cover dropped and read again) has no mark
    await image.evaluate((el) => {
      ;(el as unknown as { __kept: boolean }).__kept = true
    })
    await rescanButton(window).click()
    await window.waitForTimeout(1000) // the scan's answer is in
    await expect(image).toHaveCount(1)
    expect(await recordCover(window).evaluate((el) => (el as unknown as { __kept?: boolean }).__kept)).toBe(true)
    await expectBlocked(app, 0)
  })

  test('F012_backlog_coverBeingRemadeWhenAScanRunsStillGetsItsCover', async () => {
    test.setTimeout(90_000)
    const folder = await scope.folder({ 'book.pdf': TWO })
    const { app, window } = await scope.launch()
    await addFolderFromEmpty(app, window, folder.dir)
    await waitForAllCovers(window)
    // its cached cover can no longer be decoded; other books keep the cover queue busy
    const coverFile = join(await coversDir(app), (await coverFiles(app))[0])
    await writeFile(coverFile, Buffer.from('RIFF....WEBPnot an image'))
    for (let i = 0; i < 6; i++) await folder.put(`other-${i}.pdf`, TWO)
    await rescanButton(window).click()
    // the record asks for the cover; a scan runs at once, while it is being remade: the queue is dropped
    await selectBook(window, bookCard(window, 'book'))
    await rescanButton(window).click()
    // the cover is made again, not a shimmer forever
    await expect
      .poll(() => recordCover(window).evaluate((el) => (el as unknown as { naturalWidth: number }).naturalWidth), {
        timeout: 30_000
      })
      .toBeGreaterThan(0)
    await expect(record(window).locator('[data-record-shimmer="cover"]')).toHaveCount(0)
    await expectBlocked(app, 0)
  })

  test('F011_AC2_workingSetBelow1GBWhileAllCoversAreMade @slow', SERIAL, async () => {
    test.setTimeout(1_800_000)
    expect(process.env['BOOK_READER_FULL'], 'this test runs only at the release gate').toBe('1')
    const folder = await scope.folder({})
    for (const name of Object.keys(BOOK_PAGES)) await linkOrCopy(book(name), folder.path(name))
    const { app, window } = await scope.launch({ ocr: 'off' }) // F-020: the default is 'auto'; the memory run must not start OCR

    // javabook.pdf is open behind the library
    expect(await openPath(window, folder.path('javabook.pdf'))).toBe('opened')
    await window.keyboard.press('Control+l')
    await expect.poll(async () => (await libraryState(window)).shown).toBe(true)

    const sampler = sampleWorkingSet(app, 2000)
    await addFolderFromLibrary(app, window, folder.dir)
    await expect.poll(async () => (await libraryState(window)).books.length).toBe(Object.keys(BOOK_PAGES).length)
    // every book's record is opened: that is when its cover is made (F-062)
    const books = await waitForAllCovers(window, 1_500_000)
    const samples = await sampler.stop()
    await writeResult('library-memory', { samples, byType: sampler.byType }) // F-032 AC-6

    expect(samples.length).toBeGreaterThan(1)
    for (const mb of samples) expect(mb, `working set ${Math.round(mb)} MB`).toBeLessThan(1024)
    // every book got a cover or an error cover (never left loading)
    expect(books.every((b) => b.cover !== 'loading')).toBe(true)
    expect(await coverStats(window)).toMatchObject({ maxLoadedAtOnce: 1 })
    expect(await libraryButton(window).getAttribute('aria-pressed')).toBe('true')
    await expectBlocked(app, 0)
  })
})
