import { expect, test } from '@playwright/test'
import { resolve } from 'node:path'
import { launchApp, type LaunchedApp } from './helpers/launch'

// A normal run (no BOOK_READER_E2E) must not contain any test-only surface.
test.describe('test mode off', () => {
  let launched: LaunchedApp

  test.beforeAll(async () => {
    launched = await launchApp({ testMode: false })
  })
  test.afterAll(async () => {
    await launched.close()
  })

  test('testMode_offInNormalRun', async () => {
    const { app, window } = launched

    // Renderer: no preload API, and the harness hash shows the normal app.
    expect(await window.evaluate('typeof window.bookReaderE2E')).toBe('undefined')
    // Wait until the app has surely reacted to the hash change (the hashchange event, then a few
    // frames for React and a lazy chunk), so "no harness" is not just "not loaded yet".
    await window.evaluate(`new Promise((resolve) => {
      window.addEventListener('hashchange', () => {
        let frames = 0
        const tick = () => {
          if (++frames >= 5) setTimeout(resolve, 500)
          else requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      }, { once: true })
      location.hash = '#render-harness'
    })`)
    expect(await window.evaluate('location.hash')).toBe('#render-harness')
    await expect(window.getByRole('heading', { name: 'Book Reader' })).toBeVisible()
    await expect(window.getByText('Render harness')).toHaveCount(0)
    expect(await window.evaluate('typeof window.__renderHarness')).toBe('undefined')

    // Main: no test hook, and no test:read-pdf handler (registering one must not throw).
    expect(await app.evaluate(() => typeof (globalThis as Record<string, unknown>).__bookReaderMainTest)).toBe(
      'undefined'
    )
    const registered = await app.evaluate(({ ipcMain }) => {
      try {
        ipcMain.handle('test:read-pdf', () => null)
        ipcMain.removeHandler('test:read-pdf')
        return true
      } catch {
        return false
      }
    })
    expect(registered).toBe(true)

    // F-001: no test hook in the page.
    expect(await window.evaluate('typeof window.__bookReaderTest')).toBe('undefined')

    // F-001: no test:allow-open-path handler either (registering one must not throw).
    const allowRegistered = await app.evaluate(({ ipcMain }) => {
      try {
        ipcMain.handle('test:allow-open-path', () => false)
        ipcMain.removeHandler('test:allow-open-path')
        return true
      } catch {
        return false
      }
    })
    expect(allowRegistered).toBe(true)

    // F-001: the allow-list is active in a normal run: a fixture nobody chose can't be read.
    const fixture = resolve(__dirname, '..', 'test-fixtures', 'books', 'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf')
    const read = await window.evaluate(async (path) => {
      const api = (
        globalThis as unknown as {
          bookReader: { readBook(p: string): Promise<{ ok: boolean; reason?: string }> }
        }
      ).bookReader
      const result = await api.readBook(path)
      return { ok: result.ok, reason: result.reason }
    }, fixture)
    expect(read).toEqual({ ok: false, reason: 'unreadable' })
  })
})
