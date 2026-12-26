import { expect, test } from '@playwright/test'
import { existsSync } from 'node:fs'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { launchApp, logText, makeUserDataDir, storageFolder, type LaunchedApp } from './helpers/launch'
import {
  expectBlocked,
  expectedPlacement,
  expectRectClose,
  getSaved,
  patchTwiceAtOnce,
  primaryWorkArea,
  windowState,
  writeStorageFile
} from './helpers/saved'

test.describe('saved files', () => {
  const launches: LaunchedApp[] = []
  const launch = async (options?: Parameters<typeof launchApp>[0]): Promise<LaunchedApp> => {
    const launched = await launchApp(options)
    launches.push(launched)
    return launched
  }
  test.afterEach(async () => {
    for (const launched of launches.reverse()) await launched.close()
    launches.length = 0
  })

  test('F023_AC3_twoQuickPatchesSurviveRestart', async () => {
    const first = await launch()
    expect((await getSaved(first.window, 'settings')).data).toEqual({ testA: '', testB: '', theme: 'light', look: 'margin', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', ocr: 'auto', searchSite: 'google', eveningTheme: 'off', eveningFrom: '20:00', eveningTo: '07:00', marginNotes: false })
    await patchTwiceAtOnce(first.window, 'settings', { testA: 'a' }, { testB: 'b' })
    await first.close({ keepUserData: true })

    const second = await launch({ userDataDir: first.userDataDir })
    const result = await getSaved(second.window, 'settings')
    expect(result).toEqual({ data: { testA: 'a', testB: 'b', theme: 'light', look: 'margin', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', ocr: 'auto', searchSite: 'google', eveningTheme: 'off', eveningFrom: '20:00', eveningTo: '07:00', marginNotes: false }, readOnly: false })
    // `window` is main-only: the page's view of the session file holds `lastBook` only (F-026).
    expect((await getSaved(second.window, 'session')).data).toEqual({ lastBook: null })
    await expectBlocked(second.app)
  })

  test('F023_AC3_testFieldsAbsentInNormalRun', async () => {
    // A normal run (no BOOK_READER_E2E). With --user-data-dir its files go under the temporary
    // folder, never the real %APPDATA%\BookReader (spec edge case, learner decision 2026-11-21).
    // No request-log check here: the main test hook doesn't exist outside test mode.
    const launched = await launch({ testMode: false })
    expect(await getSaved(launched.window, 'settings')).toEqual({ data: { theme: 'light', look: 'margin', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', ocr: 'auto', searchSite: 'google', eveningTheme: 'off', eveningFrom: '20:00', eveningTo: '07:00', marginNotes: false }, readOnly: false })
    expect(await getSaved(launched.window, 'session')).toEqual({
      data: { lastBook: null },
      readOnly: false
    })
    await expect.poll(() => logText(launched)).toContain('started')
    await launched.close({ keepUserData: true })
    expect(existsSync(join(storageFolder(launched.userDataDir), 'session.json'))).toBe(true)
    expect(existsSync(join(storageFolder(launched.userDataDir), 'logs', 'main.log'))).toBe(true)
  })

  test('F023_AC4_damagedFilesKeptAsideDefaultsTwoToasts', async () => {
    const userDataDir = await makeUserDataDir()
    await writeStorageFile(userDataDir, 'settings.json', '{broken')
    await writeStorageFile(userDataDir, 'session.json', '{broken')
    // No reload: the notices were queued before the page subscribed and must still arrive.
    const launched = await launch({ userDataDir, reload: false })

    // The window follows the default rule: 1280 x 800, centered (shrunk on a small screen).
    const area = await primaryWorkArea(launched.app)
    expectRectClose(await windowState(launched.app), expectedPlacement(area, { width: 1280, height: 800 }))

    // Each damaged file is kept as <name>.corrupt-<YYYYMMDD-HHmmss>.json, unchanged.
    const names = await readdir(storageFolder(userDataDir))
    const keptAs = (name: string): string => {
      const found = names.filter((n) => new RegExp(`^${name}\\.corrupt-\\d{8}-\\d{6}\\.json$`).test(n))
      expect(found, `${name} kept aside`).toHaveLength(1)
      return found[0] ?? ''
    }
    const settingsKept = keptAs('settings')
    const sessionKept = keptAs('session')
    expect(await readFile(join(storageFolder(userDataDir), settingsKept), 'utf8')).toBe('{broken')
    expect(await readFile(join(storageFolder(userDataDir), sessionKept), 'utf8')).toBe('{broken')

    // One toast per file with F-000's `recovered` text.
    const toasts = launched.window.locator('[data-testid="toast"][data-tone="storage"]')
    await expect(toasts).toHaveCount(2)
    const texts = await toasts.locator('p').allTextContents()
    expect([...texts].sort()).toEqual(
      [
        `Couldn't read settings.json. It was kept as ${settingsKept} and defaults are used.`,
        `Couldn't read session.json. It was kept as ${sessionKept} and defaults are used.`
      ].sort()
    )
    await expectBlocked(launched.app)
  })
})
