// F-021: the reading direction is remembered per book. Fixtures: DeepWork.pdf (no hint),
// java precisely.pdf (no hint), the generated rtl.pdf (hint /R2L) and one-page.pdf.
import { expect, test, type Page } from '@playwright/test'
import { copyFile, rm } from 'node:fs/promises'
import {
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
import { directionButton } from './helpers/book-spread'
import { stubOpenDialog } from './helpers/dialog'
import { book, generated } from './helpers/fixtures'
import { logLines, logText, makeUserDataDir } from './helpers/launch'
import { addFolderFromEmpty, bookKey, callBridge, libraryButton, libraryScope, openBookFromLibrary, snapshotTree } from './helpers/library'
import { blur, setDirection } from './helpers/navigation'
import { getOpenBook, openPath, setCurrentPage, toastTexts } from './helpers/open-book'
import { copyToTemp, readLastBook } from './helpers/reopen'
import { inViewMenu } from './helpers/view-menu'
import { expectBlocked } from './helpers/saved'
import { toolbarDirectionPressed, writeSettingsFile } from './helpers/settings'

const DEEPWORK = 'DeepWork.pdf'
const JAVA = 'java precisely.pdf'
const TOOLTIP = 'Reading direction (remembered for this book)'
const CHANGED = (name: string) =>
  `"${name}" has changed since you last read it, so it opened at the first page.`

const scope = libraryScope()
const tempDirs: string[] = []
test.afterEach(async () => {
  await scope.cleanup()
  for (const dir of tempDirs) await rm(dir, { recursive: true, force: true })
  tempDirs.length = 0
})

/** A copy of a book under its own name in a new temp folder; the test may replace it. */
async function copyOf(source: string, name: string): Promise<string> {
  const copy = await copyToTemp(source, name)
  tempDirs.push(copy.dir)
  return copy.path
}

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** Waits until the toolbar says the book is open in `direction` (and not in the other one). */
async function expectDirection(window: Page, direction: 'ltr' | 'rtl'): Promise<void> {
  const on = direction === 'ltr' ? 'Left to right' : 'Right to left'
  const off = direction === 'ltr' ? 'Right to left' : 'Left to right'
  await expect.poll(() => toolbarDirectionPressed(window, on), { timeout: 15_000 }).toBe('true')
  expect(await toolbarDirectionPressed(window, off)).toBe('false')
}

/** Waits until the book at `path` is the open one. */
async function expectOpen(window: Page, fileName: string): Promise<void> {
  await expect.poll(async () => (await getOpenBook(window))?.fileName, { timeout: 15_000 }).toBe(fileName)
}

/** Waits until the book's file holds `direction`. */
async function expectSavedDirection(userDataDir: string, bookPath: string, direction: unknown): Promise<void> {
  await expect
    .poll(async () => (await readBookState(userDataDir, bookPath))?.direction, { timeout: 10_000 })
    .toBe(direction)
}

/** In a right-to-left book, ArrowLeft moves forward: the current page grows. */
async function expectLeftArrowGoesForward(window: Page): Promise<void> {
  await blur(window)
  const before = (await getOpenBook(window))?.currentPage ?? 0
  await window.keyboard.press('ArrowLeft')
  await expect
    .poll(async () => (await getOpenBook(window))?.currentPage ?? 0, { timeout: 10_000 })
    .toBeGreaterThan(before)
}

test.describe('direction per book', () => {
  test('F021_AC1_toggleSavesFileReopenByDialogAndCard', async () => {
    test.setTimeout(240_000)
    const folder = await scope.folder({ [DEEPWORK]: book(DEEPWORK), [JAVA]: book(JAVA) })
    const deepWork = folder.path(DEEPWORK)
    const java = folder.path(JAVA)
    const launched = await scope.launch()
    const { app, window, userDataDir } = launched
    await addFolderFromEmpty(app, window, folder.dir)

    // default left to right, DeepWork has no hint
    expect(await openPath(window, deepWork)).toBe('opened')
    await expectDirection(window, 'ltr')

    await setDirection(window, 'rtl')
    await expectDirection(window, 'rtl')
    await expectSavedDirection(userDataDir, deepWork, 'rtl')
    expect(await readBookState(userDataDir, deepWork)).toMatchObject({ schemaVersion: 1, direction: 'rtl' })

    // another book is not affected
    expect(await openPath(window, java)).toBe('opened')
    await expectDirection(window, 'ltr')
    expect((await readBookState(userDataDir, java))?.direction ?? null).toBeNull()

    // DeepWork by the file dialog: right to left, and the left arrow moves forward
    await stubOpenDialog(app, deepWork)
    await window.keyboard.press('Control+o')
    await expectOpen(window, DEEPWORK)
    await expectDirection(window, 'rtl')
    await expectLeftArrowGoesForward(window)

    // and from the library
    expect(await openPath(window, java)).toBe('opened')
    await expectDirection(window, 'ltr')
    await libraryButton(window).click()
    await openBookFromLibrary(window, 'DeepWork')
    await expectOpen(window, DEEPWORK)
    await expectDirection(window, 'rtl')
    await expectLeftArrowGoesForward(window)
    // both buttons carry the new tooltip
    await inViewMenu(window, async () => {
      await expect(directionButton(window, 'Left to right')).toHaveAttribute('title', TOOLTIP)
      await expect(directionButton(window, 'Right to left')).toHaveAttribute('title', TOOLTIP)
    })
    await expectBlocked(app, 0)
  })

  test('F021_AC1_relaunchReopensRtl', async () => {
    test.setTimeout(180_000)
    const deepWork = await copyOf(book(DEEPWORK), DEEPWORK)
    const first = await scope.launch()

    expect(await openPath(first.window, deepWork)).toBe('opened')
    await expectDirection(first.window, 'ltr')
    await setDirection(first.window, 'rtl')
    await expectSavedDirection(first.userDataDir, deepWork, 'rtl')
    // F-026's saver has named this book as the last one (was a fixed 1 s pause)
    await expect.poll(() => readLastBook(first.userDataDir), { timeout: 10_000 }).toMatchObject({ path: deepWork })
    await first.close({ keepUserData: true })

    // DeepWork opened again (D20: the start shows the Library): right to left
    const second = await scope.launch({ userDataDir: first.userDataDir, reload: false })
    expect(await openPath(second.window, deepWork)).toBe('opened')
    await expectOpen(second.window, DEEPWORK)
    await expectDirection(second.window, 'rtl')
    await expectBlocked(second.app, 0)
  })

  test('F021_AC2_savedBeatsHintAndDefault', async () => {
    test.setTimeout(240_000)
    const rtlBook = generated('rtl.pdf')
    const java = await copyOf(book(JAVA), JAVA)
    const deepWork = await copyOf(book(DEEPWORK), DEEPWORK)
    const first = await scope.launch()
    const { window, userDataDir } = first

    // a book never toggled follows F-022's rule: the hint, then the default (left to right)
    expect(await openPath(window, rtlBook)).toBe('opened')
    await expectDirection(window, 'rtl')
    expect(await openPath(window, java)).toBe('opened')
    await expectDirection(window, 'ltr')

    // rtl.pdf (hint /R2L) switched to left to right: the saved choice beats the hint
    expect(await openPath(window, rtlBook)).toBe('opened')
    await expectDirection(window, 'rtl')
    await setDirection(window, 'ltr')
    await expectSavedDirection(userDataDir, rtlBook, 'ltr')
    expect(await openPath(window, java)).toBe('opened')
    await expectDirection(window, 'ltr')
    expect(await openPath(window, rtlBook)).toBe('opened')
    await expectDirection(window, 'ltr')
    // java precisely was never toggled: nothing saved for it
    expect((await readBookState(userDataDir, java))?.direction ?? null).toBeNull()
    await pause(SAVED_FOR_SURE_MS)
    await first.close({ keepUserData: true })

    // default right to left; DeepWork saved as ltr: left to right; java, never toggled: the default
    await writeSettingsFile(userDataDir, {
      schemaVersion: 1,
      theme: 'light',
      defaultZoom: 'fit-spread',
      defaultDirection: 'rtl'
    })
    await writeBookState(userDataDir, deepWork, 1, { direction: 'ltr' })
    const second = await scope.launch({ userDataDir, reload: false })
    // rtl.pdf opened first (D20: the start shows the Library): saved ltr beats its hint and the rtl default
    expect(await openPath(second.window, rtlBook)).toBe('opened')
    await expectOpen(second.window, 'rtl.pdf')
    await expectDirection(second.window, 'ltr')
    expect(await openPath(second.window, deepWork)).toBe('opened')
    await expectDirection(second.window, 'ltr')
    expect(await openPath(second.window, java)).toBe('opened')
    await expectDirection(second.window, 'rtl')
    // rtl.pdf is saved as ltr, and the default does not change that
    expect(await openPath(second.window, rtlBook)).toBe('opened')
    await expectDirection(second.window, 'ltr')
    await expectBlocked(second.app, 0)
  })

  test('F021_AC3_replacedCopyIgnoresSavedDirection', async () => {
    test.setTimeout(180_000)
    const deepWork = await copyOf(book(DEEPWORK), DEEPWORK)
    const launched = await scope.launch()
    const { app, window, userDataDir } = launched

    expect(await openPath(window, deepWork)).toBe('opened')
    await setDirection(window, 'rtl')
    await expectSavedDirection(userDataDir, deepWork, 'rtl')
    expect(await openPath(window, generated('one-page.pdf'))).toBe('opened')

    // the copy is replaced by another book under the same name, then opened with the dialog
    await copyFile(generated('one-page.pdf'), deepWork)
    await stubOpenDialog(app, deepWork)
    await window.keyboard.press('Control+o')

    await expectOpen(window, DEEPWORK)
    await expect.poll(() => toastTexts(window), { timeout: 10_000 }).toEqual([CHANGED(DEEPWORK)])
    // the default (left to right) applies, not the saved right to left
    await expectDirection(window, 'ltr')
    await expectBlocked(app, 0)
  })

  test('F021_AC3_newerSchemaFileUnchangedSessionChanges', async () => {
    test.setTimeout(180_000)
    const deepWork = await copyOf(book(DEEPWORK), DEEPWORK)
    const userDataDir = await makeUserDataDir()
    const bytes = await writeBookState(userDataDir, deepWork, 1, { schemaVersion: 999 })
    const launched = await scope.launch({ userDataDir })
    const { app, window } = launched

    expect(await openPath(window, deepWork)).toBe('opened')
    await expectDirection(window, 'ltr')

    await setDirection(window, 'rtl')

    // the direction changes for this session...
    await expectDirection(window, 'rtl')
    await expectLeftArrowGoesForward(window)
    await pause(SAVED_FOR_SURE_MS)
    // ...and the file is unchanged
    expect(await readBookStateText(userDataDir, deepWork)).toBe(bytes)
    expect(await booksListing(userDataDir)).toEqual([bookStateFileName(deepWork)])
    await expectBlocked(app, 0)
  })

  test('F021_AC3_badBridgeCallsReject', async () => {
    test.setTimeout(180_000)
    const deepWork = await copyOf(book(DEEPWORK), DEEPWORK)
    const launched = await scope.launch()
    const { window, userDataDir } = launched

    expect(await openPath(window, deepWork)).toBe('opened')
    await setCurrentPage(window, 3)
    await expectCurrentPage(window, 3)
    await expectSavedPage(userDataDir, deepWork, 3)
    const key = bookKey(deepWork)
    const unloaded = bookKey(book(JAVA))
    const before = await snapshotTree(booksFolder(userDataDir))
    expect(Object.keys(before)).toHaveLength(1)
    const refusedLines = async (): Promise<string[]> =>
      (await logLines(launched, '[book-state]')).filter(
        (line) => line.includes('refused') && line.includes('book-state:set-direction')
      )
    expect(await refusedLines()).toEqual([])

    expect(await callBridge(window, 'setBookDirection', [unloaded, 'rtl'])).toBe('rejected')
    expect(await callBridge(window, 'setBookDirection', [key, 'up'])).toBe('rejected')
    expect(await callBridge(window, 'setBookDirection', [key, null])).toBe('rejected')
    expect(await callBridge(window, 'setBookDirection', [key, 5])).toBe('rejected')
    expect(await callBridge(window, 'setBookDirection', [5, 'rtl'])).toBe('rejected')
    expect(await callBridge(window, 'setBookDirection', [null, 'rtl'])).toBe('rejected')

    // one log line each, none holds a path or a title
    await expect.poll(async () => (await refusedLines()).length, { timeout: 10_000 }).toBe(6)
    await pause(500)
    expect(await snapshotTree(booksFolder(userDataDir))).toEqual(before)
    expect((await readBookState(userDataDir, deepWork))?.direction ?? null).toBeNull()
    await expectDirection(window, 'ltr')
    expect(await getOpenBook(window)).toMatchObject({ fileName: DEEPWORK, currentPage: 3 })
    const lines = (await refusedLines()).join(' | ')
    expect(lines).not.toContain(deepWork)
    expect(lines).not.toContain('DeepWork')
    expect(await logText(launched)).not.toContain(deepWork)
    await expectBlocked(launched.app, 0)
  })
})
