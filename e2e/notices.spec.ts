import { expect, test } from '@playwright/test'
import type { MainTestHook } from '../src/shared/e2e'
import type { StorageNotice } from '../src/shared/ipc'
import { launchApp, type LaunchedApp } from './helpers/launch'
import { pushStorageNotice, toastTexts } from './helpers/open-book'

const NOTICE_A: StorageNotice = {
  kind: 'recovered',
  file: 'settings.json',
  message: 'Your settings file was damaged. A backup was restored.'
}
const NOTICE_B: StorageNotice = {
  kind: 'save-failed',
  file: 'highlights.json',
  message: "Your highlights couldn't be saved. Check that the disk isn't full."
}

test.describe('storage notices', () => {
  let launched: LaunchedApp

  test.beforeEach(async () => {
    launched = await launchApp()
  })
  test.afterEach(async () => {
    await launched.close()
  })

  test('F001_AC7_storageNoticesStackNewestFirst', async () => {
    const { app, window } = launched
    const storage = window.locator('[data-testid="toast"][data-tone="storage"]')

    await pushStorageNotice(app, NOTICE_A)
    await expect(storage).toHaveCount(1)
    await pushStorageNotice(app, NOTICE_B)
    await expect(storage).toHaveCount(2)

    // Newest on top: first in the DOM.
    expect(await toastTexts(window)).toEqual([NOTICE_B.message, NOTICE_A.message])

    // They stay until dismissed.
    await window.waitForTimeout(2000)
    await expect(storage).toHaveCount(2)

    await storage.first().getByRole('button', { name: 'Dismiss' }).click()
    await expect(storage).toHaveCount(1)
    expect(await toastTexts(window)).toEqual([NOTICE_A.message])
  })

  test('F001_AC7_noticeSentDuringReloadIsShown', async () => {
    const { app, window } = launched

    // Mark the current page, so we can tell the old page from the reloaded one (the 'load' state
    // of the old page is still true right after reload() is called).
    await window.evaluate(() => {
      ;(window as unknown as { __beforeReload: boolean }).__beforeReload = true
    })

    // Main sends the notice as the reload starts (after its outbox has detached, before the new
    // page has subscribed): the notice must wait for the new page, and show exactly once.
    await app.evaluate(({ BrowserWindow }, notice) => {
      const win = BrowserWindow.getAllWindows()[0]
      if (!win) throw new Error('no window')
      const hook = (globalThis as unknown as { __bookReaderMainTest: MainTestHook })
        .__bookReaderMainTest
      win.webContents.once('did-start-loading', () => hook.pushStorageNotice(notice))
      win.webContents.reload()
    }, NOTICE_A)
    await expect
      .poll(
        () =>
          window
            .evaluate(
              () => (window as unknown as { __beforeReload?: boolean }).__beforeReload === undefined
            )
            .catch(() => false),
        { timeout: 30_000 }
      )
      .toBe(true)
    await window.waitForLoadState('load')

    const toasts = window.getByTestId('toast')
    await expect(toasts).toHaveCount(1, { timeout: 15_000 })
    await window.waitForTimeout(1000) // a second subscription would have shown it twice by now
    await expect(toasts).toHaveCount(1)
    expect(await toastTexts(window)).toEqual([NOTICE_A.message])
  })
})
