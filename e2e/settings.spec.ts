// F-022: the Settings screen. Fixtures: Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf (65 pages),
// DeepWork.pdf, java precisely.pdf, and the generated rtl.pdf (hint /R2L) and two-pages.pdf.
import { expect, test } from '@playwright/test'
import { rm } from 'node:fs/promises'
import { expectShown, shownPages, waitRendered, directionButton } from './helpers/book-spread'
import { book, generated } from './helpers/fixtures'
import { dialogCalls, stubOpenDialog } from './helpers/dialog'
import { launchApp, makeUserDataDir, type LaunchedApp } from './helpers/launch'
import { libraryHeading, recentCards } from './helpers/library'
import { blur, dispatchKeys, dispatchWheel, goToInput } from './helpers/navigation'
import { getOpenBook, openPath } from './helpers/open-book'
import { readLastBook } from './helpers/reopen'
import { expectBlocked, getSaved } from './helpers/saved'
import {
  chooseSetting,
  expectChecked,
  isFocused,
  openSettingsWithButton,
  openSettingsWithKey,
  readSettingsBytes,
  readSettingsFile,
  settingsClose,
  settingsDialog,
  settingsRadio,
  toolbarDirectionPressed,
  toolbarThemePressed,
  writeSettingsFile
} from './helpers/settings'
import { chooseTheme, htmlTheme, themeButton, tokenValue } from './helpers/themes'
import { getZoom } from './helpers/zoom'

const WALPOLA = 'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf'
const DEEPWORK = 'DeepWork.pdf'
const JAVA_PRECISELY = 'java precisely.pdf'
const SETTINGS_BUTTON = 'button[aria-label="Settings (Ctrl+,)"]'
/** F-026's saver waits 300 ms after a change; the reopen spec uses 1 s. */
const SAVED_FOR_SURE_MS = 1000
const NEWER_NOTE =
  "settings.json was made by a newer version of Book Reader. Changes here apply until you close the app and won't be saved."

test.describe('settings screen', () => {
  const launches: LaunchedApp[] = []
  const folders: string[] = []
  const launch = async (options?: Parameters<typeof launchApp>[0]): Promise<LaunchedApp> => {
    const launched = await launchApp(options)
    launches.push(launched)
    folders.push(launched.userDataDir)
    return launched
  }
  test.afterEach(async () => {
    for (const launched of launches.reverse()) await launched.close({ keepUserData: true })
    launches.length = 0
    for (const folder of folders) await rm(folder, { recursive: true, force: true })
    folders.length = 0
  })

  /** Waits until settings.json on disk has `field` equal to `value`. */
  async function expectSaved(userDataDir: string, field: string, value: unknown) {
    await expect
      .poll(async () => (await readSettingsFile(userDataDir))?.[field], { timeout: 10_000 })
      .toBe(value)
  }

  test('batch16_settingsBackdropIsTheScrimInEveryTheme', async () => {
    test.setTimeout(120_000)
    const { app, window } = await launch()
    await stubOpenDialog(app, null)
    await openSettingsWithButton(window)
    for (const theme of ['Light', 'Sepia', 'Dark'] as const) {
      await chooseSetting(window, 'Theme', theme)
      const scrim = await tokenValue(window, 'backgroundColor', '--scrim')
      const backdrop = await window.evaluate(
        `getComputedStyle(document.querySelector('dialog[aria-labelledby="settings-title"]'), '::backdrop').backgroundColor`
      )
      expect(backdrop, `the Settings backdrop in ${theme}`).toBe(scrim)
    }
  })

  test('F022_AC1_panelOpensClosesAndBlocksKeys', async () => {
    test.setTimeout(120_000)
    const { app, window } = await launch()
    await stubOpenDialog(app, null)

    // No book: the toolbar button opens the dialog with the current values and focus on the first radio.
    await openSettingsWithButton(window)
    await expect(settingsDialog(window)).toBeVisible()
    await expectChecked(window, 'Theme', 'Light')
    await expectChecked(window, 'Default zoom', 'Fit spread')
    await expectChecked(window, 'Default reading direction', 'Left to right')
    await expect(settingsDialog(window).getByRole('radio').first()).toBeFocused()
    await window.keyboard.press('Escape')
    await expect(settingsDialog(window)).toBeHidden()
    await expect.poll(() => isFocused(window, SETTINGS_BUTTON)).toBe(true)

    // A book is open: Ctrl+, opens it, also while the go-to box has focus.
    expect(await openPath(window, book(WALPOLA))).toBe('opened')
    await expectShown(window, [1])
    await waitRendered(window, 1)
    await blur(window)
    await window.keyboard.press('Control+g')
    await expect(goToInput(window)).toBeFocused()
    await openSettingsWithKey(window)
    await expectChecked(window, 'Theme', 'Light')
    await expect(settingsDialog(window).getByRole('radio').first()).toBeFocused()
    await settingsClose(window).click()
    await expect(settingsDialog(window)).toBeHidden()
    await expect.poll(() => isFocused(window, SETTINGS_BUTTON)).toBe(true)

    // Control: with the panel closed, Ctrl+O does ask for a file (the stub records it).
    await blur(window)
    await window.keyboard.press('Control+o')
    await expect.poll(async () => (await dialogCalls(app)).length).toBe(1)
    await stubOpenDialog(app, null) // clears the record

    // While the panel is open: keys and wheel do nothing to the page or the zoom; Ctrl+O shows no dialog.
    await openSettingsWithKey(window)
    await settingsClose(window).focus() // a button keeps ArrowRight from changing a radio
    const zoomBefore = await getZoom(window)
    await dispatchKeys(window, [
      { key: 'ArrowRight', repeat: false, atMs: 0 },
      { key: 'PageDown', repeat: false, atMs: 50 },
      { key: '=', ctrlKey: true, repeat: false, atMs: 100 }
    ])
    await dispatchWheel(window, [{ deltaY: 100, atMs: 0 }])
    await window.keyboard.press('ArrowRight')
    await window.keyboard.press('PageDown')
    await window.keyboard.press('Control+=')
    await window.keyboard.press('Control+o')
    await window.waitForTimeout(500)
    expect((await getOpenBook(window))?.currentPage).toBe(1)
    expect(await getZoom(window)).toEqual(zoomBefore)
    expect(await dialogCalls(app)).toHaveLength(0)
    await expect(settingsDialog(window)).toBeVisible()

    // After closing, the keys work again.
    await window.keyboard.press('Escape')
    await expect(settingsDialog(window)).toBeHidden()
    await expect.poll(() => isFocused(window, SETTINGS_BUTTON)).toBe(true)
    await window.keyboard.press('ArrowRight')
    await expectShown(window, [2, 3])
    expect((await getOpenBook(window))?.currentPage).toBe(2)
    await expectBlocked(app)
  })

  test('F022_AC2_themeFromPanelAndToolbar', async () => {
    test.setTimeout(120_000)
    const first = await launch()
    await openSettingsWithButton(first.window)
    await chooseSetting(first.window, 'Theme', 'Dark')
    // At once: the page and the toolbar's own control follow.
    await expect.poll(() => htmlTheme(first.window), { timeout: 2000 }).toBe('dark')
    await expect.poll(() => toolbarThemePressed(first.window, 'Dark'), { timeout: 2000 }).toBe('true')
    await expect.poll(() => toolbarThemePressed(first.window, 'Light')).toBe('false')
    await expectSaved(first.userDataDir, 'theme', 'dark')
    await first.close({ keepUserData: true })

    // After a restart Dark is still used.
    const second = await launch({ userDataDir: first.userDataDir })
    expect(await htmlTheme(second.window)).toBe('dark')
    await expect(themeButton(second.window, 'Dark')).toHaveAttribute('aria-pressed', 'true')
    await openSettingsWithKey(second.window)
    await expectChecked(second.window, 'Theme', 'Dark')
    await settingsClose(second.window).click()
    await expect(settingsDialog(second.window)).toBeHidden()

    // Panel closed: the toolbar changes the theme; reopening shows the new one.
    await chooseTheme(second.window, 'Sepia')
    await expect.poll(() => htmlTheme(second.window)).toBe('sepia')
    await openSettingsWithButton(second.window)
    await expectChecked(second.window, 'Theme', 'Sepia')
    await expect(settingsRadio(second.window, 'Theme', 'Dark')).not.toBeChecked()
    await expectSaved(second.userDataDir, 'theme', 'sepia')
    await expectBlocked(second.app)
    await second.close({ keepUserData: true })

    const third = await launch({ userDataDir: first.userDataDir })
    expect(await htmlTheme(third.window)).toBe('sepia')
    await expectBlocked(third.app)
  })

  test('F022_AC3_defaultDirectionNextBookAndRestart', async () => {
    test.setTimeout(180_000)
    const first = await launch()
    const { window } = first
    expect(await openPath(window, book(DEEPWORK))).toBe('opened')
    await expectShown(window, [1])
    await waitRendered(window, 1)
    expect(await toolbarDirectionPressed(window, 'Left to right')).toBe('true')
    const pagesBefore = await shownPages(window)

    await openSettingsWithButton(window)
    await chooseSetting(window, 'Default reading direction', 'Right to left')
    // The open book keeps its direction: the toggle and the layout are unchanged.
    await expect(settingsRadio(window, 'Default reading direction', 'Right to left')).toBeChecked()
    expect(await toolbarDirectionPressed(window, 'Left to right')).toBe('true')
    expect(await toolbarDirectionPressed(window, 'Right to left')).toBe('false')
    const pagesAfter = await shownPages(window)
    expect(pagesAfter.map((p) => ({ page: p.page, side: p.side, box: p.box }))).toEqual(
      pagesBefore.map((p) => ({ page: p.page, side: p.side, box: p.box }))
    )
    await expectSaved(first.userDataDir, 'defaultDirection', 'rtl')
    await window.keyboard.press('Escape')
    await expect(settingsDialog(window)).toBeHidden()

    // The next book (no hint) opens right to left: the toggle says so and ← moves forward.
    expect(await openPath(window, book(JAVA_PRECISELY))).toBe('opened')
    await expect.poll(() => toolbarDirectionPressed(window, 'Right to left')).toBe('true')
    expect(await toolbarDirectionPressed(window, 'Left to right')).toBe('false')
    await expectShown(window, [1])
    await blur(window)
    await window.keyboard.press('ArrowLeft')
    await expectShown(window, [2, 3])
    await expectBlocked(first.app)
    await first.close({ keepUserData: true })

    // After a restart the default is still Right to left.
    const second = await launch({ userDataDir: first.userDataDir })
    await openSettingsWithButton(second.window)
    await expectChecked(second.window, 'Default reading direction', 'Right to left')
    await expectBlocked(second.app)
  })

  test('F022_AC4_bookHintBeatsDefaultAndToggleIsPerOpen', async () => {
    test.setTimeout(180_000)
    const first = await launch()
    const { window } = first
    // Default left to right; rtl.pdf says /R2L.
    expect(await openPath(window, generated('rtl.pdf'))).toBe('opened')
    await expect.poll(() => toolbarDirectionPressed(window, 'Right to left')).toBe('true')
    expect(await toolbarDirectionPressed(window, 'Left to right')).toBe('false')

    // The toggle changes only the open book: the next one opens in the default.
    await directionButton(window, 'Left to right').click()
    await expect(directionButton(window, 'Left to right')).toHaveAttribute('aria-pressed', 'true')
    expect(await openPath(window, book(DEEPWORK))).toBe('opened')
    await expect.poll(() => toolbarDirectionPressed(window, 'Left to right')).toBe('true')
    expect(await toolbarDirectionPressed(window, 'Right to left')).toBe('false')

    // F-021 changes this clause deliberately (it said: the hinted book again gives its own
    // direction): the toggle is saved for the book, so the saved choice (left to right) beats the hint.
    expect(await openPath(window, generated('rtl.pdf'))).toBe('opened')
    await expect.poll(() => toolbarDirectionPressed(window, 'Left to right')).toBe('true')
    expect(await toolbarDirectionPressed(window, 'Right to left')).toBe('false')

    // F-026's reopen follows the same rule: session.json names rtl.pdf as the last book.
    // Poll for the debounced save of the last book instead of waiting a fixed time.
    await expect
      .poll(() => readLastBook(first.userDataDir), { timeout: 10_000 })
      .toMatchObject({ path: expect.stringContaining('rtl.pdf') })
    await first.close({ keepUserData: true })

    // D20: a normal start shows the Library with rtl.pdf first in Recent and opens nothing; its
    // Recent card reopens it.
    const second = await launch({ userDataDir: first.userDataDir, reload: false })
    await expect(libraryHeading(second.window)).toBeVisible({ timeout: 15_000 })
    await expect(recentCards(second.window).first()).toHaveAttribute('data-file-stem', 'rtl')
    expect(await getOpenBook(second.window)).toBeNull()
    await recentCards(second.window).first().click()
    await expect.poll(async () => (await getOpenBook(second.window))?.fileName, { timeout: 15_000 }).toBe('rtl.pdf')
    // F-021: the reopen applies the saved choice too (left to right), not the hint.
    await expect.poll(() => toolbarDirectionPressed(second.window, 'Left to right')).toBe('true')
    expect(await toolbarDirectionPressed(second.window, 'Right to left')).toBe('false')
    await expectBlocked(second.app)
  })

  test('F022_AC5_defaultZoomFitWidth', async () => {
    test.setTimeout(180_000)
    const first = await launch()
    const { window } = first
    expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
    await expectShown(window, [1])
    expect((await getZoom(window)).mode).toBe('fit-spread')

    await openSettingsWithButton(window)
    await chooseSetting(window, 'Default zoom', 'Fit width')
    // The open book's zoom doesn't change.
    await window.waitForTimeout(300)
    expect((await getZoom(window)).mode).toBe('fit-spread')
    await expectSaved(first.userDataDir, 'defaultZoom', 'fit-width')
    await window.keyboard.press('Escape')
    await expect(settingsDialog(window)).toBeHidden()

    // The next book starts in fit width.
    expect(await openPath(window, book(JAVA_PRECISELY))).toBe('opened')
    await expect.poll(async () => (await getZoom(window)).mode).toBe('fit-width')
    // Poll for the debounced save of the last book instead of waiting a fixed time.
    await expect
      .poll(() => readLastBook(first.userDataDir), { timeout: 10_000 })
      .toMatchObject({ path: expect.stringContaining(JAVA_PRECISELY) })
    await expectBlocked(first.app)
    await first.close({ keepUserData: true })

    // After a restart the choice is still there, and a newly opened book is fit width.
    const second = await launch({ userDataDir: first.userDataDir })
    await openSettingsWithButton(second.window)
    await expectChecked(second.window, 'Default zoom', 'Fit width')
    await second.window.keyboard.press('Escape')
    await expect(settingsDialog(second.window)).toBeHidden()
    // D20: the start shows the Library with the last book first in Recent and opens nothing.
    await expect(libraryHeading(second.window)).toBeVisible()
    await expect(recentCards(second.window).first()).toHaveAttribute('data-file-stem', JAVA_PRECISELY.replace(/\.pdf$/i, ''))
    expect(await getOpenBook(second.window)).toBeNull()
    expect(await openPath(second.window, generated('two-pages.pdf'))).toBe('opened')
    await expect.poll(async () => (await getZoom(second.window)).mode).toBe('fit-width')
    await expectBlocked(second.app)
  })

  test('F022_AC6_newerSettingsFileIsReadOnly', async () => {
    test.setTimeout(120_000)
    const userDataDir = await makeUserDataDir()
    folders.push(userDataDir)
    await writeSettingsFile(userDataDir, {
      schemaVersion: 999,
      theme: 'light',
      defaultZoom: 'fit-spread',
      defaultDirection: 'ltr'
    })
    const before = await readSettingsBytes(userDataDir)
    expect(before).not.toBeNull()

    const launched = await launch({ userDataDir })
    const { window, app } = launched
    await openSettingsWithButton(window)
    await expect(settingsDialog(window).getByText(NEWER_NOTE, { exact: true })).toBeVisible()
    await expectChecked(window, 'Theme', 'Light')

    // A change still applies at once...
    await chooseSetting(window, 'Theme', 'Dark')
    await expect.poll(() => htmlTheme(window), { timeout: 2000 }).toBe('dark')
    await expect.poll(() => toolbarThemePressed(window, 'Dark')).toBe('true')
    // ...and main says it's kept for this session only.
    await expect
      .poll(async () => (await getSaved(window, 'settings')).readOnly, { timeout: 5000 })
      .toBe(true)
    await window.waitForTimeout(SAVED_FOR_SURE_MS)
    expect((await readSettingsBytes(userDataDir))?.equals(before ?? Buffer.alloc(0))).toBe(true)
    await expectBlocked(app)

    // Still unchanged after a normal close.
    await launched.close({ keepUserData: true })
    expect((await readSettingsBytes(userDataDir))?.equals(before ?? Buffer.alloc(0))).toBe(true)
  })
})
