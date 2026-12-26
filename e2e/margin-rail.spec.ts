// F-061: the Margin look's rail and View menu. Fixture: outline.pdf (8 pages; labels Cover, i, ii,
// 1-5; chapter Preface 2-3). e2e code has no DOM types: page-side code is a string.
//
// Test contract (the builder gives the elements these):
//   nav[aria-label="Tools"][data-overlay="toolbar"]   the rail
//     button[aria-label="Library" | "Notebook" | "Search" | ... | "Settings"]   44 px, plain names
//     the button's sibling span[data-rail-label]       the label on hover and keyboard focus
//   [data-testid="view-menu"]                          the View menu's panel
//     its buttons: "Zoom out", "Zoom in", "Fit spread", "Fit width", "Light", "Sepia", "Dark",
//     "Left to right", "Right to left" (name by aria-label or text), "Fullscreen" / "Leave fullscreen"
//     (text may be followed by "F11"); the chosen ones have aria-pressed="true"
//   [data-testid="bar-title"]                          the book's title, an h1 on the bar
import { expect, test, type Locator, type Page } from '@playwright/test'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PDFDict, PDFDocument, PDFName } from '@cantoo/pdf-lib'
import { readBookState } from './helpers/book-state'
import { expectInnerSize, expectShown, setContentSize, shownPages, waitRendered, type Box } from './helpers/book-spread'
import { closeContents, outlinePdf } from './helpers/contents-panel'
import { dialogCalls, stubOpenDialog } from './helpers/dialog'
import { at, startAt } from './helpers/evening'
import {
  armClock,
  controls,
  elapsed,
  enterFullscreen,
  expectFullscreen,
  expectHidden,
  expectSeen,
  innerSize,
  pointerToMiddle,
  seen,
  takesClicks
} from './helpers/fullscreen'
import { launchApp, makeUserDataDir, type LaunchedApp } from './helpers/launch'
import { htmlLook } from './helpers/look'
import { NOTEBOOK_EMPTY, emptyState, notebookBody } from './helpers/notebook'
import { arrow, blur, indicator } from './helpers/navigation'
import { getOpenBook, openPath, setCurrentPage } from './helpers/open-book'
import { oldSettingsDialog, readSettingsFile, writeSettingsFile } from './helpers/settings'
import { settingsScreen } from './helpers/settings-screen'
import { closeSearchButton } from './helpers/search'
import { expectedTitleOf, metaTitleOf } from './helpers/titles'
import { htmlTheme } from './helpers/themes'
import { getZoom } from './helpers/zoom'

/** Margin Light: ink, muted text and paper, as computed styles. */
const INK = 'rgb(20, 23, 26)'
const PAPER = 'rgb(255, 255, 255)'
/** The colour of a chosen control's frame in each theme (F-058's table: white in Dark, not the text grey). */
const FRAME_INK: Record<string, string> = {
  light: INK,
  sepia: 'rgb(43, 36, 22)',
  dark: 'rgb(255, 255, 255)'
}

const BOOK_RAIL = ['Library', 'Notebook', 'Search', 'Contents', 'Highlights', 'Bookmarks', 'Margin notes', 'View', 'Settings']
const BARE_RAIL = ['Library', 'Notebook', 'Settings']
const MENU_NAMES = [
  'Zoom out',
  'Zoom in',
  'Fit spread',
  'Fit width',
  'Light',
  'Sepia',
  'Dark',
  'Left to right',
  'Right to left',
  'Fullscreen'
]

const launches: LaunchedApp[] = []
const folders: string[] = []

test.afterEach(async () => {
  for (const launched of launches.splice(0).reverse()) await launched.close({ keepUserData: true })
  for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true })
})

async function launchMargin(settings: Record<string, unknown> = {}): Promise<LaunchedApp> {
  const userDataDir = await makeUserDataDir()
  folders.push(userDataDir)
  await writeSettingsFile(userDataDir, { schemaVersion: 1, theme: 'light', look: 'margin', ...settings })
  const launched = await launchApp({ userDataDir })
  launches.push(launched)
  await expect.poll(() => htmlLook(launched.window), { message: 'the saved look is Margin' }).toBe('margin')
  await setContentSize(launched.app, 1280, 800)
  await expectInnerSize(launched.window, 1280, 800)
  return launched
}

/** Opens `file` and waits for the spread 2-3 drawn. */
async function openAtTwo(window: Page, file = outlinePdf()): Promise<void> {
  expect(await openPath(window, file)).toBe('opened')
  await setCurrentPage(window, 2)
  await expectShown(window, [2, 3])
  await waitRendered(window, 2)
}

const rail = (window: Page): Locator => window.locator('nav[aria-label="Tools"]')
/** By attribute, not by role: a modal dialog takes the rail out of the accessibility tree. */
const railButton = (window: Page, name: string): Locator => rail(window).locator(`button[aria-label="${name}"]`)
const railLabel = (window: Page, name: string): Locator =>
  railButton(window, name).locator('xpath=..').locator('[data-rail-label]')
const menu = (window: Page): Locator => window.getByTestId('view-menu')
const menuButton = (window: Page, name: string): Locator =>
  menu(window).getByRole('button', { name: new RegExp(`^${name}(\\s*F11)?$`) })
const bar = (window: Page): Locator => window.getByTestId('margin-bar')

const visibleRailNames = (window: Page): Promise<string[]> =>
  window.evaluate(`Array.from(document.querySelectorAll('nav[aria-label="Tools"] button'))
    .filter((b) => b.getBoundingClientRect().width > 0)
    .map((b) => b.getAttribute('aria-label'))`) as Promise<string[]>

const focusedName = (window: Page): Promise<string> =>
  window.evaluate(`(() => { const el = document.activeElement
    return el ? (el.getAttribute('aria-label') || el.textContent || '').trim() : '' })()`) as Promise<string>

/** Puts the start of the Tab order at the top of the page, as for a reader who has used nothing yet. */
async function focusPage(window: Page): Promise<void> {
  await window.evaluate(`(() => { document.body.tabIndex = -1; document.body.focus()
    document.body.removeAttribute('tabindex') })()`)
}

async function boxOf(target: Locator, what: string): Promise<Box> {
  await expect(target, what).toBeVisible()
  return (await target.boundingBox())!
}

/** Really on screen: displayed, visible and not faded out (itself and its parents). */
const shown = (locator: Locator): Promise<boolean> =>
  locator.evaluate((el) => {
    interface Node {
      parentElement: Node | null
    }
    const style = (globalThis as unknown as {
      getComputedStyle(e: unknown): { display: string; visibility: string; opacity: string }
    }).getComputedStyle
    for (let node = el as unknown as Node | null; node !== null; node = node.parentElement) {
      const s = style(node)
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false
    }
    return true
  })

const css = (locator: Locator, property: string): Promise<string> =>
  locator.evaluate(
    (el, name) =>
      (
        globalThis as unknown as { getComputedStyle(e: unknown): { getPropertyValue(n: string): string } }
      ).getComputedStyle(el).getPropertyValue(name),
    property
  )

/** Whether a 2 px frame in the theme's ink is drawn (as a border, an inset shadow or a solid outline). */
async function framed(locator: Locator): Promise<boolean> {
  const [style, width, color, shadow, outlineStyle, outlineWidth, outlineColor] = await Promise.all(
    [
      'border-top-style',
      'border-top-width',
      'border-top-color',
      'box-shadow',
      'outline-style',
      'outline-width',
      'outline-color'
    ].map((p) => css(locator, p))
  )
  const theme = await htmlTheme(locator.page())
  const ink = FRAME_INK[theme ?? '']
  if (!ink) throw new Error(`no frame colour for the theme ${String(theme)}`)
  return (
    (style === 'solid' && width === '2px' && color === ink) ||
    shadow!.includes(`${ink} 0px 0px 0px 2px inset`) ||
    (outlineStyle === 'solid' && outlineWidth === '2px' && outlineColor === ink)
  )
}

/** `aria-pressed` and the frame together. */
async function expectOn(button: Locator, on: boolean, what: string): Promise<void> {
  await expect(button, `${what}: aria-pressed`).toHaveAttribute('aria-pressed', String(on))
  await expect.poll(() => framed(button), { message: `${what}: 2 px ink frame` }).toBe(on)
}

/** At 640 x 480: exactly these rail buttons, inside the rail and the window, each one open to a click. */
async function expectRailInside480(window: Page, names: string[]): Promise<void> {
  expect(await visibleRailNames(window)).toEqual(names)
  for (const name of names) {
    const button = await boxOf(railButton(window, name), name)
    expect(button.x, name).toBeGreaterThanOrEqual(0)
    expect(button.x + button.width, `${name} is inside the rail`).toBeLessThanOrEqual(56)
    expect(button.y, name).toBeGreaterThanOrEqual(0)
    expect(button.y + button.height, `${name} is inside a 480 px window`).toBeLessThanOrEqual(480)
    expect(await takesClicks(railButton(window, name)), `${name} takes clicks`).toBe(true)
  }
}

const pageBoxes = async (window: Page): Promise<Box[]> => (await shownPages(window)).map((p) => p.box)

const currentPage = async (window: Page): Promise<number | undefined> => (await getOpenBook(window))?.currentPage

// Catches: the toolbar left on top, a rail of the wrong width, order or button size, Settings not
// at the foot, no names on hover or focus, a reading view or bar under the rail, the pages sized
// for the whole window, and buttons cut off in a small window.
test('F061_AC1_rail', async () => {
  test.setTimeout(120_000)
  const { app, window } = await launchMargin()
  await openAtTwo(window)

  await expect(rail(window), 'the rail').toHaveCount(1)
  await expect(window.locator('header'), 'no toolbar').toHaveCount(0)
  const box = await boxOf(rail(window), 'the rail')
  expect([box.x, box.y, box.width, box.height], 'x, y, width, height').toEqual([0, 0, 56, 800])
  expect(await css(rail(window), 'border-right-width')).toBe('1px')
  expect(await css(rail(window), 'background-color')).toBe(PAPER)
  expect(await visibleRailNames(window)).toEqual(BOOK_RAIL)

  let previous: Box | null = null
  for (const name of BOOK_RAIL) {
    const button = await boxOf(railButton(window, name), name)
    expect([button.width, button.height], name).toEqual([44, 44])
    const icon = await boxOf(railButton(window, name).locator('svg'), `${name} icon`)
    expect([icon.width, icon.height], `${name} icon`).toEqual([24, 24])
    if (previous) expect(button.y, `${name} is below the one before`).toBeGreaterThanOrEqual(previous.y + 48)
    previous = button
  }
  expect(previous!.y + previous!.height, 'Settings is at the foot').toBeGreaterThanOrEqual(800 - 24)
  const search = await boxOf(railButton(window, 'Search'), 'Search')
  const contents = await boxOf(railButton(window, 'Contents'), 'Contents')
  expect(contents.y - (search.y + search.height), '4 px between buttons').toBe(4)

  // The names: hidden at rest, shown to the right on hover and on keyboard focus.
  await pointerToMiddle(window)
  await expect.poll(() => shown(railLabel(window, 'Search')), { message: 'no label at rest' }).toBe(false)
  await railButton(window, 'Search').hover()
  await expect.poll(() => shown(railLabel(window, 'Search')), { message: 'the label on hover' }).toBe(true)
  await expect(railLabel(window, 'Search')).toHaveText('Search (Ctrl+F)')
  expect((await boxOf(railLabel(window, 'Search'), 'the label')).x).toBeGreaterThanOrEqual(search.x + search.width)
  await pointerToMiddle(window)
  await focusPage(window)
  await window.keyboard.press('Tab')
  await expect(railButton(window, 'Library')).toBeFocused()
  await expect.poll(() => shown(railLabel(window, 'Library')), { message: 'the label on focus' }).toBe(true)
  await expect(railLabel(window, 'Library')).toHaveText('Library (Ctrl+L)')
  for (const [name, label] of [
    ['Contents', 'Contents (Ctrl+Shift+C)'],
    ['Highlights', 'Highlights (Ctrl+Shift+H)'],
    ['Bookmarks', 'Bookmarks (Ctrl+Shift+B)'],
    ['Margin notes', 'Margin notes (M)'],
    ['Settings', 'Settings (Ctrl+,)'],
    ['Notebook', 'Notebook'],
    ['View', 'View']
  ] as const) {
    await expect(railLabel(window, name)).toHaveText(label)
  }

  // The reading view starts right of the rail, the bar spans it, F-006's fit for that area.
  const area = await boxOf(window.getByTestId('book-view'), 'the reading view')
  const barBox = await boxOf(bar(window), 'the bar')
  expect([area.x, area.width], 'the reading view').toEqual([56, 1224])
  expect([barBox.x, barBox.width], 'the bar').toEqual([56, 1224])
  expect(area.y).toBe(0)
  for (const page of await pageBoxes(window)) {
    expect(Math.abs(page.height - (area.height - 48)), 'the pages fit the area').toBeLessThanOrEqual(1)
  }

  await setContentSize(app, 640, 480)
  await expectInnerSize(window, 640, 480)
  await expectRailInside480(window, BOOK_RAIL)
  // F-067, for F011_AC3 and F013_AC1 at 640 x 480: the bar's controls are inside the window too, and nothing lies over them.
  await expect(bar(window)).toBeVisible()
  const controlsOfBar = [
    arrow(window, 'Previous spread'),
    window.getByRole('slider', { name: 'Position in book', exact: true }),
    indicator(window),
    arrow(window, 'Next spread')
  ]
  for (const [i, control] of controlsOfBar.entries()) {
    const box = await boxOf(control, `bar control ${i + 1}`)
    expect(box.x, `bar control ${i + 1}: left`).toBeGreaterThanOrEqual(56 - 1)
    expect(box.x + box.width, `bar control ${i + 1}: right`).toBeLessThanOrEqual(640 + 1)
    expect(box.y + box.height, `bar control ${i + 1}: bottom`).toBeLessThanOrEqual(480 + 1)
    expect(await takesClicks(control), `bar control ${i + 1} takes clicks`).toBe(true)
  }

  // With the Library shown.
  await railButton(window, 'Library').click()
  await expect(window.getByRole('heading', { level: 1, name: 'Library', exact: true })).toBeVisible()
  await expectRailInside480(window, BARE_RAIL)
})

// Catches: a rail button wired to nothing or to the wrong panel, one that opens but doesn't close,
// a shortcut that leaves the frame off, a frame on the wrong button, and a Tab order that starts
// elsewhere or runs out of the rail's order.
test('F061_AC2_railButtons', async () => {
  test.setTimeout(120_000)
  const { window } = await launchMargin()
  await openAtTwo(window)
  await expect(rail(window), 'the rail').toHaveCount(1)

  await focusPage(window)
  for (const name of BOOK_RAIL) {
    await window.keyboard.press('Tab')
    await expect(railButton(window, name), `Tab reaches ${name}`).toBeFocused()
  }

  const panels = [
    ['Search', window.getByTestId('search-results'), 'Control+f'],
    ['Contents', window.getByTestId('contents-panel'), 'Control+Shift+C'],
    ['Highlights', window.getByTestId('highlights-panel'), 'Control+Shift+H'],
    ['Bookmarks', window.getByTestId('bookmarks-panel'), 'Control+Shift+B']
  ] as const
  for (const [name, panel, key] of panels) {
    const button = railButton(window, name)
    await expectOn(button, false, name)
    await button.click()
    await expect(panel, `${name} opens`).toBeVisible()
    const where = await boxOf(panel, name)
    expect(where.x, `${name} opens beside the rail`).toBe(56)
    await expectOn(button, true, name)
    expect(await css(button, 'color'), `${name}: ink when on`).toBe(INK)
    await button.click()
    await expect(panel, `a second click closes ${name}`).toHaveCount(0)
    await expectOn(button, false, name)

    await blur(window)
    await window.keyboard.press(key)
    await expect(panel, `${key} opens ${name}`).toBeVisible()
    await expectOn(button, true, `${name} after ${key}`)
    await button.click()
    await expect(panel).toHaveCount(0)
    await expectOn(button, false, name)
  }

  const settings = railButton(window, 'Settings')
  await expectOn(settings, false, 'Settings')
  // F-064: a screen, not a dialog; a second click or a second Ctrl+, leaves it.
  await settings.click()
  await expect(settingsScreen(window)).toBeVisible()
  await expect(oldSettingsDialog(window)).toHaveCount(0)
  await expectOn(settings, true, 'Settings')
  await settings.click()
  await expect(settingsScreen(window), 'a second click leaves Settings').toHaveCount(0)
  await expectOn(settings, false, 'Settings')
  await blur(window)
  await window.keyboard.press('Control+,')
  await expect(settingsScreen(window)).toBeVisible()
  await expectOn(settings, true, 'Settings after Ctrl+,')
  await window.keyboard.press('Control+,')
  await expect(settingsScreen(window), 'a second Ctrl+, leaves Settings').toHaveCount(0)
  await expectOn(settings, false, 'Settings')
})

// Catches: a menu of the wrong size or place or cut off, controls missing or out of order, a
// control that does nothing, saves nothing or closes the menu, a frame that stays behind, pages
// turning under the open menu, focus lost on close, Escape also leaving fullscreen, and the
// evening note shown always or never.
test('F061_AC3_viewMenu', async () => {
  test.setTimeout(240_000)
  const { app, window, userDataDir } = await launchMargin()
  await openAtTwo(window)
  const view = railButton(window, 'View')
  await expect(view, 'the View button').toHaveCount(1)
  await expect(menu(window)).toHaveCount(0)

  async function expectClosed(how: string): Promise<void> {
    await expect(menu(window), `${how} closes the menu`).toHaveCount(0)
    await expect(view, `${how}: focus returns to View`).toBeFocused()
  }
  async function expectInsideWindow(): Promise<Box> {
    const box = await boxOf(menu(window), 'the menu')
    const { width, height } = await innerSize(window)
    expect(box.width).toBe(280)
    expect(box.x, 'right of the rail').toBeGreaterThanOrEqual(56)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
    expect(box.y + box.height).toBeLessThanOrEqual(height)
    return box
  }

  await view.click()
  await expect(view).toHaveAttribute('aria-expanded', 'true')
  await expectInsideWindow()
  expect(await css(menu(window), 'border-top-width')).toBe('1px')
  expect(await css(menu(window), 'border-top-color')).toBe(INK)
  expect(await css(menu(window), 'box-shadow')).toBe('none')
  const names = (await menu(window).evaluate((el) => {
    const host = el as unknown as {
      querySelectorAll(s: string): ArrayLike<{ getAttribute(n: string): string | null; textContent: string }>
    }
    return Array.from(host.querySelectorAll('button')).map((b) => (b.getAttribute('aria-label') || b.textContent).trim())
  })) as string[]
  expect(names.map((n) => (n.startsWith('Fullscreen') ? 'Fullscreen' : n))).toEqual(MENU_NAMES)
  await expect(menuButton(window, 'Fullscreen')).toContainText('F11')
  await expect(menu(window), 'no evening note by day').not.toContainText('until')
  for (const [name, on] of [
    ['Fit spread', true],
    ['Fit width', false],
    ['Light', true],
    ['Sepia', false],
    ['Dark', false],
    ['Left to right', true],
    ['Right to left', false]
  ] as const) {
    await expectOn(menuButton(window, name), on, name)
  }

  // One action in each group; the menu stays open.
  const before = (await getZoom(window)).percent!
  await expect(menu(window)).toContainText(`${before}%`)
  await menuButton(window, 'Zoom in').click()
  await expect.poll(async () => (await getZoom(window)).percent!).toBeGreaterThan(before)
  await expect(menu(window)).toContainText(`${(await getZoom(window)).percent}%`)
  await expectOn(menuButton(window, 'Fit spread'), false, 'Fit spread at a percent')
  const zoomed = (await getZoom(window)).percent!
  await menuButton(window, 'Zoom out').click()
  await expect.poll(async () => (await getZoom(window)).percent!).toBeLessThan(zoomed)
  await menuButton(window, 'Fit width').click()
  await expect.poll(async () => (await getZoom(window)).mode).toBe('fit-width')
  await expectOn(menuButton(window, 'Fit width'), true, 'Fit width')
  await menuButton(window, 'Fit spread').click()
  await expect.poll(async () => (await getZoom(window)).mode).toBe('fit-spread')

  await menuButton(window, 'Sepia').click()
  await expect.poll(() => htmlTheme(window)).toBe('sepia')
  await expectOn(menuButton(window, 'Sepia'), true, 'Sepia')
  await expectOn(menuButton(window, 'Light'), false, 'Light')
  await expect
    .poll(async () => (await readSettingsFile(userDataDir))?.['theme'], { message: 'the theme is saved' })
    .toBe('sepia')

  await menuButton(window, 'Right to left').click()
  await expectOn(menuButton(window, 'Right to left'), true, 'Right to left')
  await expect
    .poll(async () => (await arrow(window, 'Next spread').boundingBox())!.x, { message: 'the bar mirrors' })
    .toBeLessThan((await arrow(window, 'Previous spread').boundingBox())!.x)
  await expect
    .poll(async () => (await readBookState(userDataDir, outlinePdf()))?.direction, { message: 'saved for the book' })
    .toBe('rtl')
  await expect(menu(window), 'the menu stays open').toBeVisible()

  // Page keys do nothing while it is open, and work again once it is closed.
  await window.keyboard.press('PageDown')
  // Nothing should happen, so there is no state to wait for.
  await window.waitForTimeout(500)
  expect(await currentPage(window), 'no page turn under the menu').toBe(2)
  await window.keyboard.press('Escape')
  await expectClosed('Escape')
  await blur(window)
  await window.keyboard.press('PageDown')
  await expect.poll(() => currentPage(window)).toBe(4)

  await view.click()
  await window.getByTestId('book-view').click({ position: { x: 600, y: 10 } })
  await expectClosed('a click outside')
  await view.click()
  await expect(menu(window)).toBeVisible()
  await view.click()
  await expectClosed('View again')

  // By keyboard.
  await view.focus()
  await window.keyboard.press('Enter')
  await expect(menuButton(window, 'Zoom out'), 'focus on the first control').toBeFocused()
  await window.keyboard.press('ArrowDown')
  await expect(menuButton(window, 'Zoom in')).toBeFocused()
  await window.keyboard.press('Tab')
  await expect(menuButton(window, 'Fit spread')).toBeFocused()
  await window.keyboard.press('Shift+Tab')
  await window.keyboard.press('ArrowUp')
  await expect(menuButton(window, 'Zoom out')).toBeFocused()
  await window.keyboard.press('Shift+Tab')
  expect(await focusedName(window), 'focus wraps inside the menu').toMatch(/^Fullscreen/)
  expect(await currentPage(window), 'arrow keys do not turn the page').toBe(4)
  await window.keyboard.press('Escape')
  await expectClosed('Escape')

  await setContentSize(app, 640, 480)
  await expectInnerSize(window, 640, 480)
  await view.click()
  await expectInsideWindow()
  await window.keyboard.press('Escape')
  await setContentSize(app, 1280, 800)
  await expectInnerSize(window, 1280, 800)

  // Fullscreen closes the menu; in fullscreen Escape closes the menu only, and focus goes to the page.
  await view.click()
  await menuButton(window, 'Fullscreen').click()
  await expectFullscreen(window, true)
  await expect(menu(window), 'Fullscreen closes the menu').toHaveCount(0)
  await window.mouse.move(20, 400)
  await view.click()
  await expect(menuButton(window, 'Leave fullscreen')).toBeVisible()
  await window.keyboard.press('Escape')
  await expect(menu(window)).toHaveCount(0)
  await expectFullscreen(window, true)
  // The app hands the focus to the page one task after the menu closes (F-041), so wait for it.
  await expect.poll(() => focusedName(window), { message: 'focus is on the page' }).not.toBe('View')
  await window.mouse.move(20, 400)
  await view.click()
  await menuButton(window, 'Leave fullscreen').click()
  await expectFullscreen(window, false)
  await expect(menu(window)).toHaveCount(0)

  // The evening theme: the note shows only after a pick by hand.
  const evening = await launchMargin({ eveningTheme: 'dark', eveningFrom: '19:00', eveningTo: '07:00' })
  await startAt(evening.window, at(21), false)
  await openAtTwo(evening.window)
  await railButton(evening.window, 'View').click()
  await expectOn(menuButton(evening.window, 'Dark'), true, 'Dark in the evening')
  await expect(menu(evening.window), 'no note before a pick').not.toContainText('until')
  await menuButton(evening.window, 'Light').click()
  await expectOn(menuButton(evening.window, 'Light'), true, 'Light')
  await expect(menu(evening.window)).toContainText('until 07:00')
})

// Catches: the title missing from the bar or left in the muted-less ink, a second or no h1, the
// title after the chapter line, and a narrow window that shortens the chapter line first, wraps,
// or hides the full title.
test('F061_AC4_titleOnBar', async () => {
  test.setTimeout(120_000)
  const dir = await mkdtemp(join(tmpdir(), 'book-reader-e2e-title-'))
  folders.push(dir)
  const name = `${'A very long book name that goes on and on '.repeat(3)}end`
  const file = join(dir, `${name}.pdf`)
  // outline.pdf has its own title ("Outline"), so the copy drops it: then the file name is the title.
  // The pages, labels and chapters stay.
  const doc = await PDFDocument.load(await readFile(outlinePdf()), { updateMetadata: false })
  doc.context.lookup(doc.context.trailerInfo.Info, PDFDict).delete(PDFName.of('Title'))
  await writeFile(file, await doc.save())
  expect(await metaTitleOf(file), 'the copy has no title of its own').toBeNull()

  const { app, window } = await launchMargin()
  await openAtTwo(window, file)
  await setContentSize(app, 900, 800)
  await expectInnerSize(window, 900, 800)

  const title = window.getByTestId('bar-title')
  await expect(title, 'the title is on the bar').toHaveCount(1)
  await expect(bar(window).getByRole('heading', { level: 1 })).toHaveCount(1)
  await expect(window.getByRole('heading', { level: 1 })).toHaveCount(1)
  await expect(title).toHaveText(name)
  await expect(title).toHaveAttribute('title', name)
  expect([await css(title, 'color'), await css(title, 'font-weight')]).toEqual([INK, '600'])

  const chapter = window.getByTestId('bar-chapter')
  const titleBox = await boxOf(title, 'the title')
  const chapterBox = await boxOf(chapter, 'the chapter line')
  expect(titleBox.x + titleBox.width, 'before the chapter line').toBeLessThanOrEqual(chapterBox.x + 0.5)
  const cut = (target: Locator): Promise<boolean> =>
    target.evaluate((el) => {
      const node = el as unknown as { scrollWidth: number; clientWidth: number }
      return node.scrollWidth > node.clientWidth
    })
  expect(await cut(title), 'the title is shortened').toBe(true)
  expect(await css(title, 'text-overflow')).toBe('ellipsis')
  expect(await cut(chapter.getByText('Preface', { exact: true })), 'the chapter line is whole').toBe(false)
  await expect(indicator(window)).toBeVisible()
  const barBox = await boxOf(bar(window), 'the bar')
  expect(barBox.height, 'one line').toBe(48)
})

// Catches: no heading or Back in the header, the tabs still drawn, reader buttons or the bar left
// over the Library, a second click that does the wrong thing, no way back from the Notebook, and
// a Notebook that an empty Library hides.
test('F061_AC5_libraryAndNotebook', async () => {
  test.setTimeout(180_000)
  const { app, window } = await launchMargin()
  await openAtTwo(window)
  const title = await expectedTitleOf(outlinePdf())
  const library = railButton(window, 'Library')
  const notebook = railButton(window, 'Notebook')
  const back = window.getByRole('button', { name: `Back to ${title}`, exact: true })
  const h1 = (name: string): Locator => window.getByRole('heading', { level: 1, name, exact: true })
  await expect(rail(window), 'the rail').toHaveCount(1)

  async function expectBook(how: string): Promise<void> {
    await expect(bar(window), `${how}: back on the book`).toBeVisible()
    await expect(back).toHaveCount(0)
    expect(await visibleRailNames(window)).toEqual(BOOK_RAIL)
    await expectOn(library, false, 'Library')
    await expectOn(notebook, false, 'Notebook')
    expect(await currentPage(window), `${how}: the same page`).toBe(2)
  }
  async function expectOver(page: 'Library' | 'Notebook'): Promise<void> {
    await expect(h1(page), `the ${page} heading is the h1`).toBeVisible()
    await expect(window.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(back).toBeVisible()
    await expect(bar(window), 'the bar is hidden').toBeHidden()
    await expect(window.getByRole('tab'), 'no Books / Notebook tabs').toHaveCount(0)
    await expect(window.locator('header'), 'no toolbar').toHaveCount(0)
    expect(await visibleRailNames(window)).toEqual(BARE_RAIL)
    await expectOn(library, page === 'Library', 'Library')
    await expectOn(notebook, page === 'Notebook', 'Notebook')
    if (page === 'Notebook') await expect(notebookBody(window)).toBeVisible()
    else await expect(notebookBody(window)).toHaveCount(0)
  }

  await library.click()
  await expectOver('Library')
  const heading = await boxOf(h1('Library'), 'the heading')
  const backBox = await boxOf(back, 'Back')
  expect(heading.width, 'the heading is drawn').toBeGreaterThan(40)
  expect(backBox.x + backBox.width, 'Back comes first').toBeLessThanOrEqual(heading.x + 0.5)
  expect(backBox.x).toBeGreaterThanOrEqual(56)
  await back.click()
  await expectBook('Back')

  await blur(window)
  await window.keyboard.press('Control+l')
  await expectOver('Library')
  await window.keyboard.press('Escape')
  await expectBook('Escape')
  await window.keyboard.press('Control+l')
  await expectOver('Library')
  await window.keyboard.press('Control+l')
  await expectBook('Ctrl+L')

  await library.click()
  await library.click()
  await expectBook('a second click on Library')

  await notebook.click()
  await expectOver('Notebook')
  await notebook.click()
  await expectOver('Notebook')
  await library.click()
  await expectOver('Library')
  await notebook.click()
  await expectOver('Notebook')
  await back.click()
  await expectBook('Back from the Notebook')
  for (const key of ['Escape', 'Control+l']) {
    await notebook.click()
    await expectOver('Notebook')
    await window.keyboard.press(key)
    await expectBook(`${key} from the Notebook`)
  }

  // F-067, for F011_AC3_toolbarOneRowAt640x480: a small window keeps the whole rail over both pages.
  await setContentSize(app, 640, 480)
  await expectInnerSize(window, 640, 480)
  for (const page of ['Library', 'Notebook'] as const) {
    await railButton(window, page).click()
    await expectOver(page)
    await expectRailInside480(window, BARE_RAIL)
  }
  await window.keyboard.press('Escape')
  await expectBook('Escape at 640 x 480')

  // No book, and an empty Library.
  const bare = await launchMargin()
  const page = bare.window
  await expect(page.getByText('Your shelf is empty.', { exact: true })).toBeVisible()
  await expect(rail(page)).toHaveCount(1)
  expect(await visibleRailNames(page)).toEqual(BARE_RAIL)
  await expect(page.locator('header'), 'no toolbar').toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1, name: 'Library', exact: true })).toHaveCount(1)

  await railButton(page, 'Notebook').click()
  await expect(emptyState(page), 'the Notebook, not the empty shelf').toContainText(NOTEBOOK_EMPTY)
  await expect(page.getByText('Your shelf is empty.', { exact: true })).toHaveCount(0)
  await expectOn(railButton(page, 'Notebook'), true, 'Notebook')
  await expect(page.getByRole('tab')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1, name: 'Notebook', exact: true })).toBeVisible()
  await railButton(page, 'Library').click()
  await expect(page.getByText('Your shelf is empty.', { exact: true })).toBeVisible()
  await railButton(page, 'Library').click()
  await expect(page.getByText('Your shelf is empty.', { exact: true }), 'with no book, nothing').toBeVisible()

  await railButton(page, 'Notebook').click()
  await stubOpenDialog(bare.app, outlinePdf())
  // F-051: the Notebook's heading line has no `Open a file`; Ctrl+O opens a file from there.
  await expect(page.getByRole('button', { name: 'Open a file', exact: true })).toHaveCount(0)
  await blur(page)
  await page.keyboard.press('Control+o')
  await expect.poll(async () => (await getOpenBook(page))?.fileName).toBe('outline.pdf')
  await expect.poll(() => visibleRailNames(page)).toEqual(BOOK_RAIL)
})

// Catches: a rail that stays in fullscreen or comes back from the top, pages that move with it,
// no way to it by the left edge or by Tab, a rail that leaves while its menu or a panel is open,
// one that covers the bar's left arrow, and one that hides on the Library.
test('F061_AC6_fullscreenRail', async () => {
  test.setTimeout(180_000)
  const { window } = await launchMargin()
  await openAtTwo(window)
  await expect(rail(window), 'the rail').toHaveCount(1)
  await enterFullscreen(window)
  const { width, height } = await innerSize(window)
  await expectHidden(rail(window), 'the rail')
  expect((await controls(window))?.toolbar).toBe(false)
  await waitRendered(window, 2)
  const pages = await pageBoxes(window)

  await armClock(window, 'pointermove', 'nav[aria-label="Tools"]', 'shown')
  await window.mouse.move(47, height / 2)
  expect(await elapsed(window), 'visible within 200 ms').toBeLessThanOrEqual(200)
  await expectSeen(rail(window), 'the rail')
  expect(await pageBoxes(window), 'the pages do not move').toEqual(pages)
  const box = await boxOf(rail(window), 'the rail')
  expect([box.x, box.y, box.width], 'x, y, width').toEqual([0, 0, 56])
  expect(box.y + box.height, 'it ends above the bar').toBe(height - 48)

  await pointerToMiddle(window)
  await expectHidden(rail(window), 'the rail')
  expect(await pageBoxes(window)).toEqual(pages)

  await window.mouse.move(width / 2, 5)
  // Nothing should happen, so there is no state to wait for.
  await window.waitForTimeout(400)
  expect((await seen(rail(window))).opacity, 'the top edge does not bring the rail').toBe(0)

  // The left arrow of the bar is under the pointer's left zone and must take the click.
  const previous = arrow(window, 'Previous spread')
  const target = (await previous.boundingBox())!
  await window.mouse.move(target.x + target.width / 2, target.y + target.height / 2)
  await expectSeen(previous, 'the left arrow')
  await expectSeen(rail(window), 'the rail')
  expect(await takesClicks(previous), 'the rail does not cover the arrow').toBe(true)
  await window.mouse.down()
  await window.mouse.up()
  await expect.poll(() => currentPage(window)).toBe(1)

  await pointerToMiddle(window)
  await focusPage(window)
  await expectHidden(rail(window), 'the rail')
  await window.keyboard.press('Tab')
  await expect(railButton(window, 'Library')).toBeFocused()
  await expectSeen(rail(window), 'the rail with a focused button')
  await blur(window)
  await expectHidden(rail(window), 'the rail')

  // Held by the menu, a panel and Settings. A fixed wait: "it stays" has no state to wait for.
  await window.mouse.move(20, height / 2)
  await railButton(window, 'View').click()
  await pointerToMiddle(window)
  await window.waitForTimeout(2_000)
  await expect(menu(window)).toBeVisible()
  expect((await seen(rail(window))).opacity, 'stays while the menu is open').toBe(1)
  await window.keyboard.press('Escape')
  await expectHidden(rail(window), 'the rail')

  for (const [what, key, panel] of [
    ['a panel', 'Control+Shift+C', window.getByTestId('contents-panel')],
    ['the Search panel', 'Control+f', window.getByTestId('search-results')],
    ['Settings', 'Control+,', settingsScreen(window)]
  ] as const) {
    await blur(window)
    await window.keyboard.press(key)
    await expect(panel).toBeVisible()
    if (what !== 'Settings') {
      await expect.poll(async () => (await panel.boundingBox())?.x, { message: `${what} beside the rail` }).toBe(56)
    }
    await window.waitForTimeout(2_000)
    expect((await seen(rail(window))).opacity, `stays while ${what} is open`).toBe(1)
    if (what === 'a panel') await closeContents(window).click()
    else if (what === 'the Search panel') await closeSearchButton(window).click()
    else await window.keyboard.press('Escape')
    await expect(panel).toBeHidden()
    await expectFullscreen(window, true)
    await pointerToMiddle(window)
    await blur(window)
    await expectHidden(rail(window), 'the rail')
  }

  await window.keyboard.press('Control+l')
  await expect(window.getByRole('heading', { level: 1, name: 'Library', exact: true })).toBeVisible()
  await window.waitForTimeout(2_000)
  await expectSeen(rail(window), 'the rail on the Library')
  await window.keyboard.press('F11')
  await expectFullscreen(window, false)
})

// Catches: a toolbar left behind, or a control it held that is nowhere now (F-067: nothing switches
// back to it).
test('F061_AC7_noToolbarEveryControlInMargin', async () => {
  test.setTimeout(120_000)
  const { app, window } = await launchMargin()
  await openAtTwo(window)

  await expect(window.locator('header'), 'no toolbar').toHaveCount(0)
  for (const name of ['Library', 'Contents', 'Settings']) {
    await expect(railButton(window, name), `${name} is on the rail`).toHaveCount(1)
  }
  await railButton(window, 'View').click()
  for (const name of MENU_NAMES) {
    await expect(menuButton(window, name), `${name} is in the View menu`).toHaveCount(1)
  }
  await railButton(window, 'View').click()
  await expect(menu(window)).toHaveCount(0)
  await expect(bar(window).getByRole('heading', { level: 1 }), 'the title is on the bar').toBeVisible()
  expect(await currentPage(window), 'the book stays open on its page').toBe(2)

  // Open is not on the rail: it is Ctrl+O, and "Open a file" on the Library.
  await stubOpenDialog(app, null)
  await blur(window)
  await window.keyboard.press('Control+o')
  await expect.poll(async () => (await dialogCalls(app)).length, { message: 'Ctrl+O asks for a file' }).toBe(1)
  await window.keyboard.press('Control+l')
  await expect(window.getByRole('button', { name: 'Open a file', exact: true })).toBeVisible()
  await window.keyboard.press('Control+l')
  await expect(bar(window)).toBeVisible()
  expect(await currentPage(window), 'the book stays open on its page').toBe(2)
})
