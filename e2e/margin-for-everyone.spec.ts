// F-067: Margin for everyone. The only spec that writes or asks for `classic` and `japanese` as a
// look: the reader's saved settings and backups must open as Margin with nothing else changed.
// Fixtures: outline.pdf, two-pages.pdf (generated). e2e code has no DOM types: page-side code is a string.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import {
  confirmButton,
  dateLabel,
  expectResult,
  readBackup,
  readSaved,
  restoreConfirm,
  savedMessage,
  stableSnapshot,
  storageListing,
  waitQuit,
  writeBackupFile
} from './helpers/backup'
import { openContents, outlinePdf, rowButton } from './helpers/contents-panel'
import { stubOpenDialog } from './helpers/dialog'
import { expectToast, setNextSavePath, toasts } from './helpers/export'
import { generated } from './helpers/fixtures'
import { drawnHighlights } from './helpers/highlight-notes'
import { bookIdentity, keyOf, sampleHighlight } from './helpers/highlights-file'
import { logLines, makeUserDataDir, storageFolder, type LaunchedApp } from './helpers/launch'
import { callBridge, libraryScope } from './helpers/library'
import { expectDialogDrawn, expectDialogOpen, linkDialogRun, stubOpenExternal } from './helpers/links'
import { htmlLook, tokensExpression } from './helpers/look'
import { openPath, setCurrentPage } from './helpers/open-book'
import { folderShelves } from './helpers/piles'
import { expectBlocked, getSaved, writeStorageFile } from './helpers/saved'
import { readSettingsBytes, readSettingsFile, writeSettingsFile } from './helpers/settings'
import { chooseOnSurface, closeSurface, openSurfaceWithKey, settingsScreen, surfaceGroup, surfaceRadio } from './helpers/settings-screen'
import { ownNames } from './helpers/shelves'
import { htmlTheme } from './helpers/themes'

const TWO = generated('two-pages.pdf')
const OLD_LOOKS = ['japanese', 'classic'] as const
const SHELF = { id: '33333333-3333-4333-8333-333333333333', name: 'Evening reading' }
const NEWER_NOTE =
  "settings.json was made by a newer version of Book Reader. Changes here apply until you close the app and won't be saved."

/** A time of day `hours` from now, "HH:MM": an evening from +3 h to +5 h is never in force while a test runs. */
function hoursFromNow(hours: number): string {
  const time = new Date(Date.now() + hours * 3_600_000)
  return `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`
}

/** AC-2's settings without the look: none is the default, and `zz` is a field this version doesn't know. */
const readerSettings = (libraryFolder: string): Record<string, unknown> => ({
  schemaVersion: 1,
  theme: 'sepia',
  defaultZoom: 'fit-width',
  defaultDirection: 'rtl',
  highlightColor: 'mint',
  ocr: 'off',
  searchSite: 'duckduckgo',
  eveningTheme: 'dark',
  eveningFrom: hoursFromNow(3),
  eveningTo: hoursFromNow(5),
  marginNotes: true,
  libraryFolders: [libraryFolder],
  shelves: [SHELF],
  zz: 7
})

/** The colour main gave the window: what shows before the first paint. */
async function windowColour({ app }: LaunchedApp): Promise<string | undefined> {
  const colour = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.getBackgroundColor())
  return colour?.toLowerCase()
}

/**
 * Reloads with a recorder that runs before the page's own code: every value `data-look` ever had, and
 * the look of every frame that had something drawn.
 */
async function reloadAndRecordLook(window: Page): Promise<{ values: (string | null)[]; frames: (string | null)[] }> {
  await window.addInitScript(`(() => {
    const log = (window.__lookLog = { values: [], frames: [] })
    const look = () => document.documentElement ? document.documentElement.getAttribute('data-look') : null
    new MutationObserver(() => {
      const value = look()
      if (value !== null && log.values[log.values.length - 1] !== value) log.values.push(value)
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-look'] })
    const frame = () => {
      const root = document.getElementById('root')
      if (root && root.childElementCount > 0) log.frames.push(look())
      if (log.frames.length < 20) requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })()`)
  await window.reload()
  await expect.poll(() => window.evaluate(`window.__lookLog.frames.length`), { timeout: 15_000 }).toBeGreaterThan(5)
  return window.evaluate(`window.__lookLog`) as Promise<{ values: (string | null)[]; frames: (string | null)[] }>
}

/** Margin from the first painted frame, its rail and no toolbar. */
async function expectMargin(launched: LaunchedApp, label: string): Promise<void> {
  const { window } = launched
  await expect.poll(() => htmlLook(window), { message: `${label}: data-look` }).toBe('margin')
  await expect(window.locator('nav[aria-label="Tools"]'), `${label}: the rail`).toBeVisible()
  await expect(window.locator('header'), `${label}: no toolbar`).toHaveCount(0)
}

/** The Settings screen shows AC-2's values. */
async function expectReaderSettings(window: Page, settings: Record<string, unknown>): Promise<void> {
  await openSurfaceWithKey(window)
  await expect(settingsScreen(window)).toBeVisible()
  await expect(surfaceRadio(window, 'Theme', 'Sepia')).toBeChecked()
  await expect(surfaceRadio(window, 'Evening theme', 'Dark')).toBeChecked()
  await expect(settingsScreen(window).getByLabel('From', { exact: true })).toHaveValue(String(settings['eveningFrom']))
  await expect(settingsScreen(window).getByLabel('To', { exact: true })).toHaveValue(String(settings['eveningTo']))
  await expect(surfaceRadio(window, 'Default zoom', 'Fit width')).toBeChecked()
  await expect(surfaceRadio(window, 'Default reading direction', 'Right to left')).toBeChecked()
  await expect(surfaceRadio(window, 'Read text on scanned pages', 'Off')).toBeChecked()
  await expect(settingsScreen(window).getByLabel('Search site', { exact: true })).toHaveValue(String(settings['searchSite']))
  const { data } = await getSaved(window, 'settings')
  expect(data).toMatchObject({ look: 'margin', highlightColor: 'mint', marginNotes: true })
}

/** settings.json as an object, without the two fields only the test mode's schema adds on a save. */
async function savedSettings(userDataDir: string): Promise<Record<string, unknown>> {
  const { testA, testB, ...rest } = (await readSettingsFile(userDataDir)) ?? {}
  expect([testA ?? '', testB ?? '']).toEqual(['', ''])
  return rest
}

/** No settings*.bak* and no kept-aside copy of settings.json. */
const settingsCopies = async (userDataDir: string): Promise<string[]> =>
  (await storageListing(userDataDir)).filter((name) => name.startsWith('settings') && name !== 'settings.json')

const dataButton = (window: Page, name: 'Back up…' | 'Restore…'): Locator =>
  settingsScreen(window).getByRole('group', { name: 'Your data', exact: true }).getByRole('button', { name, exact: true })

test.describe('Margin for everyone', () => {
  const scope = libraryScope()
  const extra: string[] = []
  test.afterEach(async () => {
    await scope.cleanup()
    for (const folder of extra.splice(0)) await rm(folder, { recursive: true, force: true })
  })
  async function newUserData(): Promise<string> {
    const dir = await makeUserDataDir()
    extra.push(dir)
    return dir
  }

  // Catches: a default left at an old look, a first frame without data-look (or in an old one), a
  // window in Classic's colour before the page paints, a damaged file that is lost or not told, a
  // start that writes a look nobody chose, and a link question that stays without Margin.
  test('F067_AC1_marginWithoutChoosing', async () => {
    test.setTimeout(120_000)
    const fresh = await newUserData()
    const first = await scope.launch({ userDataDir: fresh })
    await expectMargin(first, 'no settings.json')
    expect(await windowColour(first)).toBe('#d5d7d3')
    const seen = await reloadAndRecordLook(first.window)
    expect(seen.values).toEqual(['margin'])
    expect(new Set(seen.frames)).toEqual(new Set(['margin']))

    await stubOpenExternal(first.app)
    expect(await openPath(first.window, outlinePdf())).toBe('opened')
    await openContents(first.window)
    await rowButton(first.window, 'Website').click()
    await expectDialogOpen(first.app, 'https://example.com/')
    await expectDialogDrawn(first.app)
    const question = await linkDialogRun<Record<string, string | null>>(first.app, tokensExpression([]))
    expect(question).toMatchObject({ look: 'margin', theme: 'light' })
    // Nobody chose anything: a file that exists by now holds no look the start made up.
    expect((await readSettingsFile(fresh))?.['look']).toBeUndefined()
    await expectBlocked(first.app)
    await first.close({ keepUserData: true })

    const damaged = await newUserData()
    await writeStorageFile(damaged, 'settings.json', '{broken')
    // No reload: the toast was queued for the first page load.
    const second = await scope.launch({ userDataDir: damaged, reload: false })
    await expectMargin(second, 'a damaged settings.json')
    expect(await windowColour(second)).toBe('#d5d7d3')
    const kept = await settingsCopies(damaged)
    expect(kept).toHaveLength(1)
    expect(kept[0]).toMatch(/^settings\.corrupt-\d{8}-\d{6}\.json$/)
    expect(await readFile(join(storageFolder(damaged), kept[0]!), 'utf8')).toBe('{broken')
    await expectToast(second.window, `Couldn't read settings.json. It was kept as ${kept[0]} and defaults are used.`)
    const again = await reloadAndRecordLook(second.window)
    expect(again.values).toEqual(['margin'])
    expect(new Set(again.frames)).toEqual(new Set(['margin']))
    await expectBlocked(second.app)
  })

  // The reader's saved data. Catches: an old look that resets another setting, one that makes the file
  // look damaged (a toast, a copy), a start that rewrites the file, a window in the old look's colour,
  // and a later save that keeps the old look or drops a field (the unknown one too).
  test('F067_AC2_savedClassicOrJapaneseLosesNothing', async () => {
    test.setTimeout(120_000)
    for (const look of OLD_LOOKS) {
      const library = await scope.folder({ 'two.pdf': TWO })
      const settings = { ...readerSettings(library.dir), look }
      const userDataDir = await newUserData()
      await writeSettingsFile(userDataDir, settings)
      const before = await readSettingsBytes(userDataDir)

      const launched = await scope.launch({ userDataDir, reload: false })
      const { app, window } = launched
      await expectMargin(launched, look)
      expect(await windowColour(launched), look).toBe('#d8cdb4')
      expect(await htmlTheme(window), look).toBe('sepia')
      await expect(folderShelves(window), `${look}: the library folder`).toHaveCount(1)
      await expect(folderShelves(window).locator('[data-spine][data-file-stem="two"]')).toHaveCount(1)
      await expect(ownNames(window), `${look}: the shelf`).toHaveText([SHELF.name])
      await expectReaderSettings(window, settings)
      expect(await toasts(window), look).toEqual([])
      await expect(window.getByRole('dialog'), look).toHaveCount(0)
      expect(launched.dialogs, look).toEqual([])
      expect(await logLines(launched, '[error]'), look).toEqual([])
      // F-023's one line for the field; it names no value.
      const warned = await logLines(launched, `"look" isn't valid`)
      expect(warned, look).toHaveLength(1)
      expect(warned[0]).not.toContain(look)
      await stableSnapshot(userDataDir)
      expect((await readSettingsBytes(userDataDir))?.equals(before!), `${look}: the file is byte for byte the same`).toBe(true)
      expect(await settingsCopies(userDataDir), look).toEqual([])

      await chooseOnSurface(window, 'Theme', 'Dark')
      await expect.poll(async () => (await readSettingsFile(userDataDir))?.['theme'], { timeout: 10_000 }).toBe('dark')
      expect(await savedSettings(userDataDir), look).toEqual({ ...settings, look: 'margin', theme: 'dark' })
      await expectBlocked(app)
      await launched.close({ keepUserData: true })
      expect(await savedSettings(userDataDir), `${look}: after the app closed`).toEqual({
        ...settings,
        look: 'margin',
        theme: 'dark'
      })
    }
  })

  /** Picks `file` for Restore…, confirms, waits until the app quits, and starts it again. */
  async function restoreAndRestart(launched: LaunchedApp, file: string, counts: string): Promise<LaunchedApp> {
    const { app, window } = launched
    const { createdAt } = await readBackup(file)
    if (!(await settingsScreen(window).isVisible())) await openSurfaceWithKey(window)
    await stubOpenDialog(app, file)
    await dataButton(window, 'Restore…').click()
    await expect(restoreConfirm(window)).toContainText(
      `Restore your data from ${dateLabel(createdAt)}? Your current data is set aside first, and Book Reader restarts.`
    )
    await expect(restoreConfirm(window)).toContainText(counts)
    await confirmButton(window).click()
    await waitQuit(app)
    await launched.close({ keepUserData: true })
    return scope.launch({ userDataDir: launched.userDataDir })
  }

  // The reader's backups. Catches: an old backup refused or half restored because of its look, a restore
  // that rewrites the look (the file must be the backup's), lost highlights, and a new backup that
  // can't go back in.
  test('F067_AC3_backupsOldAndNew', async () => {
    test.setTimeout(180_000)
    const library = await scope.folder({ 'two.pdf': TWO })
    const out = await mkdtemp(join(tmpdir(), 'book-reader-f067-'))
    extra.push(out)
    const settings = { ...readerSettings(library.dir), look: 'classic' }
    const highlights = [{ ...sampleHighlight(1, 1), note: 'A note' }, sampleHighlight(2, 1), sampleHighlight(3, 2)]
    const highlightsName = `highlights/${keyOf(TWO)}.json`
    const oldBackup = join(out, 'old classic.json')
    await writeBackupFile(oldBackup, {
      format: 1,
      createdAt: '2026-11-20T10:00:00.000Z',
      appVersion: '0.11.0',
      files: {
        'settings.json': settings,
        [highlightsName]: { schemaVersion: 1, book: await bookIdentity(TWO), highlights }
      }
    })

    const checkRestored = async (launched: LaunchedApp, expected: Record<string, unknown>, label: string): Promise<void> => {
      const { window } = launched
      await expectMargin(launched, label)
      expect(await windowColour(launched), label).toBe('#d8cdb4')
      expect(await htmlTheme(window), label).toBe('sepia')
      await expect(folderShelves(window), label).toHaveCount(1)
      await expect(ownNames(window), label).toHaveText([SHELF.name])
      await expectReaderSettings(window, expected)
      await closeSurface(window)
      // The files are the backup's, field for field.
      expect(await readSaved(launched.userDataDir, 'settings.json'), label).toEqual(expected)
      expect((await readSaved(launched.userDataDir, highlightsName))?.['highlights'], label).toEqual(highlights)
      expect(['opened', 'unchanged']).toContain(await openPath(window, TWO))
      for (const [page, count] of [[1, 2], [2, 1]] as const) {
        await setCurrentPage(window, page)
        await expect
          .poll(async () => new Set((await drawnHighlights(window, page)).map((h) => h.id)).size, {
            message: `${label}: highlights of page ${page}`,
            timeout: 15_000
          })
          .toBe(count)
      }
      await expectBlocked(launched.app)
    }

    // An old backup into an app with other settings and no highlights.
    const userDataDir = await newUserData()
    await writeSettingsFile(userDataDir, { schemaVersion: 1, theme: 'dark', look: 'margin' })
    const restored = await restoreAndRestart(await scope.launch({ userDataDir }), oldBackup, '0 books, 3 highlights')
    await checkRestored(restored, settings, 'the old backup')

    // A backup this app makes, after a save made the look Margin, into an empty app.
    const newBackup = join(out, 'new margin.json')
    await openSurfaceWithKey(restored.window)
    await chooseOnSurface(restored.window, 'Theme', 'Dark')
    await chooseOnSurface(restored.window, 'Theme', 'Sepia')
    const saved = { ...settings, look: 'margin' }
    await expect.poll(() => savedSettings(userDataDir), { timeout: 10_000 }).toEqual(saved)
    await stableSnapshot(userDataDir)
    await setNextSavePath(restored.app, newBackup)
    await dataButton(restored.window, 'Back up…').click()
    await expectResult(restored.window, savedMessage(basename(newBackup), 1, 3), 'success')
    const inBackup = (await readBackup(newBackup)).files['settings.json']!
    expect(inBackup).toEqual(await readSettingsFile(userDataDir))
    await restored.close({ keepUserData: true })

    const empty = await scope.launch({ userDataDir: await newUserData() })
    await checkRestored(await restoreAndRestart(empty, newBackup, '1 book, 3 highlights'), inBackup, 'the new backup')
  })

  // Catches: a newer file that is written (at the start, on a change, at the close) because its look isn't
  // valid here, and a read-only message that no longer shows.
  test('F067_AC3_newerSettingsFile', async () => {
    const userDataDir = await newUserData()
    await writeSettingsFile(userDataDir, { schemaVersion: 999, look: 'classic', theme: 'sepia', zz: 7 })
    const before = await readSettingsBytes(userDataDir)
    const unchanged = async (when: string): Promise<void> => {
      expect((await readSettingsBytes(userDataDir))?.equals(before!), when).toBe(true)
      expect(await settingsCopies(userDataDir), when).toEqual([])
    }
    const launched = await scope.launch({ userDataDir })
    const { app, window } = launched
    await expectMargin(launched, 'schemaVersion 999')
    expect(await htmlTheme(window)).toBe('sepia')
    expect((await getSaved(window, 'settings')).readOnly).toBe(true)
    await openSurfaceWithKey(window)
    await expect(settingsScreen(window)).toContainText(NEWER_NOTE)
    await unchanged('after the start')
    await chooseOnSurface(window, 'Theme', 'Dark')
    await expect.poll(() => htmlTheme(window)).toBe('dark')
    await stableSnapshot(userDataDir)
    await unchanged('after a change')
    await expectBlocked(app)
    await launched.close({ keepUserData: true })
    await unchanged('after the app closed')
  })

  // Catches: a Look row still there (or its words), a Tab stop left behind, a changed order, and a
  // page that can still save an old look.
  test('F067_AC4_noLookInSettings', async () => {
    const userDataDir = await newUserData()
    await writeSettingsFile(userDataDir, { schemaVersion: 1, theme: 'light', eveningTheme: 'dark', eveningFrom: hoursFromNow(3), eveningTo: hoursFromNow(5) })
    const { app, window } = await scope.launch({ userDataDir })
    await openSurfaceWithKey(window)
    const screen = settingsScreen(window)
    await expect(screen).toBeVisible()
    await expect(window.getByRole('group', { name: 'Look', exact: true })).toHaveCount(0)
    const text = await window.evaluate(`document.body.innerText`)
    for (const gone of ['Classic', 'Japanese', 'Margin (preview)', 'Japanese changes the colours']) {
      expect(text, `the text "${gone}"`).not.toContain(gone)
    }

    // The Reading block's rows, top to bottom.
    const reading = screen.locator('[data-settings-block]').filter({ has: window.getByRole('heading', { name: 'Reading', exact: true }) })
    await expect(reading.getByRole('group')).toHaveCount(4)
    const tops: number[] = []
    for (const name of ['Theme', 'Evening theme', 'Default zoom', 'Default reading direction'] as const) {
      const box = await surfaceGroup(window, name).boundingBox()
      tops.push(box!.y)
      await expect(reading.getByRole('group', { name, exact: true })).toHaveCount(1)
    }
    expect(tops).toEqual([...tops].sort((a, b) => a - b))

    // And with Tab: the first radio has the focus when the screen opens.
    const focused = (): Promise<string> =>
      window.evaluate(`(() => {
        const el = document.activeElement
        const row = el && el.closest('fieldset')
        return el && el.type === 'time' ? el.id : row ? row.querySelector('legend').textContent : (el && el.id) || ''
      })()`) as Promise<string>
    const order = [await focused()]
    for (let i = 0; i < 40 && order.at(-1) !== 'Read text on scanned pages'; i++) {
      await window.keyboard.press('Tab')
      const next = await focused()
      if (next !== order.at(-1)) order.push(next)
    }
    expect(order).toEqual([
      'Theme',
      'Evening theme',
      'settings-evening-from',
      'settings-evening-to',
      'Default zoom',
      'Default reading direction',
      'Read text on scanned pages'
    ])

    // The page can't save an old look.
    const before = await readSettingsBytes(userDataDir)
    const inMemory = await getSaved(window, 'settings')
    for (const look of OLD_LOOKS) {
      expect(await callBridge(window, 'patchSaved', ['settings', { look }]), look).toBe('rejected')
      expect(await callBridge(window, 'patchSaved', ['settings', { look, theme: 'dark' }]), `${look} with a theme`).toBe('rejected')
    }
    expect(await getSaved(window, 'settings')).toEqual(inMemory)
    await stableSnapshot(userDataDir)
    expect((await readSettingsBytes(userDataDir))?.equals(before!)).toBe(true)
    expect(await htmlLook(window)).toBe('margin')
    await expectBlocked(app)
  })
})
