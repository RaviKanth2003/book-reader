// F-040: page number offset. "This PDF page is printed page N" for a book without page labels.
// Fixtures: highlight-text.pdf (4 pages, no labels; spreads [1], [2, 3], [4]), links.pdf (5 pages,
// no labels), outline.pdf (labels "Cover", "i", "ii", "1"-"5"), one-page.pdf.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  booksFolder,
  bookStatePath,
  expectCurrentPage,
  expectSavedPage,
  readBookState,
  readBookStateText,
  SAVED_FOR_SURE_MS,
  writeBookState
} from './helpers/book-state'
import {
  backUpButton,
  cancelButton,
  confirmButton,
  expectResult,
  restoreButton,
  restoreConfirm,
  savedMessage,
  waitQuit
} from './helpers/backup'
import { stubOpenDialog } from './helpers/dialog'
import { exportButton, readBytes, setNextSavePath } from './helpers/export'
import { generated } from './helpers/fixtures'
import { bookIdentity, sampleHighlight, writeHighlightsFile } from './helpers/highlights-file'
import { domRows, openPanel } from './helpers/highlights-panel'
import { linkAt, linkRects, openLinksBook, scrollPointIntoView, LINKS_PDF } from './helpers/links'
import { logLines, makeUserDataDir } from './helpers/launch'
import {
  bookKey,
  callBridge,
  libraryButton,
  libraryHeading,
  libraryScope,
  recentSection,
  snapshotTree
} from './helpers/library'
import { blur, expectIndicator, goToInput, goToMessage, indicator } from './helpers/navigation'
import { getOpenBook, openPath, setCurrentPage, toastTexts } from './helpers/open-book'
import { makeMovedBook, newWrapper, oldWrapper, selectMissing } from './helpers/relocate'
import { expectBlocked } from './helpers/saved'
import { openSettingsWithButton } from './helpers/settings'
import { openBookAt } from './helpers/text-highlighter'

const HT = generated('highlight-text.pdf')
const OUTLINE = generated('outline.pdf')
const DIRECTIONS = ['ltr', 'rtl'] as const
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

const scope = libraryScope()
const folders: string[] = []
test.afterEach(async () => {
  await scope.cleanup()
  for (const folder of folders) await rm(folder, { recursive: true, force: true })
  folders.length = 0
})

// ---- the go-to panel's offset controls -----------------------------------------------------

const goToPanel = (window: Page): Locator => window.getByTestId('go-to-page')
const setPrintedButton = (window: Page): Locator =>
  goToPanel(window).getByRole('button', { name: 'Set printed page number…', exact: true })
const printedInput = (window: Page, pdfPage: number): Locator =>
  goToPanel(window).getByRole('textbox', { name: `PDF page ${pdfPage} is printed page`, exact: true })
const setButton = (window: Page): Locator => goToPanel(window).getByRole('button', { name: 'Set', exact: true })
const useNumbersButton = (window: Page): Locator =>
  goToPanel(window).getByRole('button', { name: 'Use PDF page numbers', exact: true })

/** Ctrl+G with the keys going to the page: the panel is open with the go-to input focused. */
async function openGoTo(window: Page): Promise<void> {
  await expect(indicator(window)).toBeVisible()
  await blur(window)
  await window.keyboard.press('Control+g')
  await expect(goToInput(window)).toBeFocused()
}

/** Ctrl+G, "Set printed page number…", types `printed`, "Set". */
async function setPrinted(window: Page, pdfPage: number, printed: string): Promise<void> {
  await openGoTo(window)
  await setPrintedButton(window).click()
  await expect(printedInput(window, pdfPage)).toBeFocused()
  await printedInput(window, pdfPage).fill(printed)
  await setButton(window).click()
}

/** Ctrl+G, then "Go to page" `text`, Enter. */
async function goTo(window: Page, text: string): Promise<void> {
  await openGoTo(window)
  await goToInput(window).fill(text)
  await window.keyboard.press('Enter')
}

async function savedOffset(userDataDir: string, bookPath: string): Promise<unknown> {
  return (await readBookState(userDataDir, bookPath))?.pageOffset
}

/** Waits until the book's file holds `pageOffset`. */
async function expectSavedOffset(userDataDir: string, bookPath: string, offset: number): Promise<void> {
  await expect.poll(() => savedOffset(userDataDir, bookPath), { timeout: 10_000 }).toBe(offset)
}

/** `window.bookReader.setBookPageOffset(...)` straight from the page: the answer, or the error name. */
function offsetViaPreload(window: Page, key: string, offset: unknown): Promise<unknown> {
  return window.evaluate(
    async ({ k, n }) => {
      const api = (globalThis as unknown as {
        bookReader: { setBookPageOffset(key: string, offset: unknown): Promise<unknown> }
      }).bookReader
      try {
        return await api.setBookPageOffset(k, n)
      } catch (error) {
        return { rejected: error instanceof Error ? error.name : 'unknown' }
      }
    },
    { k: key, n: offset }
  )
}

test.describe('F-040 page number offset', () => {
  // wrong implementation caught: the offset sent as the printed number (not pdfPage - printed) /
  // the page changed by the save / pages[0] or the current page used for "this page" (rtl) / roman
  // numerals missing before the first numbered page / a dialog or toast / not saved in the file
  test('F040_AC1_setOffsetOnPage4', async () => {
    test.setTimeout(240_000)
    for (const direction of DIRECTIONS) {
      const launched = await scope.launch()
      const { window, userDataDir } = launched
      await openBookAt(launched, HT, { page: 4, direction })
      await expectIndicator(window, '4 of 4')
      await expectSavedPage(userDataDir, HT, 4)

      await setPrinted(window, 4, '2')

      // the panel closes; the indicator, the file and the page
      await expect(goToPanel(window)).toBeHidden()
      await expectIndicator(window, '2 (4 of 4)')
      await expectSavedOffset(userDataDir, HT, 2)
      expect((await readBookState(userDataDir, HT))?.page, direction).toBe(4)
      expect(await getOpenBook(window)).toMatchObject({ currentPage: 4 })
      expect(await toastTexts(window), direction).toEqual([])
      expect(launched.dialogs, direction).toEqual([])

      // the spread [2, 3] (current page 3, the higher one): the lower page is named in the row
      await setCurrentPage(window, 3)
      await expectIndicator(window, 'ii–1 (2–3 of 4)')
      await openGoTo(window)
      await setPrintedButton(window).click()
      await expect(printedInput(window, 2)).toBeVisible()
      await expect(printedInput(window, 2)).toBeFocused()
      await window.keyboard.press('Escape')
      // Esc cancels back to the go-to input
      await expect(goToInput(window)).toBeFocused()
      await expect(printedInput(window, 2)).toHaveCount(0)
      await window.keyboard.press('Escape')
      await expect(goToPanel(window)).toBeHidden()

      // the cover alone
      await setCurrentPage(window, 1)
      await expectIndicator(window, 'i (1 of 4)')
      await expectBlocked(launched.app, 0)
      await launched.close()
    }
  })

  // wrong implementation caught: go-to that ignores the offset labels / a case-sensitive match /
  // "3" refused instead of falling back to the PDF page / a direction-dependent rule
  test('F040_AC3_goToWithOffsetBothDirections', async () => {
    test.setTimeout(240_000)
    for (const direction of DIRECTIONS) {
      const userDataDir = await makeUserDataDir()
      await writeBookState(userDataDir, HT, 1, { pageOffset: 2, direction })
      const launched = await scope.launch({ userDataDir })
      const { window } = launched
      await openBookAt(launched, HT, { page: 1 })
      await expectIndicator(window, 'i (1 of 4)')

      // each step moves to a different page than the one before
      const steps: Array<[string, number]> = [
        ['1', 3],
        ['2', 4],
        ['ii', 2],
        ['2', 4],
        ['II', 2],
        ['3', 3]
      ]
      for (const [typed, page] of steps) {
        await goTo(window, typed)
        await expectCurrentPage(window, page)
      }

      await goTo(window, 'zzz')
      await expect(goToMessage(window)).toHaveText('Enter a printed page number or a page from 1 to 4.')
      await expect(goToInput(window)).toBeVisible()
      expect(await getOpenBook(window), direction).toMatchObject({ currentPage: 3 })
      await launched.close()
    }
  })

  // wrong implementation caught: a source that skips the offset in the panel row / in the export /
  // in a link tooltip / a clear that leaves the file at the old number
  test('F040_AC4_everythingFollowsAndClears', async () => {
    test.setTimeout(240_000)
    const userDataDir = await makeUserDataDir()
    const highlight = { ...sampleHighlight(1, 3), text: 'A sentence on page three.' }
    await writeHighlightsFile(userDataDir, HT, [highlight])
    await writeBookState(userDataDir, HT, 2, { pageOffset: 2 })
    const launched = await scope.launch({ userDataDir })
    const { window, app } = launched
    await openBookAt(launched, HT, { page: 2 })
    await expectIndicator(window, 'ii–1 (2–3 of 4)')

    await openPanel(window, 'button', 1)
    await expect.poll(async () => (await domRows(window)).map((r) => r.label)).toEqual(['1 · page 3'])

    const out = await mkdtemp(join(tmpdir(), 'book-reader-f040-'))
    folders.push(out)
    const target = join(out, 'highlights.md')
    await setNextSavePath(app, target)
    await exportButton(window).click()
    await expect.poll(async () => (await readBytes(target).catch(() => Buffer.alloc(0))).length).toBeGreaterThan(0)
    const exported = (await readBytes(target)).toString('utf8')
    expect(exported).toContain('\n## 1 · page 3\n')
    expect(exported).not.toContain('## Page 3')

    // clear it
    await openGoTo(window)
    await expect(useNumbersButton(window)).toBeVisible()
    await expect(goToPanel(window)).toContainText('Page numbers start at PDF page 3')
    await useNumbersButton(window).click()
    await expectSavedOffset(userDataDir, HT, 0)
    await expectIndicator(window, '2–3 of 4')
    await expect.poll(async () => (await domRows(window)).map((r) => r.label)).toEqual(['Page 3'])
    await setNextSavePath(app, target)
    await exportButton(window).click()
    await expect
      .poll(async () => (await readBytes(target)).toString('utf8'), { timeout: 10_000 })
      .toContain('\n## Page 3\n')
    expect((await readBytes(target)).toString('utf8')).not.toContain('## 1 · page 3')
    await expectBlocked(app, 0)
    await launched.close()

    // links.pdf: the name of page 1's link to PDF page 3 uses the label (F-045: it has no title)
    const linksDir = await makeUserDataDir()
    await writeBookState(linksDir, generated(LINKS_PDF), 1, { pageOffset: 2 })
    const links = await scope.launch({ userDataDir: linksDir })
    await openLinksBook(links)
    const { view, links: rects } = await linkRects(generated(LINKS_PDF), 1)
    const toPage3 = await scrollPointIntoView(links.window, 1, view, rects[0].rect)
    await expect.poll(() => linkAt(links.window, toPage3), { timeout: 15_000 }).not.toBeNull()
    await links.window.mouse.move(toPage3.x, toPage3.y)
    expect(await linkAt(links.window, toPage3)).toMatchObject({ target: 'page', title: null, label: 'Go to page 1' })
  })

  // wrong implementation caught: the control offered for a book with labels / the saved number
  // used over real labels / the file rewritten on open
  test('F040_AC5_booksWithLabelsIgnoreOffset', async () => {
    test.setTimeout(180_000)
    // no saved number: no control, the PDF's labels
    const plain = await scope.launch()
    await openBookAt(plain, OUTLINE, { page: 1 })
    await expectIndicator(plain.window, 'Cover (1 of 8)')
    await openGoTo(plain.window)
    await expect(goToPanel(plain.window)).toBeVisible()
    await expect(setPrintedButton(plain.window)).toHaveCount(0)
    await expect(useNumbersButton(plain.window)).toHaveCount(0)
    await plain.close()

    // a saved number: ignored, not deleted, the file not rewritten
    const userDataDir = await makeUserDataDir()
    const bytes = await writeBookState(userDataDir, OUTLINE, 1, { pageOffset: 3 })
    const launched = await scope.launch({ userDataDir })
    const { window } = launched
    await openBookAt(launched, OUTLINE, { page: 1 })
    await expectIndicator(window, 'Cover (1 of 8)')
    await setCurrentPage(window, 4)
    await expect(window.getByTestId('bar-chapter')).toHaveText('Part One · 2 pages left')
    await expectIndicator(window, '1–2 (4–5 of 8)')
    await openGoTo(window)
    await expect(setPrintedButton(window)).toHaveCount(0)
    await expect(useNumbersButton(window)).toHaveCount(0)
    await window.keyboard.press('Escape')
    await setCurrentPage(window, 1)
    await pause(SAVED_FOR_SURE_MS)
    // only the page may have changed: the saved offset is still in the file
    expect(await savedOffset(userDataDir, OUTLINE)).toBe(3)
    expect(JSON.parse(bytes)).toMatchObject({ pageOffset: 3 })
    // main takes a number for this book too (the labels are still the PDF's), so the control being
    // absent is a decision of the panel, not of a missing call
    expect(await offsetViaPreload(window, bookKey(OUTLINE), 5)).toEqual({ pageOffset: 5, readOnly: false })
    await expectSavedOffset(userDataDir, OUTLINE, 5)
    await expectIndicator(window, 'Cover (1 of 8)')
    await expectBlocked(launched.app, 0)
  })

  // wrong implementation caught: an offset that is not kept after a restart / a bridge that
  // accepts 1.5, -1, 1000, the page count or an unloaded book / a refusal that writes or logs
  // the path or title
  test('F040_AC6_savedAndRefusedFromPage', async () => {
    test.setTimeout(240_000)
    const first = await scope.launch()
    const { userDataDir } = first
    await openBookAt(first, HT, { page: 4 })
    await setPrinted(first.window, 4, '2')
    await expectIndicator(first.window, '2 (4 of 4)')
    await expectSavedOffset(userDataDir, HT, 2)
    await first.close({ keepUserData: true })

    // restart: the indicator is as before
    const second = await scope.launch({ userDataDir })
    const { window } = second
    await openBookAt(second, HT, { page: 4 })
    await expectIndicator(window, '2 (4 of 4)')

    // refused calls from the page: nothing written, one log line each, no title or path
    const key = bookKey(HT)
    const unloaded = bookKey(generated('one-page.pdf'))
    await pause(SAVED_FOR_SURE_MS)
    const before = await snapshotTree(booksFolder(userDataDir))
    const refused = async (): Promise<string[]> =>
      (await logLines(second, '[book-state]')).filter(
        (line) => line.includes('refused') && line.includes('book-state:set-page-offset')
      )
    expect(await refused()).toEqual([])
    expect(await callBridge(window, 'setBookPageOffset', [key, 1.5])).toBe('rejected')
    expect(await callBridge(window, 'setBookPageOffset', [key, -1])).toBe('rejected')
    expect(await callBridge(window, 'setBookPageOffset', [key, 1000])).toBe('rejected')
    expect(await callBridge(window, 'setBookPageOffset', [key, 4])).toBe('rejected')
    expect(await callBridge(window, 'setBookPageOffset', [unloaded, 1])).toBe('rejected')
    expect(await callBridge(window, 'setBookPageOffset', [5, 1])).toBe('rejected')
    await expect.poll(async () => (await refused()).length, { timeout: 10_000 }).toBe(6)
    await pause(500)
    expect(await snapshotTree(booksFolder(userDataDir))).toEqual(before)
    expect(await savedOffset(userDataDir, HT)).toBe(2)
    await expectIndicator(window, '2 (4 of 4)')
    const lines = (await refused()).join(' | ')
    expect(lines).not.toContain(HT)
    expect(lines).not.toContain('highlight-text')
    // a good call from the page still works (and answers with the saved number)
    expect(await offsetViaPreload(window, key, 3)).toEqual({ pageOffset: 3, readOnly: false })
    await expectSavedOffset(userDataDir, HT, 3)
    await expectBlocked(second.app, 0)
  })

  // wrong implementation caught: a read-only file that is written / an offset not applied for
  // the session / a toast of its own
  test('F040_AC7_readOnlyFileChangesSessionOnly', async () => {
    test.setTimeout(180_000)
    const userDataDir = await makeUserDataDir()
    const bytes = await writeBookState(userDataDir, HT, 1, { schemaVersion: 999 })
    const launched = await scope.launch({ userDataDir })
    const { window } = launched
    await openBookAt(launched, HT, { page: 4 })
    const toastsOnOpen = await toastTexts(window)
    expect(toastsOnOpen.length).toBeLessThanOrEqual(1)

    await setPrinted(window, 4, '2')

    await expectIndicator(window, '2 (4 of 4)')
    await pause(SAVED_FOR_SURE_MS)
    expect(await readBookStateText(userDataDir, HT)).toBe(bytes)
    expect(await readdir(booksFolder(userDataDir))).toEqual([`${bookKey(HT)}.json`])
    expect(await toastTexts(window)).toEqual(toastsOnOpen)
    // the answer says so
    expect(await offsetViaPreload(window, bookKey(HT), 3)).toEqual({ pageOffset: 3, readOnly: true })
    expect(await readBookStateText(userDataDir, HT)).toBe(bytes)
    await expectBlocked(launched.app, 0)
  })

  // wrong implementation caught: a stored offset applied to a changed file / a set that is
  // refused on a changed book / no keep-aside / the old offset copied into the fresh file
  test('F040_AC7_changedBookIgnoresStoredOffsetAndKeepsAside', async () => {
    test.setTimeout(180_000)
    const userDataDir = await makeUserDataDir()
    const identity = await bookIdentity(HT)
    const bytes = await writeBookState(userDataDir, HT, 3, {
      book: { ...identity, fileSize: identity.fileSize + 1 },
      pageOffset: 3
    })
    const launched = await scope.launch({ userDataDir })
    const { window } = launched
    await openBookAt(launched, HT, { page: 1 })
    // the stored offset is not applied: the plain form; the control is offered
    await expectIndicator(window, '1 of 4')
    await openGoTo(window)
    await expect(setPrintedButton(window)).toBeVisible()
    await expect(useNumbersButton(window)).toHaveCount(0)
    await window.keyboard.press('Escape')

    await setCurrentPage(window, 4)
    await setPrinted(window, 4, '2')

    await expectIndicator(window, '2 (4 of 4)')
    await expectSavedOffset(userDataDir, HT, 2)
    const names = await readdir(booksFolder(userDataDir))
    const aside = names.filter((name) => /\.changed-\d{8}-\d{6}(-\d+)?\.json$/.test(name))
    expect(aside).toHaveLength(1)
    expect(await readFile(join(booksFolder(userDataDir), aside[0] ?? ''), 'utf8')).toBe(bytes)
    expect(await readBookState(userDataDir, HT)).toMatchObject({ book: identity, pageOffset: 2 })
    await expectBlocked(launched.app, 0)
  })

  // wrong implementation caught: a backup or a restore that copies chosen fields only
  test('F040_AC7_backupAndRestoreKeepTheOffset', async () => {
    test.setTimeout(180_000)
    const userDataDir = await makeUserDataDir()
    await writeBookState(userDataDir, HT, 4, { pageOffset: 2 })
    const out = await mkdtemp(join(tmpdir(), 'book-reader-f040-'))
    folders.push(out)
    const backupPath = join(out, 'with-offset.json')
    const launched = await scope.launch({ userDataDir })
    const { app, window } = launched
    expect(['opened', 'unchanged']).toContain(await openPath(window, HT))
    await libraryButton(window).click()
    await expect(libraryHeading(window)).toBeVisible()

    await openSettingsWithButton(window)
    await setNextSavePath(app, backupPath)
    await backUpButton(window).click()
    await expectResult(window, savedMessage('with-offset.json', 1, 0), 'success')
    const backup = JSON.parse(await readFile(backupPath, 'utf8')) as {
      files: Record<string, Record<string, unknown>>
    }
    expect(backup.files[`books/${bookKey(HT)}.json`]).toMatchObject({ pageOffset: 2 })

    // change it, then restore: the offset is 2 again after the restart
    expect(await offsetViaPreload(window, bookKey(HT), 0)).toEqual({ pageOffset: 0, readOnly: false })
    await expectSavedOffset(userDataDir, HT, 0)
    await stubOpenDialog(app, backupPath)
    await restoreButton(window).click()
    await expect(restoreConfirm(window)).toBeVisible()
    await expect(cancelButton(window)).toBeFocused()
    await confirmButton(window).click()
    await waitQuit(app)
    await launched.close({ keepUserData: true })

    const second = await scope.launch({ userDataDir })
    await expectSavedOffset(userDataDir, HT, 2)
    await openBookAt(second, HT, { page: 4 })
    await expectIndicator(second.window, '2 (4 of 4)')
    await expectBlocked(second.app, 0)
  })

  // wrong implementation caught: a relocate that copies chosen fields only
  test('F040_AC7_relocateKeepsTheOffset', async () => {
    test.setTimeout(180_000)
    const moved = await makeMovedBook({
      beforeLaunch: async (b) => {
        const file = bookStatePath(b.userDataDir, b.oldPath)
        const state = JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>
        await writeFile(file, JSON.stringify({ ...state, pageOffset: 2 }, null, 2), 'utf8')
      }
    })
    folders.push(moved.dir)
    const launched = await scope.launch({ userDataDir: moved.userDataDir })
    const { app, window, userDataDir } = launched
    await expect(recentSection(window)).toBeVisible()
    await expect(oldWrapper(window).getByText('Missing', { exact: true })).toBeVisible({ timeout: 15_000 })

    await stubOpenDialog(app, moved.newPath)
    await (await selectMissing(window)).click()
    await expect.poll(() => savedOffset(userDataDir, moved.newPath), { timeout: 20_000 }).toBe(2)
    await expect(newWrapper(window)).toBeVisible()

    // and it applies to the book at its new place
    expect(['opened', 'unchanged']).toContain(await openPath(window, moved.newPath))
    await setCurrentPage(window, 4)
    await expectIndicator(window, '2 (4 of 4)')
    await expectBlocked(app, 0)
  })

  // wrong implementation caught: a check in the panel that lets 3, 0, -1, 1.5, abc or nothing
  // through / a call to main on a refused input / a row that closes / a "2" (offset 0) that does
  // not clear the saved number
  test('F040_AC8_refusedInputInPanel', async () => {
    test.setTimeout(240_000)
    const userDataDir = await makeUserDataDir()
    await writeBookState(userDataDir, HT, 2, { pageOffset: 1 })
    const launched = await scope.launch({ userDataDir })
    const { window } = launched
    await openBookAt(launched, HT, { page: 2 })
    await expectIndicator(window, '1–2 (2–3 of 4)')
    await pause(SAVED_FOR_SURE_MS)
    const before = await snapshotTree(booksFolder(userDataDir))

    await openGoTo(window)
    await setPrintedButton(window).click()
    const input = printedInput(window, 2)
    await expect(input).toBeFocused()
    const message = 'Enter a whole number from 1 to 2.'
    for (const bad of ['3', '0', '-1', '1.5', 'abc', '']) {
      await input.fill(bad)
      await setButton(window).click()
      await expect(goToMessage(window), JSON.stringify(bad)).toHaveText(message)
      await expect(input, JSON.stringify(bad)).toBeVisible()
      await expect(input, JSON.stringify(bad)).toBeFocused()
    }
    // Enter does the same as the button
    await input.fill('7')
    await window.keyboard.press('Enter')
    await expect(goToMessage(window)).toHaveText(message)
    await expect(input).toBeFocused()

    await pause(500)
    expect(await snapshotTree(booksFolder(userDataDir))).toEqual(before)
    expect(await logLines(launched, 'saved page offset')).toEqual([])
    await expectIndicator(window, '1–2 (2–3 of 4)')

    // "2" on PDF page 2 is offset 0: it clears the saved number
    await input.fill('2')
    await window.keyboard.press('Enter')
    await expectSavedOffset(userDataDir, HT, 0)
    await expectIndicator(window, '2–3 of 4')
    await expectBlocked(launched.app, 0)
  })
})

