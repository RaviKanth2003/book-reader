import { _electron as electron, expect, test } from '@playwright/test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

test('C001_smoke_windowTitleAndNoConsoleErrors', async () => {
  const errors: string[] = []
  // A temporary user-data folder keeps this test clear of the single-instance lock of a running app.
  const userDataDir = await mkdtemp(join(tmpdir(), 'book-reader-e2e-'))
  const app = await electron.launch({
    args: [resolve(__dirname, '..'), `--user-data-dir=${userDataDir}`],
    env: { ...process.env, BOOK_READER_E2E: '1' }
  })

  try {
    app.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`main: ${msg.text()}`)
    })
    app.on('window', (page) => {
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(`renderer: ${msg.text()}`)
      })
      page.on('pageerror', (error) => errors.push(`renderer: ${error.message}`))
    })

    const window = await app.firstWindow()
    // Listen on the first window too, in case it existed before the 'window' handler ran,
    // then reload so every message from a full page load is captured.
    window.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`renderer: ${msg.text()}`)
    })
    window.on('pageerror', (error) => errors.push(`renderer: ${error.message}`))
    await window.reload()
    await window.waitForLoadState('load')

    await expect(window.getByText('Your shelf is empty.', { exact: true })).toBeVisible()
    await expect(window.locator('nav[aria-label="Tools"]')).toBeVisible()
    await expect(window).toHaveTitle('Book Reader')
    const nativeTitle = await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.getTitle()
    )
    expect(nativeTitle).toBe('Book Reader')

    expect(errors).toEqual([])
  } finally {
    await app.close()
    await rm(userDataDir, { recursive: true, force: true })
  }
})
