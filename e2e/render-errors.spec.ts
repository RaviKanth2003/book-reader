import { expect, test } from '@playwright/test'
import { fitToHeight } from '../src/renderer/src/lib/render-size'
import { book, generated } from './helpers/fixtures'
import { fitPage, harness, openOk, type Harness } from './helpers/harness'
import {
  launchApp,
  messagesMentioning,
  openHarness,
  type LaunchedApp
} from './helpers/launch'

test.describe('render errors and cancelling', () => {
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

  test('F002_AC6_loadFailuresReported', async () => {
    expect(await h.open(generated('corrupt.pdf'))).toMatchObject({
      ok: false,
      error: { name: 'PdfLoadError', reason: 'damaged' }
    })
    expect(await h.open(generated('password.pdf'))).toMatchObject({
      ok: false,
      error: { name: 'PdfLoadError', reason: 'password' }
    })
    expect(await h.open(generated('owner-password.pdf'))).toMatchObject({
      ok: true,
      pageCount: 3
    })
  })

  test('F002_AC6_brokenPageShowsPlaceholder', async () => {
    await openOk(h, generated('broken-page.pdf'))
    const { sizes } = await h.pageSizes()
    const pages = Array.from({ length: 10 }, (_, i) => fitPage(sizes, i + 1, 600))
    const reports = await h.show(pages)

    const seven = reports[6]
    expect(seven.state).toBe('error')
    expect(seven.text).toContain("Page 7 couldn't be displayed")
    await expect(launched.window.locator('[data-testid="page-error"]')).toBeVisible()
    for (const report of reports.filter((r) => r.pageNumber !== 7)) {
      expect(report.state, `page ${report.pageNumber}`).toBe('rendered')
      expect(report.canvas?.inkShare, `page ${report.pageNumber} ink`).toBeGreaterThan(0)
    }

    // The raw render of page 7 rejects with the typed error.
    const id = await h.startRender('x', pages[6])
    expect(await h.result(id)).toMatchObject({
      error: { name: 'PageRenderError', pageNumber: 7 }
    })
  })

  test('testReadPdf_rejectsOutsidePaths', async () => {
    // The test-only file reader serves .pdf files inside test-fixtures/ and nothing else.
    const read = (path: string) =>
      launched.window.evaluate(
        `window.bookReaderE2E.readPdf(${JSON.stringify(path)})`
      ) as Promise<{ ok: boolean; reason?: string }>
    expect(await read('C:\\Windows\\System32\\drivers\\etc\\hosts.pdf')).toEqual({
      ok: false,
      reason: 'invalid-path'
    })
    expect(await read(generated('corrupt.pdf') + '.txt')).toEqual({
      ok: false,
      reason: 'invalid-path'
    })
    expect(await read('relative.pdf')).toEqual({ ok: false, reason: 'invalid-path' })
  })

  test('F002_AC7_newRenderCancelsOld', async () => {
    await openOk(h, book('THE-INTELLIGENT-INVESTOR.pdf'))
    const page = (pageNumber: number) => ({ pageNumber, cssWidth: 300, cssHeight: 450 })

    const pair = await h.inPage<unknown[]>(`
      const a = h.startRender('c', ${JSON.stringify(page(100))})
      const b = h.startRender('c', ${JSON.stringify(page(101))})
      return Promise.all([h.result(a), h.result(b)])`)
    expect(pair).toEqual(['cancelled', 'rendered'])

    const burst = await h.inPage<unknown[]>(`
      const ids = []
      for (let n = 1; n <= 10; n++) ids.push(h.startRender('c', { pageNumber: n, cssWidth: 300, cssHeight: 450 }))
      return Promise.all(ids.map((id) => h.result(id)))`)
    expect(burst).toEqual([...Array<string>(9).fill('cancelled'), 'rendered'])

    expect(launched.messages.filter((m) => m.type === 'error')).toEqual([])
    expect(messagesMentioning(launched.messages, ['same canvas', 'Rendering cancelled'])).toEqual([])
  })

  test('F002_AC7_destroyCancelsRenders', async () => {
    await openOk(h, book('THE-INTELLIGENT-INVESTOR.pdf'))
    const { sizes } = await h.pageSizes()
    const pages = [200, 300, 400].map((n) => ({
      pageNumber: n,
      ...fitToHeight(sizes[n - 1], 1500)
    }))

    const results = await h.inPage<unknown[]>(`
      const pages = ${JSON.stringify(pages)}
      const ids = pages.map((p, i) => h.startRender('k' + i, p))
      await h.destroy()
      return Promise.all(ids.map((id) => h.result(id)))`)
    expect(results).toEqual(['cancelled', 'cancelled', 'cancelled'])
    expect(launched.messages.filter((m) => m.type === 'error')).toEqual([])
  })
})
