// F-064: the Margin look's Notebook column and Settings screen. Fixtures: outline.pdf (8 pages),
// highlight-text.pdf; books that don't exist on disk for the cloth colours and the 5,000 case.
// e2e code has no DOM types: page-side code is a string.
//
// Test contract (docs/plans/F-064-plan.md section 3; the builder gives the elements these):
//   section[data-settings-screen]     the Settings screen, its h1 "Settings" inside
//   [data-notebook-cloth]             the cloth block of a Notebook group, + data-light on a light cloth
//   the Notebook keeps every data-testid of helpers/notebook.ts; its group title is (in) an h2
//   the screen's blocks and rows are found by their drawing and by the groups' names (no hook)
import { expect, test, type Locator, type Page } from '@playwright/test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { spineColour } from '../src/renderer/src/lib/spine'
import {
  confirmButton,
  dataResult,
  readBackup,
  restoreConfirm,
  stableSnapshot,
  waitQuit
} from './helpers/backup'
import { expectInnerSize, expectShown, setContentSize, waitRendered, type Box } from './helpers/book-spread'
import { outlinePdf } from './helpers/contents-panel'
import { stubOpenDialog } from './helpers/dialog'
import { at, startAt } from './helpers/evening'
import { setNextSavePath } from './helpers/export'
import { generated } from './helpers/fixtures'
import { enterFullscreen, expectFullscreen, pointerToMiddle, seen } from './helpers/fullscreen'
import { writeHighlightsFile } from './helpers/highlights-file'
import { launchApp, makeUserDataDir, type LaunchedApp } from './helpers/launch'
import { htmlLook } from './helpers/look'
import { blur } from './helpers/navigation'
import {
  areaHl,
  boxOf,
  countLine,
  groups,
  manyHighlights,
  mountedItems,
  notebookBody,
  notebookState,
  rows,
  scrollNotebook,
  textHl,
  writeSyntheticHighlights
} from './helpers/notebook'
import { getOpenBook, openPath, setCurrentPage } from './helpers/open-book'
import { oldSettingsDialog, readSettingsBytes, readSettingsFile, writeSettingsFile } from './helpers/settings'
import {
  chooseOnSurface,
  closeSurface,
  hasFrame,
  openSurfaceWithKey,
  settingsScreen,
  surfaceRadio
} from './helpers/settings-screen'
import { htmlTheme } from './helpers/themes'

/** Margin Light tokens, as computed styles. */
const INK = 'rgb(20, 23, 26)'
const MUTED = 'rgb(74, 79, 75)'
const PAPER = 'rgb(255, 255, 255)'
const DESK = 'rgb(213, 215, 211)'
const HAIRLINE = 'rgb(185, 188, 182)'
const CONTROL_BORDER = 'rgb(111, 115, 109)'
const MONO = 'Atkinson Hyperlegible Mono Variable'
/** F-059's Light mark colours. */
const MARK = { pink: 'rgb(217, 63, 124)', mint: 'rgb(23, 138, 99)', sky: 'rgb(42, 127, 208)' }
const NEWER_NOTE =
  "settings.json was made by a newer version of Book Reader. Changes here apply until you close the app and won't be saved."

const HT = generated('highlight-text.pdf')
// Missing books: no title is ever read, so the Notebook shows the file name and the Library's rule
// cleans it (decision 13). "alpha_notes" cleaned gives a dark cloth, raw a light one.
const DARK_BOOK = 'C:\\f064-missing\\alpha_notes.pdf'
const LIGHT_BOOK = 'C:\\f064-missing\\kappa_notes.pdf'

const launches: LaunchedApp[] = []
const folders: string[] = []

test.afterEach(async () => {
  for (const launched of launches.splice(0).reverse()) await launched.close({ keepUserData: true })
  for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true })
})

async function userData(settings: Record<string, unknown> = {}): Promise<string> {
  const dir = await makeUserDataDir()
  folders.push(dir)
  await writeSettingsFile(dir, { schemaVersion: 1, theme: 'light', look: 'margin', ocr: 'off', ...settings })
  return dir
}

async function launch(userDataDir: string): Promise<LaunchedApp> {
  const launched = await launchApp({ userDataDir })
  launches.push(launched)
  await expect.poll(() => htmlLook(launched.window)).toBe('margin')
  await resize(launched, 1280, 800)
  return launched
}

async function resize({ app, window }: LaunchedApp, width: number, height: number): Promise<void> {
  await setContentSize(app, width, height)
  await expectInnerSize(window, width, height)
}

/** Three highlights in two books (AC-1). */
async function twoBooks(dir: string): Promise<void> {
  await writeHighlightsFile(dir, HT, [textHl(1, 1, 'First line'), textHl(2, 2, 'Second line')])
  await writeHighlightsFile(dir, outlinePdf(), [textHl(3, 3, 'Third line')])
}

const rail = (window: Page): Locator => window.locator('nav[aria-label="Tools"]')
const railButton = (window: Page, name: string): Locator => rail(window).locator(`button[aria-label="${name}"]`)
const h1 = (window: Page, name: string): Locator => window.getByRole('heading', { level: 1, name, exact: true })
const bar = (window: Page): Locator => window.getByTestId('margin-bar')

const railNames = (window: Page): Promise<string[]> =>
  window.evaluate(`Array.from(document.querySelectorAll('nav[aria-label="Tools"] button'))
    .filter((b) => b.getBoundingClientRect().width > 0)
    .map((b) => b.getAttribute('aria-label'))`) as Promise<string[]>

async function openNotebook(window: Page): Promise<void> {
  await railButton(window, 'Notebook').click()
  await expect.poll(async () => (await notebookState(window)).status, { timeout: 15_000 }).toBe('ok')
}

async function openAtTwo(window: Page): Promise<void> {
  expect(await openPath(window, outlinePdf())).toBe('opened')
  await setCurrentPage(window, 2)
  await expectShown(window, [2, 3])
  await waitRendered(window, 2)
}

async function expectCss(target: Locator, values: Record<string, string>, what: string): Promise<void> {
  for (const [property, value] of Object.entries(values)) {
    await expect(target, `${what}: ${property}`).toHaveCSS(property, value)
  }
}

interface Column {
  x: number
  y: number
  width: number
  height: number
  background: string
  left: string
  right: string
  paddingLeft: string
  paddingRight: string
  deskBeside: string
  areaWidth: number
}

/** The white column: the first ancestor of the Notebook body with a border on both sides. */
const column = (window: Page): Promise<Column> =>
  window.evaluate(`(() => {
    let el = document.querySelector('[data-testid="notebook"]')
    while (el && !(getComputedStyle(el).borderLeftWidth === '1px' && getComputedStyle(el).borderRightWidth === '1px')) {
      el = el.parentElement
    }
    if (!el) throw new Error('no column with side hairlines around the Notebook')
    const s = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    // What a reader sees left of the column, and the width the scroll area leaves for it.
    let beside = document.elementFromPoint(r.x - 20, 400)
    while (beside && getComputedStyle(beside).backgroundColor === 'rgba(0, 0, 0, 0)') beside = beside.parentElement
    let area = el.parentElement
    while (area && !['auto', 'scroll'].includes(getComputedStyle(area).overflowY)) area = area.parentElement
    return { x: r.x, y: r.y, width: r.width, height: r.height, background: s.backgroundColor,
      left: s.borderLeftStyle + ' ' + s.borderLeftColor, right: s.borderRightStyle + ' ' + s.borderRightColor,
      paddingLeft: s.paddingLeft, paddingRight: s.paddingRight,
      deskBeside: beside ? getComputedStyle(beside).backgroundColor : '',
      areaWidth: area ? area.clientWidth : 0 }
  })()`) as Promise<Column>

// Catches: the old bare list (no column, no hairlines), a column not centred beside the rail or
// that narrows with the scrollbar, a small or missing heading, the Back button lost, and the
// header's book buttons left on the Notebook (F-051).
test('F064_AC1_notebookColumn', async () => {
  test.setTimeout(150_000)
  const dir = await userData()
  await twoBooks(dir)
  const launched = await launch(dir)
  const { window } = launched
  await openAtTwo(window)
  await openNotebook(window)
  await expect(rows(window)).toHaveCount(3)

  const col = await column(window)
  expect(Math.abs(col.width - 720), 'width').toBeLessThanOrEqual(0.5)
  expect(Math.abs(col.x - (56 + (1224 - 720) / 2)), `centred in the main area (x ${col.x})`).toBeLessThanOrEqual(1)
  expect(col.y, 'from the top').toBeLessThanOrEqual(0.5)
  expect(col.height, 'the full height').toBeGreaterThanOrEqual(799.5)
  expect(col.background).toBe(PAPER)
  expect(col.deskBeside, 'desk colour beside it').toBe(DESK)
  expect([col.left, col.right]).toEqual([`solid ${HAIRLINE}`, `solid ${HAIRLINE}`])
  expect([col.paddingLeft, col.paddingRight]).toEqual(['32px', '32px'])

  const heading = h1(window, 'Notebook')
  await expectCss(heading, { 'font-size': '24px', 'font-weight': '600' }, 'the heading')
  const lineHeights = (await heading.evaluate((el) => {
    const node = el as unknown as { getBoundingClientRect(): { height: number }; parentElement: typeof el }
    const parent = node.parentElement as unknown as typeof node
    return [node.getBoundingClientRect().height, parent.getBoundingClientRect().height]
  })) as number[]
  expect(lineHeights, 'a heading line 44 px high').toContain(44)
  const head = await boxOf(heading)
  expect(Math.abs(head.x - (col.x + 33)), 'the heading starts after the padding').toBeLessThanOrEqual(1)
  await expect(countLine(window)).toHaveText('3 highlights in 2 books')
  await expectCss(countLine(window), { 'font-size': '13px', color: MUTED }, 'the count line')
  expect((await boxOf(countLine(window))).y, 'under the heading').toBeGreaterThanOrEqual(head.y + head.height - 1)

  // Back stays at the right of the heading's line; F-051 takes the book buttons off it.
  const back = window.getByRole('button', { name: /^Back to / })
  const backBox = await boxOf(back)
  expect(backBox.x, 'Back at the right of the heading').toBeGreaterThanOrEqual(head.x + head.width - 1)
  expect(Math.abs(backBox.y + backBox.height / 2 - (head.y + head.height / 2))).toBeLessThanOrEqual(8)
  expect(backBox.x + backBox.width).toBeLessThanOrEqual(col.x + col.width - 32)
  await expect(window.getByRole('button', { name: 'Open a file', exact: true })).toHaveCount(0)
  await expect(window.getByRole('button', { name: 'Add folder', exact: true })).toHaveCount(0)

  // F-051: the filter box is the one text field.
  await expect(window.getByRole('textbox')).toHaveCount(1)
  await expect(window.getByRole('textbox', { name: 'Filter highlights and notes', exact: true })).toBeVisible()
  await expect(window.getByRole('searchbox')).toHaveCount(0)
  await launched.close({ keepUserData: true })
  launches.pop()

  // With the window's scrollbar showing: still 720, centred in the room left of it.
  const many = await userData()
  await writeSyntheticHighlights(many, DARK_BOOK, manyHighlights(60, 40))
  const second = await launch(many)
  await openNotebook(second.window)
  await expect.poll(() => scrollNotebook(second.window, 100), { message: 'the page scrolls' }).toBeGreaterThan(0)
  await scrollNotebook(second.window, 0)
  const scrolled = await column(second.window)
  expect(scrolled.areaWidth, 'the scrollbar takes its width').toBeLessThan(1224)
  expect(Math.abs(scrolled.width - 720)).toBeLessThanOrEqual(0.5)
  expect(Math.abs(scrolled.x - (56 + (scrolled.areaWidth - 720) / 2)), `x ${scrolled.x}`).toBeLessThanOrEqual(1)
})

// Catches: a cloth from the raw file name or a fixed colour, the edge on a dark cloth or missing on
// a light one, groups without space or hairline, a round dot, small or cramped rows, the note on
// the text's line, the page not at the right, rows that are not buttons (F-051), and a window of rows that
// mounts everything, leaves a gap or overlaps with the new row heights.
test('F064_AC2_groupsAndRows', async () => {
  test.setTimeout(240_000)
  const dark = spineColour('alpha notes')
  const light = spineColour('kappa notes')
  expect([dark.light, light.light, spineColour('alpha_notes').cloth === dark.cloth], 'the test names').toEqual([
    false,
    true,
    false
  ])
  const dir = await userData()
  await writeSyntheticHighlights(dir, DARK_BOOK, [
    textHl(1, 3, 'A pink line', { color: 'pink', note: 'A note on it' }),
    areaHl(2, 4, { color: 'mint' })
  ])
  await writeSyntheticHighlights(dir, LIGHT_BOOK, [textHl(3, 5, 'A sky line', { color: 'sky' })])
  await writeHighlightsFile(dir, outlinePdf(), [textHl(4, 2, 'On a book that is here')])
  const first = await launch(dir)
  const { window } = first
  await openNotebook(window)
  await expect(groups(window)).toHaveCount(3)
  await expect(rows(window)).toHaveCount(4)

  const group = (title: string): Locator => groups(window).filter({ hasText: title })
  const rgb = (hex: string): string =>
    `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`
  const edge = (target: Locator): Promise<boolean> =>
    target.evaluate((el, colour) => {
      const s = (
        globalThis as unknown as { getComputedStyle(e: unknown): { getPropertyValue(n: string): string } }
      ).getComputedStyle(el)
      const solid = (kind: string): boolean =>
        s.getPropertyValue(`${kind}-width`) === '1px' &&
        s.getPropertyValue(`${kind}-style`) === 'solid' &&
        s.getPropertyValue(`${kind}-color`) === colour
      return (
        ['border-top', 'border-bottom', 'border-left', 'border-right'].every(solid) ||
        solid('outline') ||
        s.getPropertyValue('box-shadow').includes(`${colour} 0px 0px 0px 1px`)
      )
    }, CONTROL_BORDER)

  for (const [title, cloth, count] of [
    ['alpha_notes', dark, '2 highlights'],
    ['kappa_notes', light, '1 highlight']
  ] as const) {
    const block = group(title).locator('[data-notebook-cloth]')
    const box = await boxOf(block)
    expect([box.width, box.height], `${title}: the block`).toEqual([6, 32])
    await expect(block, `${title}: the cloth`).toHaveCSS('background-color', rgb(cloth.cloth))
    expect(await edge(block), `${title}: an edge only on a light cloth`).toBe(cloth.light)
    const heading = group(title).locator('h2')
    await expect(heading).toHaveText(title)
    await expectCss(heading, { 'font-size': '15px', 'font-weight': '600' }, `${title}: heading`)
    const countEl = group(title).getByTestId('notebook-group-count')
    await expect(countEl).toHaveText(count)
    await expectCss(countEl, { 'font-size': '13px', color: MUTED }, `${title}: count`)
    const headBox = await boxOf(heading)
    expect((await boxOf(countEl)).x, `${title}: count at the right`).toBeGreaterThanOrEqual(headBox.x + headBox.width - 1)
    await expectCss(group(title), { 'border-bottom-width': '1px', 'border-bottom-color': HAIRLINE }, `${title}: header`)
    await expect(group(title).getByTestId('notebook-badge')).toHaveText('Missing')
  }
  await expect(group('utline').getByTestId('notebook-badge')).toHaveCount(0)

  // 14 px between a group and the header of the next.
  const shape = (await window.evaluate(`Array.from(
      document.querySelectorAll('[data-testid="notebook-group"], [data-testid="notebook-row"]'))
    .map((el) => { const r = el.getBoundingClientRect(); const c = el.querySelector('[data-notebook-cloth]')
      return { header: !!c, top: r.top, bottom: r.bottom, cloth: c ? c.getBoundingClientRect().top : 0 } })`)) as Array<{
    header: boolean
    top: number
    bottom: number
    cloth: number
  }>
  shape.forEach((item, i) => {
    if (item.header && i > 0) {
      expect(Math.abs(item.cloth - shape[i - 1]!.bottom - 14), `group at ${i}: 14 px above`).toBeLessThanOrEqual(1)
    }
  })

  const row = (text: string): Locator => rows(window).filter({ hasText: text })
  for (const [text, colour, page] of [
    ['A pink line', MARK.pink, 'Page 3'],
    ['Area highlight', MARK.mint, 'Page 4'],
    ['A sky line', MARK.sky, 'Page 5']
  ] as const) {
    const one = row(text)
    const box = await boxOf(one)
    expect(box.height, `${text}: at least 44`).toBeGreaterThanOrEqual(44)
    await expectCss(one, { 'border-bottom-width': '1px', 'border-bottom-color': HAIRLINE }, text)
    const dot = one.getByTestId('notebook-row-dot')
    const dotBox = await boxOf(dot)
    expect([dotBox.width, dotBox.height], `${text}: the square`).toEqual([12, 12])
    await expect(dot).toHaveCSS('background-color', colour)
    expect(parseFloat(await dot.evaluate((el) => (globalThis as unknown as { getComputedStyle(e: unknown): { borderTopLeftRadius: string } }).getComputedStyle(el).borderTopLeftRadius)), `${text}: square, not a dot`).toBeLessThanOrEqual(2)
    const body = one.getByTestId('notebook-row-text')
    await expect(body).toHaveCSS('font-size', '15px')
    const bodyBox = await boxOf(body)
    const pageLabel = one.getByTestId('notebook-row-page')
    await expect(pageLabel).toHaveText(page)
    await expectCss(pageLabel, { 'font-size': '13px', color: MUTED }, `${text}: page`)
    await expect(pageLabel).toHaveCSS('font-family', new RegExp(MONO))
    const pageBox = await boxOf(pageLabel)
    expect(pageBox.x, `${text}: page at the right of the text`).toBeGreaterThanOrEqual(bodyBox.x + 100)
    expect(box.x + box.width - (pageBox.x + pageBox.width), `${text}: page at the row's right`).toBeLessThanOrEqual(12)
    expect(bodyBox.y - box.y, `${text}: space above`).toBeGreaterThanOrEqual(7.5)
    expect(box.y + box.height - (bodyBox.y + bodyBox.height), `${text}: space below`).toBeGreaterThanOrEqual(7.5)
  }
  const note = row('A pink line').getByTestId('notebook-row-note')
  await expect(note).toHaveText('A note on it')
  await expect(note.locator('svg')).toHaveCount(1)
  await expectCss(note, { 'font-size': '13px', color: MUTED }, 'the note')
  const noteBox = await boxOf(note)
  const textBox = await boxOf(row('A pink line').getByTestId('notebook-row-text'))
  expect(noteBox.y, 'the note on its own line').toBeGreaterThanOrEqual(textBox.y + textBox.height - 1)
  const noteRow = await boxOf(row('A pink line'))
  expect(noteRow.y + noteRow.height - (noteBox.y + noteBox.height), 'space under the note').toBeGreaterThanOrEqual(7.5)
  // F-051: every row is one button, and the list has no other.
  await expect(notebookBody(window).getByRole('button')).toHaveCount(4)
  for (let i = 0; i < 4; i += 1) {
    await expect(notebookBody(window).getByRole('button').nth(i)).toHaveAttribute('data-testid', 'notebook-row')
  }
  await first.close({ keepUserData: true })
  launches.pop()

  // 5,000 highlights: few mounted, the view always covered, neighbours touching, the last reachable.
  const big = await userData()
  await writeSyntheticHighlights(big, DARK_BOOK, manyHighlights(5000, 200))
  const second = await launch(big)
  await openNotebook(second.window)
  await expect(rows(second.window).first()).toBeVisible()
  const height = (await second.window.evaluate(`(() => { let el = document.querySelector('[data-testid="notebook"]')
    while (el && !['auto', 'scroll'].includes(getComputedStyle(el).overflowY)) el = el.parentElement
    return el ? el.scrollHeight : 0 })()`)) as number
  for (const top of [0, Math.round(height / 2), 'end' as const]) {
    await scrollNotebook(second.window, top)
    // the row under the middle of the window, once the window of rows has followed the scroll
    await expect
      .poll(
        () =>
          second.window.evaluate(
            `!!document.elementFromPoint(668, 400)?.closest('[data-testid="notebook-row"], [data-testid="notebook-group"]')`
          ),
        { message: `rows in view at ${top}` }
      )
      .toBe(true)
    expect(await mountedItems(second.window), `mounted at ${top}`).toBeLessThanOrEqual(40)
    const boxes = (await second.window.evaluate(`Array.from(
        document.querySelectorAll('[data-testid="notebook-group"], [data-testid="notebook-row"]'))
      .map((el) => { const r = el.getBoundingClientRect(); return [r.top, r.bottom] })`)) as Array<[number, number]>
    for (let i = 1; i < boxes.length; i += 1) {
      expect(Math.abs(boxes[i]![0] - boxes[i - 1]![1]), `no gap or overlap at ${top}, item ${i}`).toBeLessThanOrEqual(1)
    }
  }
  await scrollNotebook(second.window, 'end')
  await expect(rows(second.window).filter({ hasText: '00004999' })).toBeInViewport()
})

// Catches: the dialog still opening, a screen that replaces the book (the page lost), the bar or
// the book's rail buttons left, no frame or focus, a way out missing or landing in the wrong place,
// a hidden Library or Notebook spending Escape, and keys or the wheel turning the hidden pages.
test('F064_AC3_settingsIsAScreen', async () => {
  test.setTimeout(180_000)
  const dir = await userData()
  await twoBooks(dir)
  const launched = await launch(dir)
  const { window } = launched
  const screen = settingsScreen(window)
  const settings = railButton(window, 'Settings')

  async function expectScreen(how: string): Promise<void> {
    await expect(screen, `${how}: the screen`).toBeVisible()
    await expect(window.getByRole('dialog'), `${how}: no dialog`).toHaveCount(0)
    await expect(h1(window, 'Settings')).toBeVisible()
    await expect(window.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expectCss(h1(window, 'Settings'), { 'font-size': '24px', 'font-weight': '600' }, 'heading')
    await expect(bar(window)).toBeHidden()
    await expect.poll(() => railNames(window)).toEqual(['Library', 'Notebook', 'Settings'])
    await expect(settings).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => hasFrame(settings, INK), { message: `${how}: Settings framed` }).toBe(true)
    for (const name of ['Library', 'Notebook']) {
      await expect(railButton(window, name)).toHaveAttribute('aria-pressed', 'false')
    }
    await expect(surfaceRadio(window, 'Theme', 'Light'), `${how}: focus on the first control`).toBeFocused()
  }
  async function expectLeft(how: string): Promise<void> {
    await expect(screen, `${how} leaves`).toHaveCount(0)
    await expect(settings, `${how}: focus on the rail's Settings`).toBeFocused()
    await expect(settings).toHaveAttribute('aria-pressed', 'false')
  }
  const ways = [
    ['Escape', () => window.keyboard.press('Escape')],
    ['Ctrl+,', () => window.keyboard.press('Control+,')],
    ['Settings again', () => settings.click()]
  ] as const

  // No book: from the Library.
  await settings.click()
  await expectScreen('from the Library, no book')
  await window.keyboard.press('Escape')
  await expectLeft('Escape')
  await expect(h1(window, 'Library')).toBeVisible()

  await openAtTwo(window)
  for (const [how, leave] of ways) {
    await openSurfaceWithKey(window)
    await expectScreen(`Ctrl+, then ${how}`)
    await expect(window.getByTestId('book-view')).toBeHidden()
    expect((await getOpenBook(window))?.fileName, 'the book stays open').toBe('outline.pdf')
    await leave()
    await expectLeft(how)
    await expect(bar(window)).toBeVisible()
    await expectShown(window, [2, 3])
    await blur(window)
  }

  // The book's keys and the wheel do nothing while the screen shows.
  await settings.click()
  await expectScreen('the button')
  await blur(window)
  for (const key of ['PageDown', 'ArrowRight', 'ArrowLeft', 'Space', 'End', 'Control+f']) await window.keyboard.press(key)
  await window.mouse.move(640, 400)
  await window.mouse.wheel(0, 600)
  // Nothing should happen, so there is no state to wait for.
  await window.waitForTimeout(500)
  expect((await getOpenBook(window))?.currentPage, 'no page turn').toBe(2)
  await expect(window.getByTestId('search-results')).toHaveCount(0)
  await expect(screen).toBeVisible()
  await window.keyboard.press('Escape')
  await expectLeft('Escape')
  await expect(window.getByTestId('search-results')).toHaveCount(0)
  await blur(window)
  await window.keyboard.press('PageDown')
  await expect.poll(async () => (await getOpenBook(window))?.currentPage).toBe(4)

  // From the Library and the Notebook, over an open book: back to the same screen.
  for (const name of ['Library', 'Notebook'] as const) {
    // once: a second click on Library would go back to the book (F-061)
    await railButton(window, name).click()
    for (const [how, leave] of ways) {
      await expect(h1(window, name)).toBeVisible()
      await settings.click()
      await expectScreen(`from the ${name}, ${how}`)
      await leave()
      await expectLeft(how)
      await expect(h1(window, name), `${how} returns to the ${name}`).toBeVisible()
      await expect(railButton(window, name)).toHaveAttribute('aria-pressed', 'true')
    }
  }
  // Library and Notebook on the rail go there, from any screen.
  for (const name of ['Library', 'Notebook', 'Library'] as const) {
    await settings.click()
    await expect(screen).toBeVisible()
    await railButton(window, name).click()
    await expect(screen).toHaveCount(0)
    await expect(h1(window, name)).toBeVisible()
    await expect(railButton(window, name)).toHaveAttribute('aria-pressed', 'true')
  }
})

interface Block {
  x: number
  y: number
  width: number
  height: number
  text: string
  border: string
  background: string
}

/** The screen's blocks, found as AC-4 draws them: 1 px border all round, 4 px corners, 16 px padding. */
const blocks = (window: Page): Promise<Block[]> =>
  window.evaluate(`Array.from(document.querySelectorAll('[data-settings-screen] *')).filter((el) => {
      const s = getComputedStyle(el)
      return ['Top', 'Right', 'Bottom', 'Left'].every((side) => s['border' + side + 'Width'] === '1px' &&
        s['border' + side + 'Style'] === 'solid' && s['padding' + side] === '16px') && s.borderTopLeftRadius === '4px'
    }).map((el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el)
      return { x: r.x, y: r.y, width: r.width, height: r.height, text: el.innerText.trim(),
        border: s.borderTopColor, background: s.backgroundColor } })`) as Promise<Block[]>

const bottomOf = (box: Box): number => box.y + box.height

// Catches: one long panel instead of blocks, a wrong order or name, the old 640 px column, controls
// of their own widths or heights, help beside the control, an ink-filled or unframed choice and time
// fields in the text font.
test('F064_AC4_blocks', async () => {
  test.setTimeout(150_000)
  const dir = await userData({ eveningTheme: 'dark', eveningFrom: '03:00', eveningTo: '03:00' })
  const { window } = await launch(dir)
  await openSurfaceWithKey(window)
  const screen = settingsScreen(window)
  await expect(screen).toBeVisible()

  const found = await blocks(window)
  const names = ['Reading', 'Scanned pages', 'Look up', 'Your data', 'Windows']
  expect(found.map((b) => names.find((n) => b.text.startsWith(n)) ?? b.text), 'blocks in order').toEqual(names)
  const area = (await screen.evaluate((el) => (el as unknown as { clientWidth: number }).clientWidth)) as number
  const left = (await boxOf(screen)).x + (area - 760) / 2
  found.forEach((block, i) => {
    expect(Math.abs(block.width - 760), `${names[i]}: width`).toBeLessThanOrEqual(0.5)
    expect(Math.abs(block.x - left), `${names[i]}: centred`).toBeLessThanOrEqual(1)
    expect([block.border, block.background], `${names[i]}`).toEqual([HAIRLINE, PAPER])
    if (i > 0) expect(Math.abs(block.y - bottomOf(found[i - 1]!) - 12), `${names[i]}: 12 px above`).toBeLessThanOrEqual(0.5)
  })
  await expectCss(h1(window, 'Settings'), { 'font-size': '24px', 'font-weight': '600' }, 'heading')
  expect(bottomOf(await boxOf(h1(window, 'Settings'))), 'the heading above').toBeLessThanOrEqual(found[0]!.y)
  const version = screen.getByText(/^Book Reader \d+\.\d+\.\d+/)
  expect((await boxOf(version)).y, 'the version line last').toBeGreaterThanOrEqual(bottomOf(found[4]!))

  for (const [i, name] of names.entries()) {
    const title = screen.getByText(name, { exact: true })
    await expectCss(title, { 'font-size': '15px', 'font-weight': '600' }, name)
    expect(Math.abs((await boxOf(title)).x - (found[i]!.x + 17)), `${name}: at the block's left`).toBeLessThanOrEqual(1)
  }

  const reading = found[0]!
  const controlLeft = reading.x + reading.width - 17 - 300
  const legend = (group: string): Locator =>
    screen.getByRole('group', { name: group, exact: true }).locator('legend')
  const choices = (group: string): Locator =>
    screen.getByRole('group', { name: group, exact: true }).locator('[data-ui="choices"]')
  for (const [group, chosen] of [
    ['Theme', 'Light'],
    ['Evening theme', 'Dark'],
    ['Default zoom', 'Fit spread'],
    ['Default reading direction', 'Left to right'],
    ['Read text on scanned pages', 'Off'] // userData() seeds ocr: 'off'
  ] as const) {
    const label = legend(group)
    await expectCss(label, { 'font-size': '15px', 'line-height': '36px' }, `${group}: label`)
    const labelBox = await boxOf(label)
    const nameOffset = labelBox.x - (reading.x + 17)
    expect(nameOffset, `${group}: label right of the name column`).toBeGreaterThanOrEqual(115)
    expect(nameOffset, `${group}: label right of the name column`).toBeLessThanOrEqual(140)
    const control = await boxOf(choices(group))
    expect([control.width, control.height], `${group}: control`).toEqual([300, 36])
    expect(Math.abs(control.x - controlLeft), `${group}: control at the right`).toBeLessThanOrEqual(1)
    expect(Math.abs(control.y - labelBox.y), `${group}: on the label's line`).toBeLessThanOrEqual(1)

    const parts = choices(group).locator('label')
    const widths: number[] = []
    for (let i = 0; i < (await parts.count()); i += 1) {
      const part = parts.nth(i)
      widths.push((await boxOf(part)).width)
      const text = ((await part.textContent()) ?? '').trim()
      await expect(part, `${group}: ${text} is never filled`).not.toHaveCSS('background-color', INK)
      expect(await hasFrame(part, INK), `${group}: ${text} framed`).toBe(text === chosen)
      if (text === chosen) await expect(part).toHaveCSS('font-weight', '600')
      else await expect(part).not.toHaveCSS('font-weight', '600')
      // nothing spills out of its part
      const spill = await part.evaluate((el) => {
        const node = el as unknown as { scrollWidth: number; clientWidth: number; scrollHeight: number; clientHeight: number }
        return node.scrollWidth - node.clientWidth > 1 || node.scrollHeight - node.clientHeight > 1
      })
      expect(spill, `${group}: ${text} fits its part`).toBe(false)
    }
    expect(Math.max(...widths) - Math.min(...widths), `${group}: equal parts`).toBeLessThanOrEqual(2)
  }
  // Help at the left under its label; rows 16 px apart, with and without help.
  const help = async (text: string, group: string): Promise<Box> => {
    const line = screen.getByText(text)
    await expectCss(line, { 'font-size': '13px', 'line-height': '18px', color: MUTED }, text)
    const box = await boxOf(line)
    const label = await boxOf(legend(group))
    expect(Math.abs(box.x - label.x), `${group}: help under the label`).toBeLessThanOrEqual(1)
    expect(box.y, `${group}: help under the label`).toBeGreaterThanOrEqual(bottomOf(label) - 1)
    expect(box.x + box.width, `${group}: help left of the control`).toBeLessThanOrEqual(controlLeft)
    return box
  }
  await help('Books that say their own direction open that way.', 'Default reading direction')
  // AC-4's order in Reading: Theme, Evening theme, Default zoom, Default reading direction.
  const tops: number[] = []
  for (const group of ['Theme', 'Evening theme', 'Default zoom', 'Default reading direction']) {
    tops.push((await boxOf(legend(group))).y)
  }
  expect(tops, 'the Reading rows in order').toEqual([...tops].sort((a, b) => a - b))
  const eveningLabel = await boxOf(legend('Evening theme'))
  expect(Math.abs(eveningLabel.y - bottomOf(await boxOf(choices('Theme'))) - 16), '16 px after the Theme row').toBeLessThanOrEqual(1.5)
  // The evening row ends with its help or, at the right, the line for two equal times (seeded).
  const eveningHelp = await help("Switches by this PC's clock. Nothing is looked up online.", 'Evening theme')
  const eveningEnd = Math.max(bottomOf(eveningHelp), bottomOf(await boxOf(screen.getByText('Pick two different times.'))))
  const zoomLabel = await boxOf(legend('Default zoom'))
  expect(Math.abs(zoomLabel.y - eveningEnd - 16), '16 px after the evening row').toBeLessThanOrEqual(1.5)
  const directionLabel = await boxOf(legend('Default reading direction'))
  expect(Math.abs(directionLabel.y - bottomOf(await boxOf(choices('Default zoom'))) - 16), '16 px between rows').toBeLessThanOrEqual(1.5)

  const select = await boxOf(screen.locator('#settings-search-site'))
  expect([select.width, select.height], 'Search site').toEqual([300, 36])
  expect(Math.abs(select.x - controlLeft)).toBeLessThanOrEqual(1)
  const siteLabel = screen.locator('label[for="settings-search-site"]')
  await expect(siteLabel).toHaveText('Search site')
  await expectCss(siteLabel, { 'font-size': '15px', 'line-height': '36px' }, 'Search site label')

  for (const id of ['#settings-evening-from', '#settings-evening-to']) {
    const field = screen.locator(id)
    await expectCss(field, { 'font-size': '13px' }, id)
    await expect(field).toHaveCSS('font-family', new RegExp(MONO))
    const box = await boxOf(field)
    expect(box.height, id).toBe(36)
    expect(box.x, `${id}: in the control column`).toBeGreaterThanOrEqual(controlLeft - 1)
    expect(box.x + box.width, `${id}: in the control column`).toBeLessThanOrEqual(controlLeft + 301)
  }
  for (const name of ['Back up…', 'Restore…']) {
    expect((await boxOf(screen.getByRole('button', { name, exact: true }))).height, name).toBe(36)
  }
})

// Catches: a second set of controls wired to nothing or not saving, the data block's buttons dead
// on the screen, Escape leaving the screen together with the restore question, a restore that
// changes data before it is confirmed, the look switch losing Settings, and the read-only note
// missing, last, or the file written anyway.
test('F064_AC5_everythingStillWorks', async () => {
  test.setTimeout(240_000)
  const dir = await userData()
  const launched = await launch(dir)
  const { app, window } = launched
  // Noon: the evening theme chosen below is not in force, whatever the real clock says.
  await startAt(window, at(12), false)
  await openAtTwo(window)
  await openSurfaceWithKey(window)
  const screen = settingsScreen(window)
  await expect(screen).toBeVisible()

  const saved = (key: string) => async (): Promise<unknown> => (await readSettingsFile(dir))?.[key]
  await chooseOnSurface(window, 'Theme', 'Dark')
  await expect.poll(() => htmlTheme(window)).toBe('dark')
  await expect.poll(saved('theme')).toBe('dark')
  await chooseOnSurface(window, 'Default zoom', 'Fit width')
  await expect.poll(saved('defaultZoom')).toBe('fit-width')
  await chooseOnSurface(window, 'Default reading direction', 'Right to left')
  await expect.poll(saved('defaultDirection')).toBe('rtl')
  await chooseOnSurface(window, 'Evening theme', 'Sepia')
  await screen.locator('#settings-evening-from').fill('21:30')
  await expect.poll(saved('eveningFrom')).toBe('21:30')
  await expect.poll(saved('eveningTheme')).toBe('sepia')
  await screen.locator('#settings-search-site').selectOption('duckduckgo')
  await expect.poll(saved('searchSite')).toBe('duckduckgo')
  // the arrow keys still work on the native radios
  await surfaceRadio(window, 'Read text on scanned pages', 'Off').focus()
  await window.keyboard.press('ArrowLeft')
  await expect.poll(saved('ocr')).toBe('auto')
  await chooseOnSurface(window, 'Read text on scanned pages', 'Off')

  // Back up: the result line in the block.
  const out = await mkdtemp(join(tmpdir(), 'book-reader-e2e-f064-'))
  folders.push(out)
  const backup = join(out, 'from-the-screen.json')
  await setNextSavePath(app, backup)
  await screen.getByRole('button', { name: 'Back up…', exact: true }).click()
  await expect(screen.locator('[data-setting="data"]').getByTestId('data-result')).toHaveAttribute('data-status', 'success', {
    timeout: 15_000
  })
  await expect(dataResult(window)).toContainText(`to "${basename(backup)}".`)
  expect((await readBackup(backup)).files['settings.json']).toMatchObject({ theme: 'dark', searchSite: 'duckduckgo' })

  await chooseOnSurface(window, 'Theme', 'Light')
  await expect.poll(saved('theme')).toBe('light')
  const before = await stableSnapshot(dir)

  // Restore asks first, in a dialog; Escape closes the question only.
  const restore = screen.getByRole('button', { name: 'Restore…', exact: true })
  await stubOpenDialog(app, backup)
  await restore.click()
  await expect(restoreConfirm(window)).toBeVisible()
  await window.keyboard.press('Escape')
  await expect(restoreConfirm(window)).toBeHidden()
  await expect(screen, 'the screen stays').toBeVisible()
  expect(await stableSnapshot(dir), 'nothing changed').toEqual(before)

  await expect(oldSettingsDialog(window)).toHaveCount(0)
  await closeSurface(window)
  await blur(window)
  await window.keyboard.press('PageDown')
  await expect.poll(async () => (await getOpenBook(window))?.currentPage, { message: 'the keys are free again' }).toBe(4)

  // Confirmed, it restores.
  await openSurfaceWithKey(window)
  await stubOpenDialog(app, backup)
  await screen.getByRole('button', { name: 'Restore…', exact: true }).click()
  await confirmButton(window).click()
  await waitQuit(app)
  await launched.close({ keepUserData: true })
  launches.pop()
  const second = await launch(dir)
  await expect.poll(() => htmlTheme(second.window)).toBe('dark')
  await second.close({ keepUserData: true })
  launches.pop()

  // Read-only settings: the note first, the controls work for this session, the file is untouched.
  const newer = await userData({ schemaVersion: 999 })
  const bytes = await readSettingsBytes(newer)
  const third = await launchApp({ userDataDir: newer })
  launches.push(third)
  await resize(third, 1280, 800)
  await openSurfaceWithKey(third.window)
  await expect(settingsScreen(third.window)).toBeVisible()
  const first = (await blocks(third.window))[0]
  expect(first?.text, 'the note is the first block').toContain(NEWER_NOTE)
  await chooseOnSurface(third.window, 'Theme', 'Dark')
  await expect.poll(() => htmlTheme(third.window)).toBe('dark')
  await third.close({ keepUserData: true })
  launches.pop()
  expect((await readSettingsBytes(newer))?.equals(bytes!), 'settings.json unchanged').toBe(true)
})

/** Whether anything on the page can be scrolled sideways. */
const sideways = (window: Page): Promise<string[]> =>
  window.evaluate(`Array.from(document.querySelectorAll('body, body *'))
    .filter((el) => el.scrollWidth > el.clientWidth + 1 && ['auto', 'scroll'].includes(getComputedStyle(el).overflowX))
    .map((el) => el.tagName + ' ' + el.scrollWidth + '>' + el.clientWidth)
    .concat(document.documentElement.scrollWidth > innerWidth ? ['the page'] : [])`) as Promise<string[]>

// Catches: fixed 720 or 760 px columns in a small window, a control left beside its label and cut
// off, a focused control out of view, the rail stepping back on these screens in fullscreen, and
// Escape on Settings also leaving fullscreen.
test('F064_AC6_narrowAndFullscreen', async () => {
  test.setTimeout(180_000)
  const dir = await userData()
  await twoBooks(dir)
  const launched = await launch(dir)
  const { window } = launched
  await openAtTwo(window)
  await resize(launched, 640, 480)

  await openNotebook(window)
  await expect(rows(window)).toHaveCount(3)
  const col = await column(window)
  expect(col.x).toBeGreaterThanOrEqual(56)
  expect(col.x + col.width).toBeLessThanOrEqual(640)
  expect(col.width, 'the width left beside the rail').toBeGreaterThanOrEqual(560)
  expect(await sideways(window)).toEqual([])

  await openSurfaceWithKey(window)
  const screen = settingsScreen(window)
  await expect(screen).toBeVisible()
  for (const block of await blocks(window)) {
    expect(block.x).toBeGreaterThanOrEqual(56)
    expect(block.x + block.width).toBeLessThanOrEqual(640)
    expect(block.width, 'the width left beside the rail').toBeGreaterThanOrEqual(530)
  }
  expect(await sideways(window)).toEqual([])
  const direction = screen.getByRole('group', { name: 'Default reading direction', exact: true })
  const helpBox = await boxOf(screen.getByText('Books that say their own direction open that way.'))
  const control = await boxOf(direction.locator('[data-ui="choices"]'))
  expect(control.y, 'the control under label and help').toBeGreaterThanOrEqual(bottomOf(helpBox) - 1)
  expect(control.width).toBeLessThanOrEqual(300)
  const site = await boxOf(screen.locator('#settings-search-site'))
  expect(site.y).toBeGreaterThanOrEqual(bottomOf(await boxOf(screen.locator('label[for="settings-search-site"]'))) - 1)
  expect(site.width).toBeLessThanOrEqual(300)

  // Tab reaches the last controls and scrolls each into view.
  const restore = screen.getByRole('button', { name: 'Restore…', exact: true })
  for (let i = 0; i < 30; i += 1) {
    await window.keyboard.press('Tab')
    if (await restore.evaluate((el) => el === (globalThis as unknown as { document: { activeElement: unknown } }).document.activeElement)) break
  }
  await expect(restore).toBeFocused()
  await expect(restore).toBeInViewport({ ratio: 1 })
  await screen.getByText(/^Book Reader \d+\.\d+\.\d+/).scrollIntoViewIfNeeded()
  await expect(screen.getByText(/^Book Reader \d+\.\d+\.\d+/)).toBeInViewport()

  await resize(launched, 1280, 800)
  await enterFullscreen(window)
  for (const where of ['Settings', 'Notebook'] as const) {
    if (where === 'Notebook') {
      await window.keyboard.press('Escape')
      await expect(screen).toHaveCount(0)
      await expectFullscreen(window, true)
      await expect(h1(window, 'Notebook')).toBeVisible()
    }
    await blur(window)
    await pointerToMiddle(window)
    // Nothing should happen, so there is no state to wait for.
    await window.waitForTimeout(2_000)
    expect((await seen(rail(window))).opacity, `the rail stays on ${where}`).toBe(1)
    expect((await seen(rail(window))).pointer).not.toBe('none')
  }
  await window.keyboard.press('Control+,')
  await expect(screen).toBeVisible()
  await window.keyboard.press('F11')
  await expectFullscreen(window, false)
  await expect(screen).toBeVisible()
})

// Catches: a Notebook or Settings screen without its Margin drawing; and saves the pictures the
// ui-designer holds beside DetailNotebook and DetailSettings.
test('F064_AC7_classicAndPictures', async () => {
  test.setTimeout(180_000)
  const seed = async (): Promise<string> => {
    const dir = await userData()
    await writeSyntheticHighlights(dir, DARK_BOOK, [
      textHl(1, 3, 'A pink line that a reader marked in this book', { color: 'pink', note: 'A note on it' }),
      areaHl(2, 4, { color: 'mint' })
    ])
    await writeSyntheticHighlights(dir, LIGHT_BOOK, [textHl(3, 5, 'A sky line', { color: 'sky' })])
    await writeHighlightsFile(dir, HT, [textHl(4, 1, 'A sunny line', { color: 'sunny' })])
    return dir
  }

  const { window } = await launch(await seed())
  await openNotebook(window)
  await expect(window.locator('[data-notebook-cloth]')).toHaveCount(3)
  await window.evaluate('document.fonts.ready.then(() => true)')
  await window.screenshot({ path: 'test-results/margin-notebook.png' })
  await openSurfaceWithKey(window)
  await expect(settingsScreen(window)).toBeVisible()
  await window.screenshot({ path: 'test-results/margin-settings.png' })
  await chooseOnSurface(window, 'Theme', 'Dark')
  await expect.poll(() => htmlTheme(window)).toBe('dark')
  await window.screenshot({ path: 'test-results/margin-settings-dark.png' })
})
