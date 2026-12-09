import { expect, test } from '@playwright/test'
import type { StorageNotice } from '../src/shared/ipc'
import { generated } from './helpers/fixtures'
import { launchApp, logLines, logText, type LaunchedApp } from './helpers/launch'
import { getOpenBook, openPath, pushStorageNotice, setCurrentPage } from './helpers/open-book'
import { expectBlocked, pageLog } from './helpers/saved'

test.describe('log file', () => {
  let launched: LaunchedApp

  test.beforeEach(async () => {
    launched = await launchApp()
  })
  test.afterEach(async () => {
    await launched.close()
  })

  test('F023_AC5_startLineAndOneLinePerEvent', async () => {
    const { app, window } = launched

    // The start line: app and Electron versions.
    const version = await app.evaluate(({ app: electronApp }) => electronApp.getVersion())
    const electronVersion = await app.evaluate(() => process.versions.electron)
    await expect.poll(() => logLines(launched, 'started')).toHaveLength(1)
    expect((await logLines(launched, 'started'))[0]).toContain(
      `Book Reader ${version} started (Electron ${electronVersion})`
    )

    // A book that failed to open: one line with the file name and the error code.
    expect(await openPath(window, generated('not-a-pdf.pdf'))).toBe('failed')
    await expect.poll(() => logLines(launched, 'not-a-pdf.pdf')).toHaveLength(1)
    const openLine = (await logLines(launched, 'not-a-pdf.pdf'))[0] ?? ''
    expect(openLine).toContain('[open]')
    expect(openLine).toContain('not-pdf')

    // A storage notice: one line.
    const notice: StorageNotice = {
      kind: 'save-failed',
      file: 'settings.json',
      message: "Couldn't save settings.json. Your last change may be lost."
    }
    await pushStorageNotice(app, notice)
    await expect.poll(() => logLines(launched, '[storage]')).toHaveLength(1)
    expect((await logLines(launched, '[storage]'))[0]).toContain(`save-failed: ${notice.message}`)

    // A blocked network request: one line, the URL cut to 200 characters.
    await app.evaluate(async ({ session }) => {
      try {
        await session.defaultSession.fetch('https://example.com/' + 'a'.repeat(300))
      } catch {
        // Blocked: the fetch fails, which is the point.
      }
    })
    await expect.poll(() => logLines(launched, '[network] blocked:')).toHaveLength(1)
    const networkLine = (await logLines(launched, '[network] blocked:'))[0] ?? ''
    const url = networkLine.slice(networkLine.indexOf('blocked: ') + 'blocked: '.length).trim()
    expect(url).toHaveLength(200)
    expect(url.startsWith('https://example.com/aaaa')).toBe(true)

    // A renderer warning: one line.
    await pageLog(window, 'warn', '[test] w')
    await expect.poll(() => logLines(launched, '[test] w')).toHaveLength(1)
    expect((await logLines(launched, '[test] w'))[0]).toContain('[renderer] [test] w')

    // The only blocked request is this test's own.
    await expectBlocked(app, 1)
  })

  test('F023_AC5_noBookTextOrFullPathInLog', async () => {
    const { app, window } = launched
    const path = generated('links.pdf')
    expect(await openPath(window, path)).toBe('opened')
    const pageCount = (await getOpenBook(window))?.pageCount ?? 0
    expect(pageCount).toBeGreaterThan(1)

    // Page through to the end and back.
    for (let page = 2; page <= pageCount; page += 1) await setCurrentPage(window, page)
    for (let page = pageCount - 1; page >= 1; page -= 1) await setCurrentPage(window, page)
    await window.waitForTimeout(500) // renderer warnings travel by a message to main

    // The log exists (the check means something), has no page text and no full path.
    const text = await logText(launched)
    expect(text).toContain('started')
    expect(text).not.toContain('Contents')
    expect(text).not.toContain(path)
    expect(text).not.toContain(path.replaceAll('\\', '/'))
    await expectBlocked(app)
  })
})
