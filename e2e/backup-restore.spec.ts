import { expect, test, type Page } from '@playwright/test'
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import {
  backUpButton,
  cancelButton,
  confirmButton,
  dataResult,
  dateLabel,
  expectResult,
  readBackup,
  readSaved,
  restoreButton,
  restoreConfirm,
  savedMessage,
  setAsideFolders,
  snapshotSaved,
  snapshotSetAside,
  stableSnapshot,
  storageListing,
  todayBackupName,
  waitQuit,
  writeBackupFile,
  writeSavedRaw
} from './helpers/backup'
import { stubOpenDialog } from './helpers/dialog'
import { expectToast, lastSaveDialog, setNextSavePath } from './helpers/export'
import { generated } from './helpers/fixtures'
import { removeViaPreload } from './helpers/highlights'
import { keyOf, sampleHighlight, writeHighlightsFile } from './helpers/highlights-file'
import { writeBookState } from './helpers/book-state'
import { logLines, makeUserDataDir, type LaunchedApp } from './helpers/launch'
import { callBridge, libraryButton, libraryHeading, libraryScope, libraryState } from './helpers/library'
import { openPath } from './helpers/open-book'
import { expectBlocked } from './helpers/saved'
import { chooseSetting, openSettingsWithButton, settingsClose, settingsDialog, writeSettingsFile } from './helpers/settings'
import { htmlTheme, tokenValue } from './helpers/themes'

const TWO = generated('two-pages.pdf')
const HIGHLIGHT_TEXT = generated('highlight-text.pdf')
const ONE = generated('one-page.pdf')

const noteHighlight = { ...sampleHighlight(1, 1), note: 'A note on the first one' }
const TWO_ITEMS = [noteHighlight, sampleHighlight(2, 1), sampleHighlight(3, 2)]
const HT_ITEMS = [sampleHighlight(4, 1), sampleHighlight(5, 2)]
const HEX_DAMAGED = 'a'.repeat(32)
const HEX_NEWER = 'b'.repeat(32)

test.describe('backup and restore', () => {
  const scope = libraryScope()
  const folders: string[] = []
  test.afterEach(async () => {
    await scope.cleanup()
    for (const folder of folders) await rm(folder, { recursive: true, force: true })
    folders.length = 0
  })

  async function tempFolder(): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), 'book-reader-f031-'))
    folders.push(dir)
    return dir
  }

  /** Saved files written before launch: two books with 5 highlights, theme Sepia, one library folder. */
  async function seededUserData(): Promise<string> {
    const userDataDir = await makeUserDataDir()
    const library = await scope.folder({ 'a.pdf': TWO })
    await writeSettingsFile(userDataDir, { schemaVersion: 1, theme: 'sepia', libraryFolders: [library.dir] })
    await writeHighlightsFile(userDataDir, TWO, TWO_ITEMS)
    await writeHighlightsFile(userDataDir, HIGHLIGHT_TEXT, HT_ITEMS)
    await writeBookState(userDataDir, TWO, 1)
    await writeBookState(userDataDir, HIGHLIGHT_TEXT, 1)
    return userDataDir
  }

  /**
   * The Library reads the titles one book at a time, so on a busy PC the files can rest long enough to look
   * stable with a title still to come: wait until `count` books are in titles.json before a "before" snapshot.
   */
  async function waitForTitles(userDataDir: string, count: number): Promise<void> {
    const savedTitles = async (): Promise<number> => {
      const bytes = (await snapshotSaved(userDataDir))['titles/titles.json']
      if (bytes === undefined) return 0
      const file = JSON.parse(Buffer.from(bytes, 'base64').toString('utf8')) as { titles: Record<string, unknown> }
      return Object.keys(file.titles).length
    }
    await expect.poll(savedTitles, { timeout: 30_000 }).toBe(count)
  }

  /** Launches, opens both books through the test hook, and ends on the Library. */
  async function launchAndOpenBoth(userDataDir: string, options: Parameters<typeof scope.launch>[0] = {}): Promise<LaunchedApp> {
    const launched = await scope.launch({ userDataDir, ...options })
    const { window } = launched
    expect(['opened', 'unchanged']).toContain(await openPath(window, TWO))
    expect(['opened', 'unchanged']).toContain(await openPath(window, HIGHLIGHT_TEXT))
    await toLibrary(window)
    // a.pdf in the library folder and the two Recent books
    await waitForTitles(userDataDir, 3)
    return launched
  }

  async function toLibrary(window: Page): Promise<void> {
    await libraryButton(window).click()
    await expect(libraryHeading(window)).toBeVisible()
  }

  /** Settings → "Back up…" answering `target`; waits for the success line. */
  async function backUpTo(launched: LaunchedApp, target: string, books = 2, highlights = 5): Promise<void> {
    const { app, window } = launched
    await openSettingsWithButton(window)
    await setNextSavePath(app, target)
    await backUpButton(window).click()
    await expectResult(window, savedMessage(basename(target), books, highlights), 'success')
  }

  test('batch16_restoreConfirmBackdropIsTheScrimInEveryTheme', async () => {
    test.setTimeout(120_000)
    const userDataDir = await seededUserData()
    const out = await tempFolder()
    const backupPath = join(out, 'scrim.json')
    const launched = await launchAndOpenBoth(userDataDir)
    const { app, window } = launched
    await backUpTo(launched, backupPath)
    await stubOpenDialog(app, backupPath)
    await restoreButton(window).click()
    await expect(restoreConfirm(window)).toBeVisible()
    for (const theme of ['light', 'sepia', 'dark']) {
      // the theme buttons sit behind the modal: set the theme attribute the way the app does
      await window.evaluate(`document.documentElement.setAttribute('data-theme', ${JSON.stringify(theme)})`)
      const scrim = await tokenValue(window, 'backgroundColor', '--scrim')
      const backdrop = await window.evaluate(
        `getComputedStyle(document.querySelector('[data-testid="restore-confirm"]'), '::backdrop').backgroundColor`
      )
      expect(backdrop, `the restore confirm backdrop in ${theme}`).toBe(scrim)
    }
  })

  test('F031_AC1_backsUpEverything', async () => {
    test.setTimeout(90_000)
    const userDataDir = await seededUserData()
    const launched = await launchAndOpenBoth(userDataDir)
    const { app, window } = launched
    const out = await tempFolder()
    const name = todayBackupName()
    const target = join(out, name)

    // all three titles are saved (launchAndOpenBoth); then wait for the files to stop changing, so no write
    // lands after the backup
    await stableSnapshot(userDataDir)
    await backUpTo(launched, target)

    // the dialog suggested today's name
    const dialog = await lastSaveDialog(app)
    expect(dialog).not.toBeNull()
    expect(basename(dialog?.defaultPath ?? '')).toBe(name)
    // the file: only the one, written where the reader chose
    expect(await readdir(out)).toEqual([name])
    const backup = await readBackup(target)
    expect(backup.format).toBe(1)
    expect(new Date(backup.createdAt).toISOString()).toBe(backup.createdAt)
    expect(Math.abs(Date.now() - new Date(backup.createdAt).getTime())).toBeLessThan(120_000)
    expect(backup.appVersion).toMatch(/^0\.4\./)
    expect(Object.keys(backup).sort()).toEqual(['appVersion', 'createdAt', 'files', 'format'])

    // every saved file, parsed, and nothing else
    const disk = await stableSnapshot(userDataDir)
    expect(Object.keys(backup.files).sort()).toEqual(Object.keys(disk).sort())
    expect(Object.keys(disk).filter((n) => n.startsWith('books/'))).toHaveLength(2)
    expect(Object.keys(disk).filter((n) => n.startsWith('highlights/'))).toHaveLength(2)
    for (const [fileName, bytes] of Object.entries(disk)) {
      expect(backup.files[fileName], fileName).toEqual(JSON.parse(Buffer.from(bytes, 'base64').toString('utf8')))
    }
    expect(backup.files['settings.json']).toMatchObject({ theme: 'sepia' })
    await expect(dataResult(window)).toHaveAttribute('data-status', 'success')
    await expectBlocked(app, 0)
  })

  /** Back up, then change the data: a highlight deleted, theme Dark, a third book opened. */
  async function backUpThenChange(userDataDir: string, backupPath: string): Promise<LaunchedApp> {
    const launched = await launchAndOpenBoth(userDataDir)
    const { window } = launched
    await backUpTo(launched, backupPath)
    // the book is loaded in main (it was opened), so the page can remove a highlight
    expect(await openPath(window, TWO)).toMatch(/opened|unchanged/)
    const remaining = await removeViaPreload(window, keyOf(TWO), noteHighlight.id)
    expect(remaining.map((h) => h.id)).toContain(noteHighlight.id)
    await chooseSetting(window, 'Theme', 'Dark')
    expect(await openPath(window, ONE)).toMatch(/opened|unchanged/)
    await settingsClose(window).click()
    await toLibrary(window)
    // and the third book's
    await waitForTitles(userDataDir, 4)
    return launched
  }

  test('F031_AC2_restoreReplacesDataAfterRestart', async () => {
    test.setTimeout(120_000)
    const userDataDir = await seededUserData()
    const out = await tempFolder()
    const backupPath = join(out, 'before.json')
    const launched = await backUpThenChange(userDataDir, backupPath)
    const { app, window } = launched
    const backup = await readBackup(backupPath)
    expect(await htmlTheme(window)).toBe('dark')
    const before = await stableSnapshot(userDataDir)

    // pick: the confirm shows AC-2's text and the counts, Cancel has the focus
    await openSettingsWithButton(window)
    await stubOpenDialog(app, backupPath)
    await restoreButton(window).click()
    await expect(restoreConfirm(window)).toBeVisible()
    await expect(restoreConfirm(window)).toContainText(
      `Restore your data from ${dateLabel(backup.createdAt)}? Your current data is set aside first, and Book Reader restarts.`
    )
    await expect(restoreConfirm(window)).toContainText('2 books, 5 highlights')
    await expect(cancelButton(window)).toBeFocused()
    // Escape closes the confirm only
    await window.keyboard.press('Escape')
    await expect(restoreConfirm(window)).toBeHidden()
    await expect(settingsDialog(window)).toBeVisible()
    expect(await snapshotSaved(userDataDir)).toEqual(before)
    expect(await storageListing(userDataDir)).not.toContain('restore-pending.json')
    expect(await setAsideFolders(userDataDir)).toEqual([])

    // pick again and confirm: the app quits
    await restoreButton(window).click()
    await expect(restoreConfirm(window)).toBeVisible()
    await confirmButton(window).click()
    await waitQuit(app)
    await launched.close({ keepUserData: true })

    // the next start: the data is the backup's
    const second = await scope.launch({ userDataDir })
    expect(await htmlTheme(second.window)).toBe('sepia')
    await expect
      .poll(async () => (await libraryState(second.window)).recent.map((r) => r.fileName), { timeout: 15_000 })
      .toContain('two-pages.pdf')
    expect((await libraryState(second.window)).recent.map((r) => r.fileName)).not.toContain('one-page.pdf')
    const highlights = await readSaved(userDataDir, `highlights/${keyOf(TWO)}.json`)
    expect((highlights?.['highlights'] as Array<{ id: string }>).map((h) => h.id)).toContain(noteHighlight.id)
    for (const [fileName, entry] of Object.entries(backup.files)) {
      expect(await readSaved(userDataDir, fileName), fileName).toEqual(entry)
    }
    // the data from before is in one set-aside folder, same names, same bytes
    const asides = await setAsideFolders(userDataDir)
    expect(asides).toHaveLength(1)
    expect(await snapshotSetAside(userDataDir, asides[0] ?? '')).toEqual(before)
    expect(await storageListing(userDataDir)).not.toContain('restore-pending.json')
    await expectBlocked(second.app, 0)
  })

  test('F031_AC3_invalidAndNewerBackupsChangeNothing', async () => {
    test.setTimeout(90_000)
    const userDataDir = await seededUserData()
    const launched = await launchAndOpenBoth(userDataDir)
    const { app, window } = launched
    const out = await tempFolder()
    const notJson = join(out, 'notes.json')
    const newer = join(out, 'newer.json')
    await writeFile(notJson, 'not json at all', 'utf8')
    await writeBackupFile(newer, {
      format: 1,
      createdAt: '2026-11-20T10:00:00.000Z',
      appVersion: '9.0.0',
      files: { 'settings.json': { schemaVersion: 999, theme: 'dark' } }
    })
    const before = await stableSnapshot(userDataDir)

    await openSettingsWithButton(window)
    await stubOpenDialog(app, notJson)
    await restoreButton(window).click()
    await expectResult(window, `"notes.json" isn't a Book Reader backup (it isn't a JSON file). Nothing was changed.`, 'error')
    await expect(restoreConfirm(window)).toBeHidden()

    await stubOpenDialog(app, newer)
    await restoreButton(window).click()
    await expectResult(window, `"newer.json" was made by a newer version of Book Reader. Nothing was changed.`, 'error')
    await expect(restoreConfirm(window)).toBeHidden()

    expect(await stableSnapshot(userDataDir)).toEqual(before)
    expect(await storageListing(userDataDir)).not.toContain('restore-pending.json')
    expect(await setAsideFolders(userDataDir)).toEqual([])
    // the app keeps running
    await expect(settingsDialog(window)).toBeVisible()
    expect(await window.evaluate('1 + 1')).toBe(2)
    await expectBlocked(app, 0)
  })

  test('F031_AC4_failedRestoreKeepsData', async () => {
    test.setTimeout(120_000)
    const userDataDir = await seededUserData()
    const out = await tempFolder()
    const backupPath = join(out, 'e4 backup.json')
    const launched = await backUpThenChange(userDataDir, backupPath)
    const { app, window } = launched
    const before = await stableSnapshot(userDataDir)
    expect(Object.keys(before).length).toBeGreaterThanOrEqual(4)

    await openSettingsWithButton(window)
    await stubOpenDialog(app, backupPath)
    await restoreButton(window).click()
    await expect(restoreConfirm(window)).toBeVisible()
    await confirmButton(window).click()
    await waitQuit(app)
    await launched.close({ keepUserData: true })

    // the third write of the restore fails: everything goes back
    const second = await scope.launch({ userDataDir, env: { BOOK_READER_E2E_RESTORE_FAIL: '3' }, reload: false })
    await expectToast(
      second.window,
      `Couldn't restore from "e4 backup.json": a file couldn't be written. Your data is as it was before.`
    )
    expect(await snapshotSaved(userDataDir)).toEqual(before)
    expect(await setAsideFolders(userDataDir)).toEqual([])
    expect(await storageListing(userDataDir)).not.toContain('restore-pending.json')
    await expect
      .poll(async () => (await logLines(second, '[data] restore: rolled-back')).length, { timeout: 10_000 })
      .toBeGreaterThan(0)
    for (const line of await logLines(second, '[data] restore:')) {
      expect(line).not.toContain(':\\')
      expect(line).not.toContain('e4 backup')
    }
    await expectBlocked(second.app, 0)
  })

  test('F031_AC5_cancelUnwritableDamagedNewer', async () => {
    test.setTimeout(120_000)
    const userDataDir = await seededUserData()
    await writeSavedRaw(userDataDir, `books/${HEX_DAMAGED}.json`, 'not json')
    await writeSavedRaw(userDataDir, `highlights/${HEX_NEWER}.json`, JSON.stringify({ schemaVersion: 999, highlights: [{ id: 'x' }] }))
    const damagedBytes = (await snapshotSaved(userDataDir))[`books/${HEX_DAMAGED}.json`]
    const newerBytes = (await snapshotSaved(userDataDir))[`highlights/${HEX_NEWER}.json`]
    expect(damagedBytes).toBeDefined()
    expect(newerBytes).toBeDefined()
    const launched = await launchAndOpenBoth(userDataDir)
    const { app, window } = launched
    const out = await tempFolder()

    // the dialog is canceled: nothing is written and no message appears
    await openSettingsWithButton(window)
    await setNextSavePath(app, null)
    await backUpButton(window).click()
    await expect.poll(() => lastSaveDialog(app)).not.toBeNull()
    await expect(backUpButton(window)).toBeEnabled()
    await expect(dataResult(window)).toHaveCount(0)
    expect(await readdir(out)).toEqual([])

    // the folder doesn't exist: the failure names the file and the reason, and nothing is left behind
    const missing = join(out, 'no-such-folder', 'broken.json')
    await setNextSavePath(app, missing)
    await backUpButton(window).click()
    await expectResult(window, `Couldn't save the backup to "broken.json": the folder can't be written to.`, 'error')
    expect(await readdir(out)).toEqual([])

    // a damaged file and a file from a newer version are left out and stay where they are
    const target = join(out, 'with-two-left-out.json')
    await setNextSavePath(app, target)
    await backUpButton(window).click()
    await expectResult(
      window,
      `${savedMessage('with-two-left-out.json', 2, 5)} 1 damaged file was left out. 1 file from a newer version was left out.`,
      'success'
    )
    const backup = await readBackup(target)
    expect(Object.keys(backup.files)).not.toContain(`books/${HEX_DAMAGED}.json`)
    expect(Object.keys(backup.files)).not.toContain(`highlights/${HEX_NEWER}.json`)
    expect(Object.keys(backup.files).filter((n) => n.startsWith('books/'))).toHaveLength(2)
    expect(await readdir(out)).toEqual(['with-two-left-out.json'])
    const after = await stableSnapshot(userDataDir)
    expect(after[`books/${HEX_DAMAGED}.json`]).toBe(damagedBytes)
    expect(after[`highlights/${HEX_NEWER}.json`]).toBe(newerBytes)
    await expectBlocked(app, 0)
  })

  test('F031_cancelAndEscapeForgetTheCheckedBackup', async () => {
    test.setTimeout(90_000)
    const userDataDir = await seededUserData()
    const out = await tempFolder()
    const backupPath = join(out, 'kept.json')
    const launched = await backUpThenChange(userDataDir, backupPath)
    const { app, window } = launched
    const before = await stableSnapshot(userDataDir)
    await openSettingsWithButton(window)

    for (const dismissWith of ['cancel', 'escape'] as const) {
      await stubOpenDialog(app, backupPath)
      await restoreButton(window).click()
      await expect(restoreConfirm(window)).toBeVisible()
      if (dismissWith === 'cancel') await cancelButton(window).click()
      else await window.keyboard.press('Escape')
      await expect(restoreConfirm(window)).toBeHidden()
      // dismiss clears the page's copy and sends the cancel in the same step: wait for the clear
      await expect(restoreConfirm(window)).not.toContainText('highlights')
      const refusals = (await logLines(launched, '[data] refused: data:restore-confirm')).length
      // main forgot the backup: a confirm sent now is refused, nothing is restored
      expect(await callBridge(window, 'dataRestoreConfirm', []), dismissWith).toBe('rejected')
      await expect
        .poll(async () => (await logLines(launched, '[data] refused: data:restore-confirm')).length, { timeout: 10_000 })
        .toBe(refusals + 1)
    }

    expect(await stableSnapshot(userDataDir)).toEqual(before)
    expect(await storageListing(userDataDir)).not.toContain('restore-pending.json')
    expect(await setAsideFolders(userDataDir)).toEqual([])
    await expectBlocked(app, 0)
  })

  test('F031_AC6_refusedConfirmLogsNoPath', async () => {
    const userDataDir = await seededUserData()
    const launched = await scope.launch({ userDataDir })
    const { app, window } = launched
    await waitForTitles(userDataDir, 1)
    const before = await stableSnapshot(userDataDir)

    expect(await callBridge(window, 'dataRestoreConfirm', [])).toBe('rejected')

    await expect
      .poll(async () => (await logLines(launched, '[data] refused: data:restore-confirm')).length, { timeout: 10_000 })
      .toBe(1)
    const [line] = await logLines(launched, '[data] refused: data:restore-confirm')
    expect(line).not.toContain(':\\')
    expect(line).not.toContain('.json')
    expect(await stableSnapshot(userDataDir)).toEqual(before)
    expect(await storageListing(userDataDir)).not.toContain('restore-pending.json')
    expect(await setAsideFolders(userDataDir)).toEqual([])
    await expectBlocked(app, 0)
  })
})
