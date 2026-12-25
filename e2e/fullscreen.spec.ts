// F-041: fullscreen reading. The test window is quiet (C-005): main never asks Windows for a real
// fullscreen window here (unit-tested in src/main/ipc/window-ipc.test.ts); everything the page
// does is tested for real.
// e2e code has no DOM types: page-side code is a string, or goes through globalThis casts.
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { backButton, goToAndWait, sendKey, altLeft } from './helpers/back-after-jump'
import { bookmarksPanel, closeBookmarks, expectPages, expectRibbon, ribbon } from './helpers/bookmarks'
import {
  expectInnerSize,
  expectShown,
  setContentSize,
  shownPages,
  waitRendered
} from './helpers/book-spread'
import { closeContents, contentsButton, contentsPanel } from './helpers/contents-panel'
import { generated } from './helpers/fixtures'
import {
  ENTER_LABEL,
  LEAVE_LABEL,
  NOTHING,
  TOAST,
  armClock,
  controls,
  elapsed,
  enterFullscreen,
  expectControls,
  expectFullscreen,
  expectHidden,
  expectSeen,
  focusOnAControl,
  fullscreen,
  htmlFullscreen,
  innerSize,
  pointerToMiddle,
  seen,
  takesClicks
} from './helpers/fullscreen'
import { launchApp, logLines, requests, type LaunchedApp } from './helpers/launch'
import {
  clickLink,
  clickWebLink,
  expectDialogClosed,
  expectDialogDrawn,
  expectDialogOpen,
  openLinksBook,
  sendLinkDialogInput,
  stubOpenExternal
} from './helpers/links'
import { libraryButton, libraryState } from './helpers/library'
import { blur, forwardKey, setDirection } from './helpers/navigation'
import { drawnHighlights, noteBox, noteEditor, selectHighlight } from './helpers/highlight-notes'
import { meaningButton, popupOf, selectByDrag } from './helpers/meaning'
import { getOpenBook, openPath, setCurrentPage, setReadDelay, toastTexts } from './helpers/open-book'
import { readSession } from './helpers/reopen'
import { setWindowBounds, windowState } from './helpers/saved'
import {
  openSettingsWithKey,
  settingsButton,
  settingsClose,
  settingsDialog,
  settingsRadio,
  toolbarLayout
} from './helpers/settings'
import { dragAcross, getHighlightSelection, highlightTextSpec, waitTextBoxes, waitTextLayers } from './helpers/text-highlighter'
import { THEME_NAMES, chooseTheme, tokenValue } from './helpers/themes'
import { getZoom, spreadBox, zoomToPercent } from './helpers/zoom'
import { contrastRatio } from '../src/renderer/src/lib/contrast'

const launches: LaunchedApp[] = []

async function launch(options?: Parameters<typeof launchApp>[0]): Promise<LaunchedApp> {
  const launched = await launchApp(options)
  launches.push(launched)
  return launched
}

/** A 1280 x 800 window with `file` open on the spread `pages`, drawn. */
async function openAt(launched: LaunchedApp, file: string, pages: number[]): Promise<Page> {
  const { app, window } = launched
  await setContentSize(app, 1280, 800)
  await expectInnerSize(window, 1280, 800)
  expect(await openPath(window, generated(file))).toBe('opened')
  if (pages[0] !== 1) await setCurrentPage(window, pages[0]!)
  await expectShown(window, pages)
  await waitRendered(window, pages.length)
  return window
}

const header = (window: Page) => window.locator('header').first()
const pill = (window: Page) => window.getByTestId('page-indicator')
const previous = (window: Page) => window.getByRole('button', { name: 'Previous spread', exact: true })
const next = (window: Page) => window.getByRole('button', { name: 'Next spread', exact: true })
const bar = (window: Page) => window.getByRole('slider', { name: 'Position in book', exact: true })
const enterButton = (window: Page) => window.getByRole('button', { name: ENTER_LABEL, exact: true })
const leaveButton = (window: Page) => window.getByRole('button', { name: LEAVE_LABEL, exact: true })
const goToInput = (window: Page) => window.getByRole('textbox', { name: 'Go to page' })
const currentPage = async (window: Page) => (await getOpenBook(window))?.currentPage

/** For "nothing happens" checks only: there is no state to wait for. */
const settle = (window: Page, ms = 500) => window.waitForTimeout(ms)

const menuState = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow, Menu }) => ({
    menu: Menu.getApplicationMenu() === null,
    bar: BrowserWindow.getAllWindows()[0]?.isMenuBarVisible() ?? null
  }))

test.describe('fullscreen reading', () => {
  test.afterEach(async () => {
    for (const launched of launches.reverse()) await launched.close()
    launches.length = 0
  })

  // Catches: no toggle, a repeat that toggles, modifiers ignored, a toast on every entry or one
  // that never closes, a reloaded page that doesn't ask main for the state.
  test('F041_AC1_keyButtonEscapeToggle', async () => {
    test.setTimeout(180_000)
    const launched = await launch()
    const { app } = launched
    const window = await openAt(launched, 'outline.pdf', [1])
    const bounds = await windowState(app)

    await expect(enterButton(window), 'the toolbar button').toHaveCount(1)
    await expect(enterButton(window)).toHaveAttribute('aria-pressed', 'false')
    await expect(enterButton(window)).toHaveAttribute('title', ENTER_LABEL)
    const layout = await toolbarLayout(window)
    const labels = [...layout.items].sort((a, b) => a.left - b.left).map((item) => item.label)
    expect(labels.slice(-2), 'right end of the toolbar, before Settings').toEqual([ENTER_LABEL, 'Settings (Ctrl+,)'])
    const box = await enterButton(window).boundingBox()
    expect([box?.width, box?.height]).toEqual([32, 32])
    expect(await fullscreen(window)).toBe(false)
    expect(await htmlFullscreen(window)).toBe(false)
    await expect(enterButton(window).locator('svg')).toHaveClass(/lucide-maximize\b/)

    // The toast: shown on the first entry, closes by itself after 10 s.
    await window.evaluate(`(() => {
      const log = { shown: null, gone: null }
      globalThis.__f041Toast = log
      const check = () => {
        const there = Array.from(document.querySelectorAll('[data-testid="toast"] p'))
          .some((p) => p.textContent === ${JSON.stringify(TOAST)})
        if (there && log.shown === null) log.shown = performance.now()
        if (!there && log.shown !== null && log.gone === null) log.gone = performance.now()
      }
      new MutationObserver(check).observe(document.body, { subtree: true, childList: true })
    })()`)
    await enterFullscreen(window)
    expect(await htmlFullscreen(window)).toBe(true)
    await expect.poll(() => toastTexts(window)).toEqual([TOAST])
    await expect(window.getByTestId('toast'), 'an info toast').toHaveAttribute('data-tone', 'info')
    await expect(leaveButton(window).locator('svg')).toHaveClass(/lucide-minimize\b/)
    await expect(leaveButton(window)).toHaveAttribute('aria-pressed', 'true')
    await expect(leaveButton(window)).toHaveAttribute('title', LEAVE_LABEL)
    await expect.poll(() => toastTexts(window), { timeout: 15_000 }).toEqual([])
    const lasted = (await window.evaluate(`globalThis.__f041Toast.gone - globalThis.__f041Toast.shown`)) as number
    expect(lasted, 'the toast closes after 10 s').toBeGreaterThanOrEqual(9_500)
    expect(lasted).toBeLessThanOrEqual(13_000)

    // F11 leaves; the window is as it was.
    await window.keyboard.press('F11')
    await expectFullscreen(window, false)
    expect(await htmlFullscreen(window)).toBe(false)
    await expect(enterButton(window)).toHaveCount(1)
    expect(await windowState(app)).toEqual(bounds)

    // A held key is one toggle; Ctrl, Alt, Shift or Meta with F11 is nothing.
    for (const over of [{ repeat: true }, { ctrlKey: true }, { altKey: true }, { shiftKey: true }, { metaKey: true }]) {
      await sendKey(window, { key: 'F11', ...over })
    }
    await settle(window)
    expect(await fullscreen(window)).toBe(false)
    expect((await sendKey(window, { key: 'F11' })).prevented, 'the key is the app’s').toBe(true)
    await expectFullscreen(window, true)
    await sendKey(window, { key: 'F11', repeat: true })
    await settle(window)
    expect(await fullscreen(window)).toBe(true)
    expect(await toastTexts(window), 'no second toast').toEqual([])

    // Escape with nothing else to do leaves; in a normal window it does nothing.
    await blur(window)
    await window.keyboard.press('Escape')
    await expectFullscreen(window, false)
    await window.keyboard.press('Escape')
    await settle(window)
    expect(await fullscreen(window)).toBe(false)

    // The button does both.
    await enterButton(window).click()
    await expectFullscreen(window, true)
    await window.mouse.move(640, 10)
    await leaveButton(window).click()
    await expectFullscreen(window, false)
    expect(await windowState(app)).toEqual(bounds)
    expect(await toastTexts(window)).toEqual([])

    // A reloaded page asks main: it is still fullscreen, and the toast is not repeated.
    await enterFullscreen(window)
    await window.reload()
    await window.waitForFunction(() => '__bookReaderTest' in globalThis)
    await expectFullscreen(window, true)
    expect(await htmlFullscreen(window)).toBe(true)
    await expect(leaveButton(window)).toHaveCount(1)
    await window.keyboard.press('F11')
    await expectFullscreen(window, false)
    await window.keyboard.press('F11')
    await expectFullscreen(window, true)
    await settle(window)
    expect(await toastTexts(window), 'once per app session').not.toContain(TOAST)
  })

  // Catches: controls that stay, are removed or still take clicks, a relayout when they return,
  // a wrong wait, an area still inset for the arrows and the row.
  test('F041_AC2_controlsStepBackPagesStay', async () => {
    test.setTimeout(180_000)
    const launched = await launch()
    const window = await openAt(launched, 'outline.pdf', [2, 3])
    await goToAndWait(window, '2', 5) // page label "2" is page 5: a Back target
    await enterFullscreen(window)
    await expectControls(window, NOTHING)
    const { width, height } = await innerSize(window)

    await expectHidden(header(window), 'the toolbar')
    await expectHidden(pill(window), 'the page indicator')
    await expectHidden(backButton(window), 'the Back button')
    await expectHidden(ribbon(window), 'the ribbon')
    await expectHidden(previous(window), 'the previous arrow')
    await expectHidden(next(window), 'the next arrow')
    expect(await window.getByTestId('book-view').boundingBox(), 'the reading area is the whole window').toEqual({
      x: 0,
      y: 0,
      width,
      height
    })
    // A hidden control is not in the way of what is under the pointer.
    for (const [what, target] of [
      ['Open', window.getByRole('button', { name: /^Open/ }).first()],
      ['the indicator', pill(window)],
      ['the arrow', next(window)]
    ] as const) {
      expect(await takesClicks(target), `${what} takes no click while hidden`).toBe(false)
    }
    // The mouse pointer is not hidden (Decisions 3).
    expect(
      await window.evaluate(`getComputedStyle(document.elementFromPoint(innerWidth / 2, innerHeight / 2)).cursor`)
    ).not.toBe('none')
    await waitRendered(window, 2)
    const pages = (await shownPages(window)).map((p) => p.box)

    /** Moves into a zone; `selector` is visible within 200 ms; returns to the middle and times the hide. */
    const zone = async (x: number, y: number, selector: string, shown: Partial<typeof NOTHING>) => {
      await armClock(window, 'pointermove', selector, 'shown')
      await window.mouse.move(x, y)
      expect(await elapsed(window), `visible within 200 ms at ${x},${y}`).toBeLessThanOrEqual(200)
      await expectControls(window, { ...NOTHING, ...shown })
      expect((await shownPages(window)).map((p) => p.box), 'the pages do not move').toEqual(pages)
    }
    const back = async (selector: string) => {
      // Fully faded in first, so the clock below sees the start of the fade out.
      await expect.poll(async () => (await seen(window.locator(selector).first())).opacity).toBeGreaterThan(0.6)
      await armClock(window, 'pointermove', selector, 'fading')
      await pointerToMiddle(window)
      const ms = await elapsed(window)
      expect(ms, 'still there before 1,500 ms').toBeGreaterThanOrEqual(1_450)
      expect(ms, 'gone soon after').toBeLessThanOrEqual(3_000)
      await expectControls(window, NOTHING)
      expect((await shownPages(window)).map((p) => p.box)).toEqual(pages)
    }

    await zone(width / 2, 10, 'header', { toolbar: true })
    await expectSeen(header(window), 'the toolbar')
    await expectHidden(pill(window), 'the page indicator')
    await back('header')

    await zone(300, height - 10, '[data-testid="page-indicator"]', { indicator: true })
    await expectSeen(pill(window), 'the page indicator')
    await expectSeen(backButton(window), 'the Back button')
    await expectSeen(ribbon(window), 'the ribbon')
    await expectSeen(bar(window), 'the position bar')
    await expectHidden(header(window), 'the toolbar')
    await back('[data-testid="page-indicator"]')

    await zone(30, height / 2, 'button[aria-label="Previous spread"]', { arrowStart: true })
    await expectSeen(previous(window), 'the previous arrow')
    await expectHidden(next(window), 'the next arrow')
    // The strip itself takes no click: only the arrow does.
    const underStrip = await window.evaluate(
      `!!document.elementFromPoint(10, 200).closest('[data-testid="book-view"]')`
    )
    expect(underStrip, 'a click in the strip reaches the page').toBe(true)
    await pointerToMiddle(window)
    await expectControls(window, NOTHING)

    await zone(width - 30, height / 2, 'button[aria-label="Next spread"]', { arrowEnd: true })
    await expectSeen(next(window), 'the next arrow')

    // Leaving restores the normal layout.
    await pointerToMiddle(window)
    await window.keyboard.press('F11')
    await expectFullscreen(window, false)
    await expectSeen(header(window), 'the toolbar')
    await expectSeen(pill(window), 'the page indicator')
    await expect
      .poll(async () => (await window.getByTestId('book-view').boundingBox())?.x)
      .toBe(80)
    await settle(window, 2_500)
    await expectSeen(header(window), 'the toolbar in a normal window')
  })

  // Catches: a focused control that is invisible, focus held after a mouse click or given back to
  // a control on close, keys dead while hidden, a jump that shows everything or nothing, arrows
  // not mirrored in RTL.
  test('F041_AC3_keyboardAndOpenThings_bothDirections', async () => {
    test.setTimeout(480_000)
    for (const direction of ['ltr', 'rtl'] as const) {
      const launched = await launch()
      const ltr = direction === 'ltr'
      const window = await openAt(launched, ltr ? 'outline.pdf' : 'rtl.pdf', [2, 3])
      await setDirection(window, direction)
      await expectPages(window, [])
      // A Back target: outline.pdf's label "3" is page 6; rtl.pdf has no labels.
      await goToAndWait(window, ltr ? '3' : '7', ltr ? 6 : 7)
      await enterFullscreen(window)
      await expectControls(window, NOTHING)
      const { width, height } = await innerSize(window)

      // Tab: whatever gets the focus is visible, and stays.
      const visited = new Set<string>()
      for (let i = 0; i < 40 && visited.size < 3; i++) {
        await window.keyboard.press('Tab')
        const kind = (await window.evaluate(`(() => {
          const el = document.activeElement
          if (el.closest('header')) return 'toolbar'
          if (el.matches('[data-testid="page-indicator"]')) return 'indicator'
          if (/spread$/.test(el.getAttribute('aria-label') || '')) return 'arrow'
          return null
        })()`)) as string | null
        if (kind === null) continue
        visited.add(kind)
        const focused = window.locator(':focus')
        await expect(window.locator(':focus-visible'), `${direction}: a focus ring`).toHaveCount(1)
        await expectSeen(focused, `${direction}: the focused control (${kind})`)
      }
      expect([...visited].sort(), `${direction}: Tab reaches all three`).toEqual(['arrow', 'indicator', 'toolbar'])
      await settle(window, 2_500) // longer than the hide wait: focus holds it
      await expectSeen(window.locator(':focus'), `${direction}: still visible while focused`)
      await blur(window)
      await expectControls(window, NOTHING)

      // A control clicked with the mouse is not held by its focus.
      await window.mouse.move(width - 40, height / 2)
      await expectControls(window, { ...NOTHING, [ltr ? 'arrowEnd' : 'arrowStart']: true })
      await (ltr ? next(window) : previous(window)).click()
      await pointerToMiddle(window)
      await expectControls(window, NOTHING)

      // Page, wheel and zoom keys act; nothing shows.
      const turns: Array<[string, () => Promise<void>]> = [
        ['the arrow key', () => window.keyboard.press(forwardKey(direction))],
        ['PageUp', () => window.keyboard.press('PageUp')],
        ['PageDown', () => window.keyboard.press('PageDown')],
        ['the wheel', () => window.mouse.wheel(0, -100)]
      ]
      await setCurrentPage(window, 4)
      for (const [what, act] of turns) {
        const before = await currentPage(window)
        await blur(window)
        await act()
        await expect.poll(() => currentPage(window), { message: `${direction}: ${what}` }).not.toBe(before)
        await settle(window, 300)
        expect(await controls(window), `${direction}: after ${what}`).toEqual(NOTHING)
      }
      await expect.poll(async () => (await getZoom(window)).percent).not.toBeNull()
      const percent = (await getZoom(window)).percent
      await window.keyboard.press('Control+=')
      await expect.poll(async () => (await getZoom(window)).percent).not.toBe(percent)
      await settle(window, 300)
      expect(await controls(window), `${direction}: after Ctrl+=`).toEqual(NOTHING)
      await window.keyboard.press('Control+0')

      // B and Alt+Left show the indicator row alone, for 1,500 ms.
      await setCurrentPage(window, 4)
      for (const [what, press] of [
        ['B', () => window.keyboard.press('b')],
        ['Alt+Left', () => altLeft(window)]
      ] as const) {
        await blur(window)
        await expectControls(window, NOTHING)
        const before = await currentPage(window)
        await armClock(window, 'keydown', '[data-testid="page-indicator"]', 'fading')
        await press()
        await expectControls(window, { ...NOTHING, indicator: true }, 1_000)
        await expectHidden(header(window), `${direction}: the toolbar after ${what}`)
        if (what === 'B') await expectRibbon(window, true)
        else await expect.poll(() => currentPage(window)).not.toBe(before)
        const ms = await elapsed(window)
        expect(ms, `${direction}: ${what} row time`).toBeGreaterThanOrEqual(1_450)
        expect(ms, `${direction}: ${what} row time`).toBeLessThanOrEqual(3_000)
        await expectControls(window, NOTHING)
      }

      // The five open-something keys.
      const things = [
        { key: 'Control+g', panel: window.getByTestId('go-to-page'), close: async () => {
          await window.keyboard.press('Escape')
        } },
        { key: 'Control+f', panel: window.getByTestId('search-box'), close: async () => {
          await window.keyboard.press('Escape')
        } },
        { key: 'Control+Shift+C', panel: contentsPanel(window), close: async () => {
          await closeContents(window).focus()
          await window.keyboard.press('Escape')
        } },
        { key: 'Control+Shift+H', panel: window.getByTestId('highlights-panel'), close: async () => {
          await window.keyboard.press('Control+Shift+H')
        } },
        { key: 'Control+Shift+B', panel: bookmarksPanel(window), close: async () => {
          await closeBookmarks(window).focus()
          await window.keyboard.press('Escape')
        } }
      ]
      for (const thing of things) {
        const what = `${direction}: ${thing.key}`
        await blur(window)
        await expectControls(window, NOTHING)
        await window.keyboard.press(thing.key)
        await expect(thing.panel, `${what} opens`).toBeVisible()
        await expectControls(window, { ...NOTHING, toolbar: true, indicator: true })
        await settle(window, 2_000) // longer than the hide wait: the open thing holds them
        expect(await controls(window), `${what}: stays`).toEqual({ ...NOTHING, toolbar: true, indicator: true })
        await expectSeen(header(window), `${what}: the toolbar`)
        if (thing.key === 'Control+f') {
          expect(await takesClicks(thing.panel.locator('input')), 'the toolbar does not cover the search box').toBe(true)
        }
        if (thing.key === 'Control+Shift+C') {
          expect(await takesClicks(closeContents(window)), 'the toolbar does not cover the panel').toBe(true)
          await expect(contentsButton(window)).toHaveCount(1)
        }
        if (thing.key === 'Control+Shift+H') {
          // The side strips are the reading area's, which the panel narrows: the right one is left of it.
          const panelBox = (await thing.panel.boundingBox())!
          await window.mouse.move(panelBox.x - 30, height / 2)
          await expectControls(window, { toolbar: true, indicator: true, arrowStart: !ltr, arrowEnd: ltr })
          await pointerToMiddle(window)
        }
        await thing.close()
        await expect(thing.panel, `${what} closes`).toHaveCount(0)
        await expect.poll(() => focusOnAControl(window), { message: `${what}: focus after closing` }).toBe(false)
        await expectControls(window, NOTHING)
        await expectHidden(header(window), `${what}: the toolbar after closing`)
        await expectHidden(pill(window), `${what}: the row after closing`)
        expect(await fullscreen(window), `${what}: still fullscreen`).toBe(true)
      }
    }
  })

  // Catches: a mouse-clicked control that keeps its focus, so the next key makes it :focus-visible
  // and holds it over the page for good. No blur() between the click and the keys, on purpose.
  test('F041_AC3_clickThenKeyHoldsNothing_bothDirections', async () => {
    test.setTimeout(300_000)
    for (const direction of ['ltr', 'rtl'] as const) {
      const launched = await launch()
      const ltr = direction === 'ltr'
      const window = await openAt(launched, ltr ? 'outline.pdf' : 'rtl.pdf', [2, 3])
      await setDirection(window, direction)
      await expectPages(window, [])

      const keysAfterAClick = async (clicked: string) => {
        await pointerToMiddle(window)
        await expectControls(window, NOTHING)
        for (const key of [forwardKey(direction), 'PageDown']) {
          const what = `${direction}: ${key} after a click on ${clicked}`
          const before = await currentPage(window)
          await window.keyboard.press(key)
          await expect.poll(() => currentPage(window), { message: what }).not.toBe(before)
          await settle(window, 2_500) // longer than the hide wait: nothing may hold a control
          expect(await controls(window), what).toEqual(NOTHING)
          await expectHidden(header(window), `${what}: the toolbar`)
        }
      }

      // The click that starts fullscreen.
      await enterButton(window).click()
      await expectFullscreen(window, true)
      await keysAfterAClick('the fullscreen button')

      // A page arrow, clicked while reading (the one on the right edge).
      const { width, height } = await innerSize(window)
      await setCurrentPage(window, 2)
      await window.mouse.move(width - 40, height / 2)
      await expectControls(window, { ...NOTHING, [ltr ? 'arrowEnd' : 'arrowStart']: true })
      const beforeArrow = await currentPage(window)
      await (ltr ? next(window) : previous(window)).click()
      await expect.poll(() => currentPage(window)).not.toBe(beforeArrow)
      await keysAfterAClick('a page arrow')
    }
  })

  // Catches: only B and Alt+Left showing the row, a jump through a page's link showing nothing.
  test('F041_AC3_jumpShowsTheRowAlone', async () => {
    test.setTimeout(180_000)
    const launched = await launch()
    const { window } = launched
    await openLinksBook(launched)
    await enterFullscreen(window)
    await expectControls(window, NOTHING)
    const before = await currentPage(window)
    await clickLink(launched, 1, 0)
    await expect.poll(() => currentPage(window)).not.toBe(before)
    await expectControls(window, { ...NOTHING, indicator: true }, 1_000)
    await expectControls(window, NOTHING)
  })

  // Catches: the meaning popup or a note editor not holding the controls, F11 swallowed by the note editor.
  test('F041_AC3_meaningAndNoteEditorHoldTheControls', async () => {
    test.setTimeout(180_000)
    const spec = await highlightTextSpec()
    const launched = await launch()
    const window = await openAt(launched, 'highlight-text.pdf', [2, 3])
    await waitTextLayers(window, [2, 3])
    await enterFullscreen(window)
    await expectControls(window, NOTHING)
    const shown = { ...NOTHING, toolbar: true, indicator: true }

    await selectByDrag(window, 2, spec.sentences.S1.text.split(' ').slice(0, 2).join(' '))
    await meaningButton(window).click()
    await expect(popupOf(window)).toBeVisible()
    await pointerToMiddle(window)
    await settle(window, 2_000) // longer than the hide wait: the popup holds them
    expect(await controls(window), 'the meaning popup').toEqual(shown)
    await window.keyboard.press('Escape')
    await expect(popupOf(window)).toHaveCount(0)
    await expectControls(window, NOTHING)

    await window.keyboard.press('1')
    await expect.poll(async () => (await drawnHighlights(window, 2)).length).toBe(1)
    const [made] = await drawnHighlights(window, 2)
    await selectHighlight(window, 2, made!.id)
    await window.keyboard.press('n')
    await expect(noteBox(window)).toBeFocused()
    await pointerToMiddle(window)
    await settle(window, 2_000)
    expect(await controls(window), 'the note editor').toEqual(shown)
    await window.keyboard.press('F11')
    await expectFullscreen(window, false)
    await window.keyboard.press('F11')
    await expectFullscreen(window, true)
    await expect(noteEditor(window)).toBeVisible()
  })

  // Catches: Escape with focus on the page closing go-to, or not reaching its last step.
  test('F041_AC4_escapeFromThePageLeavesGoToOpen', async () => {
    const launched = await launch()
    const window = await openAt(launched, 'two-pages.pdf', [1])
    await enterFullscreen(window)
    await window.keyboard.press('Control+g')
    await expect(goToInput(window)).toBeFocused()
    await blur(window)
    await window.keyboard.press('Escape')
    await expectFullscreen(window, false)
    await expect(window.getByTestId('go-to-page'), 'go-to stays open').toBeVisible()
  })

  // Catches: Escape leaving fullscreen while go-to, a selection, the library or Settings still has
  // the press; F11 swallowed by a dialog or a text input; F11 acting under the link question.
  test('F041_AC4_escapeOrder', async () => {
    test.setTimeout(240_000)
    const spec = await highlightTextSpec()
    const launched = await launch()
    const window = await openAt(launched, 'highlight-text.pdf', [2, 3])
    await waitTextLayers(window, [2, 3])

    // A normal window: Escape never enters.
    await window.keyboard.press('Escape')
    await settle(window)
    expect(await fullscreen(window)).toBe(false)

    await enterFullscreen(window)
    await window.keyboard.press('Control+g')
    await expect(goToInput(window)).toBeFocused()
    // F11 works inside a text input, and go-to stays.
    await window.keyboard.press('F11')
    await expectFullscreen(window, false)
    await window.keyboard.press('F11')
    await expectFullscreen(window, true)
    await expect(goToInput(window)).toBeVisible()
    // A text selection with go-to open. Focus then goes to go-to's own button (its input would
    // drop the selection), so go-to has the first press.
    await dragAcross(window, 2, await waitTextBoxes(window, 2, spec.sentences.S1.text))
    await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('text')
    await window.getByTestId('go-to-page').getByRole('button').first().focus()

    await window.keyboard.press('Escape')
    await expect(window.getByTestId('go-to-page'), 'first Escape closes go-to').toHaveCount(0)
    await settle(window)
    expect((await getHighlightSelection(window)).selection, 'the selection stays').toBe('text')
    expect(await fullscreen(window)).toBe(true)
    await window.keyboard.press('Escape')
    await expect.poll(async () => (await getHighlightSelection(window)).selection, { message: 'second Escape' }).toBeNull()
    await settle(window)
    expect(await fullscreen(window)).toBe(true)
    await window.keyboard.press('Escape')
    await expectFullscreen(window, false)

    // The library over a book is closed first.
    await enterFullscreen(window)
    await window.keyboard.press('Control+l')
    await expect.poll(async () => (await libraryState(window)).shown).toBe(true)
    await window.keyboard.press('Escape')
    await expect.poll(async () => (await libraryState(window)).shown).toBe(false)
    await settle(window)
    expect(await fullscreen(window)).toBe(true)
    await window.keyboard.press('F11')
    await expectFullscreen(window, false)

    // Settings open: F11 toggles, Escape closes Settings first.
    await openSettingsWithKey(window)
    await window.keyboard.press('F11')
    await expectFullscreen(window, true)
    await expect(settingsDialog(window)).toBeVisible()
    await settle(window, 2_000)
    expect(await controls(window)).toEqual({ ...NOTHING, toolbar: true, indicator: true })
    await window.keyboard.press('Escape')
    await expect(settingsDialog(window)).toBeHidden()
    await settle(window)
    expect(await fullscreen(window), 'the press closed Settings only').toBe(true)
    await expect.poll(() => focusOnAControl(window)).toBe(false)
    await pointerToMiddle(window)
    await expectControls(window, NOTHING)
    await window.keyboard.press('Escape')
    await expectFullscreen(window, false)

    // The link question: F11 does nothing, its Escape is its own.
    const links = await launch()
    await stubOpenExternal(links.app)
    await openLinksBook(links)
    await enterFullscreen(links.window)
    await clickWebLink(links)
    await expectDialogOpen(links.app)
    await expectDialogDrawn(links.app)
    await sendKey(links.window, { key: 'F11' })
    await settle(links.window)
    expect(await fullscreen(links.window), 'F11 under the question').toBe(true)
    await sendLinkDialogInput(links.app, 'escape')
    await expectDialogClosed(links.app)
    await settle(links.window)
    expect(await fullscreen(links.window)).toBe(true)
    await links.window.keyboard.press('F11')
    await expectFullscreen(links.window, false)
  })

  // Catches: controls hidden on the empty window, the Library or while loading; no toggle with no book.
  test('F041_AC5_otherScreensKeepToolbar', async () => {
    test.setTimeout(180_000)
    const launched = await launch()
    const { app, window } = launched
    await setContentSize(app, 1280, 800)
    await expectInnerSize(window, 1280, 800)

    // A normal start shows the Library (D20). With no book it is the screen: Ctrl+L can't close it.
    await expect.poll(async () => (await libraryState(window)).shown, { timeout: 15_000 }).toBe(true)
    await enterFullscreen(window)
    await settle(window, 2_500) // longer than the hide wait
    await expectSeen(header(window), 'the toolbar with no book open')
    expect((await controls(window))?.toolbar).toBe(true)
    await leaveButton(window).click()
    await expectFullscreen(window, false)
    await enterButton(window).click()
    await expectFullscreen(window, true)

    await pointerToMiddle(window)
    await blur(window)
    expect(await openPath(window, generated('outline.pdf'))).toBe('opened')
    await expectControls(window, NOTHING)
    await expectHidden(header(window), 'the toolbar over the book')

    await window.keyboard.press('Control+l')
    await expect.poll(async () => (await libraryState(window)).shown).toBe(true)
    await expect(libraryButton(window)).toHaveAttribute('aria-pressed', 'true')
    await settle(window, 2_500)
    await expectSeen(header(window), 'the toolbar on the Library')
    await expect(leaveButton(window), 'the button is on every screen').toBeVisible()
    await window.keyboard.press('Control+l')
    await blur(window)
    await expectControls(window, NOTHING)

    // While another book loads.
    await setReadDelay(app, 5_000)
    const opening = openPath(window, generated('two-pages.pdf'))
    await expect(window.getByTestId('loading-indicator')).toBeVisible()
    await settle(window, 2_500)
    await expect(window.getByTestId('loading-indicator'), 'still loading').toBeVisible()
    await expectSeen(header(window), 'the toolbar while a book loads')
    expect(await opening).toBe('opened')
    await expectControls(window, NOTHING)

    // A second launch with a PDF opens it in the fullscreen window, which stays fullscreen.
    await setReadDelay(app, 0)
    await app.evaluate(({ app: host }, path) => {
      host.emit('second-instance', {}, ['electron', path], '')
    }, generated('outline.pdf'))
    await expect.poll(async () => (await getOpenBook(window))?.pageCount).not.toBe(2)
    await settle(window)
    expect(await fullscreen(window)).toBe(true)
  })

  // Catches: the page's own Fullscreen API used or allowed, a menu bar, a title in the log, a
  // flag passed on unchecked.
  test('F041_AC6_windowStaysTheAppsOwn', async () => {
    const launched = await launch()
    const { app } = launched
    const window = await openAt(launched, 'two-pages.pdf', [1])
    await enterFullscreen(window)

    expect(await menuState(app)).toEqual({ menu: true, bar: false })
    expect(await window.evaluate(`document.fullscreenElement === null`)).toBe(true)
    // With a user gesture, so only the permission rule can refuse it.
    await window.evaluate(`addEventListener('click', () => {
      globalThis.__f041Api = 'asked'
      document.documentElement.requestFullscreen().then(
        () => { globalThis.__f041Api = 'allowed' },
        () => { globalThis.__f041Api = 'refused' }
      )
    }, { once: true })`)
    await window.mouse.click(640, 400)
    await expect.poll(() => window.evaluate(`globalThis.__f041Api`), { message: 'the click asked' }).toBeDefined()
    // Electron never settles the promise of a denied request, so there is no state to wait for. An
    // allowed one resolves well within this time and sets fullscreenElement.
    await settle(window, 1_000)
    expect(await window.evaluate(`globalThis.__f041Api`), 'not granted').not.toBe('allowed')
    expect(await window.evaluate(`document.fullscreenElement === null`)).toBe(true)

    const bad = await window.evaluate(
      `window.bookReader.setFullscreen('yes').then(() => 'resolved', () => 'rejected')`
    )
    expect(bad).toBe('rejected')
    expect(await fullscreen(window)).toBe(true)

    await window.keyboard.press('F11')
    await expectFullscreen(window, false)
    await expect.poll(async () => (await logLines(launched, '[window] fullscreen on')).length).toBe(1)
    await expect.poll(async () => (await logLines(launched, '[window] fullscreen off')).length).toBe(1)
    for (const line of await logLines(launched, 'fullscreen')) expect(line).not.toContain('two-pages')

    const log = await requests(app)
    expect(log.blocked).toEqual([])
    expect(log.allowed.filter((url) => /^https?:/i.test(url))).toEqual([])
  })

  // Catches: fullscreen bounds saved on quit, or fullscreen remembered.
  test('F041_AC7_quitInFullscreenKeepsNormalBounds', async () => {
    const first = await launch()
    const bounds = { x: 100, y: 80, width: 1000, height: 700 }
    await setWindowBounds(first.app, bounds)
    expect(await openPath(first.window, generated('two-pages.pdf'))).toBe('opened')
    await enterFullscreen(first.window)
    await settle(first.window, 1_000) // AC-7: "wait 1 s"
    await first.close({ keepUserData: true })
    expect((await readSession(first.userDataDir))?.['window']).toEqual({ ...bounds, maximized: false })

    const second = await launch({ userDataDir: first.userDataDir })
    // D20: a normal start reopens no book; the start has ended once the Library shows.
    await expect.poll(async () => (await libraryState(second.window)).shown, { timeout: 15_000 }).toBe(true)
    await settle(second.window)
    expect(await fullscreen(second.window), 'still not fullscreen once the start has ended').toBe(false)
    expect(await htmlFullscreen(second.window)).toBe(false)
  })

  // Catches: the state not saved on entering, or a quiet test window asked to go really fullscreen.
  test('F041_AC7_stateSavedOnEnteringAndQuietWindowNeverAsked', async () => {
    const launched = await launch()
    const { app, window, userDataDir } = launched
    const bounds = { x: 100, y: 80, width: 1000, height: 700 }
    const savedWindow = async () => (await readSession(userDataDir))?.['window']
    await setWindowBounds(app, bounds)
    expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
    // The move's own save is over, so only entering can write the next one.
    await expect.poll(savedWindow).toEqual({ ...bounds, maximized: false })
    const sentinel = { x: 111, y: 91, width: 990, height: 690 }
    // Both are stubbed on the window itself: no move event fires, and Windows is never asked.
    await app.evaluate(({ BrowserWindow }, rect) => {
      const win = BrowserWindow.getAllWindows()[0]!
      const host = globalThis as unknown as { __f041Asked: boolean[] }
      host.__f041Asked = []
      win.getBounds = () => rect
      win.setFullScreen = (flag: boolean) => {
        host.__f041Asked.push(flag)
      }
    }, sentinel)
    await enterFullscreen(window)
    await expect.poll(savedWindow, { message: 'saved while still normal' }).toEqual({ ...sentinel, maximized: false })
    await window.keyboard.press('F11')
    await expectFullscreen(window, false)
    expect(await app.evaluate(() => (globalThis as unknown as { __f041Asked: boolean[] }).__f041Asked)).toEqual([])
  })

  // Catches: a spread still fitted to the old area, a zoom reset on entering, overlays without
  // surface or border (or with them in a normal window), a fade under reduced motion.
  test('F041_AC8_fitAndLook', async () => {
    test.setTimeout(240_000)
    const launched = await launch()
    const window = await openAt(launched, 'outline.pdf', [4, 5])
    const normalHeight = spreadBox(await shownPages(window)).height

    await enterFullscreen(window)
    await expectControls(window, NOTHING)
    const { width, height } = await innerSize(window)
    // F-006's fit spread for the whole window: 24 px margins, 8 px gutter, pages 432 x 648 pt.
    const ratio = 432 / 648
    const fitHeight = Math.floor(Math.min(height - 48, (width - 48 - 8) / (2 * ratio)))
    const fitWidth = 2 * Math.floor(fitHeight * ratio) + 8
    await expect
      .poll(async () => Math.abs(spreadBox(await shownPages(window)).height - fitHeight), { message: 'fit height' })
      .toBeLessThanOrEqual(2)
    const spread = spreadBox(await shownPages(window))
    expect(Math.abs(spread.width - fitWidth), 'fit width').toBeLessThanOrEqual(2)
    expect(spread.width).toBeLessThanOrEqual(width)
    expect(spread.height).toBeLessThanOrEqual(height)
    expect(spread.height, 'larger than in the normal window').toBeGreaterThan(normalHeight)

    // A zoom set before entering is kept.
    await window.keyboard.press('F11')
    await expectFullscreen(window, false)
    await zoomToPercent(window, 75)
    await expect.poll(async () => spreadBox(await shownPages(window)).height).toBe(648)
    await enterFullscreen(window)
    await settle(window)
    expect(await getZoom(window)).toEqual({ mode: 'percent', percent: 75 })
    expect(spreadBox(await shownPages(window)).height).toBe(648)

    const row = window.locator('[data-overlay="indicator"]')
    const styleOf = (selector: string) =>
      window.evaluate(`(() => {
        const s = getComputedStyle(document.querySelector(${JSON.stringify(selector)}))
        return {
          background: s.backgroundColor,
          top: s.borderTopStyle === 'none' || s.borderTopWidth === '0px' ? null : s.borderTopWidth + ' ' + s.borderTopColor,
          bottom: s.borderBottomStyle === 'none' || s.borderBottomWidth === '0px' ? null : s.borderBottomWidth + ' ' + s.borderBottomColor,
          color: s.color,
          duration: s.transitionDuration
        }
      })()`) as Promise<{ background: string; top: string | null; bottom: string | null; color: string; duration: string }>
    const hex = (rgb: string) =>
      '#' + (rgb.match(/[\d.]+/g) ?? []).slice(0, 3).map((n) => Math.round(Number(n)).toString(16).padStart(2, '0')).join('')

    for (const look of ['Classic', 'Japanese'] as const) {
      await blur(window)
      await openSettingsWithKey(window)
      await settingsRadio(window, 'Look', look).check()
      await settingsClose(window).click()
      await expect(settingsDialog(window)).toBeHidden()
      for (const theme of THEME_NAMES) {
        const what = `${look} ${theme}`
        await window.mouse.move(width / 2, 10)
        await expectSeen(header(window), `${what}: the toolbar`)
        await chooseTheme(window, theme)
        await blur(window)
        const surface = await tokenValue(window, 'backgroundColor', '--surface')
        const border = await tokenValue(window, 'backgroundColor', '--border')
        await expect
          .poll(async () => (await styleOf('header')).background, { message: `${what}: toolbar surface` })
          .toBe(surface)
        await expect.poll(async () => (await styleOf('header')).bottom, { message: what }).toBe(`1px ${border}`)
        await expect(row, `${what}: the indicator row`).toHaveCount(1)
        await expect
          .poll(async () => (await styleOf('[data-overlay="indicator"]')).background, { message: `${what}: row surface` })
          .toBe(surface)
        await expect
          .poll(async () => (await styleOf('[data-overlay="indicator"]')).top, { message: `${what}: row border` })
          .toBe(`1px ${border}`)
        const rowBox = await row.boundingBox()
        expect([rowBox?.x, rowBox?.width], `${what}: the row spans the window`).toEqual([0, width])
        for (const [selector, background] of [
          ['header h1', 'header'],
          ['[data-testid="page-indicator"]', '[data-testid="page-indicator"]']
        ] as const) {
          await expect
            .poll(
              async () =>
                contrastRatio(hex((await styleOf(selector)).color), hex((await styleOf(background)).background)),
              { message: `${what}: contrast of ${selector}` }
            )
            .toBeGreaterThanOrEqual(4.5)
        }
      }
    }

    // The fade, and none with reduced motion.
    const themeSettled = () => expect(window.locator('html[data-theme-fading]')).toHaveCount(0)
    await themeSettled()
    for (const selector of ['header', '[data-overlay="indicator"]']) {
      expect((await styleOf(selector)).duration, `${selector}: fade`).toContain('0.15s')
    }
    await window.emulateMedia({ reducedMotion: 'reduce' })
    for (const selector of ['header', '[data-overlay="indicator"]']) {
      expect((await styleOf(selector)).duration.split(', ').every((d) => d === '0s'), `${selector}: no fade`).toBe(true)
    }

    // Outside fullscreen the row has no surface and no border, as today.
    await window.keyboard.press('F11')
    await expectFullscreen(window, false)
    await expect
      .poll(() => styleOf('[data-overlay="indicator"]'))
      .toMatchObject({ background: 'rgba(0, 0, 0, 0)', top: null })
    await expect(settingsButton(window)).toBeVisible()
  })
})
