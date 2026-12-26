// F-069: the Margin Library in piles: Reading now, then the shelves. The element names are in
// helpers/piles.ts. Light only, except AC-8's Dark picture.
import { expect, test, type Page } from '@playwright/test'
import { mkdir, rm } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { expectInnerSize, setContentSize } from './helpers/book-spread'
import { expectCurrentPage, writeBookState } from './helpers/book-state'
import { book, generated } from './helpers/fixtures'
import { makeUserDataDir, type LaunchedApp } from './helpers/launch'
import { UNREACHABLE_MESSAGE, libraryScope, libraryState, linkOrCopy } from './helpers/library'
import { getOpenBook, openPath } from './helpers/open-book'
import {
  CLOTH_COLOURS,
  box,
  continueButton,
  css,
  expectShelves,
  expectedPiles,
  folderShelves,
  libraryShelves,
  openBookButton,
  readingNowSection,
  recentShelf,
  shelfBoxes,
  spineBlanks,
  spineIn,
  stemsOf
} from './helpers/piles'
import { doubleClickAt, record, recordButton } from './helpers/record'
import { writeStorageFile } from './helpers/saved'
import { writeSettingsFile } from './helpers/settings'
import { expectedTitleOf } from './helpers/titles'

const ONE = generated('one-page.pdf')
const TWO = generated('two-pages.pdf')
const OUTLINE = generated('outline.pdf')
const LONG = generated('long-title.pdf')

const INK = 'rgb(20, 23, 26)'
const WHITE = 'rgb(255, 255, 255)'

const scope = libraryScope()
const tempDirs: string[] = []
test.afterEach(async () => {
  await scope.cleanup()
  for (const dir of tempDirs.splice(0)) await rm(dir, { recursive: true, force: true })
})

/** A user-data folder in the Margin look with these library folders and Recent books. */
async function marginData(folders: string[], recent: string[] = [], theme = 'light'): Promise<string> {
  const dir = await makeUserDataDir()
  await writeSettingsFile(dir, { schemaVersion: 1, look: 'margin', theme, libraryFolders: folders })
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

async function resize(launched: LaunchedApp, width: number, height = 800): Promise<void> {
  await setContentSize(launched.app, width, height)
  await expectInnerSize(launched.window, width, height)
}

const numbered = (prefix: string, count: number): string[] =>
  Array.from({ length: count }, (_, i) => `${prefix}${String(i + 1).padStart(2, '0')}.pdf`)

/** AC-1's folder of 30, in the scan's order: b01..b28, long-title, outline. */
const BIG = [...numbered('b', 28), 'long-title.pdf', 'outline.pdf']
const bigFiles = (): Record<string, string> =>
  Object.fromEntries(BIG.map((name) => [name, name === 'outline.pdf' ? OUTLINE : name === 'long-title.pdf' ? LONG : ONE]))

/** AC-4's folder and Recent books (newest first): outline p4, DeepWork p95, two-pages read, a gone file. */
async function readingData(extra: Record<string, string> = {}) {
  const folder = await scope.folder({
    'DeepWork.pdf': book('DeepWork.pdf'),
    'outline.pdf': OUTLINE,
    'two-pages.pdf': TWO,
    ...extra
  })
  const recent = ['outline.pdf', 'DeepWork.pdf', 'two-pages.pdf', 'gone.pdf'].map((name) => folder.path(name))
  const write = async (userDataDir: string): Promise<void> => {
    await writeBookState(userDataDir, folder.path('outline.pdf'), 4)
    await writeBookState(userDataDir, folder.path('DeepWork.pdf'), 95)
    await writeBookState(userDataDir, folder.path('two-pages.pdf'), 2)
  }
  return { folder, recent, write }
}

const openFileName = (window: Page) => async (): Promise<string | undefined> => (await getOpenBook(window))?.fileName

async function showLibrary(window: Page): Promise<void> {
  await window.keyboard.press('Control+l')
  await expect.poll(async () => (await libraryState(window)).shown).toBe(true)
  await expect(folderShelves(window).first()).toBeVisible()
}

const effectiveOpacity = (window: Page, selector: string): Promise<number> =>
  window.evaluate(`(() => {
    let value = 1
    for (let el = document.querySelector(${JSON.stringify(selector)}); el; el = el.parentElement)
      value *= Number(getComputedStyle(el).opacity)
    return value
  })()`) as Promise<number>

test.describe('Margin library: books in piles', () => {
  // Catches: a fixed or auto-fill column count, a shelf a row each (no flow), the last shelf of a row
  // ending short, boards of a row at their own heights, the name beside or above the board.
  test('F069_AC1_gridAndFlow', async () => {
    test.setTimeout(150_000)
    const big = await scope.folder(bigFiles())
    const small = await scope.folder({ 'p1.pdf': ONE, 'p2.pdf': ONE, 'p3.pdf': ONE })
    const last = await scope.folder({ 'two-pages.pdf': TWO })
    const launched = await scope.launch({ userDataDir: await marginData([big.dir, small.dir, last.dir]) })
    const { window } = launched
    await resize(launched, 1280)
    await expectShelves(window, 3)

    const rows = window.locator('[data-shelf-rows]')
    const pileColumns = async (): Promise<number> => {
      const shelves = await shelfBoxes(window)
      return new Set(shelves.flatMap((s) => s.boards.flatMap((b) => b.piles.map((p) => Math.round(p.box.x))))).size
    }
    await expect.poll(pileColumns).toBe(4)
    expect(Math.abs((await box(rows)).x - 96)).toBeLessThanOrEqual(1) // F-061's 56 px rail, then 40 px

    const [a, b, c] = await shelfBoxes(window)
    const grid = await box(rows)
    // the big shelf takes whole boards; the two small ones flow into one row
    expect(a!.boards.length).toBe(Math.ceil(expectedPiles(BIG).length / 4))
    expect(Math.abs(a!.box.x + a!.box.width - grid.x - grid.width)).toBeLessThanOrEqual(1)
    expect(c!.box.x).toBeGreaterThan(b!.box.x + b!.box.width)
    expect(Math.abs(b!.boards[0]!.line.y - c!.boards[0]!.line.y)).toBeLessThanOrEqual(1)
    expect(b!.boards[0]!.line.y).toBeGreaterThan(a!.boards.at(-1)!.line.y)
    expect(b!.box.width).toBeLessThan(grid.width / 3)
    expect(Math.abs(c!.box.x + c!.box.width - grid.x - grid.width)).toBeLessThanOrEqual(1)
    // the first pile starts 8 px inside its column
    expect(Math.abs(b!.boards[0]!.piles[0]!.box.x - b!.box.x)).toBeLessThanOrEqual(9)

    // the board: a 2 px ink line on a 9 px plank, the name 36 px under it
    const shelfA = folderShelves(window).nth(0)
    const line = shelfA.locator('[data-board-line]').first()
    expect(await css(line, 'border-top-width')).toBe('2px')
    expect(await css(line, 'border-top-color')).toBe(INK)
    expect(Math.abs((await box(line)).height - 11)).toBeLessThanOrEqual(1)
    const label = shelfA.locator('[data-shelf-label]').first()
    const labelBox = await box(label)
    expect(Math.abs(labelBox.height - 36)).toBeLessThanOrEqual(1)
    expect(Math.abs(labelBox.y - (await box(line)).y - (await box(line)).height)).toBeLessThanOrEqual(2)
    const name = label.locator('h3')
    await expect(name).toHaveText(basename(big.dir))
    expect([await css(name, 'font-size'), await css(name, 'font-weight')]).toEqual(['15px', '600'])
    const count = label.getByText(/30 books/)
    expect(await css(count, 'font-size')).toBe('13px')

    // the path: written on a wide shelf, on hover of the name on a one-column one
    const pathOf = (dir: string): RegExp => new RegExp(`\\\\${basename(dir)}`)
    await expect(folderShelves(window).nth(2).getByText(pathOf(last.dir))).toBeVisible()
    const narrow = folderShelves(window).nth(1)
    await expect(narrow.getByText(pathOf(small.dir)).filter({ visible: true })).toHaveCount(0)
    await narrow.locator('h3').hover()
    await expect(narrow.getByText(pathOf(small.dir)).filter({ visible: true })).toHaveCount(1)

    // Remove folder: hidden until the shelf is hovered, in the Tab order, and it works
    await window.mouse.move(0, 0)
    // nothing is being read, so the first book of that shelf has the focus (AC-4): move it off the shelf
    await window.getByRole('button', { name: 'Add folder', exact: true }).focus()
    const removeSelector = '[data-folder-shelf] button[aria-label="Remove folder"]'
    await expect.poll(() => effectiveOpacity(window, removeSelector)).toBe(0)
    const remove = shelfA.getByRole('button', { name: 'Remove folder', exact: true })
    await name.hover()
    await expect.poll(() => effectiveOpacity(window, removeSelector)).toBe(1)
    await window.mouse.move(0, 0)
    await remove.focus()
    await expect(remove).toBeFocused()
    await expect.poll(() => effectiveOpacity(window, removeSelector)).toBe(1)

    for (const [width, columns] of [
      [864, 3], // the formula with F-061's rail and the 10 px scrollbar: 3 from 862 px
      [640, 2]
    ] as const) {
      await resize(launched, width)
      await expect.poll(pileColumns, { message: `columns at ${width}` }).toBe(columns)
    }
    expect(Math.abs((await box(rows)).x - 76)).toBeLessThanOrEqual(1) // the rail, then 20 px

    await resize(launched, 1280)
    await remove.click()
    await expect(folderShelves(window)).toHaveCount(2)
    await window.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(folderShelves(window)).toHaveCount(3)
  })

  // Catches: 8 to a pile, another hash, piles by column height, books dealt across piles, a lost book.
  test('F069_AC2_pilesInScanOrder', async () => {
    test.setTimeout(120_000)
    const big = await scope.folder(bigFiles())
    const launched = await scope.launch({ userDataDir: await marginData([big.dir]) })
    const { window } = launched
    await resize(launched, 1280)
    await expectShelves(window, 1)

    const wanted = expectedPiles(BIG)
    const shown = async (): Promise<string[][] | undefined> =>
      (await libraryShelves(window)).find((s) => s.name === basename(big.dir))?.piles
    await expect.poll(shown).toEqual(wanted)
    for (const pile of wanted) expect(pile.length).toBeLessThanOrEqual(8)
    // what the hook says is what is drawn: top to bottom, then the next pile
    const drawn = (await shelfBoxes(window))[0]!.boards.flatMap((b) => b.piles)
    expect(drawn.map((p) => p.books.map((b) => b.stem))).toEqual(wanted)
    for (const pile of drawn) {
      const tops = pile.books.map((b) => b.y)
      expect(tops).toEqual([...tops].sort((x, y) => x - y))
    }

    await resize(launched, 860)
    await expect.poll(async () => (await shelfBoxes(window))[0]!.boards[0]!.piles.length).toBe(3)
    expect(await shown()).toEqual(wanted)
  })

  // Catches: upright spines, gaps or overlaps in a pile, books floating over the board, a size or
  // colour by place or shelf or random, a title on two lines, a progress line on every opened book.
  test('F069_AC3_lyingBooks', async () => {
    test.setTimeout(180_000)
    const big = await scope.folder(bigFiles())
    const other = await scope.folder({ 'rtl.pdf': generated('rtl.pdf'), 'two-pages.pdf': TWO, 'start.pdf': OUTLINE })
    const userDataDir = await marginData([big.dir, other.dir], [other.path('two-pages.pdf'), other.path('start.pdf')])
    await writeBookState(userDataDir, big.path('outline.pdf'), 4)
    await writeBookState(userDataDir, other.path('two-pages.pdf'), 2)
    await writeBookState(userDataDir, other.path('start.pdf'), 1)
    const first = await scope.launch({ userDataDir })
    const { window } = first
    await resize(first, 1280)
    await expectShelves(window, 2)
    // start.pdf is being read (page 1 of 8): open in Reading now
    await expect(spineIn(readingNowSection(window), 'start')).toBeVisible()

    const shelves = await shelfBoxes(window)
    for (const shelf of shelves) {
      for (const board of shelf.boards) {
        for (const pile of board.piles) {
          const books = pile.books
          const lowest = books.at(-1)!
          expect(Math.abs(lowest.y + lowest.height - board.line.y), `foot of ${lowest.stem}`).toBeLessThanOrEqual(1)
          for (const [i, b] of books.entries()) {
            expect(b.height, b.stem).toBeGreaterThanOrEqual(31.5)
            expect(b.height, b.stem).toBeLessThanOrEqual(44.5)
            expect(b.width, `${b.stem} lies flat`).toBeGreaterThan(180)
            if (i === 0) continue
            const gap = b.y - (books[i - 1]!.y + books[i - 1]!.height)
            expect(gap, `gap above ${b.stem}`).toBeGreaterThanOrEqual(-0.1)
            expect(gap, `gap above ${b.stem}`).toBeLessThanOrEqual(1.1)
          }
          const lefts = books.map((b) => b.x)
          const rights = books.map((b) => b.x + b.width)
          expect(Math.max(...lefts) - Math.min(...lefts)).toBeLessThanOrEqual(14.5)
          expect(Math.max(...rights) - Math.min(...rights)).toBeLessThanOrEqual(14.5)
        }
      }
    }

    const shelfA = folderShelves(window).nth(0)
    const long = spineIn(shelfA, 'long-title')
    const longTitle = long.locator('[data-spine-title]')
    // titles are read one at a time and there are over 30 books here
    await expect(longTitle).toHaveText(await expectedTitleOf(LONG), { timeout: 20_000 })
    await expect(longTitle).toHaveAttribute('dir', 'auto')
    expect((await box(longTitle)).height).toBeLessThanOrEqual(19)
    expect(await css(longTitle, 'text-overflow')).toBe('ellipsis')
    expect([await css(longTitle, 'font-size'), await css(longTitle, 'font-weight')]).toEqual(['14px', '600'])
    await expect(spineIn(folderShelves(window).nth(1), 'rtl').locator('[data-spine-title]')).toHaveAttribute('dir', 'auto')

    const cloths = await shelfA
      .locator('[data-spine]')
      .evaluateAll((all) =>
        all.map((el) =>
          (globalThis as unknown as { getComputedStyle(e: unknown): { backgroundColor: string } }).getComputedStyle(el)
            .backgroundColor
        )
      )
    for (const colour of cloths) expect(CLOTH_COLOURS).toContain(colour)
    expect(new Set(cloths).size).toBeGreaterThan(2)

    // the progress line: only mid-book (page 4 of 8), not finished, at page 1 or never opened
    const mid = spineIn(shelfA, 'outline')
    const progress = mid.locator('[data-spine-progress]')
    await expect(progress).toHaveCount(1)
    const [bookBox, lineBox, fillBox] = [await box(mid), await box(progress), await box(progress.locator('[data-spine-fill]'))]
    expect(Math.abs(lineBox.height - 4)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(lineBox.y + lineBox.height - bookBox.y - bookBox.height)).toBeLessThanOrEqual(2)
    expect(Math.abs(fillBox.width / lineBox.width - 0.5)).toBeLessThanOrEqual(0.03)
    expect(Math.abs(fillBox.x - lineBox.x)).toBeLessThanOrEqual(1)
    const otherShelf = folderShelves(window).nth(1)
    for (const name of ['two-pages', 'start', 'rtl']) {
      await expect(spineIn(otherShelf, name)).toBeVisible()
      await expect(spineIn(otherShelf, name).locator('[data-spine-progress]')).toHaveCount(0)
    }

    // one book on two shelves, and after a restart
    const look = async (w: Page, shelf: 'recent' | 'folder'): Promise<unknown[]> => {
      const spine = spineIn(shelf === 'recent' ? recentShelf(w) : folderShelves(w).nth(1), 'two-pages')
      const size = await box(spine)
      const pile = await box(spine.locator('xpath=ancestor::*[@data-pile]'))
      return [
        Math.round(size.width),
        Math.round(size.height),
        Math.round(size.x - pile.x),
        await spine.getAttribute('data-binding'),
        await css(spine, 'background-color')
      ]
    }
    const before = await look(window, 'folder')
    expect(before[3]).toMatch(/^(plain|label|stamps)$/)
    expect(await look(window, 'recent')).toEqual(before)
    await first.close({ keepUserData: true })
    const second = await scope.launch({ userDataDir })
    await resize(second, 1280)
    await expectShelves(second.window, 2)
    await expect.poll(() => look(second.window, 'folder')).toEqual(before)
  })

  // Catches: no open book or a cover picture instead, the wrong current book, a finished or gone
  // book counted as being read, Continue without focus or opening page 1, a pile at 3 columns.
  test('F069_AC4_readingNowContinues', async () => {
    test.setTimeout(180_000)
    const { folder, recent, write } = await readingData()
    const userDataDir = await marginData([folder.dir], recent)
    await write(userDataDir)
    const launched = await scope.launch({ userDataDir })
    const { window } = launched
    await resize(launched, 1280)

    const now = readingNowSection(window)
    await expect(now.getByText('Reading now', { exact: true })).toBeVisible()
    await expect(now.getByText('2 books', { exact: true })).toBeVisible()
    await expect(window.locator('[data-shelf-row]').first()).toHaveAttribute('data-reading-now', '')
    const grid = await box(window.locator('[data-shelf-rows]'))
    expect(Math.abs((await box(now)).width - grid.width)).toBeLessThanOrEqual(1)

    const open = openBookButton(window)
    const title = await expectedTitleOf(OUTLINE)
    await expect(open).toHaveAttribute('data-file-stem', 'outline')
    await expect(open).toHaveAccessibleName(`${title}, page 4 of 8`)
    const sheets = open.locator('[data-sheet]')
    await expect(sheets).toHaveCount(2)
    const sheetSize = async (): Promise<number[]> =>
      [await box(sheets.nth(0)), await box(sheets.nth(1))].flatMap((s) => [Math.round(s.width), Math.round(s.height)])
    expect(await sheetSize()).toEqual([176, 248, 176, 248])
    const openBox = await box(open)
    const sheetBox = await box(sheets.nth(0))
    expect(Math.abs(sheetBox.y - openBox.y - 6)).toBeLessThanOrEqual(1)
    expect(Math.abs(openBox.y + openBox.height - sheetBox.y - sheetBox.height - 6)).toBeLessThanOrEqual(1)
    const line = await box(now.locator('[data-board-line]'))
    expect(Math.abs(openBox.y + openBox.height - line.y)).toBeLessThanOrEqual(1)
    // The title on the left sheet is now only the sheets before the pictures (F-070): that step is in
    // e2e/margin-open-book.spec.ts, F070_AC1_picturesAppearInPlace, with the picture job held.

    const heading = now.locator(`[title=${JSON.stringify(title)}]`)
    await expect(heading).toHaveText(title)
    expect([await css(heading, 'font-size'), await css(heading, 'font-weight')]).toEqual(['32px', '600'])
    expect((await box(heading)).x).toBeGreaterThan(openBox.x + openBox.width)
    await expect(now.locator('[data-numbers]').filter({ hasText: 'Page 4 of 8' })).toBeVisible()
    expect(Math.abs((await box(now.locator('[data-reading-progress]'))).height - 6)).toBeLessThanOrEqual(0.5)
    const go = now.getByRole('button', { name: 'Continue reading', exact: true })
    expect(Math.abs((await box(go)).height - 44)).toBeLessThanOrEqual(1)
    await expect(go).toBeFocused()

    const pile = now.locator('[data-pile]')
    await expect(pile.locator('[data-spine]')).toHaveCount(1)
    await expect(pile.locator('[data-spine]')).toHaveAttribute('data-file-stem', 'DeepWork')
    const pileBox = await box(pile)
    expect(Math.abs(pileBox.x + pileBox.width - (grid.x + grid.width - 8))).toBeLessThanOrEqual(2)
    expect(await stemsOf(recentShelf(window))).toEqual(['two-pages', 'gone'])

    await window.keyboard.press('Enter')
    await expect.poll(openFileName(window), { timeout: 10_000 }).toBe('outline.pdf')
    await expectCurrentPage(window, 4)
    await showLibrary(window)
    await continueButton(window).click()
    await expect.poll(async () => (await libraryState(window)).shown).toBe(false)
    await expectCurrentPage(window, 4)

    await showLibrary(window)
    await resize(launched, 860)
    await expect.poll(() => stemsOf(recentShelf(window))).toEqual(['DeepWork', 'two-pages', 'gone'])
    await expect(now.locator('[data-pile]')).toHaveCount(0)
    await expect(now.getByText('2 books', { exact: true })).toBeVisible()
    expect(await sheetSize()).toEqual([176, 248, 176, 248])
    await resize(launched, 640)
    await expect.poll(sheetSize).toEqual([120, 169, 120, 169])

    // nothing being read: no section, the first book has the focus
    const done = await scope.folder({ 'two-pages.pdf': TWO })
    const doneData = await marginData([done.dir], [done.path('two-pages.pdf')])
    await writeBookState(doneData, done.path('two-pages.pdf'), 2)
    const second = await scope.launch({ userDataDir: doneData })
    await expectShelves(second.window, 1)
    await expect(spineIn(recentShelf(second.window), 'two-pages')).toBeFocused()
    await expect(readingNowSection(second.window)).toHaveCount(0)
  })

  // Catches: focus on the Library heading when the next book being read, drawn anew as the open
  // book, was the neighbour of the removed one.
  test('F069_AC6_removeOpenBookFocusesNext', async () => {
    test.setTimeout(180_000)
    const folder = await scope.folder({ 'two-pages.pdf': TWO })
    const outside = await scope.folder({ 'outline.pdf': OUTLINE, 'DeepWork.pdf': book('DeepWork.pdf') })
    const userDataDir = await marginData([folder.dir], [outside.path('outline.pdf'), outside.path('DeepWork.pdf')])
    await writeBookState(userDataDir, outside.path('outline.pdf'), 4)
    await writeBookState(userDataDir, outside.path('DeepWork.pdf'), 95)
    const launched = await scope.launch({ userDataDir })
    const { window } = launched
    await resize(launched, 1280)

    const open = openBookButton(window)
    await expect(open).toHaveAttribute('data-file-stem', 'outline')
    await expect(spineIn(readingNowSection(window).locator('[data-pile]'), 'DeepWork')).toBeVisible()
    await open.click()
    await recordButton(window, 'Remove from recent').click()
    await expect(record(window)).toHaveCount(0)
    await expect(open).toHaveAttribute('data-file-stem', 'DeepWork')
    await expect(open).toBeFocused()
  })

  // Catches: the open book or the pile repeated on Recent, missing books on top, a damaged book
  // moved to the end, cloth or a button on a missing one, blanks not one set a column.
  test('F069_AC5_recentAndSheets', async () => {
    test.setTimeout(180_000)
    const { folder, write } = await readingData({
      'corrupt.pdf': generated('corrupt.pdf'),
      'one-page.pdf': ONE
    })
    const recent = ['outline.pdf', 'gone.pdf', 'DeepWork.pdf', 'two-pages.pdf', 'one-page.pdf'].map((name) =>
      folder.path(name)
    )
    const userDataDir = await marginData([folder.dir], recent)
    await write(userDataDir)
    await writeBookState(userDataDir, folder.path('one-page.pdf'), 1)
    const launched = await scope.launch({ userDataDir, env: { BOOK_READER_E2E_SCAN_DELAY: '8000' } })
    const { window } = launched
    await resize(launched, 1280)

    // with no book open the screen stays plain until the first scan (F-060 AC-6): the blanks show
    // over an open book. outline.pdf is already the newest in Recent, so Recent's order stays.
    expect(await openPath(window, folder.path('outline.pdf'))).toBe('opened')
    await window.keyboard.press('Control+l')
    await expect(spineBlanks(window)).toHaveCount(12)
    expect(Math.abs((await box(spineBlanks(window).first())).height - 34)).toBeLessThanOrEqual(1)
    await expect(spineBlanks(window)).toHaveCount(0, { timeout: 25_000 })
    await expectShelves(window, 1)

    const shelf = recentShelf(window)
    await expect(shelf.locator('h3')).toHaveText('Recent')
    await expect(shelf.getByText("3 books, 1 can't be found", { exact: true })).toBeVisible()
    expect(await stemsOf(shelf)).toEqual(['two-pages', 'one-page', 'gone'])
    expect(await stemsOf(folderShelves(window))).toEqual([
      'corrupt',
      'DeepWork',
      'one-page',
      'outline',
      'two-pages'
    ])

    const sheet = async (spine: ReturnType<typeof spineIn>, icon: string, word: string): Promise<void> => {
      await expect(spine).toContainText(word)
      expect(Math.abs((await box(spine)).height - 34)).toBeLessThanOrEqual(1)
      expect(await css(spine, 'background-color')).toBe(WHITE)
      expect([await css(spine, 'border-top-style'), await css(spine, 'border-top-width')]).toEqual(['dashed', '1px'])
      expect(await css(spine, 'border-top-color')).toBe(INK)
      await expect(spine.locator(`svg[data-spine-icon="${icon}"]`)).toBeVisible()
      await expect(spine.locator('[data-spine-progress]')).toHaveCount(0)
    }
    await sheet(spineIn(shelf, 'gone'), 'warning', 'Missing')
    await expect(spineIn(shelf, 'gone')).toHaveAccessibleName(/, missing$/)
    await sheet(spineIn(folderShelves(window), 'corrupt'), 'danger', 'Damaged')
    // nothing stands on or under a book
    await expect(shelf.getByRole('button')).toHaveCount(3)

    const bare = await scope.folder({ 'notes.txt': { text: 'not a book' } })
    const lost = await scope.folder({ 'one-page.pdf': ONE })
    const otherData = await marginData([bare.dir, lost.dir])
    await lost.remove()
    const second = await scope.launch({ userDataDir: otherData })
    await expect(folderShelves(second.window)).toHaveCount(2)
    const bareBoard = folderShelves(second.window).nth(0).locator('[data-board]')
    await expect(bareBoard).toContainText('No PDF files here yet.')
    await expect(bareBoard.getByRole('button', { name: 'Rescan', exact: true })).toBeVisible()
    await expect(folderShelves(second.window).nth(1).locator('[data-board]')).toContainText(UNREACHABLE_MESSAGE)

    const empty = await scope.launch({ userDataDir: await marginData([]) })
    await expect(empty.window.getByText('Your shelf is empty.', { exact: true })).toBeVisible()
    await expect(empty.window.locator('[data-board-line]')).toHaveCount(1)
  })

  // Catches: no ring or record; the page jumping when columns change; focus lost on a book that
  // moves to another board; a Tab stop a book; arrows that scroll or turn the page behind.
  test('F069_AC6_selectAndKeyboard', async () => {
    test.setTimeout(240_000)
    const big = await scope.folder(bigFiles())
    const small = await scope.folder({ 'c1.pdf': ONE, 'c2.pdf': ONE, 'other.pdf': OUTLINE })
    const userDataDir = await marginData(
      [big.dir, small.dir],
      [big.path('outline.pdf'), small.path('other.pdf'), small.path('c1.pdf')]
    )
    await writeBookState(userDataDir, big.path('outline.pdf'), 4)
    await writeBookState(userDataDir, small.path('other.pdf'), 4)
    await writeBookState(userDataDir, small.path('c1.pdf'), 1)
    const launched = await scope.launch({ userDataDir })
    const { window } = launched
    await resize(launched, 1280)
    await expectShelves(window, 2)

    // open a book under the Library: the arrows must not turn its pages
    await expect(continueButton(window)).toBeFocused()
    await window.keyboard.press('Enter')
    await expect.poll(openFileName(window), { timeout: 10_000 }).toBe('outline.pdf')
    await expectCurrentPage(window, 4)
    await showLibrary(window)

    const shelfA = folderShelves(window).nth(0)
    const shelfB = folderShelves(window).nth(1)
    const pileBook = spineIn(readingNowSection(window).locator('[data-pile]'), 'other')
    await expect(pileBook).toBeVisible()

    // Tab: one stop a shelf
    await window.getByRole('button', { name: 'Add folder', exact: true }).focus()
    const stops: string[] = []
    for (let presses = 0; presses < 14; presses++) {
      await window.keyboard.press('Tab')
      stops.push(
        (await window.evaluate(`(() => {
          const el = document.activeElement
          if (el.hasAttribute('data-continue')) return 'continue'
          if (el.hasAttribute('data-open-book')) return 'open:' + el.getAttribute('data-file-stem')
          if (el.hasAttribute('data-spine')) {
            const shelf = el.closest('[data-shelf-row]')
            const where = shelf.hasAttribute('data-reading-now') ? 'pile' : shelf.hasAttribute('data-recent-books') ? 'recent'
              : 'folder'
            return where + ':' + el.getAttribute('data-file-stem')
          }
          return (el.getAttribute('aria-label') || el.textContent || '').trim()
        })()`)) as string
      )
    }
    const wanted = ['continue', 'open:outline', 'pile:other', 'recent:c1', 'folder:b01', 'Remove folder', 'folder:c1', 'Remove folder']
    const from = stops.indexOf('continue')
    expect(stops.slice(from, from + wanted.length)).toEqual(wanted)

    // arrows inside a shelf
    const piles = expectedPiles(BIG)
    const order = piles.flat()
    const focused = (): Promise<string> =>
      window.evaluate(`document.activeElement.getAttribute('data-file-stem') || ''`) as Promise<string>
    const press = async (key: string): Promise<string> => {
      await window.keyboard.press(key)
      return focused()
    }
    const first = spineIn(shelfA, order[0]!)
    await first.focus()
    await first.evaluate((el) => (el as unknown as { scrollIntoView(o: object): void }).scrollIntoView({ block: 'center' }))
    const scrollMark = async (): Promise<number> => (await box(first)).y
    const placed = await scrollMark()
    expect(await press('ArrowUp')).toBe(order[0])
    expect(await press('ArrowLeft')).toBe(order[0])
    expect(await scrollMark()).toBe(placed)
    expect(await press('ArrowDown')).toBe(order[1])
    expect(await press('End')).toBe(order.at(-1))
    expect(await press('ArrowDown')).toBe(order.at(-1))
    expect(await press('Home')).toBe(order[0])
    for (let i = 1; i < piles[0]!.length; i++) await window.keyboard.press('ArrowDown')
    expect(await focused()).toBe(piles[0]!.at(-1))
    expect(await press('ArrowDown')).toBe(piles[1]![0])
    expect(await press('ArrowUp')).toBe(piles[0]!.at(-1))
    await window.keyboard.press('Home')
    // Right and Left: the book in the next pile at about the same height above the board
    const [boardOne] = (await shelfBoxes(window)).find((s) => s.boards[0]!.piles[0]!.books[0]!.stem === order[0])!.boards
    const height = (b: { y: number; height: number }): number => boardOne!.line.y - (b.y + b.height / 2)
    const fromBook = boardOne!.piles[0]!.books[0]!
    const nearest = [...boardOne!.piles[1]!.books].sort(
      (x, y) => Math.abs(height(x) - height(fromBook)) - Math.abs(height(y) - height(fromBook))
    )[0]!
    expect(await press('ArrowRight')).toBe(nearest.stem)
    expect(piles[0]).toContain(await press('ArrowLeft'))

    // the stop is the book last focused there
    await spineIn(shelfA, order[2]!).focus()
    await window.keyboard.press('Shift+Tab')
    await window.keyboard.press('Tab')
    expect(await focused()).toBe(order[2])

    // no arrow turned a page of the book behind
    await window.keyboard.press('Control+l')
    await expect.poll(async () => (await libraryState(window)).shown).toBe(false)
    await expectCurrentPage(window, 4)
    await showLibrary(window)

    // a click: ring, record, fewer columns, the book keeps its height in the window
    const hasRing = (stemName: string, where: ReturnType<typeof spineIn>): Promise<boolean> =>
      where.and(window.locator(`[data-file-stem="${stemName}"]`)).evaluate((el, ink) => {
        const style = (globalThis as unknown as {
          getComputedStyle(e: unknown): { outlineStyle: string; outlineWidth: string; outlineColor: string }
        }).getComputedStyle
        return [el, el.parentElement].some((node) => {
          const s = style(node)
          return s.outlineStyle === 'solid' && s.outlineWidth === '2px' && s.outlineColor === ink
        })
      }, INK)
    const target = piles[1]!.at(-1)!
    const chosen = spineIn(shelfA, target)
    await chosen.evaluate((el) => (el as unknown as { scrollIntoView(o: object): void }).scrollIntoView({ block: 'center' }))
    await chosen.hover()
    const tip = chosen.locator('xpath=..').locator('[data-spine-tip]')
    await expect(tip).toBeVisible()
    await expect(tip).toContainText(`${target}.pdf`)
    const top = (await box(chosen)).y
    await chosen.click()
    await expect(record(window)).toBeVisible()
    await expect(chosen).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => hasRing(target, chosen)).toBe(true)
    await expect.poll(async () => Math.abs((await box(chosen)).y - top)).toBeLessThanOrEqual(2)
    await expect(chosen).toBeFocused()
    await window.keyboard.press('Escape')
    await expect(record(window)).toHaveCount(0)
    await expect(chosen).toBeFocused()

    // Enter twice on the reading pile's book, which moves to Recent when the columns get fewer
    await pileBook.focus()
    await window.keyboard.press('Enter')
    await expect(record(window)).toBeVisible()
    await expect(spineIn(recentShelf(window), 'other')).toBeFocused()
    await window.keyboard.press('Enter')
    await expect.poll(openFileName(window), { timeout: 10_000 }).toBe('other.pdf')
    await expectCurrentPage(window, 4)

    // a double-click opens, also on the open book
    await showLibrary(window)
    await doubleClickAt(window, spineIn(shelfB, 'c2'))
    await expect.poll(openFileName(window), { timeout: 10_000 }).toBe('c2.pdf')
    await showLibrary(window)
    const current = await openBookButton(window).getAttribute('data-file-stem')
    await doubleClickAt(window, openBookButton(window))
    await expect.poll(openFileName(window), { timeout: 10_000 }).toBe(`${current}.pdf`)
  })

  // Catches: all boards at once, the button under the shelf or on a short one, no `continued`,
  // focus lost on the click, the selected book hidden by Show fewer.
  test('F069_AC7_showAll', async () => {
    test.setTimeout(180_000)
    const root = await scope.folder({})
    const classics = join(root.dir, 'Classics')
    await mkdir(classics)
    const names = Array.from({ length: 112 }, (_, i) => `c${String(i + 1).padStart(3, '0')}.pdf`)
    for (const name of names) await linkOrCopy(ONE, join(classics, name))
    const short = await scope.folder({ 'p1.pdf': ONE, 'p2.pdf': ONE })
    const launched = await scope.launch({ userDataDir: await marginData([classics, short.dir]) })
    const { window } = launched
    await resize(launched, 1280)
    await expectShelves(window, 2)

    const shelf = folderShelves(window).nth(0)
    const boards = shelf.locator('[data-board]')
    const wanted = expectedPiles(names)
    await expect(boards).toHaveCount(2)
    const labels = shelf.locator('[data-shelf-label]')
    await expect(labels).toContainText(['Classics', 'Classics, continued'])
    await expect(labels.first()).not.toContainText('continued')
    expect(await stemsOf(shelf)).toEqual(wanted.slice(0, 8).flat())
    const all = shelf.getByRole('button', { name: 'Show all 112', exact: true })
    const lastLabel = shelf.locator('[data-shelf-label]').last()
    await expect(lastLabel.getByRole('button', { name: 'Show all 112', exact: true })).toBeVisible()
    await expect(folderShelves(window).nth(1).getByRole('button', { name: /^Show / })).toHaveCount(0)

    await all.click()
    const fewer = shelf.getByRole('button', { name: 'Show fewer', exact: true })
    await expect(fewer).toBeFocused()
    await expect(boards).toHaveCount(Math.ceil(wanted.length / 4))
    expect(await stemsOf(shelf)).toEqual(wanted.flat())
    await fewer.click()
    await expect(all).toBeFocused()
    await expect(boards).toHaveCount(2)

    await all.click()
    const lastBook = spineIn(shelf, 'c112')
    await lastBook.click()
    await expect(record(window)).toBeVisible()
    await shelf.getByRole('button', { name: 'Show fewer', exact: true }).click()
    await expect(lastBook).toBeVisible()
    await expect(lastBook).toHaveAttribute('aria-pressed', 'true')
    await expect(recordButton(window, 'Start reading')).toBeVisible()
  })

  // Saves the three pictures the ui-designer holds beside Piles, PilesNarrow and PilesDark.
  test('F069_AC8_pictures', async () => {
    test.setTimeout(180_000)
    const big = await scope.folder(bigFiles())
    const { folder, recent, write } = await readingData()
    for (const theme of ['light', 'dark']) {
      const userDataDir = await marginData([folder.dir, big.dir], recent, theme)
      await write(userDataDir)
      const launched = await scope.launch({ userDataDir })
      const { window } = launched
      const shoot = async (width: number, name: string): Promise<void> => {
        await resize(launched, width)
        await expect(openBookButton(window)).toBeVisible()
        await expectShelves(window, 2)
        await expect(window.locator('[data-testid="spine-blank"]')).toHaveCount(0)
        await window.mouse.move(0, 0)
        await window.screenshot({ path: resolve('test-results', name) })
      }
      if (theme === 'light') {
        await shoot(1280, 'margin-piles.png')
        await shoot(860, 'margin-piles-narrow.png')
      } else {
        await shoot(1280, 'margin-piles-dark.png')
      }
      await launched.close({ keepUserData: true })
    }
  })
})
