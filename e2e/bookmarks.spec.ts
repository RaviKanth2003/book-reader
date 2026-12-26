// F-039: Bookmarks: the B key and the ribbon, the panel, saved data, relocate and restore, refused
// calls and the scrubber's flags.
import { expect, test, type Page } from '@playwright/test'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { backButton, closeLaunched, launchTracked, sendKey } from './helpers/back-after-jump'
import { confirmButton, backUpButton, dataResult, restoreButton, restoreConfirm, stableSnapshot, waitQuit } from './helpers/backup'
import { expectInnerSize, expectShown, setContentSize } from './helpers/book-spread'
import {
  booksListing,
  bookStatePath,
  expectCurrentPage,
  readBookState,
  readBookStateText,
  writeBookState
} from './helpers/book-state'
import {
  EMPTY_SENTENCE,
  PANEL_SHORTCUT,
  READ_ONLY_TITLE,
  bookmarkRows,
  bookmarksButton,
  bookmarksPanel,
  closeBookmarks,
  deleteOf,
  expectPages,
  expectRibbon,
  expectSavedWithin1s,
  focusedRowPage,
  getBookmarks,
  panelHeading,
  ribbon,
  ribbonIcon,
  rowButtons,
  rowOf,
  savedPages,
  setBookStateLoadDelay
} from './helpers/bookmarks'
import { contentsButton, contentsPanel, goToPage, outlinePdf } from './helpers/contents-panel'
import { stubOpenDialog } from './helpers/dialog'
import { setNextSavePath } from './helpers/export'
import { book, generated } from './helpers/fixtures'
import { settledHighlights } from './helpers/highlights'
import { bookIdentity, keyOf, sampleHighlight, writeHighlightsFile } from './helpers/highlights-file'
import { highlightsButton, panel as highlightsPanel } from './helpers/highlights-panel'
import { logLines, makeUserDataDir, storageFolder, type LaunchedApp } from './helpers/launch'
import { libraryButton, libraryHeading, libraryScope, recentCard, recentSection } from './helpers/library'
import {
  clickWebLink,
  expectDialogClosed,
  expectDialogOpen,
  openLinksBook,
  sendLinkDialogInput,
  stubOpenExternal
} from './helpers/links'
import { arrow, blur, goToInput, indicator, setDirection } from './helpers/navigation'
import { openPath, setCurrentPage, toastTexts } from './helpers/open-book'
import { SUCCESS_TOAST, NEW_NAME, makeMovedBook, oldWrapper, selectMissing, tabFromCardTo } from './helpers/relocate'
import { drawnBar, hoverBar, markPages, readyScrubber, scrubber } from './helpers/scrubber'
import { openSettingsWithButton, openSettingsWithKey, settingsButton, settingsClose } from './helpers/settings'
import { firstAppearance, recordFirstAppearance } from './helpers/shimmer'
import { centerOf, dragAcross, getHighlightSelection, highlightBoxes, waitTextBoxes } from './helpers/text-highlighter'
import { tokenValue } from './helpers/themes'
import { inViewMenu, viewGroup } from './helpers/view-menu'
import { getZoom } from './helpers/zoom'

const AT = '2026-11-20T10:00:00.000Z'
const mark = (page: number): { page: number; createdAt: string } => ({ page, createdAt: AT })
const marks = (...pages: number[]) => pages.map(mark)
const two = (): string => generated('two-pages.pdf')

const scope = libraryScope()
const tempDirs: string[] = []
test.afterEach(async () => {
  await closeLaunched()
  await scope.cleanup()
  for (const dir of tempDirs.splice(0)) await rm(dir, { recursive: true, force: true })
})

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

async function resize(launched: LaunchedApp, width: number, height: number): Promise<void> {
  await setContentSize(launched.app, width, height)
  await expectInnerSize(launched.window, width, height)
}

async function start(path: string | null, userDataDir?: string): Promise<LaunchedApp> {
  const launched = await launchTracked(userDataDir === undefined ? {} : { userDataDir })
  await resize(launched, 1600, 900)
  if (path !== null) expect(await openPath(launched.window, path)).toBe('opened')
  return launched
}

/** A new user-data folder with `bookmarks` (and more) saved for `path`. */
async function seeded(
  path: string,
  bookmarks: unknown,
  page = 1,
  extra: { schemaVersion?: number; book?: unknown; direction?: unknown; pageOffset?: unknown } = {}
): Promise<string> {
  const userDataDir = await makeUserDataDir()
  await writeBookState(userDataDir, path, page, { bookmarks, ...extra })
  return userDataDir
}

/** Presses B with focus outside any control. */
async function pressB(window: Page): Promise<void> {
  await blur(window)
  await window.keyboard.press('b')
}

// ---- AC-1 ------------------------------------------------------------------------------------

test('F039_AC1_addRemoveAndRestart', async () => {
  test.setTimeout(180_000)
  const outline = outlinePdf()
  const userDataDir = await makeUserDataDir()
  await writeHighlightsFile(userDataDir, outline, [sampleHighlight(1, 4)])
  const launched = await start(outline, userDataDir)
  const { window } = launched
  await settledHighlights(window)
  await setCurrentPage(window, 4)
  await expectShown(window, [4, 5])
  await expectPages(window, [])
  await expectRibbon(window, false)
  expect(await ribbonIcon(window), 'off: an empty muted icon').toEqual({
    color: await tokenValue(window, 'color', '--text-muted'),
    filled: false
  })
  const zoom = await getZoom(window)

  await pressB(window)
  await expectSavedWithin1s(userDataDir, outline, [4])
  const saved = (await readBookState(userDataDir, outline))?.bookmarks as Array<{ createdAt: string }>
  expect(new Date(saved[0]!.createdAt).toISOString(), 'createdAt is an ISO time').toBe(saved[0]!.createdAt)
  expect(Math.abs(Date.now() - Date.parse(saved[0]!.createdAt))).toBeLessThan(60_000)
  await expectRibbon(window, true)
  await expect
    .poll(() => ribbonIcon(window))
    .toEqual({ color: await tokenValue(window, 'color', '--accent'), filled: true })
  await expectShown(window, [4, 5])
  expect(await getZoom(window)).toEqual(zoom)

  await pressB(window)
  await expectSavedWithin1s(userDataDir, outline, [])
  await expectRibbon(window, false)

  // the button does the same
  await ribbon(window).click()
  await expectSavedWithin1s(userDataDir, outline, [4])
  await expectRibbon(window, true)
  await ribbon(window).click()
  await expectSavedWithin1s(userDataDir, outline, [])

  // a selected highlight stays selected
  await expect.poll(async () => (await highlightBoxes(window, 4)).length).toBe(1)
  const point = await centerOf(window, 4, (await highlightBoxes(window, 4))[0]!.rects[0]!)
  await window.mouse.click(point.x, point.y)
  await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(sampleHighlight(1, 4).id)
  await window.keyboard.press('b')
  await expectSavedWithin1s(userDataDir, outline, [4])
  expect((await getHighlightSelection(window)).selectedId).toBe(sampleHighlight(1, 4).id)

  // a text selection stays, with the key and with the button
  await window.keyboard.press('Escape')
  await dragAcross(window, 4, await waitTextBoxes(window, 4, 'Page 4'))
  await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('text')
  const selected = await window.evaluate(`window.getSelection().toString()`)
  await window.keyboard.press('b')
  await expectSavedWithin1s(userDataDir, outline, [])
  await ribbon(window).click()
  await expectSavedWithin1s(userDataDir, outline, [4])
  expect(await window.evaluate(`window.getSelection().toString()`)).toBe(selected)
  expect((await getHighlightSelection(window)).selection).toBe('text')
  await expectShown(window, [4, 5])

  // bookmarks on 1 and 4 show again after a restart
  await setCurrentPage(window, 1)
  await expectShown(window, [1])
  await pressB(window)
  await expectSavedWithin1s(userDataDir, outline, [1, 4])
  await launched.close({ keepUserData: true })

  const second = await start(outline, userDataDir)
  await expectPages(second.window, [1, 4])
  for (const [page, shown, on] of [
    [1, [1], true],
    [2, [2, 3], false],
    [5, [4, 5], true]
  ] as const) {
    await setCurrentPage(second.window, page)
    await expectShown(second.window, [...shown])
    await expectRibbon(second.window, on)
  }
})

test('F039_AC1_rtlSinglePageAndScanned', async () => {
  test.setTimeout(180_000)
  const userDataDir = await makeUserDataDir()
  const launched = await start(generated('rtl.pdf'), userDataDir)
  const { window } = launched

  // right to left: the first page of [6, 7] in reading order is 6
  await setCurrentPage(window, 7)
  await expectShown(window, [6, 7])
  await expectRibbon(window, false)
  const pill = (await indicator(window).boundingBox())!
  const button = (await ribbon(window).boundingBox())!
  expect(button.x, 'RTL: the ribbon is right of the page numbers').toBeGreaterThanOrEqual(pill.x + pill.width - 0.5)
  await pressB(window)
  await expectSavedWithin1s(userDataDir, generated('rtl.pdf'), [6])

  // single-page mode, then the spread that holds the page
  const outline = outlinePdf()
  await resize(launched, 800, 900)
  expect(await openPath(window, outline)).toBe('opened')
  await setCurrentPage(window, 5)
  await expectShown(window, [5])
  await pressB(window)
  await expectSavedWithin1s(userDataDir, outline, [5])
  await resize(launched, 1600, 900)
  await expectShown(window, [4, 5])
  await expectRibbon(window, true)
  const ltrPill = (await indicator(window).boundingBox())!
  const ltrButton = (await ribbon(window).boundingBox())!
  expect(ltrButton.x + ltrButton.width, 'LTR: the ribbon is left of the page numbers').toBeLessThanOrEqual(ltrPill.x + 0.5)
  await pressB(window)
  await expectSavedWithin1s(userDataDir, outline, [])
  await expectRibbon(window, false)

  const scanned = generated('scanned.pdf')
  expect(await openPath(window, scanned)).toBe('opened')
  await setCurrentPage(window, 3)
  await expectShown(window, [2, 3])
  await expectPages(window, [])
  await pressB(window)
  await expectSavedWithin1s(userDataDir, scanned, [2])
  await expectRibbon(window, true)
})

// ---- AC-2 ------------------------------------------------------------------------------------

test('F039_AC2_panelRowsJumpAndBack', async () => {
  test.setTimeout(180_000)
  const outline = outlinePdf()
  const launched = await start(outline, await seeded(outline, marks(6, 1, 2), 2))
  const { window } = launched
  await expectShown(window, [2, 3])
  await expectPages(window, [1, 2, 6])

  await expect(bookmarksButton(window)).toHaveAttribute('aria-pressed', 'false')
  await bookmarksButton(window).click()
  await expect(panelHeading(window)).toHaveText('Bookmarks (3)')
  await expect(bookmarksButton(window)).toHaveAttribute('aria-pressed', 'true')
  await expect(rowButtons(window)).toHaveText(['Cover · page 1', 'i · page 2', '3 · page 6'])
  expect(await bookmarkRows(window)).toEqual([
    { page: 1, label: 'Cover · page 1', current: false },
    { page: 2, label: 'i · page 2', current: true },
    { page: 6, label: '3 · page 6', current: false }
  ])
  await expect(rowOf(window, 2).getByTestId('bookmarks-row-button')).toHaveAttribute('aria-current', 'true')
  await expect
    .poll(async () => {
      const box = (await bookmarksPanel(window).boundingBox())!
      return [Math.round(box.width), Math.round(box.x)]
    }, { message: '320 px, beside the rail' })
    .toEqual([320, 56])

  // one panel at a time
  await highlightsButton(window).click()
  await expect(highlightsPanel(window)).toBeVisible()
  await expect(bookmarksPanel(window)).toHaveCount(0)
  await blur(window)
  await window.keyboard.press(PANEL_SHORTCUT)
  await expect(bookmarksPanel(window)).toBeVisible()
  await expect(highlightsPanel(window)).toHaveCount(0)
  await contentsButton(window).click()
  await expect(contentsPanel(window)).toBeVisible()
  await expect(bookmarksPanel(window)).toHaveCount(0)
  await bookmarksButton(window).click()
  await expect(bookmarksPanel(window)).toBeVisible()
  await expect(contentsPanel(window)).toHaveCount(0)
  await bookmarksButton(window).click()
  await expect(bookmarksPanel(window)).toHaveCount(0)

  // Ctrl+Shift+B with focus in the go-to input, and again to close
  await blur(window)
  await window.keyboard.press('Control+g')
  await expect(goToInput(window)).toBeFocused()
  await window.keyboard.press(PANEL_SHORTCUT)
  await expect(bookmarksPanel(window)).toBeVisible()
  await window.keyboard.press(PANEL_SHORTCUT)
  await expect(bookmarksPanel(window)).toHaveCount(0)
  await window.keyboard.press(PANEL_SHORTCUT)
  await expect(bookmarksPanel(window)).toBeVisible()
  await closeBookmarks(window).click()
  await expect(bookmarksPanel(window)).toHaveCount(0)

  // jump, then Back
  await setCurrentPage(window, 2)
  await expectShown(window, [2, 3])
  await bookmarksButton(window).click()
  await rowOf(window, 6).getByTestId('bookmarks-row-button').click()
  await expectShown(window, [6, 7])
  await expect(backButton(window)).toHaveText('Back to page i')
  await backButton(window).click()
  await expectShown(window, [2, 3])
})

test('F039_AC2_labelsAndOffset', async () => {
  test.setTimeout(180_000)
  const deep = book('DeepWork.pdf')
  const userDataDir = await seeded(deep, marks(13))
  await writeBookState(userDataDir, two(), 1, { bookmarks: marks(2), pageOffset: 1 })
  const { window } = await start(deep, userDataDir)
  await expectPages(window, [13])
  await bookmarksButton(window).click()
  await expect(rowButtons(window)).toHaveText(['Page 13'])

  expect(await openPath(window, two())).toBe('opened')
  await expectPages(window, [2])
  if ((await bookmarksPanel(window).count()) === 0) await bookmarksButton(window).click()
  await expect(rowButtons(window)).toHaveText(['1 · page 2'])
})

test('F039_AC2_deleteMovesFocus', async () => {
  test.setTimeout(180_000)
  const outline = outlinePdf()
  const userDataDir = await seeded(outline, marks(1, 2, 6))
  const { window } = await start(outline, userDataDir)
  await expectPages(window, [1, 2, 6])
  await bookmarksButton(window).click()
  await expect(panelHeading(window)).toHaveText('Bookmarks (3)')
  await expect(deleteOf(window, 2)).toHaveAttribute('aria-label', 'Remove bookmark')

  const remove = async (page: number): Promise<void> => {
    await rowOf(window, page).hover()
    await deleteOf(window, page).click()
    await expect(rowOf(window, page)).toHaveCount(0)
  }
  await remove(2)
  await expect(panelHeading(window)).toHaveText('Bookmarks (2)')
  await expectSavedWithin1s(userDataDir, outline, [1, 6])
  await expect.poll(() => focusedRowPage(window), { message: 'the next row' }).toBe('6')
  await remove(6)
  await expectSavedWithin1s(userDataDir, outline, [1])
  await expect.poll(() => focusedRowPage(window), { message: 'the previous row' }).toBe('1')
  await remove(1)
  await expectSavedWithin1s(userDataDir, outline, [])
  await expect(panelHeading(window)).toHaveText('Bookmarks (0)')
  await expect(closeBookmarks(window)).toBeFocused()

  // the list follows the page's ribbon at once
  await setCurrentPage(window, 4)
  await expectShown(window, [4, 5])
  await pressB(window)
  await expect(rowButtons(window)).toHaveText(['1 · page 4'])
  await expect(panelHeading(window)).toHaveText('Bookmarks (1)')
  await pressB(window)
  await expect(rowButtons(window)).toHaveCount(0)
})

test('F039_AC2_oneRowAt640x480', async () => {
  test.setTimeout(180_000)
  const launched = await start(outlinePdf())
  const { window } = launched
  await resize(launched, 640, 480)
  await blur(window)
  await goToPage(window, '5')
  await expectCurrentPage(window, 8)
  await expect(backButton(window)).toHaveCount(1)
  await expect(ribbon(window)).toHaveCount(1)
  await expect(bookmarksButton(window)).toHaveCount(1)

  const back = (await backButton(window).boundingBox())!
  const pill = (await indicator(window).boundingBox())!
  const flag = (await ribbon(window).boundingBox())!
  expect(flag.width).toBeCloseTo(36, 0)
  expect(flag.height).toBeCloseTo(36, 0)
  for (const [name, box] of [['Back', back], ['ribbon', flag]] as const) {
    expect(Math.abs(box.y + box.height / 2 - (pill.y + pill.height / 2)), `${name} on the pill's line`).toBeLessThanOrEqual(4)
  }
  expect(back.x + back.width, 'Back ends before the ribbon').toBeLessThanOrEqual(flag.x + 0.5)
  expect(flag.x + flag.width, 'the ribbon ends before the page numbers').toBeLessThanOrEqual(pill.x + 0.5)
  const next = (await arrow(window, 'Next spread').boundingBox())!
  expect(pill.x + pill.width, 'the page numbers end before the next arrow').toBeLessThanOrEqual(next.x + 0.5)
  const previous = (await arrow(window, 'Previous spread').boundingBox())!
  expect(previous.x + previous.width, 'the previous arrow ends before Back').toBeLessThanOrEqual(back.x + 0.5)
  for (const [name, box] of [['previous', previous], ['Back', back], ['ribbon', flag], ['next', next]] as const) {
    expect(box.x, `${name}: left`).toBeGreaterThanOrEqual(-1)
    expect(box.x + box.width, `${name}: right`).toBeLessThanOrEqual(640 + 1)
    expect(box.y + box.height, `${name}: bottom`).toBeLessThanOrEqual(480 + 1)
    expect(Math.abs(box.y + box.height / 2 - (pill.y + pill.height / 2)), `${name} on one line`).toBeLessThanOrEqual(4)
  }
})

// ---- AC-3 ------------------------------------------------------------------------------------

test('F039_AC3_emptyLoadingNoBook', async () => {
  test.setTimeout(180_000)
  const userDataDir = await makeUserDataDir()
  const { window } = await start(null, userDataDir)

  const nothing = async (what: string): Promise<void> => {
    await blur(window)
    await window.keyboard.press('b')
    await window.keyboard.press(PANEL_SHORTCUT)
    await pause(500)
    await expect(ribbon(window), what).toHaveCount(0)
    await expect(bookmarksPanel(window), what).toHaveCount(0)
  }
  await expect(bookmarksButton(window)).toHaveCount(0)
  await nothing('no book')

  // while loading
  await setBookStateLoadDelay(window, 4_000)
  await recordFirstAppearance(window, 'bookmarks-shimmer')
  const asked = (await window.evaluate(`performance.now()`)) as number
  expect(await openPath(window, two())).toBe('opened')
  await window.keyboard.press(PANEL_SHORTCUT)
  await expect(bookmarksPanel(window)).toBeVisible()
  expect((await getBookmarks(window))?.status).toBe('loading')
  await expect(ribbon(window)).toBeDisabled()
  await pressB(window)
  await expect(window.getByTestId('bookmarks-shimmer').first()).toBeVisible()
  const seen = await firstAppearance(window)
  expect(seen.shownAt! - asked, 'no loading look before 300 ms').toBeGreaterThanOrEqual(295)

  // loaded: empty, the press was not queued
  await expectPages(window, [])
  await expect(window.getByTestId('bookmarks-shimmer')).toHaveCount(0)
  await expect(window.getByTestId('bookmarks-empty')).toContainText(EMPTY_SENTENCE)
  await expect(window.getByTestId('bookmarks-empty').locator('svg')).toHaveCount(1)
  await pause(500)
  // opening the book saves its page, so the file may exist by now, with no bookmark in it
  expect((await savedPages(userDataDir, two())) ?? [], 'the press while loading saved nothing').toEqual([])
  await expect(ribbon(window)).toBeEnabled()
  await pressB(window)
  await expectSavedWithin1s(userDataDir, two(), [1])

  // the library over a book
  await libraryButton(window).click()
  await expect(libraryHeading(window)).toBeVisible()
  await expect(ribbon(window)).toHaveCount(0)
  await blur(window)
  await window.keyboard.press('b')
  await pause(500)
  expect(await savedPages(userDataDir, two())).toEqual([1])
})

// ---- AC-4 ------------------------------------------------------------------------------------

test('F039_AC4_inputsAndLinkQuestion', async () => {
  test.setTimeout(180_000)
  const launched = await start(two())
  const { window, app } = launched
  await stubOpenExternal(app)
  await expectPages(window, [])
  // the bookmarks can load before the page is shown and takes keys
  await expectShown(window, [1])

  // typed into an input
  await window.keyboard.press('Control+g')
  await window.keyboard.press('b')
  await expect(goToInput(window)).toHaveValue('b')
  await expectPages(window, [])
  await window.keyboard.press('Escape')

  // Shift+B, a focused button, a held key
  await blur(window)
  await window.keyboard.press('Shift+B')
  await expectPages(window, [1])
  await settingsButton(window).focus()
  await window.keyboard.press('b')
  await expectPages(window, [])
  await sendKey(window, { key: 'b', repeat: true })
  await window.keyboard.press('Control+b')
  await window.keyboard.press('Alt+b')
  await pause(500)
  await expectPages(window, [])

  // a panel row
  await pressB(window)
  await expectPages(window, [1])
  await window.keyboard.press(PANEL_SHORTCUT)
  await rowButtons(window).first().focus()
  await window.keyboard.press('b')
  await expectPages(window, [])
  await window.keyboard.press(PANEL_SHORTCUT)
  await expect(bookmarksPanel(window)).toHaveCount(0)

  // Settings open
  await openSettingsWithKey(window)
  await window.keyboard.press('b')
  await window.keyboard.press(PANEL_SHORTCUT)
  await pause(500)
  await expectPages(window, [])
  await expect(bookmarksPanel(window)).toHaveCount(0)
  await settingsClose(window).click()

  // the link question open
  await openLinksBook(launched)
  await expectPages(window, [])
  await clickWebLink(launched)
  await expectDialogOpen(app)
  await sendKey(window, { key: 'b' })
  await sendKey(window, { key: 'B', ctrlKey: true, shiftKey: true })
  await pause(500)
  await expectPages(window, [])
  await expect(bookmarksPanel(window)).toHaveCount(0)
  await sendLinkDialogInput(app, 'click-cancel')
  await expectDialogClosed(app)
  await pressB(window)
  await expectPages(window, [1])
})

// ---- AC-5 ------------------------------------------------------------------------------------

test('F039_AC5_savedFileCases', async () => {
  test.setTimeout(180_000)
  const path = two()

  // a file from before F-039
  const old = await makeUserDataDir()
  await writeBookState(old, path, 2, { direction: 'rtl' })
  const first = await start(path, old)
  await expectPages(first.window, [])
  await expectCurrentPage(first.window, 2)
  await inViewMenu(first.window, () =>
    expect(
      viewGroup(first.window, 'Reading direction').getByRole('button', { name: 'Right to left', exact: true })
    ).toHaveAttribute('aria-pressed', 'true')
  )
  await pressB(first.window)
  await expectSavedWithin1s(old, path, [2])
  expect(await readBookState(old, path)).toMatchObject({ schemaVersion: 1, page: 2, direction: 'rtl' })
  await first.close()

  // invalid items and a duplicate
  const invalid = [mark(0), mark(3), { page: 1 }]
  const duplicate = { page: 2, createdAt: '2026-11-21T10:00:00.000Z' }
  const mixed = await seeded(path, [invalid[0], mark(2), invalid[1], duplicate, invalid[2]])
  const second = await start(path, mixed)
  await expectPages(second.window, [2])
  await pressB(second.window)
  const sortedPages = async (): Promise<number[]> => ((await savedPages(mixed, path)) as number[] | null)?.sort() ?? []
  await expect.poll(sortedPages, { message: 'every item kept, page 1 added' }).toEqual([0, 1, 1, 2, 2, 3])
  await expectPages(second.window, [1, 2])
  await setCurrentPage(second.window, 2)
  await expectShown(second.window, [2])
  await pressB(second.window)
  await expect.poll(sortedPages, { message: 'both items of page 2 gone' }).toEqual([0, 1, 1, 3])
  await expectPages(second.window, [1])
  const kept = (await readBookState(mixed, path))?.bookmarks as unknown[]
  for (const item of invalid) expect(kept).toContainEqual(item)
  await second.close()

  // not an array
  const notList = await seeded(path, 'x', 2)
  const third = await start(path, notList)
  await expectPages(third.window, [])
  await expectCurrentPage(third.window, 2)
  await third.close()

  // another book's file at this path
  const identity = await bookIdentity(path)
  const changed = await seeded(path, marks(1), 1, { book: { ...identity, fileSize: identity.fileSize + 1 } })
  const before = await readBookStateText(changed, path)
  const fourth = await start(path, changed)
  await expectPages(fourth.window, [])
  await pressB(fourth.window)
  await expectSavedWithin1s(changed, path, [1])
  const aside = (await booksListing(changed)).filter((name) => /\.changed-\d{8}-\d{6}\.json$/.test(name))
  expect(aside).toHaveLength(1)
  expect(await readFile(join(storageFolder(changed), 'books', aside[0]!), 'utf8')).toBe(before)
})

test('F039_AC5_newerVersionReadOnly', async () => {
  test.setTimeout(120_000)
  const path = two()
  const userDataDir = await seeded(path, marks(1, 2), 1, { schemaVersion: 999 })
  const bytes = await readFile(bookStatePath(userDataDir, path))
  const launched = await start(path, userDataDir)
  const { window } = launched
  const toast =
    'The reading position and bookmarks for "two-pages.pdf" were saved by a newer version of Book Reader. Changes won\'t be saved.'
  await expect.poll(() => toastTexts(window)).toEqual([toast])
  await expectPages(window, [1, 2])
  expect((await getBookmarks(window))?.readOnly).toBe(true)
  await expect(ribbon(window)).toBeDisabled()
  await expect(ribbon(window)).toHaveAttribute('title', READ_ONLY_TITLE)
  await bookmarksButton(window).click()
  await expect(rowButtons(window)).toHaveCount(2)
  for (const page of [1, 2]) {
    await expect(deleteOf(window, page)).toBeDisabled()
    await expect(deleteOf(window, page)).toHaveAttribute('title', READ_ONLY_TITLE)
  }
  await pressB(window)
  await pause(1_000)
  expect((await toastTexts(window)).filter((text) => text !== toast), 'no second toast').toEqual([])
  expect((await toastTexts(window)).length).toBeLessThanOrEqual(1)
  await expectPages(window, [1, 2])
  expect(await readFile(bookStatePath(userDataDir, path))).toEqual(bytes)
})

// ---- AC-6 ------------------------------------------------------------------------------------

test('F039_AC6_relocateAndRestore', async () => {
  test.setTimeout(420_000)

  // relocate a moved book
  const moved = await makeMovedBook({
    beforeLaunch: async ({ userDataDir, oldPath, oldBooksText }) => {
      const file = { ...(JSON.parse(oldBooksText) as object), bookmarks: marks(2, 4) }
      await writeFile(bookStatePath(userDataDir, oldPath), JSON.stringify(file), 'utf8')
    }
  })
  tempDirs.push(moved.dir)
  const first = await scope.launch({ userDataDir: moved.userDataDir })
  await expect(recentSection(first.window)).toBeVisible()
  await stubOpenDialog(first.app, moved.newPath)
  await expect(oldWrapper(first.window).getByText('Missing', { exact: true })).toBeVisible({ timeout: 15_000 })
  const button = await selectMissing(first.window)
  await expect(button).toBeVisible()
  await tabFromCardTo(first.window, recentCard(first.window, 'book'), button)
  await first.window.keyboard.press('Enter')
  await expect.poll(() => toastTexts(first.window), { timeout: 20_000 }).toEqual([SUCCESS_TOAST(NEW_NAME)])
  await expect.poll(async () => (await readBookState(moved.userDataDir, moved.newPath))?.bookmarks).toEqual(marks(2, 4))
  await recentCard(first.window, 'renamed book').dblclick()
  await expectPages(first.window, [2, 4])

  // back up, delete in the app, restore
  const text = generated('highlight-text.pdf')
  const userDataDir = await seeded(two(), marks(2))
  await writeBookState(userDataDir, text, 1, { bookmarks: marks(2) })
  const out = await mkdtemp(join(tmpdir(), 'book-reader-f039-'))
  tempDirs.push(out)
  const backupPath = join(out, 'marks.json')
  const second = await scope.launch({ userDataDir })
  const { app, window } = second
  await resize(second, 1600, 900)
  // one press each, so the app itself writes both files (restore writes them in the app's format)
  expect(await openPath(window, two())).toBe('opened')
  await expectPages(window, [2])
  await pressB(window)
  await expectPages(window, [1, 2])
  expect(await openPath(window, text)).toBe('opened')
  await expectPages(window, [2])
  await setCurrentPage(window, 4)
  await expectShown(window, [4])
  await pressB(window)
  await expectPages(window, [2, 4])

  const files = [`books/${keyOf(two())}.json`, `books/${keyOf(text)}.json`]
  // the page is saved 300 ms after the last turn: wait for it before the picture
  await expect.poll(async () => (await readBookState(userDataDir, text))?.page, { timeout: 15_000 }).toBe(4)
  const snapshot = await stableSnapshot(userDataDir)
  await libraryButton(window).click()
  await openSettingsWithButton(window)
  await setNextSavePath(app, backupPath)
  await backUpButton(window).click()
  await expect(dataResult(window)).toHaveAttribute('data-status', 'success', { timeout: 15_000 })
  await settingsClose(window).click()

  // delete every bookmark of both books
  expect(await openPath(window, two())).toMatch(/opened|unchanged/)
  await expectPages(window, [1, 2])
  await bookmarksButton(window).click()
  for (const page of [1, 2]) {
    await rowOf(window, page).hover()
    await deleteOf(window, page).click()
    await expect(rowOf(window, page)).toHaveCount(0)
  }
  expect(await openPath(window, text)).toMatch(/opened|unchanged/)
  await expectPages(window, [2, 4])
  if ((await bookmarksPanel(window).count()) === 0) await bookmarksButton(window).click()
  for (const page of [2, 4]) {
    await rowOf(window, page).hover()
    await deleteOf(window, page).click()
    await expect(rowOf(window, page)).toHaveCount(0)
  }
  await expect.poll(() => savedPages(userDataDir, two())).toEqual([])
  await expect.poll(() => savedPages(userDataDir, text)).toEqual([])

  await stubOpenDialog(app, backupPath)
  await openSettingsWithButton(window)
  await restoreButton(window).click()
  await expect(restoreConfirm(window)).toBeVisible()
  await confirmButton(window).click()
  await waitQuit(app)
  await second.close({ keepUserData: true })

  const third = await scope.launch({ userDataDir })
  const restored = await stableSnapshot(userDataDir)
  for (const name of files) expect(restored[name], `${name}: byte for byte`).toBe(snapshot[name])
  expect(await openPath(third.window, two())).toBe('opened')
  await expectPages(third.window, [1, 2])
  expect(await openPath(third.window, text)).toBe('opened')
  await expectPages(third.window, [2, 4])
})

// ---- AC-7 ------------------------------------------------------------------------------------

test('F039_AC7_refusedCallNoPathInLog', async () => {
  test.setTimeout(120_000)
  const path = two()
  const userDataDir = await seeded(path, marks(1))
  const launched = await start(path, userDataDir)
  const { window } = launched
  await expectPages(window, [1])
  // opening the book rewrites the seeded file (it adds direction and pageOffset): read it after that
  await expect
    .poll(() => readBookState(userDataDir, path), { timeout: 10_000 })
    .toMatchObject({ direction: null, pageOffset: 0 })
  const bytes = await readFile(bookStatePath(userDataDir, path))
  const call = (pages: number[]): Promise<string> =>
    window.evaluate(`(async () => {
      const api = window.bookReader
      if (typeof api.setBookmarks !== 'function') return 'missing'
      try { await api.setBookmarks(${JSON.stringify(keyOf(path))}, ${JSON.stringify(pages)}, true); return 'resolved' }
      catch (e) { return 'rejected' }
    })()`) as Promise<string>

  expect(await call([3])).toBe('rejected')
  expect(await readFile(bookStatePath(userDataDir, path))).toEqual(bytes)
  await expect.poll(async () => (await logLines(launched, 'book-state:set-bookmarks')).length).toBe(1)
  const [refused] = await logLines(launched, 'book-state:set-bookmarks')
  expect(refused).toContain('"pages"')

  expect(await call([2])).toBe('resolved')
  const accepted = `[book-state] ${keyOf(path).slice(0, 8)}: bookmarks added (1 pages)`
  await expect.poll(async () => (await logLines(launched, accepted)).length).toBe(1)
  for (const line of [refused!, ...(await logLines(launched, 'bookmarks'))]) {
    expect(line.toLowerCase()).not.toContain(basename(path).toLowerCase())
    expect(line.toLowerCase()).not.toContain('generated')
    expect(line).not.toContain(':\\')
  }
})

// ---- AC-8 ------------------------------------------------------------------------------------

async function expectFlags(window: Page, pages: number[], direction: 'ltr' | 'rtl'): Promise<void> {
  await expect.poll(async () => markPages(await scrubber(window), 'bookmark'), { timeout: 10_000 }).toEqual(pages)
  await expect(async () => {
    const snapshot = await readyScrubber(window)
    const width = snapshot.trackBox.width
    const track = (await drawnBar(window)).track!
    const flags = await window.getByTestId('scrubber-flag').all()
    expect(flags.length, 'one flag per bookmark').toBe(pages.length)
    const boxes = (await Promise.all(flags.map(async (f) => (await f.boundingBox())!))).sort((a, b) => a.x - b.x)
    const places = snapshot.marks.filter((m) => m.kind === 'bookmark')
    for (const m of places) {
      const offset = ((m.page - 0.5) / 8) * width
      expect(Math.abs(m.x - (direction === 'ltr' ? offset : width - offset)), `page ${m.page}`).toBeLessThanOrEqual(1)
    }
    const wanted = places.map((m) => snapshot.trackBox.x + m.x).sort((a, b) => a - b)
    for (const [i, box] of boxes.entries()) {
      expect(box.width).toBeCloseTo(8, 0)
      expect(box.height).toBeCloseTo(8, 0)
      expect(Math.abs(box.x + box.width / 2 - wanted[i]!), 'centred on its page').toBeLessThanOrEqual(1)
      // the track is 4 or 8 px thick: the flag's bottom edge is its top edge
      const above = track.cy - (box.y + box.height)
      expect(above, 'above the track').toBeGreaterThanOrEqual(1)
      expect(above, 'right on the track').toBeLessThanOrEqual(5)
    }
  }).toPass({ timeout: 5_000 })
}

test('F039_AC8_scrubberFlags', async () => {
  test.setTimeout(240_000)
  const outline = outlinePdf()
  const userDataDir = await seeded(outline, marks(1, 6))
  await writeHighlightsFile(userDataDir, outline, [sampleHighlight(1, 5)])
  const launched = await start(null, userDataDir)
  const { window } = launched

  // none while loading; the other marks are there
  await setBookStateLoadDelay(window, 8_000)
  expect(await openPath(window, outline)).toBe('opened')
  await expect.poll(async () => markPages(await scrubber(window), 'chapter')).toEqual([2, 4, 8])
  expect((await getBookmarks(window))?.status).toBe('loading')
  expect(markPages(await scrubber(window), 'bookmark')).toEqual([])
  await expect(window.getByTestId('scrubber-flag')).toHaveCount(0)
  await expectPages(window, [1, 6])
  await settledHighlights(window)

  await hoverBar(window)
  await expectFlags(window, [1, 6], 'ltr')
  const color = await window
    .getByTestId('scrubber-flag')
    .first()
    .evaluate((el) =>
      (globalThis as unknown as { getComputedStyle(e: unknown): { backgroundColor: string } }).getComputedStyle(el)
        .backgroundColor
    )
  expect(color).toBe(await tokenValue(window, 'backgroundColor', '--accent'))
  expect(markPages(await scrubber(window), 'chapter')).toEqual([2, 4, 8])
  expect(markPages(await scrubber(window), 'highlight')).toEqual([5])

  // live add and remove
  await setCurrentPage(window, 4)
  await expectShown(window, [4, 5])
  await pressB(window)
  await expectFlags(window, [1, 4, 6], 'ltr')
  await pressB(window)
  await expectFlags(window, [1, 6], 'ltr')

  await setDirection(window, 'rtl')
  await hoverBar(window)
  await expectFlags(window, [1, 6], 'rtl')

  // a changed book has no flags
  const other = await makeUserDataDir()
  const identity = await bookIdentity(outline)
  await writeBookState(other, outline, 1, {
    book: { ...identity, fileSize: identity.fileSize + 1 },
    bookmarks: marks(1, 6)
  })
  await launched.close()
  const second = await start(outline, other)
  await expectPages(second.window, [])
  await expect.poll(async () => markPages(await scrubber(second.window), 'chapter')).toEqual([2, 4, 8])
  expect(markPages(await scrubber(second.window), 'bookmark')).toEqual([])
  await expect(second.window.getByTestId('scrubber-flag')).toHaveCount(0)
})
