import { expect, test, type Page } from '@playwright/test'
import { existsSync } from 'node:fs'
import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { BOOK_PAGES, book, generated } from './helpers/fixtures'
import {
  addFolderFromEmpty,
  addFolderFromLibrary,
  bookCard,
  bookCards,
  coverFiles,
  coverLog,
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
  waitForAllCovers,
  watchCovers
} from './helpers/library'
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

/** Every card has its cover within `ms`. */
async function expectAllShown(window: Page, ms: number): Promise<void> {
  await expect
    .poll(
      async () => {
        const { books } = await libraryState(window)
        return books.length > 0 && books.every((b) => b.cover === 'shown')
      },
      { timeout: ms, intervals: [25, 50, 100] }
    )
    .toBe(true)
}

test.describe('library covers', () => {
  test('ADV05_cardWithoutCoverShowsTintedPlaceholderNeverPlainWhite', async () => {
    test.setTimeout(120_000)
    const folder = await scope.folder({ [DEEPWORK]: book(DEEPWORK), [JAVA]: book(JAVA), 'two-pages.pdf': TWO })
    const { app, window } = await scope.launch()
    await addFolderFromEmpty(app, window, folder.dir)
    await expect(bookCards(window)).toHaveCount(3, { timeout: 1000 })
    // sample every frame until all covers show: a card with no image must have the placeholder
    const result = await window.evaluate(
      () =>
        new Promise<{ bad: string[]; placeholders: number; plain: string[] }>((resolve) => {
          const bad: string[] = []
          const plain: string[] = []
          let placeholders = 0
          interface El {
            getAttribute(name: string): string | null
            querySelector(selector: string): El | null
          }
          const g = globalThis as unknown as {
            document: { querySelectorAll(selector: string): ArrayLike<El> }
            getComputedStyle(el: El): { backgroundColor: string }
            requestAnimationFrame(callback: () => void): void
          }
          const started = performance.now()
          const tick = (): void => {
            const cards = Array.from(g.document.querySelectorAll('[data-book-card]'))
            let allShown = cards.length > 0
            for (const card of cards) {
              const shown = card.querySelector('img') !== null
              if (!shown) allShown = false
              if (shown) continue
              const holder = card.querySelector('[data-cover-placeholder]')
              if (holder === null) {
                bad.push(card.getAttribute('aria-label') ?? '?')
                continue
              }
              placeholders++
              if (!holder.querySelector('svg')) bad.push('no icon')
              const bg = g.getComputedStyle(holder).backgroundColor
              const white = ['rgb(255, 255, 255)', 'rgba(0, 0, 0, 0)', 'transparent']
              if (white.includes(bg)) plain.push(bg)
            }
            if (allShown || performance.now() - started > 3900) resolve({ bad, placeholders, plain })
            else g.requestAnimationFrame(tick)
          }
          tick()
        })
    )
    expect(result.bad).toEqual([])
    expect(result.plain).toEqual([])
    expect(result.placeholders).toBeGreaterThan(0)
    await waitForAllCovers(window)
    await expect(bookCards(window).first().locator('[data-cover-placeholder]')).toHaveCount(0)
  })

  test('F011_AC2_shimmerThenCoversOneAtATime', async () => {
    test.setTimeout(120_000)
    const folder = await scope.folder({ [DEEPWORK]: book(DEEPWORK), [JAVA]: book(JAVA), 'two-pages.pdf': TWO })
    const { app, window } = await scope.launch()
    await watchCovers(window)

    await addFolderFromEmpty(app, window, folder.dir)
    // the cards appear within 1 s, before their covers
    await expect(bookCards(window)).toHaveCount(3, { timeout: 1000 })
    await expectCardTitles(window, ['DeepWork', 'java precisely', 'two-pages'])

    // every card went through the shimmer ("loading"), and ends with its cover
    const books = await waitForAllCovers(window)
    expect(books.map((b) => b.cover)).toEqual(['shown', 'shown', 'shown'])
    const log = await coverLog(window)
    for (const title of ['DeepWork', 'java precisely', 'two-pages']) {
      const seen = Object.entries(log).find(([name]) => name.startsWith(title))?.[1] ?? []
      expect(seen[0], `${title}: first state`).toBe('loading')
      expect(seen[seen.length - 1], `${title}: last state`).toBe('shown')
    }
    // each shows an image of its page 1
    for (const title of ['DeepWork', 'java precisely', 'two-pages']) {
      const image = bookCard(window, title).locator('img')
      await expect(image, title).toHaveCount(1)
      expect(await image.evaluate((el) => (el as unknown as { naturalWidth: number }).naturalWidth), title).toBeGreaterThan(0)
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
    await waitForAllCovers(first.window)
    expect((await libraryState(first.window)).books.map((b) => b.cover)).toEqual(['shown', 'shown', 'shown'])
    const readsAfterMaking = await libraryReads(first.app)
    expect(readsAfterMaking, 'the covers were made by reading the three books').toBe(3)

    // shown again: every cover within 1 s and no book file read
    expect(await openPath(first.window, ONE)).toBe('opened')
    await expect.poll(async () => (await libraryState(first.window)).shown).toBe(false)
    await first.window.keyboard.press('Control+l')
    await expect.poll(async () => (await libraryState(first.window)).shown).toBe(true)
    await expectAllShown(first.window, 1000)
    // batch-5: one-page.pdf (outside the folder) is now a Recent book and gets its cover once: one
    // more read, and only that one; no library book is read again
    await expect(recentCard(first.window, 'one-page')).toHaveAttribute('data-cover', 'shown', { timeout: 10_000 })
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
    const card = recentCard(window, 'two-pages')
    await expect(card).toHaveAttribute('data-cover', 'shown', { timeout: 15_000 })
    const image = card.locator('img')
    await expect(image).toHaveCount(1)
    expect(await image.evaluate((el) => (el as unknown as { naturalWidth: number }).naturalWidth)).toBeGreaterThan(0)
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

    // its cover is made again, and the old cover file is gone
    await expect.poll(() => coverFiles(app), { timeout: 15_000 }).toEqual([newName])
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
    const image = bookCard(window, 'book').locator('img')
    await expect(image).toHaveCount(1)
    // mark this very <img>: a new element (the cover dropped and read again) has no mark
    await image.evaluate((el) => {
      ;(el as unknown as { __kept: boolean }).__kept = true
    })
    await rescanButton(window).click()
    await expectAllShown(window, 5000)
    expect(await bookCard(window, 'book').locator('img').evaluate((el) => (el as unknown as { __kept?: boolean }).__kept)).toBe(true)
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
    // the card drops the bad image and waits in the queue to be remade
    const card = bookCard(window, 'book')
    await expect(card).toHaveAttribute('data-cover', 'loading', { timeout: 15_000 })
    // a scan runs while it is being remade: the queue is dropped
    await rescanButton(window).click()
    // the cover is made again, not a shimmer forever
    await expect(card).toHaveAttribute('data-cover', 'shown', { timeout: 30_000 })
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
    // scroll through the grid so every card comes near the view and its cover is made
    for (let i = 0; i < 40; i++) {
      await window.mouse.move(400, 300)
      await window.mouse.wheel(0, 500)
      await window.waitForTimeout(250)
    }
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
