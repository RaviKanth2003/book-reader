import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let appData = ''
let userData = ''
/** The command-line switches the fake `app` reports (F-023: `--user-data-dir`). */
let switches = new Set<string>()

beforeEach(async () => {
  appData = await mkdtemp(join(tmpdir(), 'book-reader-appdata-'))
  userData = await mkdtemp(join(tmpdir(), 'book-reader-userdata-'))
  switches = new Set()
  vi.resetModules()
  vi.doMock('electron', () => ({
    app: {
      getPath: (name: string) => (name === 'appData' ? appData : userData),
      commandLine: { hasSwitch: (name: string) => switches.has(name) }
    }
  }))
  // F-023: the notice sink logs through ./log (electron-log); keep it out of these tests.
  vi.doMock('./log', () => ({
    getLog: () => ({ info: () => undefined, warn: () => undefined, error: () => undefined })
  }))
})

afterEach(async () => {
  vi.unstubAllEnvs()
  vi.doUnmock('electron')
  vi.doUnmock('./log')
  await rm(appData, { recursive: true, force: true })
  await rm(userData, { recursive: true, force: true })
})

describe('storageDir', () => {
  it('F000_isolation_normalRunUsesAppDataBookReader', async () => {
    const { storageDir } = await import('./app-storage')
    expect(storageDir({ appData: 'C:\\Users\\me\\AppData\\Roaming', userData: 'C:\\t\\ud' }, false)).toBe(
      join('C:\\Users\\me\\AppData\\Roaming', 'BookReader')
    )
  })

  it('F000_isolation_testRunUsesFolderInsideUserData', async () => {
    const { storageDir } = await import('./app-storage')
    expect(storageDir({ appData: 'C:\\Users\\me\\AppData\\Roaming', userData: 'C:\\t\\ud' }, true)).toBe(
      join('C:\\t\\ud', 'BookReader')
    )
  })
})

describe('the app storage under BOOK_READER_E2E', () => {
  const settingsOpts = { defaults: { a: 0 }, currentVersion: 1, migrations: {} }

  it('F000_isolation_e2eRunSavesInsideUserDataNeverInAppData', async () => {
    vi.stubEnv('BOOK_READER_E2E', '1')
    const { getAppStorage } = await import('./app-storage')
    const storage = getAppStorage()
    await storage.load('settings', settingsOpts)
    await storage.save('settings', { a: 1 })
    expect(JSON.parse(await readFile(join(userData, 'BookReader', 'settings.json'), 'utf8'))).toEqual({
      schemaVersion: 1,
      a: 1
    })
    expect(existsSync(join(appData, 'BookReader'))).toBe(false)
  })

  it('F000_isolation_normalRunSavesInAppDataBookReader', async () => {
    vi.stubEnv('BOOK_READER_E2E', '')
    const { getAppStorage } = await import('./app-storage')
    const storage = getAppStorage()
    await storage.load('settings', settingsOpts)
    await storage.save('settings', { a: 1 })
    expect(JSON.parse(await readFile(join(appData, 'BookReader', 'settings.json'), 'utf8'))).toEqual({
      schemaVersion: 1,
      a: 1
    })
    expect(existsSync(join(userData, 'BookReader'))).toBe(false)
  })
})

describe('the app storage with --user-data-dir (F-023, spec problem 1 option a)', () => {
  const settingsOpts = { defaults: { a: 0 }, currentVersion: 1, migrations: {} }

  it('F023_storageDirFollowsUserDataSwitch', async () => {
    // Normal mode (no BOOK_READER_E2E). With the switch: <userData>\BookReader, never AppData.
    vi.stubEnv('BOOK_READER_E2E', '')
    switches = new Set(['user-data-dir'])
    vi.resetModules()
    const withSwitch = (await import('./app-storage')).getAppStorage()
    await withSwitch.load('settings', settingsOpts)
    await withSwitch.save('settings', { a: 1 })
    expect(JSON.parse(await readFile(join(userData, 'BookReader', 'settings.json'), 'utf8'))).toEqual({
      schemaVersion: 1,
      a: 1
    })
    expect(existsSync(join(appData, 'BookReader'))).toBe(false)

    // Without the switch: %APPDATA%\BookReader, as before.
    await rm(join(userData, 'BookReader'), { recursive: true, force: true })
    switches = new Set()
    vi.resetModules()
    const withoutSwitch = (await import('./app-storage')).getAppStorage()
    await withoutSwitch.load('settings', settingsOpts)
    await withoutSwitch.save('settings', { a: 2 })
    expect(JSON.parse(await readFile(join(appData, 'BookReader', 'settings.json'), 'utf8'))).toEqual({
      schemaVersion: 1,
      a: 2
    })
    expect(existsSync(join(userData, 'BookReader'))).toBe(false)
  })
})
