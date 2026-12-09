import { expect, test } from '@playwright/test'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { launchApp, makeUserDataDir, storageFolder, type LaunchedApp } from './helpers/launch'
import {
  expectBlocked,
  expectedPlacement,
  expectRectClose,
  maximizeWindow,
  primaryWorkArea,
  setWindowBounds,
  unmaximizeWindow,
  windowState,
  writeStorageFile,
  type Rect
} from './helpers/saved'

const BOUNDS: Rect = { x: 100, y: 80, width: 1000, height: 700 }

test.describe('window state', () => {
  const launches: LaunchedApp[] = []
  const launch = async (options?: Parameters<typeof launchApp>[0]): Promise<LaunchedApp> => {
    const launched = await launchApp(options)
    launches.push(launched)
    return launched
  }

  test.afterEach(async () => {
    // Every launch of the test, newest first; the last close removes the folder.
    for (const launched of launches.reverse()) await launched.close()
    launches.length = 0
  })

  test('F023_AC1_boundsRestoredAfterRestart', async () => {
    const first = await launch()
    await setWindowBounds(first.app, BOUNDS)
    await first.close({ keepUserData: true })
    // The close wrote session.json (plan risk R4: the quit waits for the save).
    expect(existsSync(join(storageFolder(first.userDataDir), 'session.json'))).toBe(true)

    const second = await launch({ userDataDir: first.userDataDir })
    const state = await windowState(second.app)
    expectRectClose(state, BOUNDS)
    expect(state.maximized).toBe(false)
    await expectBlocked(second.app)
  })

  test('F023_AC1_maximizedRestoredUnmaximizeReturnsNormalBounds', async () => {
    const first = await launch()
    await setWindowBounds(first.app, BOUNDS)
    await maximizeWindow(first.app)
    await expect.poll(async () => (await windowState(first.app)).maximized).toBe(true)
    await first.close({ keepUserData: true })

    const second = await launch({ userDataDir: first.userDataDir })
    await expect.poll(async () => (await windowState(second.app)).maximized).toBe(true)

    await unmaximizeWindow(second.app)
    await expect.poll(async () => (await windowState(second.app)).maximized).toBe(false)
    await expect
      .poll(async () => {
        const state = await windowState(second.app)
        return (['x', 'y', 'width', 'height'] as const).every(
          (key) => Math.abs(state[key] - BOUNDS[key]) <= 1
        )
      })
      .toBe(true)
    await expectBlocked(second.app)
  })

  test('F023_AC2_offScreenWindowCenteredOnPrimary', async () => {
    const userDataDir = await makeUserDataDir()
    await writeStorageFile(
      userDataDir,
      'session.json',
      JSON.stringify({
        schemaVersion: 1,
        window: { x: 5000, y: 80, width: 1000, height: 700, maximized: false }
      })
    )
    const launched = await launch({ userDataDir })

    const area = await primaryWorkArea(launched.app)
    const state = await windowState(launched.app)
    expectRectClose(state, expectedPlacement(area, { width: 1000, height: 700 }))
    expect(state.maximized).toBe(false)
    await expectBlocked(launched.app)
  })
})

test.describe('window state under display scaling (ADV-22)', () => {
  for (const scale of [1.25, 1.5]) {
    test(`ADV22_sizeStaysTheSameAfterThreeRestarts_at_${scale * 100}%`, async () => {
      const args = [`--force-device-scale-factor=${scale}`]
      let launched = await launchApp({ args })
      const userDataDir = launched.userDataDir
      try {
        await setWindowBounds(launched.app, { x: 100, y: 80, width: 801, height: 701 })
        const first = await windowState(launched.app)
        for (let round = 0; round < 3; round++) {
          await launched.close({ keepUserData: true })
          launched = await launchApp({ args, userDataDir })
          const state = await windowState(launched.app)
          expect(state.width, `round ${round + 1} width`).toBe(first.width)
          expect(state.height, `round ${round + 1} height`).toBe(first.height)
        }
      } finally {
        await launched.close()
      }
    })
  }
})
