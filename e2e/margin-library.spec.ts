// F-060: the Library as shelves of books, in the Margin look. e2e code has no DOM types: page-side
// code is a string. F-069 laid the books flat in piles: the element names are in helpers/piles.ts.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { rm } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { expectInnerSize, setContentSize } from './helpers/book-spread'
import { expectCurrentPage, writeBookState } from './helpers/book-state'
import { stubOpenDialog } from './helpers/dialog'
import { cancelDrag, dragFiles } from './helpers/drop'
import { generated } from './helpers/fixtures'
import { makeUserDataDir } from './helpers/launch'
import {
  UNREACHABLE_MESSAGE,
  coverStats,
  libraryScope,
  removeFolderButtons,
  setFolderDialogResult
} from './helpers/library'
import {
  CLOTH_COLOURS,
  box,
  continueButton,
  css,
  folderShelves as folderRows,
  openBookButton,
  readingNowSection,
  recentShelf as recentRow,
  spineBlanks as blanks,
  stemSelector as stem,
  stemsOf
} from './helpers/piles'
import { getOpenBook, openPath, toastTexts } from './helpers/open-book'
import { readSession } from './helpers/reopen'
import { SUCCESS_TOAST, makeMovedBook, relocateButton } from './helpers/relocate'
import { writeStorageFile } from './helpers/saved'
import { doubleClickAt, record, recordButton } from './helpers/record'
import { writeSettingsFile } from './helpers/settings'
import { expectedTitleOf, readTitlesFile } from './helpers/titles'

const ONE = generated('one-page.pdf')
const TWO = generated('two-pages.pdf')
const OUTLINE = generated('outline.pdf')
const LONG = generated('long-title.pdf')

const WHITE = 'rgb(255, 255, 255)'
const INK = 'rgb(20, 23, 26)'
const scope = libraryScope()
const tempDirs: string[] = []
test.afterEach(async () => {
  await scope.cleanup()
  for (const dir of tempDirs.splice(0)) await rm(dir, { recursive: true, force: true })
})

/** A user-data folder in the Margin look, Light, with these library folders and Recent books. */
async function marginData(folders: string[], recent: string[] = [], userDataDir?: string): Promise<string> {
  const dir = userDataDir ?? (await makeUserDataDir())
  await writeSettingsFile(dir, { schemaVersion: 1, look: 'margin', theme: 'light', libraryFolders: folders })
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

const recentSpine = (window: Page, name: string): Locator => recentRow(window).locator(stem(name))
const folderSpine = (window: Page, name: string): Locator => folderRows(window).locator(stem(name))
/** The wrapper of a folder spine: its button's parent. */
const wrapOf = (spine: Locator): Locator => spine.locator('xpath=..')

/** Presses Tab until `target` has the focus (keyboard focus, so `:focus-visible` rules apply). */
async function tabTo(window: Page, target: Locator): Promise<void> {
  for (let presses = 0; presses < 30; presses++) {
    await window.keyboard.press('Tab')
    if (await target.evaluate((el) => el === el.ownerDocument.activeElement)) break
  }
  await expect(target).toBeFocused()
}

async function showLibrary(window: Page): Promise<void> {
  await window.keyboard.press('Control+l')
  await expect(folderRows(window).first()).toBeVisible()
}

const openFileName = (window: Page) => async (): Promise<string | undefined> => (await getOpenBook(window))?.fileName

test.describe('Margin library: shelves of books', () => {
  // Catches: folders sorted by name, no Recent shelf or Recent books missing from their folder shelf,
  // covers or folder pills still drawn, no name under the board, no way left to remove a folder.
  test('F060_AC1_recentThenFolderRows', async () => {
    test.setTimeout(90_000)
    const one = await scope.folder({ 'one-page.pdf': ONE, 'two-pages.pdf': TWO })
    const two = await scope.folder({ 'outline.pdf': OUTLINE })
    // settings order, deliberately the reverse of the names' order
    const [first, second] = [one, two].sort((a, b) => (a.dir < b.dir ? 1 : -1))
    const userDataDir = await marginData(
      [first!.dir, second!.dir],
      [two.path('outline.pdf'), one.path('one-page.pdf')]
    )
    const { app, window } = await scope.launch({ userDataDir })
    await setContentSize(app, 1280, 800)
    await expectInnerSize(window, 1280, 800)
    const rows = window.locator('[data-shelf-row]')

    await expect(rows).toHaveCount(3)
    await expect(rows.first()).toHaveAttribute('data-recent-books', '')
    await expect.poll(() => stemsOf(rows.nth(0))).toEqual(['outline', 'one-page'])
    for (const [index, folder] of [first!, second!].entries()) {
      const row = rows.nth(index + 1)
      await expect.poll(() => stemsOf(row)).toEqual(folder === one ? ['one-page', 'two-pages'] : ['outline'])
      const label = row.locator('[data-shelf-label]')
      expect(Math.abs((await box(label)).height - 36)).toBeLessThanOrEqual(1)
      expect((await box(label)).y).toBeGreaterThan((await box(row.locator('[data-board-line]'))).y)
      await expect(label.locator('h3')).toHaveText(basename(folder.dir))
      // on one column the path shows on hover of the name, on more it is written there
      await label.locator('h3').hover()
      await expect(row.getByText(new RegExp(`\\\\${basename(folder.dir)}`)).filter({ visible: true })).toHaveCount(1)
    }
    const recentLabel = recentRow(window).locator('[data-shelf-label]')
    await expect(recentLabel).toContainText('Recent')
    await expect(window.locator('img')).toHaveCount(0)
    await expect(window.getByRole('list', { name: 'Library folders' })).toHaveCount(0)
    await expect(window.getByText(/All books/)).toHaveCount(0)

    // "Remove folder" sits by the folder's name, with today's Undo
    await expect(removeFolderButtons(window)).toHaveCount(2)
    await rows.nth(1).getByRole('button', { name: 'Remove folder', exact: true }).click()
    await expect(folderRows(window)).toHaveCount(1)
    await window.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(folderRows(window)).toHaveCount(2)
    await expect.poll(() => stemsOf(rows.nth(1))).toEqual(first === one ? ['one-page', 'two-pages'] : ['outline'])
  })

  // Catches: a wrong size, progress on an unread book, a title upright or unclipped, covers still
  // made (titles read by making covers), titles never read, a colour by file name, no tip.
  test('F060_AC2_neverOpenedSpine', async () => {
    test.setTimeout(90_000)
    // three files with the same title: the same colour
    const folder = await scope.folder({
      'bad-title.pdf': generated('bad-title.pdf'),
      'long-a.pdf': LONG,
      'long-b.pdf': LONG,
      'long-c.pdf': LONG
    })
    const userDataDir = await marginData([folder.dir])
    const launched = await scope.launch({ userDataDir })
    const { window } = launched
    const longTitle = await expectedTitleOf(LONG)
    expect(longTitle).toHaveLength(120)

    const spine = folderSpine(window, 'long-a')
    const title = wrapOf(spine).locator('[data-spine-title]')
    await expect(title).toHaveText(longTitle)
    await expect(spine).toHaveAccessibleName(`${longTitle}, not started`)
    const size = await box(spine)
    expect([32, 34, 36]).toContain(Math.round(size.height))
    expect(size.width).toBeGreaterThan(180)
    await expect(wrapOf(spine).locator('[data-spine-progress]')).toHaveCount(0)

    expect([WHITE, INK]).toContain(await css(title, 'color'))
    expect(await css(title, 'font-size')).toBe('14px')
    expect(await css(title, 'writing-mode')).toBe('horizontal-tb')
    const titleBox = await box(title)
    // one line from 20 px inside the left edge, clipped with an ellipsis
    expect(titleBox.height).toBeLessThanOrEqual(19)
    expect(Math.abs(titleBox.x - size.x - 20)).toBeLessThanOrEqual(3)
    expect(titleBox.x + titleBox.width).toBeLessThanOrEqual(size.x + size.width - 17)
    expect(await css(title, 'text-overflow')).toBe('ellipsis')

    const bad = folderSpine(window, 'bad-title')
    const badTitle = await expectedTitleOf(generated('bad-title.pdf'))
    await expect(wrapOf(bad).locator('[data-spine-title]')).toHaveText(badTitle)
    // every title was asked for, and no cover was made
    await expect
      .poll(async () => Object.keys((await readTitlesFile(userDataDir))?.titles ?? {}).length, { timeout: 20_000 })
      .toBe(4)
    expect((await coverStats(window)).made).toBe(0)

    const colour = await css(spine, 'background-color')
    expect(CLOTH_COLOURS).toContain(colour)
    for (const name of ['long-b', 'long-c']) {
      await expect(folderSpine(window, name)).toHaveAccessibleName(`${longTitle}, not started`)
      expect(await css(folderSpine(window, name), 'background-color')).toBe(colour)
      expect((await box(folderSpine(window, name))).height).toBe(size.height)
      expect((await box(folderSpine(window, name))).width).toBe(size.width)
    }
    const badColour = await css(bad, 'background-color')

    const tip = wrapOf(spine).locator('[data-spine-tip]')
    await expect(tip).toBeHidden()
    await spine.hover()
    await expect(tip).toBeVisible()
    await expect(tip).toContainText(longTitle)
    await expect(tip).toContainText('long-a.pdf')
    await window.mouse.move(0, 0)
    await expect(tip).toBeHidden()
    // one Tab stop a shelf (F-069 AC-6): the one last focused there. Leave the shelf, Tab back in.
    await spine.focus()
    await window.keyboard.press('Shift+Tab')
    await expect(tip).toBeHidden()
    await tabTo(window, spine)
    await expect(tip).toBeVisible()

    await launched.close({ keepUserData: true })
    const second = await scope.launch({ userDataDir })
    await expect(folderSpine(second.window, 'long-a')).toHaveAccessibleName(`${longTitle}, not started`)
    expect(await css(folderSpine(second.window, 'long-a'), 'background-color')).toBe(colour)
    expect(await css(folderSpine(second.window, 'bad-title'), 'background-color')).toBe(badColour)
  })

  // Catches: thickness or progress not from the saved page, folder books that only know Recent's data.
  test('F060_AC3_openedSpineBandSurvivesRemove', async () => {
    test.setTimeout(90_000)
    const folder = await scope.folder({ 'outline.pdf': OUTLINE })
    const userDataDir = await marginData([folder.dir], [folder.path('outline.pdf')])
    await writeBookState(userDataDir, folder.path('outline.pdf'), 4)
    const { window } = await scope.launch({ userDataDir })

    const checkOpened = async (spine: Locator): Promise<void> => {
      const line = wrapOf(spine).locator('[data-spine-progress]')
      await expect(line).toHaveCount(1)
      const size = await box(spine)
      // 32 + 8 / 100, rounded; page 4 of 8 is half
      expect(Math.abs(size.height - 32)).toBeLessThanOrEqual(1)
      const lineBox = await box(line)
      expect(Math.abs((await box(line.locator('[data-spine-fill]'))).width / lineBox.width - 0.5)).toBeLessThanOrEqual(0.03)
      expect(Math.abs(lineBox.y + lineBox.height - (size.y + size.height))).toBeLessThanOrEqual(2)
    }
    // being read: the open book, not a lying one on Recent
    const open = readingNowSection(window).locator('[data-open-book]')
    await expect(open).toHaveAccessibleName(/, page 4 of 8$/)
    await expect(recentRow(window)).toHaveCount(0)
    await checkOpened(folderSpine(window, 'outline'))

    // F-062: removing is in the book's record; no book carries the button
    await expect(readingNowSection(window).getByRole('button', { name: 'Remove from recent', exact: true })).toHaveCount(0)
    await open.click()
    await recordButton(window, 'Remove from recent').click()
    await expect(readingNowSection(window)).toHaveCount(0)
    await expect(recentRow(window)).toHaveCount(0)
    await checkOpened(folderSpine(window, 'outline'))
    // a new scan still knows the page, without Recent
    await folder.put('one-page.pdf', ONE)
    await window.getByRole('button', { name: 'Rescan', exact: true }).click()
    await expect(folderSpine(window, 'one-page')).toBeVisible()
    await checkOpened(folderSpine(window, 'outline'))
    await expect(folderSpine(window, 'outline')).toHaveAccessibleName(/, page 4 of 8$/)
  })

  // Catches: no first focus, a spine that isn't a button or doesn't open, the saved page lost,
  // spines before the header or out of row order in Tab, wrong button names.
  test('F060_AC4_openByClickAndKeyboard', async () => {
    test.setTimeout(120_000)
    const folder = await scope.folder({ 'outline.pdf': OUTLINE, 'two-pages.pdf': TWO })
    const userDataDir = await marginData([folder.dir], [folder.path('outline.pdf')])
    await writeBookState(userDataDir, folder.path('outline.pdf'), 4)
    const { window } = await scope.launch({ userDataDir })
    const outlineName = `${await expectedTitleOf(OUTLINE)}, page 4 of 8`

    const first = openBookButton(window)
    await expect(continueButton(window)).toBeFocused()
    await expect(first).toHaveRole('button')
    await expect(first).toHaveAccessibleName(outlineName)
    await expect(folderSpine(window, 'outline')).toHaveAccessibleName(outlineName)
    await expect(folderSpine(window, 'two-pages')).toHaveAccessibleName(
      `${await expectedTitleOf(TWO)}, not started`
    )

    await window.getByRole('button', { name: 'Add folder', exact: true }).focus()
    const order: string[] = []
    for (let presses = 0; presses < 12; presses++) {
      await window.keyboard.press('Tab')
      order.push(
        (await window.evaluate(`(() => {
          const el = document.activeElement
          if (el.hasAttribute('data-continue')) return 'continue'
          if (el.hasAttribute('data-open-book')) return 'open:' + el.getAttribute('data-file-stem')
          if (el.hasAttribute('data-spine'))
            return (el.closest('[data-recent-books]') ? 'recent:' : 'folder:') + el.getAttribute('data-file-stem')
          return (el.getAttribute('aria-label') || el.textContent || '').trim()
        })()`)) as string
      )
    }
    const wanted = ['Rescan', 'Open a file', 'continue', 'open:outline', 'folder:outline', 'Remove folder']
    expect(order.filter((item) => wanted.includes(item)).slice(0, wanted.length)).toEqual(wanted)
    // one stop a shelf: the next book is reached with an arrow
    expect(order).not.toContain('folder:two-pages')
    await folderSpine(window, 'outline').focus()
    await window.keyboard.press('ArrowDown')
    await expect(folderSpine(window, 'two-pages')).toBeFocused()

    // F-062: Enter selects (focus stays), Enter again opens
    const enterTwice = async (spine: Locator): Promise<void> => {
      await spine.focus()
      await window.keyboard.press('Enter')
      await expect(record(window)).toBeVisible()
      await expect(spine).toBeFocused()
      await window.keyboard.press('Enter')
    }

    // Enter twice on the open book
    await enterTwice(first)
    await expect.poll(openFileName(window), { timeout: 10_000 }).toBe('outline.pdf')
    await expectCurrentPage(window, 4)

    // a double-click on a folder spine
    await showLibrary(window)
    await doubleClickAt(window, folderSpine(window, 'two-pages'))
    await expect.poll(openFileName(window), { timeout: 10_000 }).toBe('two-pages.pdf')

    // Enter twice on a folder spine
    await showLibrary(window)
    await enterTwice(folderSpine(window, 'outline'))
    await expect.poll(openFileName(window), { timeout: 10_000 }).toBe('outline.pdf')
    await expectCurrentPage(window, 4)

    // a double-click on a Recent book, and on the open book
    await showLibrary(window)
    await doubleClickAt(window, recentSpine(window, 'two-pages'))
    await expect.poll(openFileName(window), { timeout: 10_000 }).toBe('two-pages.pdf')
    await showLibrary(window)
    await doubleClickAt(window, openBookButton(window))
    await expect.poll(openFileName(window), { timeout: 10_000 }).toBe('outline.pdf')
  })

  // Catches: a missing or damaged book drawn as a normal spine (band, colour), Relocate or Remove
  // out of the keyboard's reach or wired to nothing, a damaged file never marked.
  test('F060_AC5_missingAndDamaged', async () => {
    test.setTimeout(180_000)
    const folder = await scope.folder({ 'corrupt.pdf': generated('corrupt.pdf') })
    let gonePath = ''
    const moved = await makeMovedBook({
      beforeLaunch: async (book) => {
        gonePath = join(book.dir, 'a', 'gone.pdf')
        await marginData([folder.dir], [book.oldPath, gonePath], book.userDataDir)
      }
    })
    const { app, window, userDataDir } = await scope.launch({ userDataDir: moved.userDataDir })
    tempDirs.push(moved.dir)

    const white = async (spine: Locator): Promise<void> => {
      expect(await css(spine, 'background-color')).toBe(WHITE)
      expect(await css(spine, 'border-top-style')).toBe('dashed')
      await expect(wrapOf(spine).locator('[data-spine-progress]')).toHaveCount(0)
      const size = await box(spine)
      expect(Math.abs(size.height - 34)).toBeLessThanOrEqual(1)
      const icon = await box(spine.locator('svg').last())
      expect(Math.abs(icon.y + icon.height / 2 - (size.y + size.height / 2))).toBeLessThanOrEqual(4)
    }
    const missing = recentSpine(window, 'book')
    await expect(missing).toHaveAccessibleName('book, page 3 of 4, missing', { timeout: 15_000 })
    await expect(recentSpine(window, 'gone')).toHaveAccessibleName('gone, not started, missing')
    await white(missing)

    // F-062: Relocate and Remove are in the record, not on the spine
    await expect(recentRow(window).getByRole('button', { name: 'Relocate book…', exact: true })).toHaveCount(0)
    await expect(recentRow(window).getByRole('button', { name: 'Remove from recent', exact: true })).toHaveCount(0)

    // the damaged file, once its title was tried
    const damaged = folderSpine(window, 'corrupt')
    await expect(damaged).toHaveAccessibleName('corrupt, Damaged', { timeout: 20_000 })
    await expect(damaged).toContainText('Damaged')
    await white(damaged)
    await damaged.click()
    await recordButton(window, 'Start reading').click()
    await expect
      .poll(() => toastTexts(window), { timeout: 10_000 })
      .toContain('"corrupt.pdf" is damaged and can\'t be opened.')

    // Relocate by keyboard
    await stubOpenDialog(app, moved.newPath)
    await missing.focus()
    await window.keyboard.press('Enter')
    const relocate = relocateButton(record(window))
    await expect(relocate).toBeVisible()
    await tabTo(window, relocate)
    await window.keyboard.press('Enter')
    await expect
      .poll(() => toastTexts(window), { timeout: 20_000 })
      .toContain(SUCCESS_TOAST(basename(moved.newPath)))
    await expect(recentSpine(window, 'book')).toHaveCount(0)
    await expect(recentSpine(window, 'renamed book')).toHaveAccessibleName(/, page 3 of 4$/, { timeout: 10_000 })

    // the other one removed by keyboard
    const gone = recentSpine(window, 'gone')
    const removeGone = recordButton(window, 'Remove from recent')
    await gone.focus()
    await window.keyboard.press('Enter')
    await expect(removeGone).toBeVisible()
    await tabTo(window, removeGone)
    await window.keyboard.press('Enter')
    await expect(gone).toHaveCount(0)
    await expect
      .poll(async () => {
        const session = await readSession(userDataDir)
        return ((session?.['recentBooks'] ?? []) as Array<{ path: string }>).map((entry) => entry.path)
      })
      .toEqual([moved.newPath])
  })

  // Catches: no blanks (or blanks on every rescan), the old empty screens left in Margin, the
  // empty or unreachable folder hidden, Classic's drop words and frame.
  test('F060_AC6_blanksEmptyAndDrop', async () => {
    test.setTimeout(180_000)
    const folder = await scope.folder({ 'outline.pdf': OUTLINE })
    const slow = await scope.launch({
      userDataDir: await marginData([folder.dir]),
      env: { BOOK_READER_E2E_SCAN_DELAY: '8000' }
    })
    await setContentSize(slow.app, 1280, 800)
    await expectInnerSize(slow.window, 1280, 800)
    await expect(blanks(slow.window)).toHaveCount(0)
    expect(await openPath(slow.window, ONE)).toBe('opened')
    await slow.window.keyboard.press('Control+l')
    // three grey sheets in each of the four columns
    await expect(blanks(slow.window)).toHaveCount(12)
    await expect(folderSpine(slow.window, 'outline')).toBeVisible({ timeout: 25_000 })
    await expect(blanks(slow.window)).toHaveCount(0)

    await folder.put('two-pages.pdf', TWO)
    await slow.window.evaluate(`(() => {
      window.__shelf = { blanks: 0, fewest: 99 }
      const look = () => {
        const s = window.__shelf
        s.blanks = Math.max(s.blanks, document.querySelectorAll('[data-testid="spine-blank"]').length)
        s.fewest = Math.min(s.fewest, document.querySelectorAll('[data-spine][data-file-stem="outline"]').length)
      }
      new MutationObserver(look).observe(document.body, { subtree: true, childList: true })
      look()
    })()`)
    await slow.window.getByRole('button', { name: 'Rescan', exact: true }).click()
    await expect(folderSpine(slow.window, 'two-pages')).toBeVisible({ timeout: 25_000 })
    expect(await slow.window.evaluate(`window.__shelf`)).toEqual({ blanks: 0, fewest: 1 })
    await slow.close()

    // no folder, no Recent book
    const empty = await scope.launch({ userDataDir: await marginData([]) })
    const { window, app } = empty
    await expect(window.getByText('Your shelf is empty.', { exact: true })).toBeVisible()
    const open = window.getByRole('button', { name: 'Open a file', exact: true })
    const add = window.getByRole('button', { name: 'Add a library folder', exact: true })
    expect(Math.abs((await box(open)).height - 44)).toBeLessThanOrEqual(1)
    expect((await box(add)).y).toBeGreaterThanOrEqual((await box(open)).y + (await box(open)).height - 1)
    await expect(window.getByText('or drop a PDF here')).toBeVisible()
    await expect(window.getByText('Pick a book to start reading')).toHaveCount(0)

    await dragFiles(empty, [ONE])
    const zone = window.getByTestId('drop-zone')
    await expect(zone).toContainText('Drop to open')
    const frame = (await zone.evaluate((el) => {
      const style = (globalThis as unknown as {
        getComputedStyle(e: unknown): { borderTopStyle: string; borderTopWidth: string; borderTopColor: string }
      }).getComputedStyle
      const all = [el, ...Array.from((el as unknown as { querySelectorAll(s: string): ArrayLike<unknown> }).querySelectorAll('*'))]
      return all
        .map((node) => style(node))
        .filter((s) => s.borderTopStyle === 'dashed')
        .map((s) => `${s.borderTopWidth} ${s.borderTopColor}`)
    })) as string[]
    expect(frame).toEqual([`2px ${INK}`])
    await cancelDrag(empty)

    // both buttons of the empty shelf work
    await stubOpenDialog(app, ONE)
    await open.click()
    await expect.poll(openFileName(window), { timeout: 10_000 }).toBe('one-page.pdf')
    await empty.close({ keepUserData: true })
    const added = await scope.launch({ userDataDir: await marginData([]) })
    const picked = await scope.folder({ 'two-pages.pdf': TWO })
    await setFolderDialogResult(added.app, picked.dir)
    await added.window.getByRole('button', { name: 'Add a library folder', exact: true }).click()
    await expect(folderSpine(added.window, 'two-pages')).toBeVisible()

    // an empty folder and one that can't be reached
    const bare = await scope.folder({ 'notes.txt': { text: 'not a book' } })
    const lost = await scope.folder({ 'one-page.pdf': ONE })
    const userDataDir = await marginData([bare.dir, lost.dir])
    await lost.remove()
    const second = await scope.launch({ userDataDir })
    await expect(folderRows(second.window)).toHaveCount(2)
    const bareRow = folderRows(second.window).nth(0)
    await expect(bareRow).toContainText('No PDF files here yet.')
    await expect(folderRows(second.window).nth(1)).toContainText(UNREACHABLE_MESSAGE)
    await expect(folderRows(second.window).nth(1).locator('[data-shelf-label]')).toContainText(basename(lost.dir))
    await bare.put('two-pages.pdf', TWO)
    await bareRow.getByRole('button', { name: 'Rescan', exact: true }).click()
    await expect(folderSpine(second.window, 'two-pages')).toBeVisible()
  })
})
