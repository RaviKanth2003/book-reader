import { expect, test } from '@playwright/test'
import { SERIAL } from './helpers/serial'
import { launchApp, logText, type LaunchedApp } from './helpers/launch'
import { toastTexts } from './helpers/open-book'
import {
  deleteTestRegistry,
  regAddDefault,
  regAddNone,
  regKeyExists,
  regValues,
  TEST_ROOT
} from './helpers/registry'
import { expectBlocked } from './helpers/saved'
import { openSettingsWithKey, settingsDialog } from './helpers/settings'
import type { MainTestHook } from '../src/shared/e2e'

// F-018 AC-5: the "Windows" section of the settings screen, with the real reg.exe on the TEST
// registry root (HKCU\Software\BookReaderTest\Classes) and a fake exe path inside the user-data
// folder. The root is deleted after each test.

const NOT_YET = "Book Reader isn't in the Open with list yet."
const REGISTERED = 'PDFs can be opened with Book Reader.'
const OTHER_FOLDER = 'Book Reader was added from another folder.'
const REFUSED = "Couldn't change the Open with list. Windows refused the change."
const EXE_NAME = 'Book Reader.exe'

test.describe('Open with', SERIAL, () => {
  let launched: LaunchedApp

  test.beforeEach(async () => {
    await deleteTestRegistry()
    launched = await launchApp()
  })
  test.afterEach(async () => {
    await launched.close()
    await deleteTestRegistry()
  })

  const fakeExe = async (): Promise<string> =>
    `${await launched.app.evaluate(({ app }) => app.getPath('userData'))}\\${EXE_NAME}`

  const dialog = () => settingsDialog(launched.window)
  const button = (name: string) => dialog().getByRole('button', { name, exact: true })

  async function openWindowsSection(): Promise<void> {
    await openSettingsWithKey(launched.window)
    await expect(dialog().getByRole('heading', { name: 'Windows', exact: true })).toBeVisible()
  }

  test('F018_AC5_addThenRemove', async () => {
    const exe = await fakeExe()
    const cmd = `"${exe}" "%1"`
    await openWindowsSection()
    await expect(dialog().getByText(NOT_YET, { exact: true })).toBeVisible()
    await expect(button('Add to Open with')).toBeVisible()
    expect(await regKeyExists(`${TEST_ROOT}\\BookReader.pdf`)).toBe(false)

    await button('Add to Open with').click()

    await expect(dialog().getByText(REGISTERED, { exact: true })).toBeVisible()
    await expect(button('Remove from Open with')).toBeVisible()
    const app = `${TEST_ROOT}\\Applications\\${EXE_NAME}`
    expect(await regValues(`${TEST_ROOT}\\BookReader.pdf`)).toEqual({
      '(Default)': { type: 'REG_SZ', data: 'PDF book' }
    })
    expect(await regValues(`${TEST_ROOT}\\BookReader.pdf\\DefaultIcon`)).toEqual({
      '(Default)': { type: 'REG_SZ', data: `"${exe}",0` }
    })
    expect(await regValues(`${TEST_ROOT}\\BookReader.pdf\\shell\\open\\command`)).toEqual({
      '(Default)': { type: 'REG_SZ', data: cmd }
    })
    expect(await regValues(`${TEST_ROOT}\\.pdf\\OpenWithProgids`)).toEqual({
      'BookReader.pdf': { type: 'REG_NONE', data: '' }
    })
    expect(await regValues(`${app}\\shell\\open\\command`)).toEqual({
      '(Default)': { type: 'REG_SZ', data: cmd }
    })
    expect(await regValues(app)).toEqual({ FriendlyAppName: { type: 'REG_SZ', data: 'Book Reader' } })
    expect(await regValues(`${app}\\SupportedTypes`)).toEqual({
      '.pdf': { type: 'REG_SZ', data: '' }
    })

    // Another program's value next to ours.
    await regAddNone(`${TEST_ROOT}\\.pdf\\OpenWithProgids`, 'OtherApp.pdf')

    await button('Remove from Open with').click()

    await expect(dialog().getByText(NOT_YET, { exact: true })).toBeVisible()
    await expect(button('Add to Open with')).toBeVisible()
    expect(await regKeyExists(`${TEST_ROOT}\\BookReader.pdf`)).toBe(false)
    expect(await regKeyExists(app)).toBe(false)
    expect(await regValues(`${TEST_ROOT}\\.pdf\\OpenWithProgids`)).toEqual({
      'OtherApp.pdf': { type: 'REG_NONE', data: '' }
    })

    // The version line, and a log without paths or registry values (D10).
    await expect(dialog().getByText('Book Reader 0.4.0', { exact: true })).toBeVisible()
    const log = await logText(launched)
    expect(log).toContain('[open-with]')
    expect(log).not.toContain(launched.userDataDir)
    expect(log).not.toContain('%1')
    expect(log).not.toContain('PDF book')
    await expectBlocked(launched.app)
  })

  test('F018_AC5_otherLocationOffersUpdate', async () => {
    const exe = await fakeExe()
    // Entry 1 points at another exe: Book Reader was added from another folder.
    await regAddDefault(
      `${TEST_ROOT}\\BookReader.pdf\\shell\\open\\command`,
      '"C:\\Elsewhere\\Book Reader.exe" "%1"'
    )
    await openWindowsSection()

    await expect(dialog().getByText(OTHER_FOLDER, { exact: true })).toBeVisible()
    await button('Update location').click()

    await expect(dialog().getByText(REGISTERED, { exact: true })).toBeVisible()
    expect(await regValues(`${TEST_ROOT}\\BookReader.pdf\\shell\\open\\command`)).toEqual({
      '(Default)': { type: 'REG_SZ', data: `"${exe}" "%1"` }
    })
  })

  test('F018_AC5_failedChangeRollsBack', async () => {
    await launched.app.evaluate(() => {
      const hook = (globalThis as unknown as { __bookReaderMainTest: MainTestHook })
        .__bookReaderMainTest
      hook.setRegFailure(4)
    })
    await openWindowsSection()

    await button('Add to Open with').click()

    await expect.poll(() => toastTexts(launched.window)).toContain(REFUSED)
    // Nothing is half-written: a failed add removes what it wrote.
    expect(await regKeyExists(`${TEST_ROOT}\\BookReader.pdf`)).toBe(false)
    expect(await regKeyExists(`${TEST_ROOT}\\Applications\\${EXE_NAME}`)).toBe(false)
    const progids = await regValues(`${TEST_ROOT}\\.pdf\\OpenWithProgids`)
    expect(progids === null || !('BookReader.pdf' in progids)).toBe(true)
    await expect(dialog().getByText(NOT_YET, { exact: true })).toBeVisible()
    await expect(button('Add to Open with')).toBeVisible()
  })

  test('F018_AC5_testHookRegRoot', async () => {
    const root = await launched.app.evaluate(() =>
      (globalThis as unknown as { __bookReaderMainTest: MainTestHook }).__bookReaderMainTest.regRoot()
    )
    expect(root).toBe(TEST_ROOT)
  })
})
