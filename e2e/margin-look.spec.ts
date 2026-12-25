// F-058: the Margin look (preview). Fixtures: outline.pdf, links.pdf (generated). e2e code has no
// DOM types: page-side code is a string.
import { expect, test, type Page } from '@playwright/test'
import { rm } from 'node:fs/promises'
import type { StorageNotice } from '../src/shared/ipc'
import { expectInnerSize, setContentSize, shownPages, waitRendered } from './helpers/book-spread'
import { openContents, outlinePdf } from './helpers/contents-panel'
import { launchApp, makeUserDataDir, type LaunchedApp } from './helpers/launch'
import {
  clickWebLink,
  dialogSnapshot,
  expectDialogClosed,
  expectDialogDrawn,
  expectDialogOpen,
  linkDialogRun,
  openLinksBook,
  openedUrls,
  sendLinkDialogInput,
  stubOpenExternal
} from './helpers/links'
import { htmlLook, rootTokens } from './helpers/look'
import { openPath, pushStorageNotice } from './helpers/open-book'
import { expectBlocked } from './helpers/saved'
import {
  chooseSetting,
  expectChecked,
  openSettingsWithButton,
  openSettingsWithKey,
  readSettingsFile,
  settingsDialog,
  settingsGroup,
  settingsRadio,
  toolbarLayout,
  writeSettingsFile,
  type RadioGroupName,
  type SettingsRadio
} from './helpers/settings'

/** Light ink, paper and control border, as computed styles. */
const INK = 'rgb(20, 23, 26)'
const PAPER = 'rgb(255, 255, 255)'
const CONTROL_BORDER = 'rgb(111, 115, 109)'
const NEXT = 'Atkinson Hyperlegible Next Variable'
const MONO = 'Atkinson Hyperlegible Mono Variable'

interface Styles {
  fontFamily: string
  fontSize: string
  color: string
  backgroundColor: string
  borderColor: string
  borderWidth: string
  borderStyle: string
  borderRadius: string
  boxShadow: string
  outlineStyle: string
  outlineWidth: string
  outlineOffset: string
  outlineColor: string
  width: number
  height: number
}

/** Computed styles and size of the element a page-side expression gives. */
function styles(window: Page, element: string): Promise<Styles> {
  return window.evaluate(`(() => {
    const el = ${element}
    if (!el) throw new Error('no element: ' + ${JSON.stringify(element)})
    const s = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    return { fontFamily: s.fontFamily, fontSize: s.fontSize, color: s.color, backgroundColor: s.backgroundColor,
      borderColor: s.borderColor, borderWidth: s.borderWidth, borderStyle: s.borderStyle, borderRadius: s.borderRadius,
      boxShadow: s.boxShadow, outlineStyle: s.outlineStyle, outlineWidth: s.outlineWidth,
      outlineOffset: s.outlineOffset, outlineColor: s.outlineColor, width: r.width, height: r.height }
  })()`) as Promise<Styles>
}
const q = (selector: string): string => `document.querySelector(${JSON.stringify(selector)})`

/** Whether a font face of this family has really loaded (a family name in CSS proves nothing). */
const fontLoaded = (family: string): string =>
  `Array.from(document.fonts).some((f) => f.family.replace(/["']/g, '') === ${JSON.stringify(family)} && f.status === 'loaded')`

test.describe('Margin look', () => {
  const launches: LaunchedApp[] = []
  const folders: string[] = []
  test.afterEach(async () => {
    for (const launched of launches.splice(0).reverse()) await launched.close({ keepUserData: true })
    for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true })
  })

  async function launch(userDataDir: string): Promise<LaunchedApp> {
    const launched = await launchApp({ userDataDir })
    launches.push(launched)
    return launched
  }
  async function seeded(settings: Record<string, unknown>): Promise<string> {
    const userDataDir = await makeUserDataDir()
    folders.push(userDataDir)
    await writeSettingsFile(userDataDir, { schemaVersion: 1, ...settings })
    return userDataDir
  }
  async function launchMargin(settings: Record<string, unknown> = {}): Promise<LaunchedApp> {
    const launched = await launch(await seeded({ theme: 'light', look: 'margin', ...settings }))
    await expect.poll(() => htmlLook(launched.window), { message: 'the saved look is Margin' }).toBe('margin')
    return launched
  }
  async function closeSettings(window: Page): Promise<void> {
    await window.keyboard.press('Escape')
    await expect(settingsDialog(window)).toBeHidden()
  }

  // Catches: an option that is missing, a choice that waits for a restart, one that is not saved or
  // drops the other settings, and a window painted in another look's colour before the page loads.
  test('F058_AC1_chooseMarginAndRestart', async () => {
    test.setTimeout(120_000)
    const userDataDir = await seeded({ theme: 'sepia', defaultZoom: 'fit-width' })
    const first = await launch(userDataDir)
    const { window } = first
    await expect.poll(() => htmlLook(window)).toBe('classic')
    await openSettingsWithButton(window)
    await expect(settingsGroup(window, 'Look').getByRole('radio')).toHaveCount(3)
    for (const name of ['Classic', 'Japanese', 'Margin (preview)'] as const) {
      await expect(settingsRadio(window, 'Look', name)).toBeVisible()
    }
    await expectChecked(window, 'Look', 'Classic')

    // Timed inside the page, so the test tool's own delay is not counted.
    await window.evaluate(`(() => {
      const t = (window.__lookTiming = { chosen: null, drawn: null })
      document.addEventListener('change', () => { t.chosen ??= performance.now() }, true)
      new MutationObserver(() => {
        if (document.documentElement.getAttribute('data-look') === 'margin') t.drawn ??= performance.now()
      }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-look'] })
    })()`)
    await chooseSetting(window, 'Look', 'Margin (preview)')
    await expect.poll(() => htmlLook(window), { timeout: 2000 }).toBe('margin')
    const timing = (await window.evaluate('window.__lookTiming')) as { chosen: number; drawn: number }
    expect(timing.drawn - timing.chosen, 'Margin is drawn within 200 ms').toBeLessThan(200)
    expect((await rootTokens(window, ['--bg']))['--bg']).toBe('#d8cdb4')

    await expect.poll(async () => (await readSettingsFile(userDataDir))?.['look'], { timeout: 10_000 }).toBe('margin')
    const saved = await readSettingsFile(userDataDir)
    expect(saved?.['theme']).toBe('sepia')
    expect(saved?.['defaultZoom']).toBe('fit-width')
    await first.close({ keepUserData: true })
    launches.pop()

    const second = await launch(userDataDir)
    await expect.poll(() => htmlLook(second.window)).toBe('margin')
    const background = await second.app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.getBackgroundColor()
    )
    expect(background?.toLowerCase()).toBe('#d8cdb4')
    await openSettingsWithButton(second.window)
    await expectChecked(second.window, 'Look', 'Margin (preview)')
    await expectBlocked(second.app)
  })

  // Catches: a font named but not bundled or imported, page numbers left in the text font, round or
  // shadowed controls, and Margin's font or shape leaking into Classic.
  test('F058_AC3_fontsCornersNoShadow', async () => {
    test.setTimeout(120_000)
    const { app, window } = await launchMargin()
    expect(await openPath(window, outlinePdf())).toBe('opened')
    await openContents(window)
    const body = await styles(window, 'document.body')
    expect(body.fontSize).toBe('15px')
    // F-061: no toolbar in Margin; a Contents row is a button in the text font.
    const open = q('[data-testid="contents-row-button"]')
    expect((await styles(window, open)).fontFamily).toContain(NEXT)
    expect((await styles(window, q('[data-testid="indicator-page"]'))).fontFamily).toContain(MONO)
    for (const family of [NEXT, MONO]) {
      await expect.poll(() => window.evaluate(fontLoaded(family)), { message: `${family} is loaded` }).toBe(true)
    }

    for (const element of [q('nav[aria-label="Tools"] button[aria-label="Search"]'), q('[data-testid="page-indicator"]')]) {
      const button = await styles(window, element)
      expect(button.borderRadius, element).toBe('4px')
      expect(button.boxShadow, element).toBe('none')
    }
    expect((await styles(window, q('[data-testid="contents-panel"]'))).boxShadow).toBe('none')

    await openSettingsWithKey(window)
    for (const element of [q('#settings-search-site'), q('dialog[open]')]) {
      const box = await styles(window, element)
      expect(box.borderRadius, element).toBe('4px')
      expect(box.boxShadow, element).toBe('none')
    }
    await chooseSetting(window, 'Look', 'Classic')
    await expect.poll(async () => (await styles(window, 'document.body')).fontFamily).toContain('Nunito')
    expect((await styles(window, 'document.body')).fontFamily).not.toContain('Atkinson')
    await expectBlocked(app)
  })

  // Catches: a chosen value filled with ink (it looks like a button), a frame that doesn't follow
  // the choice, radios replaced or removed (no arrow keys), and controls at their old heights.
  test('F058_AC4_chosenIsFramedNotFilled', async () => {
    test.setTimeout(120_000)
    // Equal times: the time fields show, and it is never evening, whatever the clock says.
    const { window } = await launchMargin({ eveningTheme: 'dark', eveningFrom: '03:00', eveningTo: '03:00' })
    await openSettingsWithButton(window)

    const choice = (group: RadioGroupName, name: SettingsRadio): Promise<Styles> =>
      settingsRadio(window, group, name).evaluate((radio) => {
        const el = (radio as unknown as { closest(s: string): never }).closest('label')
        const page = globalThis as unknown as {
          getComputedStyle(e: unknown): Styles
        }
        const s = page.getComputedStyle(el)
        const r = (el as unknown as { getBoundingClientRect(): { width: number; height: number } }).getBoundingClientRect()
        return {
          color: s.color,
          backgroundColor: s.backgroundColor,
          borderColor: s.borderColor,
          borderWidth: s.borderWidth,
          borderStyle: s.borderStyle,
          width: r.width,
          height: r.height
        } as Styles
      })
    async function expectFramed(group: RadioGroupName, chosen: SettingsRadio, others: SettingsRadio[]) {
      await expectChecked(window, group, chosen)
      await expect.poll(async () => (await choice(group, chosen)).borderColor, { message: group }).toBe(INK)
      const framed = await choice(group, chosen)
      expect(framed.borderWidth, `${group}: ${chosen}`).toBe('2px')
      expect(framed.borderStyle, `${group}: ${chosen}`).toBe('solid')
      expect(framed.backgroundColor, `${group}: ${chosen} is paper, not filled`).toBe(PAPER)
      expect(framed.color).toBe(INK)
      expect(framed.height, `${group}: ${chosen}`).toBe(36)
      for (const other of others) {
        const plain = await choice(group, other)
        expect(plain.borderColor, `${group}: ${other} is not framed`).toBe(CONTROL_BORDER)
        expect(plain.borderWidth, `${group}: ${other}`).toBe('1px')
        expect(plain.backgroundColor, `${group}: ${other}`).toBe(PAPER)
        expect(plain.color, `${group}: ${other}`).toBe(INK)
        expect(plain.height, `${group}: ${other}`).toBe(36)
      }
    }

    await expectFramed('Theme', 'Light', ['Sepia', 'Dark'])
    await expectFramed('Evening theme', 'Dark', ['Off', 'Sepia'])
    await expectFramed('Look', 'Margin (preview)', ['Classic', 'Japanese'])
    await expectFramed('Default zoom', 'Fit spread', ['Fit width'])
    await expectFramed('Default reading direction', 'Left to right', ['Right to left'])
    await expectFramed('Read text on scanned pages', 'Automatically', ['Off'])

    for (const selector of ['#settings-search-site', '#settings-evening-from', '#settings-evening-to']) {
      expect((await styles(window, q(selector))).height, selector).toBe(36)
    }
    const buttons = (await window.evaluate(`Array.from(document.querySelectorAll('dialog[open] button'))
      .map((b) => ({ name: b.textContent.trim(), height: b.getBoundingClientRect().height }))
      .filter((b) => b.height > 0)`)) as Array<{ name: string; height: number }>
    expect(buttons.map((b) => b.name)).toContain('Close')
    for (const button of buttons) expect(button.height, button.name).toBe(36)

    // Arrow keys and a click still choose, and the frame follows.
    await settingsRadio(window, 'Default zoom', 'Fit spread').focus()
    await window.keyboard.press('ArrowRight')
    await expectFramed('Default zoom', 'Fit width', ['Fit spread'])
    await settingsRadio(window, 'Default reading direction', 'Right to left').click()
    await expectFramed('Default reading direction', 'Right to left', ['Left to right'])
  })

  // Catches: the old solid ring, a ring drawn on the invisible radio (a keyboard reader sees
  // nothing), a ring that replaces the chosen frame, and an ink ring in Dark.
  test('F058_AC5_stitchedFocusRing', async () => {
    test.setTimeout(120_000)
    const { window } = await launchMargin()
    expect(await openPath(window, outlinePdf())).toBe('opened')

    // F-061: the Margin look's buttons are in the rail, the first stop of Tab.
    const inToolbar = `!!document.activeElement.closest('nav[aria-label="Tools"]') && document.activeElement.tagName === 'BUTTON'`
    for (let i = 0; i < 10; i++) {
      await window.keyboard.press('Tab')
      if (await window.evaluate(inToolbar)) break
    }
    expect(await window.evaluate(inToolbar), 'Tab reaches a rail button').toBe(true)
    const button = await styles(window, 'document.activeElement')
    expect(button.outlineStyle).toBe('dashed')
    expect(button.outlineWidth).toBe('2px')
    expect(button.outlineOffset).toBe('2px')
    expect(button.outlineColor).toBe(INK)

    await openSettingsWithKey(window)
    await window.keyboard.press('Tab')
    await window.keyboard.press('Shift+Tab')
    await expect(settingsRadio(window, 'Theme', 'Light')).toBeFocused()
    const ringed = `document.activeElement.closest('label')`
    const light = await styles(window, ringed)
    expect(light.outlineStyle).toBe('dashed')
    expect(light.outlineWidth).toBe('2px')
    expect(light.outlineOffset).toBe('2px')
    expect(light.outlineColor).toBe(INK)
    expect(light.borderWidth, 'the chosen frame stays under the ring').toBe('2px')
    expect(light.borderColor).toBe(INK)

    await window.keyboard.press('ArrowRight')
    await window.keyboard.press('ArrowRight')
    await expectChecked(window, 'Theme', 'Dark')
    await expect.poll(async () => (await styles(window, ringed)).outlineColor).toBe('rgb(255, 255, 255)')
    expect((await styles(window, ringed)).outlineStyle).toBe('dashed')
  })

  // Catches: a toast or question left in the old style, a Dismiss that lost its name or stopped
  // closing, a question view without the look or the font, and a filled or unfocused Cancel.
  test('F058_AC6_slipMessageAndLinkQuestion', async () => {
    test.setTimeout(180_000)
    const launched = await launchMargin()
    const { app, window } = launched
    const notice: StorageNotice = {
      kind: 'save-failed',
      file: 'highlights.json',
      message: "Your highlights couldn't be saved. Check that the disk isn't full."
    }
    await pushStorageNotice(app, notice)
    const toast = window.getByTestId('toast')
    await expect(toast).toHaveCount(1)
    const slip = await styles(window, q('[data-testid="toast"]'))
    expect(slip.width).toBe(320)
    expect(slip.borderWidth).toBe('1px')
    expect(slip.borderColor).toBe(INK)
    expect(slip.boxShadow).toBe('none')
    await expect(toast.locator(':scope > svg'), 'the tone icon').toBeVisible()
    const dismiss = toast.getByRole('button', { name: 'Dismiss', exact: true })
    await expect(dismiss.locator('svg'), 'Dismiss is an icon button').toBeVisible()
    const box = await dismiss.boundingBox()
    expect([box?.width, box?.height]).toEqual([36, 36])
    await dismiss.click()
    await expect(toast).toHaveCount(0)

    await stubOpenExternal(app)
    await openLinksBook(launched)
    await clickWebLink(launched)
    await expectDialogOpen(app, 'https://example.com/')
    await expectDialogDrawn(app)
    expect(await linkDialogRun(app, `document.documentElement.getAttribute('data-look')`)).toBe('margin')
    const question = await dialogSnapshot(app)
    expect(question.theme).toBe('light')
    expect(question.dialog?.width).toBe(440)
    expect(question.dialog?.border).toBe(INK)
    expect(question.dialog?.radius).toBe('4px')
    expect(question.focused).toBe('cancel')
    expect(question.cancel?.bg).toBe(PAPER)
    expect(question.open?.bg).toBe(INK)
    expect(
      await linkDialogRun(
        app,
        `(() => { const d = getComputedStyle(document.querySelector('[data-testid="link-dialog"]'));
          const c = getComputedStyle(document.querySelector('[data-choice="cancel"]'));
          return [d.borderTopWidth, d.boxShadow, c.borderTopWidth] })()`
      )
    ).toEqual(['1px', 'none', '1px'])
    await expect.poll(() => linkDialogRun(app, fontLoaded(NEXT)), { message: 'the font in the view' }).toBe(true)
    await sendLinkDialogInput(app, 'click-cancel')
    await expectDialogClosed(app)
    expect(await openedUrls(app)).toEqual([])
    await expectBlocked(app)
  })

  // Catches: Margin changing the panel's box, Classic not getting its boxes back, and a toolbar left
  // in Margin or a rail button out of the window or over its neighbour. Since F-059 the indicator row
  // and the pages differ in Margin by design (F059_AC1 proves their fit size); since F-061 the toolbar
  // is the rail, and the panel starts at the top.
  test('F058_AC7_nothingMoves', async () => {
    test.setTimeout(180_000)
    const { app, window } = await launch(await seeded({ theme: 'light' }))
    await setContentSize(app, 1280, 800)
    await expectInnerSize(window, 1280, 800)
    expect(await openPath(window, outlinePdf())).toBe('opened')
    await openContents(window)

    async function boxes() {
      const read = async () => ({
        frame: (await window.evaluate(`['header', '[data-overlay="indicator"]', '[data-testid="contents-panel"]',
          '[data-testid="book-view"]'].map((s) => { const el = document.querySelector(s)
          if (!el) return null
          const r = el.getBoundingClientRect()
          return [r.x, r.y, r.width, r.height].map(Math.round) })`)) as Array<number[] | null>,
        pages: (await shownPages(window)).map((p) => [p.page, ...[p.box.x, p.box.y, p.box.width, p.box.height].map(Math.round)])
      })
      await waitRendered(window, (await shownPages(window)).length)
      // Settled: the same boxes 300 ms apart (the fit follows the panel; nothing signals "done").
      let previous = ''
      await expect
        .poll(
          async () => {
            const now = JSON.stringify(await read())
            const same = now === previous
            previous = now
            return same
          },
          { intervals: [300] }
        )
        .toBe(true)
      return read()
    }
    async function choose(look: 'Classic' | 'Margin (preview)', value: string) {
      await openSettingsWithKey(window)
      await expect(settingsRadio(window, 'Look', look), `the Look group offers ${look}`).toHaveCount(1)
      await chooseSetting(window, 'Look', look)
      await closeSettings(window)
      await expect.poll(() => htmlLook(window), { timeout: 2000 }).toBe(value)
      await window.evaluate('document.fonts.ready.then(() => true)')
    }
    const widths = [1280, 900, 640]
    async function toolbars() {
      const found = []
      for (const width of widths) {
        await setContentSize(app, width, 800)
        await expectInnerSize(window, width, 800)
        found.push(await toolbarLayout(window))
      }
      await setContentSize(app, 1280, 800)
      await expectInnerSize(window, 1280, 800)
      return found
    }

    const classic = await boxes()
    const classicBars = await toolbars()
    await choose('Margin (preview)', 'margin')
    // frame: header, indicator row, Contents panel, reading area.
    const { frame } = await boxes()
    expect(frame[0], 'no toolbar in Margin').toBeNull()
    expect([frame[2]![0], frame[2]![1], frame[2]![2]], 'the panel: same x and width, from the top').toEqual([
      classic.frame[2]![0],
      0,
      classic.frame[2]![2]
    ])

    for (const width of widths) {
      await setContentSize(app, width, 800)
      await expectInnerSize(window, width, 800)
      const at = `at ${width} px`
      const rail = (await window.evaluate(`Array.from(document.querySelectorAll('nav[aria-label="Tools"] button'))
        .map((b) => { const r = b.getBoundingClientRect()
          return { label: b.getAttribute('aria-label'), left: r.left, right: r.right, top: r.top, bottom: r.bottom } })`)) as Array<{
        label: string
        left: number
        right: number
        top: number
        bottom: number
      }>
      expect(rail.map((b) => b.label), `${at}: every rail button`).toEqual(
        ['Library', 'Notebook', 'Search', 'Contents', 'Highlights', 'Bookmarks', 'View', 'Settings']
      )
      rail.forEach((a, i) => {
        expect(a.left, `${at}: ${a.label}`).toBeGreaterThanOrEqual(0)
        expect(a.right, `${at}: ${a.label}`).toBeLessThanOrEqual(56)
        expect(a.bottom, `${at}: ${a.label}`).toBeLessThanOrEqual(800)
        for (const b of rail.slice(i + 1)) {
          expect(a.bottom, `${at}: ${a.label} and ${b.label}`).toBeLessThanOrEqual(b.top + 0.5)
        }
      })
    }
    await setContentSize(app, 1280, 800)
    await expectInnerSize(window, 1280, 800)

    await choose('Classic', 'classic')
    expect(await boxes()).toEqual(classic)
    expect(await toolbars()).toEqual(classicBars)
  })
})
