import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

// app-paths.ts imports `electron`; under Vitest there is no app, so a stub stands in.
vi.mock('electron', () => ({
  app: {
    isPackaged: false,
    getPath: () => 'C:\\unused',
    commandLine: { hasSwitch: () => false }
  }
}))

const APP_DATA = 'C:\\Users\\me\\AppData\\Roaming'

describe('storageDir and the product name', () => {
  it('F018_AC3_storageDirAndProductName: storage is %APPDATA%\\BookReader, packaged or not', async () => {
    const { storageDir } = await import('./app-paths')
    const paths = { appData: APP_DATA, userData: `${APP_DATA}\\Book Reader` }
    expect(storageDir(paths, false, false)).toBe(`${APP_DATA}\\BookReader`)
    // The user-data switch and test mode still move it into the user-data folder.
    expect(storageDir({ ...paths, userData: 'C:\\t\\ud' }, false, true)).toBe('C:\\t\\ud\\BookReader')
    expect(storageDir({ ...paths, userData: 'C:\\t\\ud' }, true, false)).toBe('C:\\t\\ud\\BookReader')
  })

  it('F018_AC3_storageDirAndProductName: package.json names the app', () => {
    const pkg = JSON.parse(
      readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8')
    ) as Record<string, unknown>
    expect(pkg['productName']).toBe('Book Reader')
    expect(pkg['version']).toBe('0.4.0')
  })
})
