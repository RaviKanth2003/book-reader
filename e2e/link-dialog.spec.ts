// F-028: the in-app link question (a separate locked-down view): look, focus, answers, and the
// page behind it staying dead while it is open (AC-1, AC-2, AC-5).
// e2e code has no DOM types: page-side code is a string, or reads through globalThis.
import { expect, test, type ElectronApplication } from '@playwright/test'
import { expectInnerSize, expectNoPageErrors, setContentSize } from './helpers/book-spread'
import { dialogCalls, stubOpenDialog } from './helpers/dialog'
import { generated } from './helpers/fixtures'
import { launchApp, requests, type LaunchedApp } from './helpers/launch'
import {
  clickWebLink,
  dialogSnapshot,
  expectCurrentPage,
  expectDialogClosed,
  expectDialogDrawn,
  expectDialogOpen,
  linkDialogKeyOnShow,
  linkDialogRun,
  linkDialogState,
  markFocusedElement,
  markedElementFocused,
  openedUrls,
  openLinksBook,
  pageOpenExternal,
  sendLinkDialogInput,
  stubOpenExternal,
  type DialogSnapshot
} from './helpers/links'
import { meaningOpens, meaningState, popupOf, selectByDrag } from './helpers/meaning'
import { getOpenBook, openPath } from './helpers/open-book'
import { readSettingsFile, settingsButton, settingsDialog } from './helpers/settings'
import { waitTextLayers } from './helpers/text-highlighter'
import { chooseTheme, type ThemeName } from './helpers/themes'
import { getZoom, scrollState } from './helpers/zoom'

const URL_EXAMPLE = 'https://example.com/'
const TITLE = 'Open this link in your browser?'

// Margin's tokens per theme (styles.css, F-058): a slip with an ink edge (--focus-ring), plus --scrim.
const TOKENS: Record<ThemeName, Record<string, string>> = {
  Light: {
    surfaceRaised: '#FFFFFF',
    border: '#14171A',
    text: '#14171A',
    surface: '#FFFFFF',
    accent: '#14171A',
    accentContrast: '#FFFFFF',
    focusRing: '#14171A',
    scrim: '#14171A66'
  },
  Sepia: {
    surfaceRaised: '#F3EAD3',
    border: '#2B2416',
    text: '#2B2416',
    surface: '#F3EAD3',
    accent: '#2B2416',
    accentContrast: '#F3EAD3',
    focusRing: '#2B2416',
    scrim: '#2B241666'
  },
  Dark: {
    surfaceRaised: '#000000',
    border: '#FFFFFF',
    text: '#D9D9D9',
    surface: '#000000',
    accent: '#D9D9D9',
    accentContrast: '#000000',
    focusRing: '#FFFFFF',
    scrim: '#00000099'
  }
}

interface Rgba {
  r: number
  g: number
  b: number
  a: number
}

function fromHex(hex: string): Rgba {
  const n = (i: number) => parseInt(hex.slice(i, i + 2), 16)
  return { r: n(1), g: n(3), b: n(5), a: hex.length === 9 ? n(7) / 255 : 1 }
}

function fromComputed(value: string | null): Rgba | null {
  const match = /^rgba?\(([^)]+)\)$/.exec((value ?? '').trim())
  if (match === null) return null
  const parts = match[1].split(/[\s,/]+/).filter((p) => p !== '')
  const [r, g, b] = parts.slice(0, 3).map(Number)
  const a = parts.length > 3 ? Number(parts[3]) : 1
  return { r, g, b, a }
}

/** What differs between the computed colour and the token's hex ('' when they match). */
function colorDiff(label: string, actual: string | null | undefined, hex: string): string {
  const got = fromComputed(actual ?? null)
  const want = fromHex(hex)
  if (
    got !== null &&
    got.r === want.r &&
    got.g === want.g &&
    got.b === want.b &&
    Math.abs(got.a - want.a) < 0.02
  ) {
    return ''
  }
  return `${label}: ${String(actual)} is not ${hex}`
}

function problems(snapshot: DialogSnapshot, t: Record<string, string>): string[] {
  const list = [
    colorDiff('dialog background', snapshot.dialog?.bg, t.surfaceRaised),
    colorDiff('dialog border', snapshot.dialog?.border, t.border),
    colorDiff('title colour', snapshot.titleColor, t.text),
    colorDiff('address background', snapshot.addressBox?.bg, t.surface),
    colorDiff('Open background', snapshot.open?.bg, t.accent),
    colorDiff('Open text', snapshot.open?.color, t.accentContrast),
    colorDiff('Cancel background', snapshot.cancel?.bg, t.surface),
    colorDiff('backdrop', snapshot.backdropBg, t.scrim)
  ]
  if (snapshot.dialog?.radius !== '4px') list.push(`dialog radius: ${String(snapshot.dialog?.radius)}`)
  return list.filter((p) => p !== '')
}

function focusRingProblems(
  button: { outlineWidth: string; outlineStyle: string; outlineColor: string } | null,
  ring: string
): string[] {
  if (button === null) return ['the focused button is missing']
  const list: string[] = []
  if (button.outlineWidth !== '2px') list.push(`outline width ${button.outlineWidth}`)
  if (button.outlineStyle !== 'dashed') list.push(`outline style ${button.outlineStyle}`)
  const diff = colorDiff('focus ring', button.outlineColor, ring)
  if (diff !== '') list.push(diff)
  return list
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The main window's content size and the dialog view's bounds (null while there is no view). */
function viewGeometry(app: ElectronApplication) {
  return app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    const content = win.getContentBounds()
    type Child = { webContents?: { getURL(): string }; getBounds(): { x: number; y: number; width: number; height: number } }
    const children = (win.contentView as unknown as { children: Child[] }).children
    const view = children.find((c) => (c.webContents?.getURL() ?? '').includes('link-dialog'))
    return {
      content: { width: content.width, height: content.height },
      view: view === undefined ? null : view.getBounds()
    }
  })
}

test.describe('in-app link question', () => {
  const launches: LaunchedApp[] = []
  const launch = async (): Promise<LaunchedApp> => {
    const launched = await launchApp()
    launches.push(launched)
    await stubOpenExternal(launched.app) // no browser can ever open
    await openLinksBook(launched)
    return launched
  }
  test.afterEach(async () => {
    for (const launched of launches.reverse()) await launched.close()
    launches.length = 0
  })

  test('F028_AC1_themedDialogFocusOrderAndLongAddress', async () => {
    test.setTimeout(240_000)
    const launched = await launch()
    const { app, window } = launched

    // Each choice is a change from the one before (the default is Light), so settings.json is written.
    for (const theme of ['Sepia', 'Dark', 'Light'] as const) {
      await chooseTheme(window, theme)
      await expect
        .poll(async () => (await readSettingsFile(launched.userDataDir))?.['theme'], { timeout: 15_000 })
        .toBe(theme.toLowerCase())

      await clickWebLink(launched)
      await expectDialogOpen(app, URL_EXAMPLE)
      await expectDialogDrawn(app)
      const t = TOKENS[theme]

      // Texts, in the app's own words.
      const first = await dialogSnapshot(app)
      expect(first.theme, `${theme}: <html data-theme> of the dialog view`).toBe(theme.toLowerCase())
      expect(first.title).toBe(TITLE)
      expect(first.address).toBe(URL_EXAMPLE)
      expect(first.buttons).toEqual(['Cancel', 'Open'])

      // Colours from the theme's tokens (retried: the dialog fades in over 150 ms).
      await expect
        .poll(async () => problems(await dialogSnapshot(app), t), { timeout: 5_000, message: `${theme} colours` })
        .toEqual([])

      // Focus is on Cancel; Tab goes Cancel -> Open -> Cancel, and the ring is drawn each time.
      await expect.poll(async () => (await linkDialogState(app)).focusedButton, { timeout: 5_000 }).toBe('cancel')
      await expect
        .poll(async () => focusRingProblems((await dialogSnapshot(app)).cancel, t.focusRing), { timeout: 5_000 })
        .toEqual([])
      await sendLinkDialogInput(app, 'tab')
      await expect.poll(async () => (await linkDialogState(app)).focusedButton, { timeout: 5_000 }).toBe('open')
      await expect
        .poll(async () => focusRingProblems((await dialogSnapshot(app)).open, t.focusRing), { timeout: 5_000 })
        .toEqual([])
      await sendLinkDialogInput(app, 'tab')
      await expect.poll(async () => (await linkDialogState(app)).focusedButton, { timeout: 5_000 }).toBe('cancel')
      await expect
        .poll(async () => focusRingProblems((await dialogSnapshot(app)).cancel, t.focusRing), { timeout: 5_000 })
        .toEqual([])

      await sendLinkDialogInput(app, 'click-cancel')
      await expectDialogClosed(app)
    }

    // A 2,048-character address: shown in full, no sideways overflow, the dialog inside the window.
    const long = `https://example.com/${'a'.repeat(2048 - URL_EXAMPLE.length)}`
    expect(long).toHaveLength(2048)
    expect(await pageOpenExternal(window, long)).toBe('shown')
    await expectDialogOpen(app, long)
    await expectDialogDrawn(app)
    const snapshot = await dialogSnapshot(app)
    expect(snapshot.address).toBe(long)
    const box = snapshot.addressBox
    expect(box, 'the address box exists').not.toBeNull()
    expect((box?.scrollWidth ?? 1) <= (box?.clientWidth ?? 0), 'the address does not overflow sideways').toBe(true)
    const dialog = snapshot.dialog
    expect(dialog, 'the dialog exists').not.toBeNull()
    expect(dialog?.left ?? -1).toBeGreaterThanOrEqual(0)
    expect(dialog?.top ?? -1).toBeGreaterThanOrEqual(0)
    expect((dialog?.left ?? 0) + (dialog?.width ?? 0)).toBeLessThanOrEqual(snapshot.viewport.width)
    expect((dialog?.top ?? 0) + (dialog?.height ?? 0)).toBeLessThanOrEqual(snapshot.viewport.height)
    await sendLinkDialogInput(app, 'click-cancel')
    await expectDialogClosed(app)

    expect(await openedUrls(app)).toEqual([])
    expect((await requests(app)).blocked).toEqual([])
    await expectNoPageErrors(launched)
  })

  test('F028_AC2_eachAnswerClosesAndOnlyOpenOpens', async () => {
    test.setTimeout(240_000)
    const launched = await launch()
    const { app, window } = launched

    /** Closing returns focus to the element the page had when the dialog was open. */
    const expectFocusBack = async (round: string) => {
      await expectDialogClosed(app)
      await expect
        .poll(() => markedElementFocused(window), { timeout: 5_000, message: `${round}: focus returns` })
        .toBe(true)
    }
    /** Opens the question from page script with the Settings button focused (a real element). */
    const openFromSettingsButton = async () => {
      await settingsButton(window).focus()
      expect(await markFocusedElement(window)).toBe('BUTTON')
      expect(await pageOpenExternal(window, URL_EXAMPLE)).toBe('shown')
      await expectDialogOpen(app, URL_EXAMPLE)
      await expectDialogDrawn(app)
    }

    // (1) the link click; after 400 ms "Open" opens it, once.
    await clickWebLink(launched)
    await expectDialogOpen(app, URL_EXAMPLE)
    await expectDialogDrawn(app)
    await markFocusedElement(window)
    await sleep(400)
    await sendLinkDialogInput(app, 'click-open')
    await expectFocusBack('Open')
    await expect.poll(() => openedUrls(app), { timeout: 5_000 }).toEqual([URL_EXAMPLE])

    // (2) Cancel at once, (3) Escape at once, (4) a click on the backdrop: nothing opens.
    await openFromSettingsButton()
    await sendLinkDialogInput(app, 'click-cancel')
    await expectFocusBack('Cancel')

    await openFromSettingsButton()
    await sendLinkDialogInput(app, 'escape')
    await expectFocusBack('Escape')

    await openFromSettingsButton()
    await sendLinkDialogInput(app, 'click-backdrop')
    await expectFocusBack('backdrop')

    // (5) Enter on the focused Cancel cancels.
    await openFromSettingsButton()
    await sleep(400)
    await expect.poll(async () => (await linkDialogState(app)).focusedButton, { timeout: 5_000 }).toBe('cancel')
    await sendLinkDialogInput(app, 'enter')
    await expectFocusBack('Enter on Cancel')
    await sleep(300)
    expect(await openedUrls(app), 'rounds 2 to 5 opened nothing').toEqual([URL_EXAMPLE])

    // (6) Enter opens only after the reader moved focus to "Open" with Tab.
    await openFromSettingsButton()
    await sleep(400)
    await sendLinkDialogInput(app, 'tab')
    await expect.poll(async () => (await linkDialogState(app)).focusedButton, { timeout: 5_000 }).toBe('open')
    await sendLinkDialogInput(app, 'enter')
    await expectFocusBack('Tab, Enter')
    await expect.poll(() => openedUrls(app), { timeout: 5_000 }).toEqual([URL_EXAMPLE, URL_EXAMPLE])
    await sleep(500)
    expect(await openedUrls(app)).toEqual([URL_EXAMPLE, URL_EXAMPLE])

    // Criterion 15: nothing blocked, and every allowed request is to the app's own files.
    const log = await requests(app)
    expect(log.blocked).toEqual([])
    expect(log.allowed.filter((u) => /^https?:/i.test(u))).toEqual([])
    await expectNoPageErrors(launched)
  })

  test('F028_AC5_pageInputBlockedDialogCentredClosesOnBookChange', async () => {
    test.setTimeout(240_000)
    const launched = await launch()
    const { app, window } = launched
    await stubOpenDialog(app, null) // Ctrl+O would show it: the recorder must stay empty

    // The question is open; every kind of input to the page behind it does nothing.
    await clickWebLink(launched)
    await expectDialogOpen(app, URL_EXAMPLE)
    await expectDialogDrawn(app)
    const zoomBefore = await getZoom(window)
    const scrollBefore = await scrollState(window)
    await expectCurrentPage(window, 1)

    for (const key of ['ArrowRight', 'PageDown', 'Control+=', 'Control+o', 'Control+,', 's', 'Shift+S']) {
      await window.keyboard.press(key)
    }
    await window.mouse.move(800, 450)
    await window.mouse.wheel(0, 600)
    await app.evaluate(({ BrowserWindow }) => {
      const contents = BrowserWindow.getAllWindows()[0].webContents
      contents.sendInputEvent({ type: 'keyDown', keyCode: 'Right' })
      contents.sendInputEvent({ type: 'keyUp', keyCode: 'Right' })
    })
    await sleep(500)

    expect((await getOpenBook(window))?.currentPage).toBe(1)
    expect(await getZoom(window)).toEqual(zoomBefore)
    expect(await scrollState(window)).toEqual(scrollBefore)
    expect(await dialogCalls(app), 'Ctrl+O opened no open dialog').toEqual([])
    await expect(settingsDialog(window)).toBeHidden()
    expect(await linkDialogState(app), 'the question is still open with its address').toMatchObject({
      open: true,
      url: URL_EXAMPLE
    })
    await sendLinkDialogInput(app, 'click-cancel')
    await expectDialogClosed(app)

    // F-036: `D` (the meaning key) with a word selected, so it has something to act on.
    await waitTextLayers(window, [1])
    await selectByDrag(window, 1, 'Contents')
    expect(await pageOpenExternal(window, URL_EXAMPLE)).toBe('shown')
    await expectDialogOpen(app, URL_EXAMPLE)
    await window.keyboard.press('d')
    await window.keyboard.press('Shift+D')
    await app.evaluate(({ BrowserWindow }) => {
      const contents = BrowserWindow.getAllWindows()[0].webContents
      contents.sendInputEvent({ type: 'keyDown', keyCode: 'D' })
      contents.sendInputEvent({ type: 'keyUp', keyCode: 'D' })
    })
    await sleep(500)
    await expect(popupOf(window), 'D opened no meaning popup').toHaveCount(0)
    expect((await meaningState(window)).open).toBe(false)
    expect(await meaningOpens(app), 'D did not read the dictionary').toBe(0)
    await sendLinkDialogInput(app, 'click-cancel')
    await expectDialogClosed(app)
    // With the question closed the same key works on the same word.
    await selectByDrag(window, 1, 'Contents')
    await window.keyboard.press('d')
    await expect(popupOf(window)).toBeVisible({ timeout: 15_000 })
    await window.keyboard.press('Escape') // the popup
    await expect(popupOf(window)).toHaveCount(0)
    await window.keyboard.press('Escape') // the selection

    // Something that does happen: with the question closed the same keys work.
    await window.keyboard.press('Control+o')
    await expect.poll(async () => (await dialogCalls(app)).length, { timeout: 5_000 }).toBe(1)
    await window.keyboard.press('ArrowRight')
    await expect.poll(async () => (await getOpenBook(window))?.currentPage, { timeout: 5_000 }).toBeGreaterThan(1)
    await window.keyboard.press('Home')
    await expectCurrentPage(window, 1)

    // A key pressed in the same tick the question shows reaches the page not at all.
    await linkDialogKeyOnShow(app, 'Right')
    await clickWebLink(launched)
    await expectDialogOpen(app, URL_EXAMPLE)
    await sleep(500)
    expect((await getOpenBook(window))?.currentPage, 'the key of the same tick did nothing').toBe(1)
    await sendLinkDialogInput(app, 'click-cancel')
    await expectDialogClosed(app)

    // Resize, maximize and full screen: the view covers the content and the dialog stays centred.
    const expectCentred = async (what: string) => {
      await expect
        .poll(
          async () => {
            const geometry = await viewGeometry(app)
            if (geometry.view === null) return 'no view'
            const { x, y, width, height } = geometry.view
            if (x !== 0 || y !== 0 || width !== geometry.content.width || height !== geometry.content.height) {
              return `view ${x},${y} ${width}x${height} vs content ${geometry.content.width}x${geometry.content.height}`
            }
            const snapshot = await dialogSnapshot(app)
            const d = snapshot.dialog
            if (d === null) return 'no dialog'
            const dx = Math.abs(d.left + d.width / 2 - snapshot.viewport.width / 2)
            const dy = Math.abs(d.top + d.height / 2 - snapshot.viewport.height / 2)
            return dx <= 1 && dy <= 1 ? 'ok' : `dialog centre is off by ${dx}, ${dy}`
          },
          { timeout: 10_000, message: `${what}: the dialog stays centred` }
        )
        .toBe('ok')
    }
    await clickWebLink(launched)
    await expectDialogOpen(app, URL_EXAMPLE)
    await expectDialogDrawn(app)
    await expectCentred('at start')

    await setContentSize(app, 900, 640)
    await expectInnerSize(window, 900, 640)
    await expectCentred('after resizing')

    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].maximize())
    await expect
      .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMaximized()))
      .toBe(true)
    await expectCentred('after maximizing')

    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setFullScreen(true))
    await expect
      .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen()))
      .toBe(true)
    await expectCentred('in full screen')

    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setFullScreen(false))
    await expect
      .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen()))
      .toBe(false)
    await expectCentred('after leaving full screen')

    // Another book opens: the question closes, and nothing opens.
    expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
    await expectDialogClosed(app)
    expect((await getOpenBook(window))?.fileName).toBe('two-pages.pdf')

    // The page reloads: the question closes too.
    expect(await pageOpenExternal(window, URL_EXAMPLE)).toBe('shown')
    await expectDialogOpen(app, URL_EXAMPLE)
    await window.reload()
    await window.waitForLoadState('load')
    await expectDialogClosed(app)

    expect(await openedUrls(app)).toEqual([])
    expect((await requests(app)).blocked).toEqual([])
    // The view is gone, so nothing can be read from it any more.
    await expect(linkDialogRun(app, '1')).rejects.toThrow()
  })
})
