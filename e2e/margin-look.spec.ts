// F-058: the Margin look (preview). Fixtures: outline.pdf, links.pdf (generated). e2e code has no
// DOM types: page-side code is a string.
import { expect, test, type Page } from '@playwright/test'
import { rm } from 'node:fs/promises'
import type { StorageNotice } from '../src/shared/ipc'
import { expectInnerSize, setContentSize } from './helpers/book-spread'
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
import { htmlLook } from './helpers/look'
import { openPath, pushStorageNotice } from './helpers/open-book'
import { expectBlocked } from './helpers/saved'
import {
  writeSettingsFile,
  type RadioGroupName,
  type SettingsRadio
} from './helpers/settings'
import {
  hasFrame,
  openSurfaceWithButton,
  openSurfaceWithKey,
  settingsScreen,
  surfaceGroup,
  surfaceRadio
} from './helpers/settings-screen'

/** Light ink, paper and control border, as computed styles. */
const INK = 'rgb(20, 23, 26)'
const PAPER = 'rgb(255, 255, 255)'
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
  // Catches: a font named but not bundled or imported, page numbers left in the text font, round or
  // shadowed controls.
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

    await openSurfaceWithKey(window)
    await expect(settingsScreen(window)).toBeVisible()
    for (const element of [q('#settings-search-site'), q('[data-settings-screen] [data-setting="data"]')]) {
      const box = await styles(window, element)
      expect(box.borderRadius, element).toBe('4px')
      expect(box.boxShadow, element).toBe('none')
    }
    await expectBlocked(app)
  })

  // Catches: a chosen value filled with ink (it looks like a button), a frame that doesn't follow
  // the choice, radios replaced or removed (no arrow keys), separate boxes of their own widths
  // instead of one 300 px group of equal parts, and controls at their old heights.
  // (F-064 AC-4: the groups are on the Settings screen, not in a dialog.)
  test('F058_AC4_chosenIsFramedNotFilled', async () => {
    test.setTimeout(120_000)
    // Equal times: the time fields show, and it is never evening, whatever the clock says.
    const { window } = await launchMargin({ eveningTheme: 'dark', eveningFrom: '03:00', eveningTo: '03:00' })
    await openSurfaceWithButton(window)
    await expect(settingsScreen(window)).toBeVisible()

    const part = (group: RadioGroupName, name: SettingsRadio) =>
      surfaceRadio(window, group, name).locator('xpath=ancestor::label[1]')
    async function expectFramed(group: RadioGroupName, chosen: SettingsRadio, others: SettingsRadio[]) {
      await expect(surfaceRadio(window, group, chosen)).toBeChecked()
      await expect.poll(() => hasFrame(part(group, chosen), INK), { message: `${group}: ${chosen} is framed` }).toBe(true)
      const box = await surfaceGroup(window, group).locator('[data-ui="choices"]').boundingBox()
      expect([box?.width, box?.height], `${group}: one 300 x 36 control`).toEqual([300, 36])
      const widths: number[] = []
      for (const name of [chosen, ...others]) {
        const label = part(group, name)
        await expect(label, `${group}: ${name}`).not.toHaveCSS('background-color', INK)
        await expect(label, `${group}: ${name}`).toHaveCSS('color', INK)
        const size = (await label.boundingBox())!
        expect(size.height, `${group}: ${name}`).toBeGreaterThanOrEqual(32)
        expect(size.height, `${group}: ${name}`).toBeLessThanOrEqual(36)
        widths.push(size.width)
        if (name !== chosen) {
          expect(await hasFrame(label, INK), `${group}: ${name} is not framed`).toBe(false)
        }
      }
      expect(Math.max(...widths) - Math.min(...widths), `${group}: equal parts`).toBeLessThanOrEqual(2)
    }

    await expectFramed('Theme', 'Light', ['Sepia', 'Dark'])
    await expectFramed('Evening theme', 'Dark', ['Off', 'Sepia'])
    await expectFramed('Default zoom', 'Fit spread', ['Fit width'])
    await expectFramed('Default reading direction', 'Left to right', ['Right to left'])
    await expectFramed('Read text on scanned pages', 'Automatically', ['Off'])

    for (const selector of ['#settings-search-site', '#settings-evening-from', '#settings-evening-to']) {
      expect((await styles(window, q(selector))).height, selector).toBe(36)
    }
    const buttons = (await window.evaluate(`Array.from(document.querySelectorAll('[data-settings-screen] button'))
      .map((b) => ({ name: b.textContent.trim(), height: b.getBoundingClientRect().height }))
      .filter((b) => b.height > 0)`)) as Array<{ name: string; height: number }>
    expect(buttons.map((b) => b.name)).toContain('Back up…')
    expect(buttons.map((b) => b.name)).not.toContain('Close')
    for (const button of buttons) expect(button.height, button.name).toBe(36)

    // Arrow keys and a click still choose, and the frame follows.
    await surfaceRadio(window, 'Default zoom', 'Fit spread').focus()
    await window.keyboard.press('ArrowRight')
    await expectFramed('Default zoom', 'Fit width', ['Fit spread'])
    await surfaceRadio(window, 'Default reading direction', 'Right to left').click()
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

    await openSurfaceWithKey(window)
    await window.keyboard.press('Tab')
    await window.keyboard.press('Shift+Tab')
    await expect(surfaceRadio(window, 'Theme', 'Light')).toBeFocused()
    const ringed = `document.activeElement.closest('label')`
    const light = await styles(window, ringed)
    expect(light.outlineStyle).toBe('dashed')
    expect(light.outlineWidth).toBe('2px')
    expect(light.outlineOffset).toBe('2px')
    expect(light.outlineColor).toBe(INK)
    const lightPart = surfaceRadio(window, 'Theme', 'Light').locator('xpath=ancestor::label[1]')
    expect(await hasFrame(lightPart, INK, false), 'the chosen frame stays under the ring').toBe(true)

    await window.keyboard.press('ArrowRight')
    await window.keyboard.press('ArrowRight')
    await expect(surfaceRadio(window, 'Theme', 'Dark')).toBeChecked()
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

  // Catches: a panel of another width or place, and a toolbar left in Margin or a rail button out of
  // the window or over its neighbour. F059_AC1 proves the pages' fit size; since F-061 the toolbar is
  // the rail, and the panel starts at the top.
  test('F058_AC7_nothingMoves', async () => {
    test.setTimeout(180_000)
    const { app, window } = await launch(await seeded({ theme: 'light' }))
    await setContentSize(app, 1280, 800)
    await expectInnerSize(window, 1280, 800)
    expect(await openPath(window, outlinePdf())).toBe('opened')
    await openContents(window)

    // F-063: the panel stands on the left, beside the rail.
    await expect(window.locator('header'), 'no toolbar in Margin').toHaveCount(0)
    const panel = window.getByTestId('contents-panel')
    await expect(panel).toBeVisible()
    const box = (await panel.boundingBox())!
    expect([box.x, box.y, box.width].map(Math.round), 'the panel: beside the rail, 320 px, from the top').toEqual([56, 0, 320])

    for (const width of [1280, 900, 640]) {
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
        ['Library', 'Notebook', 'Search', 'Contents', 'Highlights', 'Bookmarks', 'Margin notes', 'View', 'Settings']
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
  })
})
