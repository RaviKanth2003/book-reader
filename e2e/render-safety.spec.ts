import { expect, test } from '@playwright/test'
import { generated } from './helpers/fixtures'
import { fitPage, harness, openOk, type Harness } from './helpers/harness'
import {
  launchApp,
  messagesMentioning,
  openHarness,
  requests,
  type LaunchedApp
} from './helpers/launch'

test.describe('render safety', () => {
  let launched: LaunchedApp
  let h: Harness

  test.beforeAll(async () => {
    launched = await launchApp()
    await openHarness(launched.window)
    h = harness(launched.window)
  })
  test.afterAll(async () => {
    await launched.close()
  })
  test.beforeEach(() => {
    launched.messages.length = 0
  })

  test('F002_AC3_standardFontsAndCMapsOffline', async () => {
    for (const name of ['non-embedded-fonts.pdf', 'cjk.pdf']) {
      const pageCount = await openOk(h, generated(name))
      expect(pageCount).toBe(2)
      const { sizes } = await h.pageSizes()
      const reports = await h.show(sizes.map((_, i) => fitPage(sizes, i + 1, 1000)))
      for (const report of reports) {
        expect(report.state, `${name} page ${report.pageNumber}`).toBe('rendered')
        expect(report.canvas?.inkShare, `${name} page ${report.pageNumber} ink`).toBeGreaterThanOrEqual(
          0.01
        )
      }
    }

    const log = await requests(launched.app)
    expect(log.blocked).toEqual([])
    // Proof that the bundled local files were really used, not that nothing was needed.
    expect(log.allowed.some((url) => url.includes('/pdfjs/standard_fonts/'))).toBe(true)
    expect(log.allowed.some((url) => url.endsWith('/pdfjs/cmaps/UniGB-UTF16-H.bcmap'))).toBe(true)

    const bad = messagesMentioning(launched.messages, [
      'cmap',
      'standardfont',
      'unable to load font data',
      'fake worker',
      'Content Security Policy'
    ])
    expect(bad).toEqual([])
  })

  test('F002_AC3_networkBlockReportsAttempts', async () => {
    // A positive control: without it, "0 blocked" in the test above could mean a broken counter.
    await expect(
      launched.app.evaluate(({ session }) => session.defaultSession.fetch('https://example.com/'))
    ).rejects.toThrow()
    const { blocked } = await requests(launched.app)
    expect(blocked).toHaveLength(1)
    expect(blocked[0].startsWith('https://example.com/')).toBe(true)
  })

  test('F002_AC4_scriptedPdfRunsNoScript', async () => {
    await openOk(h, generated('scripted.pdf'))
    const { sizes } = await h.pageSizes()
    const [report] = await h.show([fitPage(sizes, 1, 800)])
    expect(report.state).toBe('rendered')

    expect(launched.dialogs).toEqual([])
    const windowCount = await launched.app.evaluate(
      ({ BrowserWindow }) => BrowserWindow.getAllWindows().length
    )
    expect(windowCount).toBe(1)
    expect(await h.documentOptions()).toMatchObject({
      enableScripting: false,
      isEvalSupported: false
    })
    expect(messagesMentioning(launched.messages, ['SCRIPT RAN'])).toEqual([])
  })
})
