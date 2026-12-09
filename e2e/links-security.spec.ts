import { expect, test } from '@playwright/test'
import { launchApp, requests, type LaunchedApp } from './helpers/launch'

test.describe('link security', () => {
  const launches: LaunchedApp[] = []
  test.afterEach(async () => {
    for (const launched of launches.reverse()) await launched.close()
    launches.length = 0
  })
  const launch = async (): Promise<LaunchedApp> => {
    const launched = await launchApp()
    launches.push(launched)
    return launched
  }

  test('F025_AC1_windowOpenAndNewWebContentsBlocked', async () => {
    const { app, window } = await launch()
    const windowCount = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)
    expect(await windowCount()).toBe(1)

    // The page itself: window.open returns null, no window appears.
    const opened = await window.evaluate(`window.open('https://example.com/') === null`)
    expect(opened).toBe(true)
    expect(await windowCount()).toBe(1)

    // A webContents created by another means gets the same guards.
    const result = await app.evaluate(async ({ BrowserWindow }) => {
      const win = new BrowserWindow({ show: false })
      try {
        const will = win.webContents.listenerCount('will-navigate')
        await win.loadURL('data:text/html,<p>guard-probe</p>')
        const before = win.webContents.getURL()
        const opened = await win.webContents.executeJavaScript(
          `window.open('https://example.com/') === null`
        )
        await win.webContents.executeJavaScript(`location.href = 'https://example.com/'; 0`)
        await new Promise((resolve) => setTimeout(resolve, 500))
        return {
          will,
          before,
          after: win.webContents.getURL(),
          opened,
          windows: BrowserWindow.getAllWindows().length
        }
      } finally {
        win.destroy()
      }
    })
    expect(result.will).toBeGreaterThanOrEqual(1)
    expect(result.opened).toBe(true)
    expect(result.after).toBe(result.before)
    expect(result.windows).toBe(2) // the main window and the probe, nothing else
    expect(await windowCount()).toBe(1)

    const log = await requests(app)
    expect(log.blocked).toEqual([])
    expect([...log.blocked, ...log.allowed].some((url) => url.includes('example.com'))).toBe(false)
  })

  test('F025_AC1_permissionRequestsDenied', async () => {
    const { app, window } = await launch()
    const notification = await window.evaluate(`Notification.requestPermission()`)
    expect(notification).toBe('denied')

    const media = await window.evaluate(`(async () => {
      try {
        await navigator.mediaDevices.getUserMedia({ audio: true })
        return 'granted'
      } catch (error) {
        return error && error.name
      }
    })()`)
    expect(media).toBe('NotAllowedError')

    expect([...(await requests(app)).blocked, ...(await requests(app)).allowed].some((u) => u.includes('example.com'))).toBe(false)
  })
})
