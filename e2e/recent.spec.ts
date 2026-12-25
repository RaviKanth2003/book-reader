import { expect, test, type Page } from '@playwright/test'
import { PDFDocument } from '@cantoo/pdf-lib'
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expectInnerSize, setContentSize } from './helpers/book-spread'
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
  addFolderFromEmpty,
  addFolderFromLibrary,
  bookCard,
  coversDir,
  expectedCoverName,
  libraryButton,
  libraryHeading,
  libraryScope,
  libraryState,
  recentCard,
  recentCards,
  recentSection,
  recentWrapper,
  removeFromRecentButton,
  rescanButton,
  waitForAllCovers
} from './helpers/library'
import { getOpenBook, openPath, setCurrentPage, toastTexts } from './helpers/open-book'
import { copyToTemp } from './helpers/reopen'
import { makeUserDataDir } from './helpers/launch'
import { expectBlocked, writeStorageFile } from './helpers/saved'

const DEEPWORK = 'DeepWork.pdf'
const JAVA = 'java precisely.pdf'

const UNREADABLE = (name: string) =>
  `"${name}" couldn't be read. It may have been moved, deleted or opened by another program.`
const CHANGED = (name: string) =>
  `"${name}" has changed since you last read it, so it opened at the first page.`

// WCAG-style ratio of the progress track to the card behind it; the old Light/Sepia track was ~1.1
const CONTRAST_MIN = 1.25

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

/** A one-page PDF whose page is much wider than tall, so its cover is a wide image. */
async function widePdf(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'book-reader-wide-'))
  tempDirs.push(dir)
  const doc = await PDFDocument.create()
  doc.addPage([1200, 300])
  const path = join(dir, 'wide.pdf')
  await writeFile(path, await doc.save())
  return path
}

interface CardBox {
  x: number
  y: number
  width: number
  height: number
}

/** Each Recent card's box, its grid item's (`data-recent-card`) box, and its image's box. */
const recentBoxes = (window: Page): Promise<Array<{ card: CardBox; item: CardBox; image: CardBox | null }>> =>
  window.locator('[data-recent-card]').evaluateAll((items) => {
    interface Boxed {
      getBoundingClientRect(): CardBox
      querySelector(selector: string): Boxed | null
    }
    const box = (el: Boxed): CardBox => {
      const r = el.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    }
    return (items as unknown as Boxed[]).map((item) => {
      const card = item.querySelector('[data-book-card]')
      const image = item.querySelector('[data-book-card] img')
      return { card: box(card ?? item), item: box(item), image: image === null ? null : box(image) }
    })
  })

const intersects = (a: CardBox, b: CardBox): boolean =>
  Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 0.5 &&
  Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 0.5

const inside = (inner: CardBox, outer: CardBox): boolean =>
  inner.x >= outer.x - 0.5 &&
  inner.y >= outer.y - 0.5 &&
  inner.x + inner.width <= outer.x + outer.width + 0.5 &&
  inner.y + inner.height <= outer.y + outer.height + 0.5

const barValues = (window: Page): Promise<Array<string | null>> =>
  window
    .locator('[data-recent-books] [role="progressbar"]')
    .evaluateAll((bars) => bars.map((bar) => bar.getAttribute('aria-valuenow')))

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

    // C, B, A with their labels and bars
    await expect
      .poll(async () => (await libraryState(window)).recent, { timeout: 10_000 })
      .toMatchObject([
        { fileName: 'one-page.pdf', page: 1, pageCount: 1, exists: true },
        { fileName: DEEPWORK, page: 120, pageCount: 190, exists: true },
        { fileName: 'two-pages.pdf', page: 1, pageCount: 2, exists: true }
      ])
    await expect(recentCards(window)).toHaveCount(3)
    await expect(recentWrapper(window, 'one-page')).toContainText('Page 1 of 1')
    await expect(recentWrapper(window, 'DeepWork')).toContainText('Page 120 of 190')
    await expect(recentWrapper(window, 'two-pages')).toContainText('Page 1 of 2')
    expect(await barValues(window)).toEqual(['100', '63', '50'])

    // clicking a Recent card opens the book at its page
    await recentCard(window, 'DeepWork').click()
    await expect.poll(async () => (await getOpenBook(window))?.fileName, { timeout: 10_000 }).toBe(DEEPWORK)
    await expectCurrentPage(window, 120)

    // opening A moves it to the front
    await showLibrary(window)
    await recentCard(window, 'two-pages').click()
    await expect.poll(async () => (await getOpenBook(window))?.fileName, { timeout: 10_000 }).toBe('two-pages.pdf')
    await showLibrary(window)
    await expect
      .poll(async () => (await libraryState(window)).recent.map((entry) => entry.fileName), { timeout: 10_000 })
      .toEqual(['two-pages.pdf', DEEPWORK, 'one-page.pdf'])
    await expect(recentWrapper(window, 'two-pages')).toContainText('Page 1 of 2')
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

    await recentCard(window, 'java precisely').click()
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
    await expect(wrapper).toContainText('Page 50 of 119')
    await expect
      .poll(async () => (await libraryState(window)).recent.find((entry) => entry.fileName === JAVA)?.exists, {
        timeout: 10_000
      })
      .toBe(false)
    await recentCard(window, 'java precisely').click()
    await expect.poll(() => toastTexts(window), { timeout: 10_000 }).toEqual([UNREADABLE(JAVA)])
    expect((await getOpenBook(window))?.fileName).toBe('one-page.pdf')

    // "Remove from recent" is reachable with Tab and removes only the card
    const remove = removeFromRecentButton(wrapper)
    await recentCards(window).first().focus()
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
      .toEqual({ schemaVersion: 1, book: await bookIdentity(java), page: 1, direction: null, pageOffset: 0, bookmarks: [] })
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
    await recentCards(second.window).first().click()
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

    await expect(bookCard(window, 'two-pages')).toHaveAttribute('data-cover', 'shown', { timeout: 15_000 })
    await expect.poll(isWebp, { timeout: 15_000 }).toBe(true)
    await expectBlocked(app, 0)
  })

  test('ADV06_missingRecentCardKeepsFullSizeAndItsRemoveButtonOnItsCorner', async () => {
    test.setTimeout(120_000)
    const folder = await scope.folder({ 'one-page.pdf': generated('one-page.pdf'), 'two-pages.pdf': generated('two-pages.pdf') })
    const userDataDir = await makeUserDataDir()
    const paths = [folder.path('one-page.pdf'), join(folder.dir, 'gone-book.pdf'), folder.path('two-pages.pdf')]
    await writeStorageFile(
      userDataDir,
      'session.json',
      JSON.stringify({
        schemaVersion: 1,
        lastBook: null,
        recentBooks: paths.map((path, i) => ({ path, openedAt: `2026-11-2${i}T10:00:00.000Z` }))
      })
    )
    const { app, window } = await scope.launch({ userDataDir })
    await expect(recentSection(window)).toBeVisible()
    await expect(recentCards(window)).toHaveCount(3)
    await expect(recentWrapper(window, 'gone-book').getByText('Missing', { exact: true })).toBeVisible({
      timeout: 15_000
    })
    await expect(recentCard(window, 'two-pages')).toHaveAttribute('data-cover', 'shown', { timeout: 20_000 })
    const measure = (): Promise<{ missing: CardBox; other: CardBox; missingBar: CardBox | null; remove: CardBox }> =>
      window.evaluate(() => {
        interface El {
          textContent: string | null
          getBoundingClientRect(): CardBox
          querySelector(selector: string): El | null
        }
        const doc = (globalThis as unknown as { document: unknown }).document as unknown as { querySelectorAll(selector: string): ArrayLike<El> }
        const wrappers = Array.from(doc.querySelectorAll('[data-recent-card]'))
        const box = (el: El): CardBox => {
          const r = el.getBoundingClientRect()
          return { x: r.x, y: r.y, width: r.width, height: r.height }
        }
        const gone = wrappers.find((w) => w.textContent?.includes('gone-book'))
        const other = wrappers.find((w) => w.textContent?.includes('two-pages'))
        const bar = gone?.querySelector('[role="progressbar"]')
        const x = gone?.querySelector('button[aria-label="Remove from recent"]')
        if (!gone || !other || !x) throw new Error('cards not found')
        return {
          missing: box(gone.querySelector('[data-book-card]') ?? gone),
          other: box(other.querySelector('[data-book-card]') ?? other),
          missingBar: bar ? box(bar) : null,
          remove: box(x)
        }
      })
    const m = await measure()
    expect(Math.abs(m.missing.width - m.other.width)).toBeLessThan(1)
    expect(Math.abs(m.missing.height - m.other.height)).toBeLessThan(40)
    // the x sits on the card's top-right corner
    expect(inside(m.remove, m.missing)).toBe(true)
    expect(m.missing.x + m.missing.width - (m.remove.x + m.remove.width)).toBeLessThan(12)
    expect(m.remove.y - m.missing.y).toBeLessThan(12)
    expect(m.missingBar === null || m.missingBar.width > 20).toBe(true)
    await expectBlocked(app, 0)
  })

  test('ADV20_recentProgressTrackIsVisibleAndBarsShareTheCardBottom', async () => {
    test.setTimeout(180_000)
    const gone = await copyOf(generated('two-pages.pdf'), 'gone-book.pdf')
    const { app, window, userDataDir } = await scope.launch()
    // java precisely has 119 pages: page 2 is a very low fraction (about 1.7%)
    expect(await openPath(window, book(JAVA))).toBe('opened')
    await turnAndSettle(window, 2, userDataDir, book(JAVA))
    expect(await openPath(window, gone)).toBe('opened')
    expect(await openPath(window, generated('one-page.pdf'))).toBe('opened')
    await rm(gone)
    await showLibrary(window)
    await expect(recentCards(window)).toHaveCount(3)
    await expect(recentWrapper(window, 'gone-book').getByText('Missing', { exact: true })).toBeVisible({
      timeout: 15_000
    })
    for (const theme of ['light', 'sepia', 'dark']) {
      await window.evaluate(`document.documentElement.setAttribute('data-theme', ${JSON.stringify(theme)})`)
      const info = await window.evaluate(() => {
        interface El {
          getBoundingClientRect(): CardBox
          querySelector(selector: string): El | null
        }
        interface Ctx {
          fillStyle: string
          clearRect(x: number, y: number, w: number, h: number): void
          fillRect(x: number, y: number, w: number, h: number): void
          getImageData(x: number, y: number, w: number, h: number): { data: ArrayLike<number> }
        }
        const g = globalThis as unknown as {
          document: {
            querySelectorAll(selector: string): ArrayLike<El>
            createElement(tag: string): { width: number; height: number; getContext(kind: string): Ctx }
          }
          getComputedStyle(el: El): { backgroundColor: string }
        }
        const ctx = g.document.createElement('canvas').getContext('2d')
        // any CSS colour (rgb, srgb, oklab ...) -> [r, g, b, a] in 0..255 / 0..1
        const rgba = (css: string): number[] => {
          ctx.clearRect(0, 0, 1, 1)
          ctx.fillStyle = css
          ctx.fillRect(0, 0, 1, 1)
          const d = ctx.getImageData(0, 0, 1, 1).data
          return [d[0], d[1], d[2], d[3] / 255]
        }
        const over = (top: number[], below: number[]): number[] =>
          [0, 1, 2].map((i) => top[i] * top[3] + below[i] * (1 - top[3])).concat([1])
        const lum = (c: number[]): number => {
          const [r, gr, b] = c.slice(0, 3).map((v) => {
            const x = v / 255
            return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)
          })
          return 0.2126 * r + 0.7152 * gr + 0.0722 * b
        }
        const contrast = (a: number[], b: number[]): number => {
          const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
          return (hi + 0.05) / (lo + 0.05)
        }
        return Array.from(g.document.querySelectorAll('[data-recent-card]')).map((w) => {
          const bar = w.querySelector('[role="progressbar"]')
          const fill = bar?.querySelector('span') ?? null
          const card = w.querySelector('[data-book-card]')
          if (!bar || !fill || !card) throw new Error('bar not found')
          const b = bar.getBoundingClientRect()
          const c = card.getBoundingClientRect()
          // the card's own colour (it may be see-through) over the page colour behind it
          const page = rgba(g.getComputedStyle(g.document.querySelectorAll('body')[0]).backgroundColor)
          const cardBg = over(rgba(g.getComputedStyle(card).backgroundColor), over(page, [255, 255, 255, 1]))
          const track = over(rgba(g.getComputedStyle(bar).backgroundColor), cardBg)
          return {
            text: w.getBoundingClientRect().height > 0 ? ((w as unknown as { textContent: string }).textContent ?? '') : '',
            contrast: contrast(track, cardBg),
            gap: c.y + c.height - (b.y + b.height),
            fill: fill.getBoundingClientRect().width
          }
        })
      })
      expect(info).toHaveLength(3)
      for (const i of info) {
        // the track is clearly visible against the card (the old Light/Sepia track was about 1.1:1)
        expect(i.contrast, `${theme}: track against the card`).toBeGreaterThanOrEqual(CONTRAST_MIN)
        expect(Math.abs(i.gap - info[0].gap), `${theme}: bar distance from the card bottom`).toBeLessThan(1)
      }
      // page 2 of 119 is the card with a "Page 2 of 119" label: its fill is still at least about 4 px
      const low = info.find((i) => i.text.includes('Page 2 of 119'))
      expect(low, `${theme}: the java precisely card`).toBeDefined()
      expect(low?.fill, `${theme}: fill of page 2 of 119`).toBeGreaterThanOrEqual(3.9)
    }
    await expectBlocked(app, 0)
  })

  test('F012_backlog_recentCardsNeverOverlap', async () => {
    test.setTimeout(180_000)
    const LONG = 'AVeryLongFileNameWithoutAnySpacesThatKeepsGoingAndGoing_0123456789abcdef.pdf'
    const files = {
      'wide.pdf': await widePdf(),
      [LONG]: generated('one-page.pdf'),
      'two-pages.pdf': generated('two-pages.pdf'),
      'one-page.pdf': generated('one-page.pdf')
    }
    const folder = await scope.folder(files)
    const userDataDir = await makeUserDataDir()
    await writeStorageFile(
      userDataDir,
      'session.json',
      JSON.stringify({
        schemaVersion: 1,
        lastBook: null,
        recentBooks: Object.keys(files).map((name, i) => ({
          path: folder.path(name),
          openedAt: `2026-11-2${i}T10:00:00.000Z`
        }))
      })
    )
    const { app, window } = await scope.launch({ userDataDir })
    await expect(recentSection(window)).toBeVisible()
    await addFolderFromLibrary(app, window, folder.dir)
    await waitForAllCovers(window)
    await expect(recentCards(window)).toHaveCount(4)
    for (const card of await recentCards(window).all()) {
      await expect(card).toHaveAttribute('data-cover', 'shown', { timeout: 20_000 })
    }

    for (const width of [640, 900, 1280]) {
      await setContentSize(app, width, 800)
      await expectInnerSize(window, width, 800)
      await expect
        .poll(
          async () => {
            const boxes = await recentBoxes(window)
            const problems: string[] = []
            boxes.forEach((b, i) => {
              if (!inside(b.card, b.item)) problems.push(`card ${i} is wider than its column`)
              if (b.image !== null && !inside(b.image, b.card)) problems.push(`image ${i} spills out of its card`)
              boxes.forEach((other, j) => {
                if (j > i && intersects(b.card, other.card)) problems.push(`cards ${i} and ${j} overlap`)
              })
            })
            return problems
          },
          { message: `at ${width} px`, timeout: 5_000 }
        )
        .toEqual([])
    }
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
    // the body keeps saying there are no folders
    await expect(
      window.getByText('No library folders yet. Add a folder to see your books here.', { exact: true })
    ).toBeVisible()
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
    await expect(recentCards(window).first()).toBeFocused()
    await window.keyboard.press('Enter')
    await expect.poll(async () => (await getOpenBook(window))?.fileName, { timeout: 10_000 }).toBe(JAVA)
    await expectCurrentPage(window, 40)
    await expectBlocked(app, 0)
  })

  test('F021_Backlog_noFoldersAndNoRecentBooksStillShowsEmptyState', async () => {
    const { window } = await scope.launch()

    await expect(window.getByText('Pick a book to start reading')).toBeVisible()
    await expect(window.getByRole('button', { name: 'Open a book', exact: true })).toHaveCount(1)
    await expect(window.getByRole('button', { name: 'Open a file', exact: true })).toHaveCount(0)
    await expect(libraryHeading(window)).toHaveCount(0)
    await expect(recentSection(window)).toHaveCount(0)
  })
})
