import { expect, test } from '@playwright/test'
import { book } from './helpers/fixtures'
import { launchApp, logText, type LaunchedApp } from './helpers/launch'
import { getOpenBook, openPath } from './helpers/open-book'
import {
  answerMessageBox,
  crashRenderer,
  expectBlocked,
  loadCount,
  messageBoxCalls,
  stubMessageBox,
  toastTextsFromMain,
  watchLoads
} from './helpers/saved'

const BUDDHA = 'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf'
const RELOADED = "Book Reader's window stopped unexpectedly and was reloaded."

test.describe('renderer crash', () => {
  let launched: LaunchedApp

  test.beforeEach(async () => {
    launched = await launchApp()
    // A book is open when the window stops.
    expect(await openPath(launched.window, book(BUDDHA))).toBe('opened')
    expect(await getOpenBook(launched.window)).not.toBeNull()
    await watchLoads(launched.app)
  })
  test.afterEach(async () => {
    await launched.close()
  })

  /** Crashes the renderer and waits for the reload and its toast (the first crash). */
  async function firstCrash(): Promise<void> {
    const { app } = launched
    await crashRenderer(app)
    await expect.poll(() => loadCount(app), { timeout: 15_000 }).toBe(1)
    await expect.poll(() => toastTextsFromMain(app), { timeout: 15_000 }).toEqual([RELOADED])
  }

  test('F023_AC6_firstCrashReloadsWithToast', async () => {
    const { app } = launched
    await firstCrash()

    // The reason and the exit code are logged.
    await expect
      .poll(() => logText(launched))
      .toMatch(/\[window\] renderer gone: \S+ \(exit code -?\d+\)/)
    await expectBlocked(app)
  })

  test('F023_AC6_secondCrashAsksReload', async () => {
    const { app } = launched
    await stubMessageBox(app)
    await firstCrash()

    await crashRenderer(app)
    await expect.poll(() => messageBoxCalls(app), { timeout: 15_000 }).toHaveLength(1)
    const [box] = await messageBoxCalls(app)
    expect(box).toMatchObject({
      type: 'error',
      message: "Book Reader's window stopped again.",
      buttons: ['Reload', 'Quit']
    })

    // Not reloaded on its own while the message box waits.
    // A Node-side wait: the page is dead, so nothing may touch it.
    await new Promise((resolve) => setTimeout(resolve, 1500))
    expect(await loadCount(app)).toBe(1)

    // "Reload" reloads the page.
    await answerMessageBox(app, 0)
    await expect.poll(() => loadCount(app), { timeout: 15_000 }).toBe(2)
    await expectBlocked(app)
  })

  test('F023_AC6_secondCrashQuitButtonQuits', async () => {
    const { app } = launched
    await stubMessageBox(app)
    await firstCrash()

    await crashRenderer(app)
    await expect.poll(() => messageBoxCalls(app), { timeout: 15_000 }).toHaveLength(1)
    await expectBlocked(app)

    // "Quit" ends the app process.
    const closed = app.waitForEvent('close', { timeout: 15_000 })
    await answerMessageBox(app, 1)
    await closed
  })
})
