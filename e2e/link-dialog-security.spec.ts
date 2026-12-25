// F-028 security: page script can't answer or change the link question (AC-3), and a refused
// address never shows one (AC-4). e2e code has no DOM types: page-side code is a string.
import { expect, test } from '@playwright/test'
import { stubOpenDialog } from './helpers/dialog'
import { launchApp, logLines, logText, requests, type LaunchedApp } from './helpers/launch'
import {
  clickWebLink,
  dialogSnapshot,
  expectDialogClosed,
  expectDialogDrawn,
  expectDialogOpen,
  linkDialogRun,
  linkDialogState,
  openedUrls,
  openLinksBook,
  pageOpenExternal,
  sendLinkDialogInput,
  stubOpenExternal
} from './helpers/links'

const URL_EXAMPLE = 'https://example.com/'
const URL_OTHER = 'https://other.example/'
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

test.describe('link question security', () => {
  const launches: LaunchedApp[] = []
  test.afterEach(async () => {
    for (const launched of launches.reverse()) await launched.close()
    launches.length = 0
  })
  const launch = async (): Promise<LaunchedApp> => {
    const launched = await launchApp()
    launches.push(launched)
    await stubOpenExternal(launched.app) // no browser can ever open
    return launched
  }

  test('F028_AC3_pageScriptCannotAnswerOrChangeTheQuestion', async () => {
    test.setTimeout(180_000)
    const launched = await launch()
    const { app, window } = launched
    await openLinksBook(launched)
    // Main's own dialogs are answered "cancelled", so page script can't reach a real one.
    await stubOpenDialog(app, null)
    await app.evaluate(() => {
      const hook = (
        globalThis as unknown as {
          __bookReaderMainTest: { setFolderDialogResult(p: null): void; setNextSavePath(p: null): void }
        }
      ).__bookReaderMainTest
      hook.setFolderDialogResult(null)
      hook.setNextSavePath(null)
    })

    await clickWebLink(launched)
    await expectDialogOpen(app, URL_EXAMPLE)
    await expectDialogDrawn(app)

    // Page script calls every function the preload exposes (junk, or a path main refuses), then
    // asks for a different address, and looks for the dialog's own API.
    const report = (await window.evaluate(`(async () => {
      const api = window.bookReader
      const names = Object.keys(api).filter((n) => typeof api[n] === 'function' && n !== 'openExternal')
      const args = [['C:\\\\Windows\\\\win.ini', {}], [42, null], [undefined, 'x']]
      const settle = (p) => Promise.race([Promise.resolve(p).catch(() => 'error'), new Promise((r) => setTimeout(() => r('timeout'), 2000))])
      let called = 0
      for (const name of names) {
        for (const a of args) {
          try { await settle(api[name](...a)) } catch (e) { /* refused is fine */ }
          called++
        }
      }
      let other = null
      try { other = await settle(api.openExternal('https://other.example/')) } catch (e) { other = 'threw' }
      return { names: names.length, called, other, linkQuestion: typeof window.linkQuestion }
    })()`)) as { names: number; called: number; other: unknown; linkQuestion: string }
    expect(report.names, 'the preload exposes functions').toBeGreaterThan(10)
    expect(report.other, 'a second address while the question is open').toBe('rejected')
    expect(report.linkQuestion, "the dialog's API is not in the main page").toBe('undefined')

    // F-035: searchWeb is in the sweep above (junk arguments), and with valid arguments while the
    // question is open it rejects and opens nothing.
    const search = (await window.evaluate(`(async () => {
      const api = window.bookReader
      if (typeof api.searchWeb !== 'function') return 'missing'
      try { await api.searchWeb('valid words', 'google'); return 'opened' } catch (e) { return 'rejected' }
    })()`)) as string
    expect(search, 'searchWeb with valid arguments while the question is open').toBe('rejected')

    // F-036: lookupMeaning is in the sweep above (junk arguments, so it is refused or answers data only);
    // the sweep only proves something if the function is there.
    const lookup = (await window.evaluate(`typeof window.bookReader.lookupMeaning`)) as string
    expect(lookup, 'lookupMeaning is exposed by the preload (and so was in the sweep)').toBe('function')

    // F-039: setBookmarks is in the sweep above (junk arguments); a valid call while the question is
    // open saves like setBookDirection does and leaves the question and its address as they were.
    const bookmarks = (await window.evaluate(`(async () => {
      const api = window.bookReader
      if (typeof api.setBookmarks !== 'function') return 'missing'
      const key = globalThis.__bookReaderTest.getHighlights().bookKey
      try { await api.setBookmarks(key, [1], true); return 'saved' } catch (e) { return 'rejected' }
    })()`)) as string
    expect(bookmarks, 'setBookmarks is exposed by the preload (and so was in the sweep)').toBe('saved')

    await sleep(500)
    expect(await openedUrls(app)).toEqual([])
    expect(await linkDialogState(app)).toMatchObject({ open: true, url: URL_EXAMPLE })
    expect((await dialogSnapshot(app)).address).toBe(URL_EXAMPLE)

    // The view is locked down: sandbox, context isolation, no node, a CSP without wasm.
    const prefs = await app.evaluate(({ webContents }) => {
      const view = webContents.getAllWebContents().find((w) => w.getURL().includes('link-dialog'))
      if (view === undefined) return null
      // Electron's typings omit getLastWebPreferences; the method exists.
      return (view as unknown as { getLastWebPreferences(): Record<string, unknown> }).getLastWebPreferences()
    })
    expect(prefs, 'the dialog view exists').not.toBeNull()
    expect(prefs?.sandbox).toBe(true)
    expect(prefs?.contextIsolation).toBe(true)
    expect(prefs?.nodeIntegration).toBeFalsy()
    const csp = (await dialogSnapshot(app)).csp
    expect(csp, 'the dialog page has a CSP').not.toBeNull()
    expect(csp).not.toContain('wasm-unsafe-eval')

    // Cancel; with the dialog closed, page script can ask (it shows), but nothing opens.
    await sendLinkDialogInput(app, 'click-cancel')
    await expectDialogClosed(app)
    expect(await pageOpenExternal(window, URL_OTHER)).toBe('shown')
    await expectDialogOpen(app, URL_OTHER)
    await sleep(500)
    expect(await openedUrls(app)).toEqual([])
    await sendLinkDialogInput(app, 'click-cancel')
    await expectDialogClosed(app)
    expect(await openedUrls(app)).toEqual([])
    expect((await requests(app)).blocked).toEqual([])
  })

  test('F028_AC4_badUrlsThroughPreloadShowNoDialog', async () => {
    test.setTimeout(120_000)
    const launched = await launch()
    const { app, window } = launched

    const inputs: Array<{ value: unknown; secret: string }> = [
      { value: 'file:///C:/Windows/win.ini', secret: 'win.ini' },
      { value: 'javascript:alert(1)', secret: 'alert(1)' },
      { value: 'mailto:a@b.c', secret: 'a@b.c' },
      { value: 'https://u:p@example.com/', secret: 'u:p@' },
      { value: 42, secret: '' },
      { value: null, secret: '' },
      { value: `https://example.com/${'a'.repeat(2100)}`, secret: 'aaaaaaaaaaaaaaaaaaaa' }
    ]
    for (const { value } of inputs) {
      expect(await pageOpenExternal(window, value), String(value).slice(0, 30)).toBe('rejected')
      expect((await linkDialogState(app)).open, 'no dialog for a refused address').toBe(false)
    }
    expect(await openedUrls(app)).toEqual([])
    const lines = await logLines(launched, '[link]')
    expect(lines).toHaveLength(inputs.length)
    const text = await logText(launched)
    for (const { secret } of inputs) {
      if (secret !== '') expect(text, secret).not.toContain(secret)
    }

    // A valid request shows; a second valid one while it is open is refused, the first stays.
    expect(await pageOpenExternal(window, URL_EXAMPLE)).toBe('shown')
    await expectDialogOpen(app, URL_EXAMPLE)
    expect(await pageOpenExternal(window, URL_OTHER)).toBe('rejected')
    expect(await linkDialogState(app)).toMatchObject({ open: true, url: URL_EXAMPLE })
    expect(await linkDialogRun(app, `1 + 1`)).toBe(2)
    await sendLinkDialogInput(app, 'click-cancel')
    await expectDialogClosed(app)
    expect(await openedUrls(app)).toEqual([])
    expect((await requests(app)).blocked).toEqual([])
  })
})
