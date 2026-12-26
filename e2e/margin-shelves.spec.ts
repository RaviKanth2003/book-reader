// F-057: shelves of my own in the Margin Library. The element names are in helpers/shelves.ts and
// helpers/piles.ts. Light, 1280 x 800; the library folders are temp folders of fixture copies.
// Fixed waits below are only for "nothing happens" checks, which have no state to wait for.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { mkdir, rename, rm, stat, unlink } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import {
  confirmButton,
  dataResult,
  readBackup,
  restoreButton,
  restoreConfirm,
  waitQuit
} from './helpers/backup'
import { expectInnerSize, setContentSize } from './helpers/book-spread'
import { booksFolder, bookStatePath, writeBookState } from './helpers/book-state'
import { stubOpenDialog } from './helpers/dialog'
import { setNextSavePath } from './helpers/export'
import { generated } from './helpers/fixtures'
import { bookIdentity, highlightsFolder, keyOf } from './helpers/highlights-file'
import { logText, storageFolder, type LaunchedApp } from './helpers/launch'
import {
  addFolderButton,
  libraryScope,
  libraryState,
  setFolderDialogResult,
  snapshotTree
} from './helpers/library'
import { getOpenBook, openPath, toastTexts } from './helpers/open-book'
import {
  box,
  css,
  folderShelves,
  libraryShelves,
  openBookButton,
  recentShelf,
  spineIn,
  stemsOf
} from './helpers/piles'
import { record, recordButton, recordTitle } from './helpers/record'
import {
  BOOK_REFUSED,
  DRAG_HERE,
  JAVA,
  REFERENCE,
  addToShelf,
  callShelves,
  chips,
  dragCopy,
  dragOnto,
  dragged,
  dropGap,
  dropPlaceInHeader,
  expectShelfIds,
  fileText,
  makeShelf,
  moveOver,
  nameDialog,
  newShelfButton,
  ownNames,
  ownShelf,
  ownShelves,
  putOnShelves,
  recordNewShelf,
  recordShelves,
  savedNames,
  savedShelves,
  shelfCountOf,
  shelfData,
  shelfLabel,
  shelfTick,
  startDrag,
  tabTo
} from './helpers/shelves'
import { openSettingsWithButton, readSettingsBytes, writeSettingsFile } from './helpers/settings'
import { openSurfaceWithButton, settingsScreen } from './helpers/settings-screen'
import { readTitlesFile } from './helpers/titles'

const ONE = generated('one-page.pdf')
const TWO = generated('two-pages.pdf')
const OUTLINE = generated('outline.pdf')
const HIGHLIGHT_TEXT = generated('highlight-text.pdf')
const CORRUPT = generated('corrupt.pdf')
const HINT = 'Book Reader can keep up to 30 shelves.'

const scope = libraryScope()
const tempDirs: string[] = []
test.afterEach(async () => {
  await scope.cleanup()
  for (const dir of tempDirs.splice(0)) await rm(dir, { recursive: true, force: true })
})

async function launch(userDataDir: string, folders = 1, height = 800): Promise<LaunchedApp> {
  const launched = await scope.launch({ userDataDir })
  await setContentSize(launched.app, 1280, height)
  await expectInnerSize(launched.window, 1280, height)
  // Not expectShelves: it wants a book on the last folder shelf, and with every book of that folder
  // on a shelf of mine it shows the message instead.
  const shelves = folderShelves(launched.window)
  await expect(shelves).toHaveCount(folders)
  const scanned = shelves.last().locator('[data-spine]').first()
  await expect(scanned.or(shelves.last().getByText('Every book here is on a shelf.'))).toBeVisible()
  return launched
}

/** Waits for a title read from the PDF: until then the spine shows the file name, at another height. */
const expectTitle = (window: Page, name: string, title: string): Promise<void> =>
  expect(inFolder(window, name).locator('[data-spine-title]')).toHaveText(title)

/** The first folder shelf (the only one, unless a test says otherwise). */
const folder = (window: Page): Locator => folderShelves(window).first()
const inFolder = (window: Page, name: string): Locator => spineIn(folder(window), name)
const onShelf = (window: Page, shelf: string, name: string): Locator => spineIn(ownShelf(window, shelf), name)
const label = (window: Page, shelf: string): Locator => shelfLabel(ownShelf(window, shelf))
const sorted = async (scopeOf: Locator): Promise<string[]> => (await stemsOf(scopeOf)).sort()
const shelfNames = async (window: Page): Promise<string[]> => (await libraryShelves(window)).map((s) => s.name)
const opacity = (locator: Locator): Promise<string> => css(locator, 'opacity')
const outline = async (locator: Locator): Promise<string[]> => [
  await css(locator, 'outline-style'),
  await css(locator, 'outline-width'),
  await css(locator, 'outline-offset')
]
const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

const boardLines = (window: Page): Promise<number[]> =>
  window
    .locator('[data-shelf-row] [data-board-line]')
    .evaluateAll((all) => all.map((el) => Math.round((el as unknown as { getBoundingClientRect(): { y: number } }).getBoundingClientRect().y * 2) / 2))

async function showLibrary(window: Page): Promise<void> {
  await window.keyboard.press('Control+l')
  await expect.poll(async () => (await libraryState(window)).shown).toBe(true)
}

test.describe('Margin library: shelves of my own', () => {
  // Catches: no button, the shelf after the folders, case-sensitive order, the shelf only in the
  // page (gone after a restart).
  test('F057_AC1_newShelfAndRestart', async () => {
    test.setTimeout(150_000)
    const lib = await scope.folder({ 'two-pages.pdf': TWO, 'highlight-text.pdf': HIGHLIGHT_TEXT, 'outline.pdf': OUTLINE })
    const userDataDir = await shelfData([lib.dir], [], [lib.path('two-pages.pdf'), lib.path('outline.pdf')])
    await writeBookState(userDataDir, lib.path('two-pages.pdf'), 2)
    await writeBookState(userDataDir, lib.path('outline.pdf'), 4)
    const first = await launch(userDataDir)
    const { window } = first
    await expect(recentShelf(window)).toBeVisible()
    await expect(shelfCountOf(folder(window))).toContainText('3 books')
    await expect(shelfCountOf(folder(window))).not.toContainText('not on a shelf')

    await expect(newShelfButton(window)).toBeVisible()
    await newShelfButton(window).click()
    await expect(nameDialog(window)).toBeVisible()
    await expect(nameDialog(window).getByRole('textbox')).toBeFocused()
    await window.keyboard.type('Java')
    await window.keyboard.press('Enter')
    await expect(nameDialog(window)).toBeHidden()

    const java = ownShelf(window, 'Java')
    await expect(shelfCountOf(java)).toHaveText('0 books')
    await expect(java.locator('[data-board-message]')).toHaveText(DRAG_HERE)
    await expect(java.locator('[data-board-line]')).toHaveCount(1)
    await expect(java.locator('[data-spine]')).toHaveCount(0)
    await expect.poll(() => shelfNames(window)).toEqual(['Reading now', 'Recent', 'Java', basename(lib.dir)])
    await expect(shelfCountOf(folder(window))).toContainText('3 books not on a shelf')

    await makeShelf(window, 'algorithms')
    const names = ['Reading now', 'Recent', 'algorithms', 'Java', basename(lib.dir)]
    await expect.poll(() => shelfNames(window)).toEqual(names)
    expect((await savedNames(userDataDir)).sort()).toEqual(['Java', 'algorithms'])

    await first.close({ keepUserData: true })
    const second = await launch(userDataDir)
    await expect.poll(() => shelfNames(second.window)).toEqual(names)
  })

  // Catches: no 6 px threshold, a click or an opening after a drag, the source moved instead of a
  // copy, no frame, a gap on top whatever the order, other piles or boards moving, Escape closing
  // the record, a drop elsewhere changing data, the PDF written.
  test('F057_AC2_dragOntoShelf', async () => {
    test.setTimeout(180_000)
    const lib = await scope.folder({
      'a.pdf': ONE,
      'highlight-text.pdf': HIGHLIGHT_TEXT,
      'outline.pdf': OUTLINE,
      'two-pages.pdf': TWO,
      'z.pdf': ONE
    })
    const userDataDir = await shelfData([lib.dir], [JAVA, REFERENCE])
    await putOnShelves(userDataDir, lib.path('a.pdf'), [JAVA.id])
    await putOnShelves(userDataDir, lib.path('z.pdf'), [JAVA.id])
    const { window } = await launch(userDataDir)
    const java = ownShelf(window, 'Java')
    const reference = ownShelf(window, 'Reference')
    await expect(shelfCountOf(java)).toHaveText('2 books')
    await expect(shelfCountOf(folder(window))).toContainText('3 books not on a shelf')
    const source = inFolder(window, 'outline')
    const pdf = await stat(lib.path('outline.pdf'))
    const saved = async (): Promise<unknown> => [await snapshotTree(booksFolder(userDataDir)), await readSettingsBytes(userDataDir)]
    const before = await saved()
    // measured boxes must not move by themselves: wait for the two titles that differ from the file name
    await expectTitle(window, 'outline', 'Outline')
    await expectTitle(window, 'highlight-text', 'Highlight text')

    // a press and release within 6 px is still a click
    const at = await box(source)
    await window.mouse.move(at.x + 40, at.y + at.height / 2)
    await window.mouse.down()
    await window.mouse.move(at.x + 45, at.y + at.height / 2)
    await expect(dragCopy(window)).toHaveCount(0)
    await window.mouse.up()
    await expect(record(window)).toBeVisible()
    await recordButton(window, 'Close').click()
    await expect(record(window)).toHaveCount(0)

    const places = {
      a: await box(onShelf(window, 'Java', 'a')),
      z: await box(onShelf(window, 'Java', 'z')),
      other: await box(inFolder(window, 'two-pages')),
      source: await box(source),
      lines: await boardLines(window)
    }
    await startDrag(window, source)
    const pointer = await moveOver(window, label(window, 'Java'))
    await expect(dragged(window)).toHaveCount(1)
    expect(await opacity(dragged(window))).toBe('0.4')
    await expect(dragCopy(window)).toHaveAttribute('aria-hidden', 'true')
    expect(await css(dragCopy(window), 'pointer-events')).toBe('none')
    const copy = await box(dragCopy(window))
    expect(Math.abs(copy.x - pointer.x - 8)).toBeLessThanOrEqual(1)
    expect(Math.abs(copy.y - pointer.y - 8)).toBeLessThanOrEqual(1)
    await expect.poll(() => outline(java)).toEqual(['dashed', '2px', '6px'])
    expect((await outline(reference))[0]).toBe('none')
    expect((await outline(folder(window)))[0]).toBe('none')
    await expect(dropGap(java)).toHaveCount(1)
    await expect(dropGap(window)).toHaveCount(1)
    const gap = await box(dropGap(java))
    const a = await box(onShelf(window, 'Java', 'a'))
    const z = await box(onShelf(window, 'Java', 'z'))
    expect(Math.abs(gap.height - 34)).toBeLessThanOrEqual(1)
    expect(Math.abs(places.a.y - a.y - 34)).toBeLessThanOrEqual(1) // above the gap: lifted
    expect(Math.abs(places.z.y - z.y)).toBeLessThanOrEqual(0.5) // below it: unmoved
    expect(gap.y).toBeGreaterThanOrEqual(a.y + a.height - 2)
    expect(gap.y + gap.height).toBeLessThanOrEqual(z.y + 2)
    expect(await boardLines(window)).toEqual(places.lines)
    expect(await box(inFolder(window, 'two-pages'))).toEqual(places.other)
    expect(await box(source)).toEqual(places.source)

    // an empty shelf: the place lies on its board; only the shelf under the pointer is marked
    await moveOver(window, label(window, 'Reference'))
    await expect(dropGap(reference)).toHaveCount(1)
    await expect(dropGap(window)).toHaveCount(1)
    await expect.poll(async () => (await outline(java))[0]).toBe('none')
    await expect.poll(() => box(onShelf(window, 'Java', 'a'))).toEqual(places.a)

    await window.keyboard.press('Escape')
    await expect(dragCopy(window)).toHaveCount(0)
    await expect(dragged(window)).toHaveCount(0)
    await expect(dropGap(window)).toHaveCount(0)
    expect((await outline(reference))[0]).toBe('none')
    await moveOver(window, label(window, 'Java'))
    await window.mouse.up()
    await expect(record(window)).toHaveCount(0)

    // Escape ends the drag only: the record and the Library stay
    await inFolder(window, 'two-pages').click()
    await expect(record(window)).toBeVisible()
    const title = await recordTitle(window).textContent()
    await startDrag(window, inFolder(window, 'outline'))
    await expect(dragCopy(window)).toHaveCount(1)
    await window.keyboard.press('Escape')
    await expect(dragCopy(window)).toHaveCount(0)
    await window.mouse.up()
    await expect(record(window)).toBeVisible()
    expect((await libraryState(window)).shown).toBe(true)

    // letting go anywhere else, or back on its own pile
    await dragOnto(window, inFolder(window, 'outline'), window.getByRole('heading', { name: 'Library', exact: true }))
    await startDrag(window, inFolder(window, 'outline'))
    await moveOver(window, inFolder(window, 'outline'))
    await window.mouse.up()
    await pause(500)
    await expect(recordTitle(window)).toHaveText(title ?? '')
    await expect(inFolder(window, 'outline')).toHaveAttribute('aria-pressed', 'false')
    expect(await saved()).toEqual(before)
    expect(await getOpenBook(window)).toBeNull()
    await recordButton(window, 'Close').click()

    // the drop, on the shelf's label
    await dragOnto(window, inFolder(window, 'outline'), label(window, 'Java'))
    await expect(shelfCountOf(java)).toHaveText('3 books')
    expect(await stemsOf(java)).toEqual(['a', 'outline', 'z'])
    await expect(inFolder(window, 'outline')).toHaveCount(0)
    await expect(shelfCountOf(folder(window))).toContainText('2 books not on a shelf')
    await expect(onShelf(window, 'Java', 'outline')).toBeFocused()
    await expect(record(window)).toHaveCount(0)
    await expectShelfIds(userDataDir, lib.path('outline.pdf'), [JAVA.id])

    // on the shelf it is on already: the frame, no gap, no change
    const onJava = await saved()
    await startDrag(window, onShelf(window, 'Java', 'outline'))
    await moveOver(window, label(window, 'Java'))
    await expect.poll(async () => (await outline(java))[0]).toBe('dashed')
    await expect(dropGap(window)).toHaveCount(0)
    await window.mouse.up()
    await pause(500)
    expect(await saved()).toEqual(onJava)
    expect((await libraryState(window)).shown).toBe(true)
    expect(await getOpenBook(window)).toBeNull()

    const after = await stat(lib.path('outline.pdf'))
    expect([after.size, after.mtimeMs]).toEqual([pdf.size, pdf.mtimeMs])
    await inFolder(window, 'two-pages').dblclick()
    await expect.poll(async () => (await getOpenBook(window))?.fileName).toBe('two-pages.pdf')
  })

  // Catches: a move that adds, Ctrl moving, a drag from Reading now or a folder taking the book
  // away there, a drop on a folder keeping the shelf or taking all shelves off, saved data behind.
  test('F057_AC3_moveAddTakeOff', async () => {
    test.setTimeout(180_000)
    const lib = await scope.folder({ 'two-pages.pdf': TWO, 'outline.pdf': OUTLINE })
    const userDataDir = await shelfData([lib.dir], [JAVA, REFERENCE], [lib.path('outline.pdf')])
    await writeBookState(userDataDir, lib.path('outline.pdf'), 4)
    const { window } = await launch(userDataDir)
    const two = lib.path('two-pages.pdf')
    const folderLabel = (): Locator => shelfLabel(folder(window))
    await expect(ownNames(window)).toHaveText(['Java', 'Reference'])

    await dragOnto(window, inFolder(window, 'two-pages'), label(window, 'Java'))
    await expect.poll(() => stemsOf(ownShelf(window, 'Java'))).toEqual(['two-pages'])
    await expectShelfIds(userDataDir, two, [JAVA.id])

    await dragOnto(window, onShelf(window, 'Java', 'two-pages'), label(window, 'Reference'))
    await expect.poll(() => stemsOf(ownShelf(window, 'Reference'))).toEqual(['two-pages'])
    await expect(ownShelf(window, 'Java').locator('[data-spine]')).toHaveCount(0)
    await expectShelfIds(userDataDir, two, [REFERENCE.id])

    await window.keyboard.down('Control')
    await startDrag(window, onShelf(window, 'Reference', 'two-pages'))
    await moveOver(window, label(window, 'Java'))
    await expect(window.locator('[data-drag-plus]')).toBeVisible()
    await window.mouse.up()
    await window.keyboard.up('Control')
    await expectShelfIds(userDataDir, two, [JAVA.id, REFERENCE.id])
    await expect(onShelf(window, 'Java', 'two-pages')).toHaveCount(1)
    await expect(onShelf(window, 'Reference', 'two-pages')).toHaveCount(1)

    // Ctrl never takes off
    await window.keyboard.down('Control')
    await dragOnto(window, onShelf(window, 'Java', 'two-pages'), folderLabel())
    await window.keyboard.up('Control')
    await pause(500)
    await expectShelfIds(userDataDir, two, [JAVA.id, REFERENCE.id])

    // from Reading now, by its page picture: added, and still being read
    await expect(openBookButton(window).locator('img').first()).toBeVisible({ timeout: 20_000 })
    await dragOnto(window, openBookButton(window), label(window, 'Reference'))
    await expect(onShelf(window, 'Reference', 'outline')).toHaveCount(1)
    await expect(openBookButton(window)).toHaveAttribute('data-file-stem', 'outline')
    await expectShelfIds(userDataDir, lib.path('outline.pdf'), [REFERENCE.id])
    await expect(folder(window).locator('[data-spine]')).toHaveCount(0)
    await expect(folder(window)).toContainText('Every book here is on a shelf.')

    // to the folder: off the shelf it was dragged from only
    await dragOnto(window, onShelf(window, 'Java', 'two-pages'), folderLabel())
    await expect(onShelf(window, 'Java', 'two-pages')).toHaveCount(0)
    await expect(onShelf(window, 'Reference', 'two-pages')).toHaveCount(1)
    await expectShelfIds(userDataDir, two, [REFERENCE.id])
    await expect(folder(window).locator('[data-spine]')).toHaveCount(0)

    await dragOnto(window, onShelf(window, 'Reference', 'two-pages'), folderLabel())
    await expect.poll(() => stemsOf(folder(window))).toEqual(['two-pages'])
    await expectShelfIds(userDataDir, two, [])
    await expectShelfIds(userDataDir, lib.path('outline.pdf'), [REFERENCE.id])
  })

  // Catches: a control only the mouse reaches, a list that closes at the first tick, chips or rows
  // behind main, the ring lost, a Shelves block on a missing or damaged book.
  test('F057_AC4_recordByKeyboard', async () => {
    test.setTimeout(180_000)
    const lib = await scope.folder({ 'outline.pdf': OUTLINE, 'corrupt.pdf': CORRUPT })
    const userDataDir = await shelfData([lib.dir], [], [lib.path('gone.pdf')])
    const { window } = await launch(userDataDir)

    await inFolder(window, 'outline').focus()
    await window.keyboard.press('Enter')
    await expect(record(window)).toBeVisible()
    await expect(addToShelf(window)).toBeVisible()
    await expect(chips(window)).toHaveCount(0)
    await tabTo(window, addToShelf(window))
    await window.keyboard.press('Enter')
    await tabTo(window, recordNewShelf(window))
    await window.keyboard.press('Enter')
    await expect(nameDialog(window)).toBeVisible()
    await window.keyboard.type('Java')
    await window.keyboard.press('Enter')
    await expect(nameDialog(window)).toBeHidden()
    await expect(chips(window)).toHaveText(['Java'])
    await expect(shelfTick(window, 'Java')).toBeChecked()
    await expect(recordNewShelf(window)).toBeVisible()
    await expect(onShelf(window, 'Java', 'outline')).toHaveAttribute('aria-pressed', 'true')

    await tabTo(window, recordNewShelf(window))
    await window.keyboard.press('Enter')
    await window.keyboard.type('Reference')
    await window.keyboard.press('Enter')
    await expect(chips(window)).toHaveText(['Java', 'Reference'])

    await tabTo(window, shelfTick(window, 'Java'))
    await window.keyboard.press('Space')
    await expect(shelfTick(window, 'Java')).not.toBeChecked()
    await expect(chips(window)).toHaveText(['Reference'])
    await expect(onShelf(window, 'Java', 'outline')).toHaveCount(0)
    await expect(onShelf(window, 'Reference', 'outline')).toHaveAttribute('aria-pressed', 'true')
    await tabTo(window, shelfTick(window, 'Reference'))
    await window.keyboard.press('Space')
    await expect(chips(window)).toHaveCount(0)
    await expect(inFolder(window, 'outline')).toHaveAttribute('aria-pressed', 'true')
    await expectShelfIds(userDataDir, lib.path('outline.pdf'), [])
    await tabTo(window, shelfTick(window, 'Java'))
    await window.keyboard.press('Space')
    await expect(chips(window)).toHaveText(['Java'])
    const ids = (await savedShelves(userDataDir)).filter((s) => s.name === 'Java').map((s) => s.id)
    await expectShelfIds(userDataDir, lib.path('outline.pdf'), ids)

    // the header's button and the shelf's two buttons, by keyboard; Escape closes the box alone
    for (const [button, title] of [
      [newShelfButton(window), 'New shelf'],
      [ownShelf(window, 'Java').getByRole('button', { name: 'Rename shelf', exact: true }), 'Rename shelf']
    ] as const) {
      await tabTo(window, button)
      await window.keyboard.press('Enter')
      await expect(nameDialog(window, title)).toBeVisible()
      await window.keyboard.press('Escape')
      await expect(nameDialog(window, title)).toBeHidden()
      await expect(record(window)).toBeVisible()
    }
    await tabTo(window, ownShelf(window, 'Reference').getByRole('button', { name: 'Delete shelf', exact: true }))
    await window.keyboard.press('Enter')
    await expect(ownNames(window)).toHaveText(['Java'])

    // a missing and a damaged book can't be shelved
    await spineIn(recentShelf(window), 'gone').focus()
    await window.keyboard.press('Enter')
    await expect(recordButton(window, 'Relocate book…')).toBeVisible()
    await expect(recordShelves(window)).toHaveCount(0)
    await inFolder(window, 'corrupt').focus()
    await window.keyboard.press('Enter')
    await expect(record(window)).toContainText('Damaged', { timeout: 20_000 })
    await expect(recordShelves(window)).toHaveCount(0)
  })

  // Catches: no drop place or one that shifts the rows, a shelf made on Cancel or without the
  // book, no edge scrolling (or one that never stops), the header scrolling away.
  test('F057_AC5_newShelfByDropAndScroll', async () => {
    test.setTimeout(180_000)
    const files: Record<string, string> = { 'outline.pdf': OUTLINE }
    for (let i = 1; i <= 40; i++) files[`b${String(i).padStart(2, '0')}.pdf`] = ONE
    const lib = await scope.folder(files)
    const userDataDir = await shelfData([lib.dir], [JAVA], [lib.path('outline.pdf')])
    await writeBookState(userDataDir, lib.path('outline.pdf'), 4)
    const launched = await launch(userDataDir)
    const { app, window } = launched

    await expect(ownShelves(window)).toHaveCount(1)
    const buttons = ['New shelf', 'Add folder', 'Rescan', 'Open a file'].map((name) =>
      window.getByRole('button', { name, exact: true })
    )
    const first = await box(buttons[0]!)
    const last = await box(buttons[3]!)
    const rowsAt = async (): Promise<number> => (await box(window.locator('[data-shelf-rows]'))).y
    const y = await rowsAt()

    await startDrag(window, openBookButton(window))
    await expect(dropPlaceInHeader(window)).toContainText('Drop here for a new shelf')
    const place = await box(dropPlaceInHeader(window))
    expect(Math.abs(place.height - 44)).toBeLessThanOrEqual(1)
    expect(Math.abs(place.width - (last.x + last.width - first.x))).toBeLessThanOrEqual(2)
    for (const button of buttons) await expect(button).toBeHidden()
    expect(await rowsAt()).toBe(y)
    await window.keyboard.press('Escape')
    await window.mouse.up()
    await expect(dropPlaceInHeader(window)).toHaveCount(0)
    for (const button of buttons) await expect(button).toBeVisible()
    expect(await rowsAt()).toBe(y)

    const drop = async (): Promise<void> => {
      await startDrag(window, openBookButton(window))
      await moveOver(window, dropPlaceInHeader(window))
      await window.mouse.up()
      await expect(nameDialog(window)).toBeVisible()
    }
    await drop()
    await nameDialog(window).getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(nameDialog(window)).toBeHidden()
    await expect(ownNames(window)).toHaveText(['Java'])
    await expectShelfIds(userDataDir, lib.path('outline.pdf'), [])
    await drop()
    await nameDialog(window).getByRole('textbox').fill('Dropped')
    await nameDialog(window).getByRole('button', { name: 'Save', exact: true }).click()
    await expect.poll(() => stemsOf(ownShelf(window, 'Dropped'))).toEqual(['outline'])
    const id = (await savedShelves(userDataDir)).filter((s) => s.name === 'Dropped').map((s) => s.id)
    await expectShelfIds(userDataDir, lib.path('outline.pdf'), id)

    await setContentSize(app, 1280, 600)
    await expectInnerSize(window, 1280, 600)
    const scroller = `(() => { let el = document.querySelector('[data-shelf-rows]'); while (el && !['auto','scroll'].includes(getComputedStyle(el).overflowY)) el = el.parentElement; return el })()`
    const read = <T,>(expression: string): Promise<T> => window.evaluate(`((el) => (${expression}))(${scroller})`) as Promise<T>
    const scrollTop = (): Promise<number> => read<number>('el.scrollTop')
    await window.evaluate(`${scroller}.scrollTop = 0`)
    const root = await read<{ top: number; bottom: number }>('el.getBoundingClientRect().toJSON()')
    const max = await read<number>('el.scrollHeight - el.clientHeight')
    expect(max).toBeGreaterThan(150)

    await startDrag(window, openBookButton(window))
    await window.mouse.move(640, root.bottom - 20, { steps: 8 })
    await expect.poll(scrollTop, { timeout: 15_000 }).toBeGreaterThanOrEqual(max - 1)
    await window.mouse.move(640, root.top + 300, { steps: 4 })
    const stopped = await scrollTop()
    await pause(400)
    expect(await scrollTop()).toBe(stopped)
    await expect(dropPlaceInHeader(window)).toBeInViewport()
    await window.mouse.move(400, root.top + 20, { steps: 4 })
    await expect.poll(scrollTop, { timeout: 15_000 }).toBe(0)
    await window.mouse.move(640, root.top + 300, { steps: 4 })
    await window.mouse.wheel(0, 200)
    await expect.poll(scrollTop).toBeGreaterThan(100)
    await window.keyboard.press('Escape')
    await window.mouse.up()
  })

  // Catches: no name in the rename box, order not redone, delete touching books or files, no Undo,
  // an Undo that loses the books or ignores the name rule, a deletion that comes back.
  test('F057_AC6_renameDeleteUndo', async () => {
    test.setTimeout(180_000)
    const lib = await scope.folder({ 'outline.pdf': OUTLINE })
    const ruby = { id: REFERENCE.id, name: 'Ruby' }
    const userDataDir = await shelfData([lib.dir], [JAVA, ruby])
    await putOnShelves(userDataDir, lib.path('outline.pdf'), [JAVA.id])
    const first = await launch(userDataDir)
    const { window } = first
    const button = (shelf: string, name: string): Locator =>
      ownShelf(window, shelf).getByRole('button', { name, exact: true })
    const deleteShelf = async (shelf: string): Promise<void> => {
      await label(window, shelf).hover()
      await button(shelf, 'Delete shelf').click()
      await expect(ownShelf(window, shelf)).toHaveCount(0)
    }
    const undo = window.getByRole('button', { name: 'Undo', exact: true })

    await expect(ownNames(window)).toHaveText(['Java', 'Ruby'])
    await onShelf(window, 'Java', 'outline').click()
    await expect(chips(window)).toHaveText(['Java'])
    await label(window, 'Java').hover()
    await button('Java', 'Rename shelf').click()
    const field = nameDialog(window, 'Rename shelf').getByRole('textbox')
    await expect(field).toHaveValue('Java')
    await field.fill('Tea')
    await window.keyboard.press('Enter')
    await expect(ownNames(window)).toHaveText(['Ruby', 'Tea'])
    await expect(chips(window)).toHaveText(['Tea'])
    await expect(shelfCountOf(ownShelf(window, 'Tea'))).toHaveText('1 book')
    expect((await savedNames(userDataDir)).sort()).toEqual(['Ruby', 'Tea'])
    await recordButton(window, 'Close').click()

    const books = await snapshotTree(booksFolder(userDataDir))
    const highlights = await snapshotTree(highlightsFolder(userDataDir))
    const pdf = await stat(lib.path('outline.pdf'))
    await deleteShelf('Tea')
    await expect(ownNames(window)).toHaveText(['Ruby'])
    await expect.poll(() => stemsOf(folder(window))).toEqual(['outline'])
    await expect.poll(() => toastTexts(window)).toContain('Deleted the shelf "Tea". Your books are untouched.')
    expect(await snapshotTree(booksFolder(userDataDir))).toEqual(books)
    expect(await snapshotTree(highlightsFolder(userDataDir))).toEqual(highlights)
    expect((await stat(lib.path('outline.pdf'))).mtimeMs).toBe(pdf.mtimeMs)

    // the book goes on another shelf in between
    await dragOnto(window, inFolder(window, 'outline'), label(window, 'Ruby'))
    await expect(onShelf(window, 'Ruby', 'outline')).toHaveCount(1)
    await undo.click()
    await expect(ownNames(window)).toHaveText(['Ruby', 'Tea'])
    await expect(onShelf(window, 'Tea', 'outline')).toHaveCount(1)
    await expect(onShelf(window, 'Ruby', 'outline')).toHaveCount(1)
    await expect(folder(window).locator('[data-spine]')).toHaveCount(0)

    await deleteShelf('Tea')
    await makeShelf(window, 'tea')
    await undo.click()
    await expect.poll(() => toastTexts(window)).toContain(`Couldn't bring back "Tea": another shelf has that name now.`)
    await expect(ownNames(window)).toHaveText(['Ruby', 'tea'])
    await expect(ownShelf(window, 'tea').locator('[data-spine]')).toHaveCount(0)

    await deleteShelf('Ruby')
    await first.close({ keepUserData: true })
    const second = await launch(userDataDir)
    await expect(ownNames(second.window)).toHaveText(['tea'])
    await expect.poll(() => stemsOf(folder(second.window))).toEqual(['outline'])
    expect(await savedNames(userDataDir)).toEqual(['tea'])
  })

  // Catches: a silent cut to 40, no inline message, a name drawn as markup or run, no limit in the
  // page (header, record, drop place).
  test('F057_AC7_namesAndThirty', async () => {
    test.setTimeout(180_000)
    const lib = await scope.folder({ 'two-pages.pdf': TWO })
    const userDataDir = await shelfData([lib.dir])
    const first = await launch(userDataDir)
    const { window } = first
    const field = nameDialog(window).getByRole('textbox')

    await expect(newShelfButton(window)).toBeVisible()
    await newShelfButton(window).click()
    await window.keyboard.press('Enter')
    await expect(field).toHaveAccessibleDescription('Give the shelf a name.')
    await field.fill('a'.repeat(41))
    await window.keyboard.press('Enter')
    await expect(field).toHaveAccessibleDescription('Use at most 40 characters.')
    await window.keyboard.press('Escape')
    await expect(nameDialog(window)).toBeHidden()
    await expect(ownShelves(window)).toHaveCount(0)

    await makeShelf(window, 'Java')
    await newShelfButton(window).click()
    await field.fill('java')
    await window.keyboard.press('Enter')
    await expect(field).toHaveAccessibleDescription('You already have a shelf with that name.')
    await nameDialog(window).getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(nameDialog(window)).toBeHidden()
    await expect(ownShelves(window)).toHaveCount(1)

    const markup = '<img src=x onerror=alert(1)>'
    await makeShelf(window, markup)
    await makeShelf(window, 'ספרים')
    await makeShelf(window, 'abc\u202Edef', 'abcdef')
    await expect(ownShelf(window, markup).locator('img')).toHaveCount(0)
    expect(first.dialogs).toEqual([])
    expect((await savedNames(userDataDir)).sort()).toEqual([markup, 'Java', 'abcdef', 'ספרים'].sort())
    await first.close({ keepUserData: true })

    const thirty = Array.from({ length: 30 }, (_, i) => ({
      id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
      name: `Shelf ${String(i + 1).padStart(2, '0')}`
    }))
    const full = await launch(await shelfData([lib.dir], thirty))
    const page = full.window
    await expect(ownShelves(page)).toHaveCount(30)
    await expect(newShelfButton(page)).toBeDisabled()
    await expect(newShelfButton(page)).toHaveAccessibleDescription(HINT)
    await inFolder(page, 'two-pages').click()
    await addToShelf(page).click()
    await expect(recordNewShelf(page)).toBeDisabled()
    await recordButton(page, 'Close').click()
    await startDrag(page, inFolder(page, 'two-pages'))
    await expect(dragged(page)).toHaveCount(1)
    await expect(dropPlaceInHeader(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Add folder', exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await page.mouse.up()
  })

  // Catches: shelves or shelf ids left out of the backup or restore, a never-opened book's file not
  // carried.
  test('F057_AC8_backupAndRestore', async () => {
    test.setTimeout(180_000)
    const lib = await scope.folder({ 'outline.pdf': OUTLINE, 'two-pages.pdf': TWO })
    const out = await scope.folder({})
    const userDataDir = await shelfData([lib.dir])
    const first = await launch(userDataDir)
    const { window } = first
    const outlinePath = lib.path('outline.pdf')
    const twoPath = lib.path('two-pages.pdf')
    expect(await openPath(window, outlinePath)).toBe('opened')
    await showLibrary(window)
    const create = async (name: string): Promise<{ id: string }> => {
      const answer = await callShelves(window, 'shelvesCreate', name, outlinePath)
      expect(answer.reply, `create ${name} ${answer.rejected ?? ''}`).toMatchObject({ ok: true })
      return answer.reply as { id: string }
    }
    const java = await create('Java')
    const ref = await create('Reference')
    expect((await callShelves(window, 'shelvesSetBook', twoPath, { on: ref.id })).reply).toMatchObject({ ok: true })
    await window.getByRole('button', { name: 'Rescan', exact: true }).click()
    const expectRows = async (page: Page): Promise<void> => {
      await expect.poll(() => sorted(ownShelf(page, 'Java'))).toEqual(['outline'])
      await expect.poll(() => sorted(ownShelf(page, 'Reference'))).toEqual(['outline', 'two-pages'])
    }
    await expectRows(window)

    const target = join(out.dir, 'shelves backup.json')
    // F-064: Settings is a screen, after the wiped start below too.
    await openSurfaceWithButton(window)
    await expect(settingsScreen(window)).toBeVisible()
    await setNextSavePath(first.app, target)
    await settingsScreen(window)
      .getByRole('group', { name: 'Your data', exact: true })
      .getByRole('button', { name: 'Back up…', exact: true })
      .click()
    await expect(dataResult(window)).toHaveAttribute('data-status', 'success', { timeout: 15_000 })
    const backup = await readBackup(target)
    expect(backup.files['settings.json']?.['shelves']).toHaveLength(2)
    expect(backup.files[`books/${keyOf(twoPath)}.json`]?.['shelfIds']).toEqual([ref.id])
    await first.close({ keepUserData: true })

    // the app data is removed, then restored
    await rm(storageFolder(userDataDir), { recursive: true, force: true })
    const empty = await scope.launch({ userDataDir })
    await openSettingsWithButton(empty.window)
    await stubOpenDialog(empty.app, target)
    await restoreButton(empty.window).click()
    await expect(restoreConfirm(empty.window)).toBeVisible()
    await confirmButton(empty.window).click()
    await waitQuit(empty.app)
    await empty.close({ keepUserData: true })

    const again = await launch(userDataDir)
    await expectRows(again.window)
    await expectShelfIds(userDataDir, outlinePath, [java.id, ref.id])
    await expectShelfIds(userDataDir, twoPath, [ref.id])
  })

  // Catches: relocate dropping shelfIds, shelves tied to the scan's order or the folder list, a bad
  // item emptying the list or being thrown away.
  test('F057_AC8_relocateFolderAndHandWritten', async () => {
    test.setTimeout(240_000)
    const lib = await scope.folder({ 'outline.pdf': OUTLINE, 'other\\two-pages.pdf': TWO })
    const keep = await scope.folder({ 'one-page.pdf': ONE })
    const oldPath = lib.path('outline.pdf')
    const newPath = lib.path('moved\\renamed.pdf')
    const userDataDir = await shelfData([lib.dir, keep.dir], [JAVA, REFERENCE], [oldPath])
    await putOnShelves(userDataDir, oldPath, [JAVA.id, REFERENCE.id], 4)
    await putOnShelves(userDataDir, lib.path('other\\two-pages.pdf'), [REFERENCE.id])
    await mkdir(lib.path('moved'))
    await rename(oldPath, newPath)
    const first = await launch(userDataDir, 2)
    const { app, window } = first
    await expect.poll(() => sorted(ownShelf(window, 'Reference'))).toEqual(['two-pages'])

    await spineIn(recentShelf(window), 'outline').click()
    await stubOpenDialog(app, newPath)
    await recordButton(window, 'Relocate book…').click()
    await expect.poll(() => sorted(ownShelf(window, 'Java')), { timeout: 20_000 }).toEqual(['renamed'])
    await expect.poll(() => sorted(ownShelf(window, 'Reference'))).toEqual(['renamed', 'two-pages'])
    await expectShelfIds(userDataDir, newPath, [JAVA.id, REFERENCE.id])

    // the folder removed and added again
    const shelfOfLib = folderShelves(window).filter({ has: window.getByRole('heading', { name: basename(lib.dir) }) })
    await shelfLabel(shelfOfLib).hover()
    await shelfOfLib.getByRole('button', { name: 'Remove folder', exact: true }).click()
    await expect(folderShelves(window)).toHaveCount(1)
    await expect(onShelf(window, 'Reference', 'two-pages')).toHaveCount(0)
    await setFolderDialogResult(app, lib.dir)
    await addFolderButton(window).click()
    await expect(folderShelves(window)).toHaveCount(2)
    await expect.poll(() => sorted(ownShelf(window, 'Reference'))).toEqual(['renamed', 'two-pages'])
    await expect.poll(() => sorted(ownShelf(window, 'Java'))).toEqual(['renamed'])
    await first.close({ keepUserData: true })

    // settings written by hand, with a bad item
    const bad = { id: '33333333-3333-4333-8333-333333333333', name: 7 }
    await writeSettingsFile(userDataDir, {
      schemaVersion: 1,
      look: 'margin',
      libraryFolders: [lib.dir, keep.dir],
      shelves: [JAVA, bad, REFERENCE]
    })
    const second = await launch(userDataDir, 2)
    await expect(ownNames(second.window)).toHaveText(['Java', 'Reference'])
    await makeShelf(second.window, 'Third')
    const stored = await savedShelves(userDataDir)
    expect(stored).toContainEqual(bad)
    expect(stored.map((s) => s.name)).toEqual(['Java', 7, 'Reference', 'Third'])
  })

  // Catches: main running relocate outside the shelves' queue: a change to the new path sent in the
  // same moment would be refused (not listed yet) or overwritten by the moved file.
  test('F057_AC8_shelfChangeSentWithRelocateWaitsForIt', async () => {
    test.setTimeout(240_000)
    const lib = await scope.folder({ 'outline.pdf': OUTLINE })
    const oldPath = lib.path('outline.pdf')
    const newPath = lib.path('moved\\renamed.pdf')
    const userDataDir = await shelfData([], [JAVA, REFERENCE], [oldPath])
    await putOnShelves(userDataDir, oldPath, [REFERENCE.id], 4)
    await mkdir(lib.path('moved'))
    await rename(oldPath, newPath)
    const { app, window } = await scope.launch({ userDataDir })
    await stubOpenDialog(app, newPath)

    const replies = await window.evaluate(
      async ({ from, identity, shelfId }) => {
        const api = (globalThis as unknown as { bookReader: Record<string, (...a: unknown[]) => Promise<unknown>> })
          .bookReader
        await api['relocateDialog']!(from)
        // both sent before either answers
        return Promise.all([api['relocateBook']!(from, identity), api['shelvesSetBook']!(identity.path, { on: shelfId })])
      },
      { from: oldPath, identity: await bookIdentity(newPath), shelfId: JAVA.id }
    )

    expect(replies[0]).toMatchObject({ status: 'done' })
    expect(replies[1]).toMatchObject({ ok: true })
    await expectShelfIds(userDataDir, newPath, [JAVA.id, REFERENCE.id])
  })

  // Catches: an unchecked argument through the real bridge, a shelf or book written on a refusal,
  // no message or the book left on the shelf, a damaged-by-overwrite newer file, names in the log.
  test('F057_AC9_refusalsThroughPreload', async () => {
    test.setTimeout(180_000)
    const lib = await scope.folder({ 'two-pages.pdf': TWO, 'outline.pdf': OUTLINE, 'gone-later.pdf': ONE })
    const secret = { id: JAVA.id, name: 'Secret Java' }
    const userDataDir = await shelfData([lib.dir], [secret])
    const two = lib.path('two-pages.pdf')
    const newerBook = await writeBookState(userDataDir, lib.path('outline.pdf'), 3, { schemaVersion: 999 })
    const first = await launch(userDataDir)
    const { window } = first
    const settings = await readSettingsBytes(userDataDir)
    const books = await snapshotTree(booksFolder(userDataDir))

    const unknown = '99999999-9999-4999-8999-999999999999'
    const calls: Array<[string, ...unknown[]]> = [
      ['shelvesCreate', 5],
      ['shelvesCreate', ''],
      ['shelvesCreate', 'secret java'],
      ['shelvesCreate', 'New', 'D:\\nowhere\\x.pdf'],
      ['shelvesRename', unknown, 'New'],
      ['shelvesRename', secret.id, ''],
      ['shelvesDelete', unknown],
      ['shelvesRestore', secret.id],
      ['shelvesSetBook', two, { on: unknown }],
      ['shelvesSetBook', two, {}],
      ['shelvesSetBook', 'D:\\nowhere\\x.pdf', { on: secret.id }],
      ['shelvesSetBook', lib.path('outline.pdf'), { on: secret.id }]
    ]
    for (const [name, ...args] of calls) {
      const answer = await callShelves(window, name, ...args)
      expect(answer.reply, `${name} ${JSON.stringify(args)} ${answer.rejected ?? ''}`).toMatchObject({ ok: false })
    }
    expect((await callShelves(window, 'patchSaved', 'settings', { shelves: [] })).rejected).toBeDefined()
    expect(await readSettingsBytes(userDataDir)).toEqual(settings)
    expect(await snapshotTree(booksFolder(userDataDir))).toEqual(books)

    // on screen: the message, and the book stays where it was
    // every title read first: a file gone before that makes a "Can't be read" sheet, which can't be dragged
    await expect
      .poll(async () => Object.keys((await readTitlesFile(userDataDir))?.titles ?? {}).length)
      .toBe(3)
    await expectTitle(window, 'outline', 'Outline')
    await unlink(lib.path('gone-later.pdf'))
    for (const name of ['gone-later', 'outline']) {
      await dragOnto(window, inFolder(window, name), label(window, 'Secret Java'))
      await expect.poll(() => toastTexts(window)).toContain(BOOK_REFUSED)
      await expect(inFolder(window, name)).toHaveCount(1)
      await expect(ownShelf(window, 'Secret Java').locator('[data-spine]')).toHaveCount(0)
    }
    await inFolder(window, 'outline').click()
    await addToShelf(window).click()
    await shelfTick(window, 'Secret Java').click()
    await pause(500)
    await expect(shelfTick(window, 'Secret Java')).not.toBeChecked()
    await expect(chips(window)).toHaveCount(0)
    expect(await fileText(bookStatePath(userDataDir, lib.path('outline.pdf')))).toBe(newerBook)
    expect(await snapshotTree(booksFolder(userDataDir))).toEqual(books)

    const log = await logText(first)
    const lines = log.split(/\r?\n/).filter((line) => line.includes('[shelves]'))
    expect(lines.length).toBeGreaterThanOrEqual(calls.length - 1)
    for (const line of lines) expect(line).not.toMatch(/two-pages|outline|gone-later|nowhere|\.pdf/i)
    expect(log.toLowerCase()).not.toContain('secret java')
    await first.close({ keepUserData: true })

    // settings from a newer version
    await writeSettingsFile(userDataDir, {
      schemaVersion: 999,
      look: 'margin',
      libraryFolders: [lib.dir],
      shelves: [secret]
    })
    const newer = await readSettingsBytes(userDataDir)
    const second = await launch(userDataDir)
    const page = second.window
    await label(page, 'Secret Java').hover()
    await ownShelf(page, 'Secret Java').getByRole('button', { name: 'Delete shelf', exact: true }).click()
    await expect
      .poll(async () => (await toastTexts(page)).join('\n'))
      .toMatch(/Couldn't change the shelf ".*"\. Book Reader's settings can't be written\./)
    await expect(ownShelf(page, 'Secret Java')).toHaveCount(1)
    expect(await readSettingsBytes(userDataDir)).toEqual(newer)
  })

  // Catches: own shelves drawn another way than folder shelves, the button elsewhere in the header,
  // a hole in a pile, boards or other piles moving during a drag.
  test('F057_AC10_looksLikeTheDesign', async () => {
    test.setTimeout(180_000)
    const files: Record<string, string> = {}
    for (let i = 1; i <= 12; i++) files[`b${String(i).padStart(2, '0')}.pdf`] = ONE
    const lib = await scope.folder(files)
    const userDataDir = await shelfData([lib.dir], [JAVA, REFERENCE])
    for (const name of ['b01', 'b02', 'b08', 'b09']) await putOnShelves(userDataDir, lib.path(`${name}.pdf`), [JAVA.id])
    for (const name of ['b05', 'b06']) await putOnShelves(userDataDir, lib.path(`${name}.pdf`), [REFERENCE.id])
    const { window } = await launch(userDataDir)

    await expect(ownNames(window)).toHaveText(['Java', 'Reference'])
    await expect(newShelfButton(window)).toBeVisible()
    const header = await newShelfButton(window).evaluate((el) =>
      Array.from(
        (el as unknown as { parentElement: { querySelectorAll(s: string): Iterable<{ textContent: string | null }> } })
          .parentElement.querySelectorAll('button')
      ).map((b) => (b.textContent ?? '').trim())
    )
    expect(header).toEqual(['New shelf', 'Add folder', 'Rescan', 'Open a file'])
    expect(Math.abs((await box(newShelfButton(window))).height - 36)).toBeLessThanOrEqual(1)

    const piled = async (shelf: Locator): Promise<void> => {
      const line = await box(shelf.locator('[data-board-line]').first())
      const spines = shelf.locator('[data-spine]')
      const books = []
      for (let i = 0; i < (await spines.count()); i++) books.push(await box(spines.nth(i)))
      const lowest = books.at(-1)!
      expect(Math.abs(lowest.y + lowest.height - line.y), 'foot on the shelf line').toBeLessThanOrEqual(1)
      for (let i = 1; i < books.length; i++) {
        const gap = books[i]!.y - books[i - 1]!.y - books[i - 1]!.height
        expect(gap).toBeGreaterThanOrEqual(-0.1)
        expect(gap).toBeLessThanOrEqual(1.1)
      }
      const under = await box(shelfLabel(shelf))
      expect(Math.abs(under.height - 36)).toBeLessThanOrEqual(1)
      expect(Math.abs(under.y - line.y - line.height), 'name under the board').toBeLessThanOrEqual(2)
    }
    const java = ownShelf(window, 'Java')
    for (const shelf of [java, ownShelf(window, 'Reference'), folder(window)]) await piled(shelf)
    const linesOf = await boardLines(window)
    expect(linesOf).toHaveLength(3)
    expect(Math.max(...linesOf) - Math.min(...linesOf)).toBeLessThanOrEqual(1)
    const name = java.locator('h3')
    expect([await css(name, 'font-size'), await css(name, 'font-weight')]).toEqual(['15px', '600'])
    await window.screenshot({ path: resolve('test-results', 'margin-shelves.png') })

    const all = async (): Promise<Record<string, number>> =>
      Object.fromEntries(
        await window.locator('[data-shelf-row] [data-spine]').evaluateAll((spines) =>
          spines.map((el) => {
            const node = el as unknown as {
              closest(s: string): { querySelector(s: string): { textContent: string } }
              getAttribute(n: string): string
              getBoundingClientRect(): { y: number }
            }
            const shelf = node.closest('[data-shelf-row]').querySelector('h3').textContent
            return [`${shelf}|${node.getAttribute('data-file-stem')}`, node.getBoundingClientRect().y] as const
          })
        )
      )
    const before = await all()
    await startDrag(window, inFolder(window, 'b04'))
    await moveOver(window, label(window, 'Java'))
    await expect(dropGap(java)).toHaveCount(1)
    const during = await all()
    const moved = Object.keys(before).filter((key) => Math.abs(before[key]! - during[key]!) > 0.5)
    expect(moved.sort()).toEqual(['Java|b01', 'Java|b02'])
    for (const key of moved) expect(Math.abs(before[key]! - during[key]! - 34)).toBeLessThanOrEqual(1)
    expect(await boardLines(window)).toEqual(linesOf)
    await window.screenshot({ path: resolve('test-results', 'margin-shelves-drag.png') })
    await window.mouse.up()

    await expect.poll(() => stemsOf(java)).toEqual(['b01', 'b02', 'b04', 'b08', 'b09'])
    await expect(inFolder(window, 'b04')).toHaveCount(0)
    await piled(folder(window))
    await piled(java)
  })

  // Catches (batch-20): the drop frame or the lifted pile over the name line of the shelf above,
  // under Reading now and between two rows of shelves; room made only once the drag starts.
  for (const theme of ['light', 'sepia', 'dark'] as const) {
    test(`F057_AC2_dragFrameClearOfOtherNames_${theme}`, async () => {
      test.setTimeout(180_000)
      const names = ['a1', 'a2', 'a3', 'a4', 'a5', 'e1', 'e2', 'e3', 'e4', 'e5', 'y', 'z']
      const lib = await scope.folder({
        ...Object.fromEntries(names.map((name) => [`${name}.pdf`, ONE])),
        'outline.pdf': OUTLINE
      })
      // by name, four columns: Alpha to Epsilon in the first row, Zeta in the second
      const shelves = ['Alpha', 'Beta', 'Delta', 'Epsilon', 'Zeta'].map((name, i) => ({
        id: `${i + 1}`.repeat(8) + '-1111-4111-8111-111111111111',
        name
      }))
      const userDataDir = await shelfData([lib.dir], shelves, [lib.path('outline.pdf')])
      // mid-book, so it is under "Reading now", above the first row
      await writeBookState(userDataDir, lib.path('outline.pdf'), 4)
      await writeSettingsFile(userDataDir, {
        schemaVersion: 1,
        look: 'margin',
        theme,
        libraryFolders: [lib.dir],
        shelves
      })
      for (let i = 1; i <= 5; i++) {
        await putOnShelves(userDataDir, lib.path(`a${i}.pdf`), [shelves[0]!.id])
        await putOnShelves(userDataDir, lib.path(`e${i}.pdf`), [shelves[4]!.id])
      }
      const { window } = await launch(userDataDir, 1, 1000)
      await expect(window.getByRole('heading', { level: 3, name: 'Reading now' })).toBeVisible()
      await expect(ownNames(window)).toHaveText(shelves.map((shelf) => shelf.name))
      await expectTitle(window, 'outline', 'Outline')

      /** The other shelves whose name line the drop frame or a book of the target shelf lies over. */
      const crossed = (): Promise<string[]> =>
        window.evaluate(`(() => {
          const target = document.querySelector('[data-drop-target]')
          if (!target) return ['no frame']
          const style = getComputedStyle(target)
          const out = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth)
          const own = target.getBoundingClientRect()
          const frame = { left: own.left - out, right: own.right + out, top: own.top - out, bottom: own.bottom + out }
          const over = [frame, ...Array.from(target.querySelectorAll('[data-spine]'), (el) => el.getBoundingClientRect())]
          return Array.from(document.querySelectorAll('[data-shelf-row]'))
            .filter((shelf) => shelf !== target)
            .flatMap((shelf) => Array.from(shelf.querySelectorAll('[data-shelf-label]')))
            .filter((label) => {
              const a = label.getBoundingClientRect()
              return over.some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
            })
            .map((label) => label.querySelector('h3, h4')?.textContent ?? label.textContent)
        })()`) as Promise<string[]>

      const lines = await boardLines(window)
      for (const target of ['Alpha', 'Zeta']) {
        const books = ownShelf(window, target).locator('[data-spine]').first()
        const top = (await box(books)).y
        await startDrag(window, inFolder(window, 'z'))
        await moveOver(window, label(window, target))
        await expect(dropGap(ownShelf(window, target))).toHaveCount(1)
        // the whole pile is lifted: the highest the frame can reach
        await expect.poll(async () => top - (await box(books)).y).toBeCloseTo(34, 0)
        expect(await crossed(), `name lines crossed by the drag onto ${target}`).toEqual([])
        expect(await boardLines(window)).toEqual(lines)
        await window.keyboard.press('Escape')
        await window.mouse.up()
        await expect(dragCopy(window)).toHaveCount(0)
        expect(await boardLines(window)).toEqual(lines)
      }
    })
  }
})
