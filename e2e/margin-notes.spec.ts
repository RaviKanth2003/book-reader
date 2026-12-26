// F-065: margin notes. Fixtures: highlight-text.pdf (432 x 648 pt; page 2 holds S1, S2 and the first
// line of S3, page 3 the second), rtl.pdf, outline.pdf. e2e code has no DOM types.
//
// Test contract (docs/plans/F-065-plan.md section 3):
//   rail button[aria-label="Margin notes"]       aria-pressed; hint in [data-rail-label] and as its description
//   [data-margin-slips][data-page]
//     button[data-testid="margin-slip"][data-highlight-id]   page order; aria-current="true" when selected
//       [data-slip-mark]   the colour square      [data-slip-heading]   "Area · page 3"
//       [data-slip-text]   dir="auto"
//   button[data-testid="slip-fold"]              "+3", name "3 more notes"
//   [data-testid="slip-fold-list"] > [data-testid="slip-fold-row"][data-highlight-id]
//   [data-testid="highlight-pointed"]            the outline of a pointed slip's boxes, one a box
//
// F-066 (docs/plans/F-066-plan.md section 3): the edited slip is replaced, in its page's
// [data-margin-slips], by the note editor (not a margin-slip, no aria-current):
//   div[role="group"][aria-label="Note editor"][data-testid="note-editor"][data-slip-editor][data-highlight-id]
//     [data-slip-mark], one line of the highlight's text, "Note", textbox "Note", button "Done"
//     ("Not saved yet" when a save failed); no "Close note". A click opens it, Enter only selects.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { mkdir, rm } from 'node:fs/promises'
import {
  expectHorizontallyCentered,
  expectInnerSize,
  expectShown,
  pageOf,
  readingArea,
  bookViewMode,
  screenshot,
  setContentSize,
  shownPages,
  waitRendered,
  type Box
} from './helpers/book-spread'
import { closeContents, outlinePdf } from './helpers/contents-panel'
import { generated } from './helpers/fixtures'
import {
  addNoteButton,
  badges,
  editNoteButton,
  noteBox,
  noteEditor,
  notSavedLine,
  SAVE_FAILED_TOAST,
  savedById,
  selectHighlight,
  swatch
} from './helpers/highlight-notes'
import { settledHighlights } from './helpers/highlights'
import { highlightsFilePath, readHighlightsFile, sampleHighlight, writeHighlightsFile } from './helpers/highlights-file'
import { launchApp, makeUserDataDir, type LaunchedApp } from './helpers/launch'
import { htmlLook } from './helpers/look'
import { arrow, blur } from './helpers/navigation'
import { getOpenBook, openPath, setCurrentPage, toastTexts } from './helpers/open-book'
import { searchInput, closeSearchButton } from './helpers/search'
import { readSettingsFile, writeSettingsFile } from './helpers/settings'
import { closeSurface, hasFrame, openSurfaceWithKey } from './helpers/settings-screen'
import {
  deleteButton,
  expectBoxClose,
  fixtureHighlight,
  getHighlightSelection,
  highlightBoxes,
  highlightText,
  highlightTextSpec,
  outlines,
  pageRect,
  undoButton,
  waitTextLayers
} from './helpers/text-highlighter'
import { ctrlWheel, nextFrames, setModalOpen } from './helpers/zoom'

const INK = 'rgb(20, 23, 26)'
const MUTED = 'rgb(74, 79, 75)'
const PAPER = 'rgb(255, 255, 255)'
const HAIRLINE = 'rgb(185, 188, 182)'
const CLEAR = 'rgba(0, 0, 0, 0)'
const DARK_TEXT = 'rgb(217, 217, 217)'
const DARK_MUTED = 'rgb(154, 154, 154)'
/** F-059's mark colours (Light, Dark). */
const MARK = {
  sunny: ['rgb(163, 122, 0)', 'rgb(242, 194, 0)'],
  pink: ['rgb(217, 63, 124)', 'rgb(255, 111, 168)'],
  mint: ['rgb(23, 138, 99)', 'rgb(63, 208, 160)'],
  sky: ['rgb(42, 127, 208)', 'rgb(90, 174, 255)']
} as const

const BOOK = (): string => generated('highlight-text.pdf')
const HINT_ZOOM = 'Margin notes show at Fit spread'
const HINT_NARROW = 'Margin notes show in a wider window'

const launches: LaunchedApp[] = []
const folders: string[] = []

test.afterEach(async () => {
  for (const launched of launches.splice(0).reverse()) await launched.close({ keepUserData: true })
  for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true })
})

interface LaunchOptions {
  settings?: Record<string, unknown>
  /** Highlights written before the launch, per book. */
  saved?: Array<[string, unknown[]]>
}

async function launch({ settings = {}, saved = [] }: LaunchOptions = {}): Promise<LaunchedApp> {
  const userDataDir = await makeUserDataDir()
  folders.push(userDataDir)
  await writeSettingsFile(userDataDir, { schemaVersion: 1, theme: 'light', look: 'margin', ocr: 'off', ...settings })
  for (const [book, items] of saved) await writeHighlightsFile(userDataDir, book, items)
  return start(userDataDir)
}

async function start(userDataDir: string): Promise<LaunchedApp> {
  const launched = await launchApp({ userDataDir })
  launches.push(launched)
  await expect.poll(() => htmlLook(launched.window), { message: 'the saved look' }).toBe('margin')
  await resize(launched, 1280, 800)
  return launched
}

async function resize({ app, window }: LaunchedApp, width: number, height: number): Promise<void> {
  await setContentSize(app, width, height)
  await expectInnerSize(window, width, height)
  await nextFrames(window)
}

/** Opens `file` at `page`, waits for the pages in `shown` and the highlights. */
async function openAt(window: Page, file: string, page = 2, shown = [2, 3]): Promise<void> {
  expect(['opened', 'unchanged']).toContain(await openPath(window, file))
  await setCurrentPage(window, page)
  await expectShown(window, shown)
  await waitRendered(window, shown.length)
  await settledHighlights(window)
}

const rail = (window: Page): Locator => window.locator('nav[aria-label="Tools"]')
const railButton = (window: Page, name: string): Locator => rail(window).locator(`button[aria-label="${name}"]`)
const notesButton = (window: Page): Locator => railButton(window, 'Margin notes')
const notesLabel = (window: Page): Locator => notesButton(window).locator('xpath=..').locator('[data-rail-label]')

const slips = (window: Page): Locator => window.getByTestId('margin-slip')
const slip = (window: Page, id: string): Locator =>
  window.locator(`[data-testid="margin-slip"][data-highlight-id="${id}"]`)
const fold = (window: Page): Locator => window.getByTestId('slip-fold')
const foldList = (window: Page): Locator => window.getByTestId('slip-fold-list')
const foldRows = (window: Page): Locator => window.getByTestId('slip-fold-row')
const pointed = (window: Page): Locator => window.getByTestId('highlight-pointed')

const idsOf = (locator: Locator): Promise<string[]> =>
  locator.evaluateAll((list) =>
    list.map((el) => (el as unknown as { getAttribute(n: string): string }).getAttribute('data-highlight-id'))
  )

const css = (locator: Locator, property: string): Promise<string> =>
  locator.evaluate(
    (el, name) =>
      (
        globalThis as unknown as { getComputedStyle(e: unknown): { getPropertyValue(n: string): string } }
      ).getComputedStyle(el).getPropertyValue(name),
    property
  )

async function boxOf(locator: Locator, what: string): Promise<Box> {
  await expect(locator, what).toBeVisible()
  return (await locator.boundingBox())!
}

const near = (actual: number, expected: number, slack: number, what: string): void =>
  expect(Math.abs(actual - expected), `${what}: ${actual} vs ${expected}`).toBeLessThanOrEqual(slack)

/** The width of the solid ink ring round an element (border, inset or outer shadow, solid outline). */
async function inkRing(locator: Locator, ink = INK): Promise<number> {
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
  const border = style === 'solid' && color === ink ? parseFloat(width!) : 0
  const spread = shadow!
    .split(/,(?![^(]*\))/)
    .filter((part) => part.includes(ink))
    .map((part) => parseFloat(part.replace(ink, '').trim().split(/\s+/)[3] ?? '0'))
    .reduce((sum, value) => sum + value, 0)
  const outline = outlineStyle === 'solid' && outlineColor === ink ? parseFloat(outlineWidth!) : 0
  return Math.max(border + spread, outline)
}

async function expectSelected(window: Page, id: string): Promise<void> {
  await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(id)
  await expect(slip(window, id), 'the selected slip').toHaveAttribute('aria-current', 'true')
  await expect.poll(() => inkRing(slip(window, id)), { message: '2 px ink ring' }).toBeGreaterThanOrEqual(2)
}

const widths = async (window: Page): Promise<number[]> =>
  (await shownPages(window)).map((p) => Math.round(p.box.width))

const pageSizes = async (window: Page): Promise<number[][]> =>
  (await shownPages(window)).map((p) => [p.box.width, p.box.height])

async function expectWidths(window: Page, width: number, what: string): Promise<void> {
  await expect
    .poll(async () => (await widths(window)).map((w) => Math.abs(w - width) <= 1), { message: `${what}: pages ${width} px` })
    .toEqual([true, true])
}

const saved = async (userDataDir: string): Promise<unknown> => (await readSettingsFile(userDataDir))?.['marginNotes']

/** S1 with a note, S2 without, a noted area on page 3 near its right edge. */
async function threeSaved() {
  const s1 = { ...(await fixtureHighlight(1, 'S1')), note: 'Why he goes to sea.' }
  // 3 pt lower than the printed line: under S1's open editor (154 px and the 8 px gap) S2's slip is then
  // pushed about 46 px and stays a slip. On the line itself it is 49 px, past the 48 px limit: it folds.
  const line = await fixtureHighlight(2, 'S2')
  const rects = line.rects.map(([x0, y0, x1, y1]) => [x0!, y0! - 3, x1!, y1! - 3])
  const s2 = { ...line, rects, color: 'pink' }
  const area = {
    id: '00000000-0000-4000-8000-000000000003',
    createdAt: '2026-11-20T10:00:00.000Z',
    kind: 'area' as const,
    page: 3,
    rects: [[330, 200, 428, 280]],
    color: 'mint',
    note: 'The harbour.'
  }
  return { s1, s2, area }
}

/** F-066: a click on a slip opens the editor, so selecting from the slip is the keyboard's Enter. */
async function choose(target: Locator): Promise<void> {
  await target.focus()
  await target.press('Enter')
}

const marginEditor = (window: Page, page: number): Locator =>
  window.locator(`[data-margin-slips][data-page="${page}"] [data-testid="note-editor"]`)

/** A highlight on one line of S3 (`line` 0 is on page 2, 1 on page 3) with `note`. */
async function s3Line(n: number, line: 0 | 1, note: string) {
  const part = (await highlightTextSpec()).sentences.S3.lines[line]!
  return { ...sampleHighlight(n, part.page), rects: [[...part.box]], text: part.text, note }
}

/** Six one-line highlights on page 2, 15 pt apart; notes on the 1st, 3rd and 5th. */
const crowded = () =>
  Array.from({ length: 6 }, (_, i) => ({
    ...sampleHighlight(i + 1, 2),
    rects: [[54, 500 - 15 * i, 300, 510 - 15 * i]],
    ...(i % 2 === 0 ? { note: `Note ${i + 1}` } : {})
  }))

// Catches: the button in the wrong place or wired to nothing, a choice kept only in memory, `M`
// taken from a text field, or acting behind Settings, a dialog or the Library.
test('F065_AC1_buttonKeyRemembered', async () => {
  test.setTimeout(120_000)
  const first = await launch()
  const { window, userDataDir } = first
  await openAt(window, BOOK())

  const names = (await window.evaluate(`Array.from(document.querySelectorAll('nav[aria-label="Tools"] button'))
    .filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.getAttribute('aria-label'))`)) as string[]
  expect(names.slice(names.indexOf('Bookmarks'), names.indexOf('Bookmarks') + 3)).toEqual([
    'Bookmarks',
    'Margin notes',
    'View'
  ])
  const button = notesButton(window)
  const expectOn = async (on: boolean, what: string): Promise<void> => {
    await nextFrames(window)
    await expect(button, what).toHaveAttribute('aria-pressed', String(on))
  }
  await expectOn(false, 'first use: off')

  await button.click()
  await expectOn(true, 'a click')
  await expect.poll(() => hasFrame(button, INK), { message: 'the 2 px ink frame' }).toBe(true)
  await expect.poll(() => saved(userDataDir)).toBe(true)
  await button.click()
  await expectOn(false, 'a second click')
  await expect.poll(() => saved(userDataDir)).toBe(false)

  await blur(window)
  await window.keyboard.press('m')
  await expectOn(true, 'M')
  await expect.poll(() => saved(userDataDir)).toBe(true)
  await window.keyboard.press('Shift+M')
  await expectOn(false, 'Shift+M')
  await expect.poll(() => saved(userDataDir)).toBe(false)
  // M on a focused button works too.
  await button.focus()
  await window.keyboard.press('m')
  await expectOn(true, 'M on a focused button')

  await window.keyboard.press('Control+m')
  await expectOn(true, 'Ctrl+M does nothing')

  await window.keyboard.press('Control+f')
  await expect(searchInput(window)).toBeFocused()
  await window.keyboard.press('m')
  await expect(searchInput(window)).toHaveValue('m')
  await expectOn(true, 'm typed in the search field')
  await closeSearchButton(window).click()
  await nextFrames(window)

  await openSurfaceWithKey(window)
  await window.keyboard.press('m')
  await nextFrames(window)
  await closeSurface(window)
  await expectOn(true, 'M with Settings open')

  await setModalOpen(window, true)
  await window.keyboard.press('m')
  await nextFrames(window)
  await setModalOpen(window, false)
  await expectOn(true, 'M with a dialog open')

  await blur(window)
  await window.keyboard.press('Control+l')
  await expect(button, 'over the Library the button is hidden').toBeHidden()
  await window.keyboard.press('m')
  await nextFrames(window)
  await window.keyboard.press('Control+l')
  await expect(button).toBeVisible()
  await expectOn(true, 'M over the Library')
  expect(await saved(userDataDir)).toBe(true)

  await first.close({ keepUserData: true })
  launches.splice(launches.indexOf(first), 1)
  const second = await start(userDataDir)
  expect(await openPath(second.window, outlinePdf())).toBe('opened')
  await expect(notesButton(second.window), 'after a restart, in another book').toHaveAttribute('aria-pressed', 'true')
})

// Catches: the pages keeping their size, 180 px taken once or off the wrong rectangle, a size that
// depends on whether the spread has a highlight, and the shown page lost on a toggle.
test('F065_AC2_marginsAndPageSize', async () => {
  test.setTimeout(120_000)
  const { window } = await launch()
  await openAt(window, BOOK())
  await expectWidths(window, 469, 'off')

  await blur(window)
  await window.keyboard.press('m')
  await expectWidths(window, 404, 'on')
  const pages = await shownPages(window)
  near(pageOf(pages, 2).box.height, 606, 1, 'height')
  expectHorizontallyCentered(
    pages.map((p) => p.box),
    await readingArea(window),
    'the pair'
  )
  expect(pages.map((p) => p.page), 'the shown pages are kept').toEqual([2, 3])
  expect((await getOpenBook(window))?.currentPage).toBe(2)
  const boxes = pages.map((p) => p.box)

  await setCurrentPage(window, 1)
  await expectShown(window, [1])
  await waitRendered(window, 1)
  const cover = pageOf(await shownPages(window), 1).box
  near(cover.height, boxes[0]!.height, 0.5, 'the cover alone is as high as the spread')
  near(cover.width, boxes[0]!.width, 0.5, 'and as wide as one of its pages')

  await setCurrentPage(window, 2)
  await expectShown(window, [2, 3])
  await waitRendered(window, 2)
  await waitTextLayers(window, [2, 3])
  const unchanged = async (what: string): Promise<void> => {
    await nextFrames(window)
    ;(await shownPages(window)).forEach((p, i) => expectBoxClose(p.box, boxes[i]!, 0.5, what))
  }
  await unchanged('back on 2-3')
  const spec = await highlightTextSpec()
  await highlightText(window, 2, spec.sentences.S1.text)
  await expect(slips(window)).toHaveCount(1)
  await unchanged('a new highlight')
  const [made] = await highlightBoxes(window, 2)
  await selectHighlight(window, 2, made!.id)
  await deleteButton(window).click()
  await expect(slips(window)).toHaveCount(0)
  await unchanged('a deleted highlight')

  await blur(window)
  await window.keyboard.press('m')
  await expectWidths(window, 469, 'off again')
  expect((await getOpenBook(window))?.currentPage).toBe(2)
})

// Catches: slips in the inner margin or all on one side, level with the page or the last line, an
// excerpt beside a note, an uncut note, the badge left on, and a Dark slip that keeps its box.
test('F065_AC3_slipsBesideLines', async () => {
  test.setTimeout(180_000)
  const { s1, s2, area } = await threeSaved()
  const long = await s3Line(4, 0, 'word '.repeat(60).trim())
  const items = [s1, s2, long, area]
  const { window } = await launch({ settings: { marginNotes: true }, saved: [[BOOK(), items]] })
  await openAt(window, BOOK())

  await expect(slips(window)).toHaveCount(4)
  expect(await idsOf(slips(window)), 'page order').toEqual([s1.id, s2.id, long.id, area.id])
  await expect(badges(window), 'no badge while slips show').toHaveCount(0)

  for (const item of items) {
    const page = item.page
    const id = item.id
    const paper = await pageRect(window, page)
    const rects = (await highlightBoxes(window, page)).find((h) => h.id === id)!.rects
    const where = await boxOf(slip(window, id), id)
    near(where.width, 160, 0.5, `${id} width`)
    near(where.x, page === 2 ? paper.x - 170 : paper.x + paper.width + 10, 1, `${id}: centred in its page's outer margin`)
    near(where.y, paper.y + rects[0]!.y - 6, 1, `${id}: level with the first line`)
    const text = slip(window, id).locator('[data-slip-text]')
    await expect(text).toHaveAttribute('dir', 'auto')
    expect([await css(text, 'font-size'), await css(text, 'line-height')]).toEqual(['13px', '17px'])
  }

  const noted = slip(window, s1.id)
  await expect(noted.locator('[data-slip-text]')).toHaveText('Why he goes to sea.')
  await expect(noted).not.toContainText('quick brown')
  expect(await css(noted.locator('[data-slip-text]'), 'color'), 'a note in ink').toBe(INK)
  expect([
    await css(noted, 'padding-top'),
    await css(noted, 'padding-right'),
    await css(noted, 'padding-bottom'),
    await css(noted, 'padding-left')
  ]).toEqual(['6px', '8px', '6px', '8px'])
  expect(await css(noted, 'background-color')).toBe(PAPER)
  expect([
    await css(noted, 'border-top-width'),
    await css(noted, 'border-top-style'),
    await css(noted, 'border-top-color'),
    await css(noted, 'border-top-left-radius')
  ]).toEqual(['1px', 'solid', HAIRLINE, '4px'])

  const excerpt = slip(window, s2.id)
  near((await boxOf(excerpt, 'S2')).height, 32, 0.5, 'an excerpt slip is 32 px high')
  const line = excerpt.locator('[data-slip-text]')
  await expect(line).toContainText('Two lines of text')
  expect(await css(line, 'color'), 'an excerpt is muted').toBe(MUTED)
  near((await boxOf(line, 'the excerpt')).height, 17, 0.5, 'one line')
  expect(
    await line.evaluate((el) => {
      const e = el as unknown as { scrollWidth: number; clientWidth: number; scrollHeight: number; clientHeight: number }
      return e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight
    }),
    'cut'
  ).toBe(true)

  near((await boxOf(slip(window, long.id), 'the long note')).height, 82, 3, '4 lines of note')

  const areaSlip = slip(window, area.id)
  await expect(areaSlip.locator('[data-slip-heading]')).toHaveText('Area · page 3')
  await expect(areaSlip.locator('[data-slip-text]')).toHaveText('The harbour.')

  for (const [item, colour] of [[s1, 'sunny'], [s2, 'pink'], [area, 'mint']] as const) {
    const mark = slip(window, item.id).locator('[data-slip-mark]')
    const box = await boxOf(mark, `${colour} square`)
    expect([box.width, box.height]).toEqual([12, 12])
    expect(await css(mark, 'background-color'), colour).toBe(MARK[colour][0])
  }
  const mark = await boxOf(noted.locator('[data-slip-mark]'), 'the square')
  near((await boxOf(noted.locator('[data-slip-text]'), 'the note')).x - (mark.x + mark.width), 6, 0.5, 'square to text')

  // Dark: no box, no edge, muted text; ink on hover.
  const dark = await launch({ settings: { theme: 'dark', marginNotes: true }, saved: [[BOOK(), items]] })
  await openAt(dark.window, BOOK())
  const darkSlip = slip(dark.window, s1.id)
  await dark.window.mouse.move(1270, 400)
  await expect(darkSlip).toBeVisible()
  expect(await css(darkSlip, 'background-color'), 'no box').toBe(CLEAR)
  const edge = [await css(darkSlip, 'border-top-width'), await css(darkSlip, 'border-top-color')]
  expect(edge[0] === '0px' || edge[1] === CLEAR, `no edge: ${edge.join(' ')}`).toBe(true)
  expect(await css(darkSlip, 'box-shadow')).toBe('none')
  const darkText = darkSlip.locator('[data-slip-text]')
  expect(await css(darkText, 'color'), 'muted at rest').toBe(DARK_MUTED)
  await darkSlip.hover()
  await expect.poll(() => css(darkText, 'color'), { message: 'ink on hover' }).toBe(DARK_TEXT)
  expect(await css(darkSlip.locator('[data-slip-mark]'), 'background-color')).toBe(MARK.sunny[1])
})

// Catches: a slip that only looks like a button, an outline on one box only, a ring that doesn't
// follow J, slips read once and never updated, buttons over the margin, and a wheel that turns the
// page instead of scrolling a long note.
test('F065_AC4_slipAndHighlight', async () => {
  test.setTimeout(180_000)
  const { s1, s2, area } = await threeSaved()
  const long = await s3Line(4, 1, 'word '.repeat(200).trim())
  const launched = await launch({ settings: { marginNotes: true }, saved: [[BOOK(), [s1, s2, long, area]]] })
  const { window } = launched
  await openAt(window, BOOK())
  await waitTextLayers(window, [2, 3])
  await expect(slips(window)).toHaveCount(4)
  const rest = (): Promise<void> => window.mouse.move(1270, 400)

  const rects = (await highlightBoxes(window, 2)).find((h) => h.id === s2.id)!.rects
  await slip(window, s2.id).hover()
  await expect(pointed(window), 'one outline a box').toHaveCount(2)
  const paper = await pageRect(window, 2)
  for (const [i, rect] of rects.entries()) {
    expectBoxClose(
      (await pointed(window).nth(i).boundingBox())!,
      { ...rect, x: paper.x + rect.x, y: paper.y + rect.y },
      3,
      'outline'
    )
    expect(await hasFrame(pointed(window).nth(i), INK), '2 px ink outline').toBe(true)
  }
  await rest()
  await expect(pointed(window)).toHaveCount(0)
  await slip(window, s1.id).focus()
  await expect(pointed(window), 'focus outlines too').toHaveCount(1)

  await window.keyboard.press('Enter')
  await expectSelected(window, s1.id)
  await expect(editNoteButton(window)).toBeVisible()
  await choose(slip(window, s2.id))
  await expectSelected(window, s2.id)
  await expect(addNoteButton(window)).toBeVisible()
  await expect(deleteButton(window)).toBeVisible()
  await expect(outlines(window)).toHaveCount(2)
  expect(await inkRing(slip(window, s1.id)), 'no ring on the others').toBeLessThan(2)

  // Chosen on the page: the ring follows; the buttons stay between the pages' outer edges.
  await selectHighlight(window, 3, area.id)
  await expectSelected(window, area.id)
  const left = (await pageRect(window, 2)).x
  const right = await pageRect(window, 3)
  const between = async (locator: Locator, what: string): Promise<void> => {
    const box = await boxOf(locator, what)
    expect(box.x, `${what}: not in the left margin`).toBeGreaterThanOrEqual(left - 0.5)
    expect(box.x + box.width, `${what}: not in the right margin`).toBeLessThanOrEqual(right.x + right.width + 0.5)
  }
  await between(window.locator('[data-ui="float"]').filter({ has: deleteButton(window) }), 'the selection buttons')

  await blur(window)
  await window.keyboard.press('n')
  await expect(noteBox(window)).toHaveValue('The harbour.')
  // F-066: the editor is the slip, in page 3's margin.
  await expect(marginEditor(window, 3), 'the note editor').toBeVisible()
  await noteBox(window).fill('A new harbour.')
  await noteEditor(window).getByRole('button', { name: 'Done', exact: true }).click()
  await expect(noteEditor(window)).toHaveCount(0)
  await expect(slip(window, area.id).locator('[data-slip-text]')).toHaveText('A new harbour.')

  await choose(slip(window, s1.id))
  await swatch(window, 'sky').click()
  await expect.poll(() => css(slip(window, s1.id).locator('[data-slip-mark]'), 'background-color')).toBe(MARK.sky[0])
  await blur(window)
  await nextFrames(window)
  await window.keyboard.press('j')
  await expectSelected(window, s2.id)
  await expect.poll(() => inkRing(slip(window, s1.id))).toBeLessThan(2)

  near((await boxOf(slip(window, long.id), 'the long note')).height, 82, 3, 'unselected: 4 lines')
  await choose(slip(window, long.id))
  await expectSelected(window, long.id)
  await expect
    .poll(async () => Math.abs((await boxOf(slip(window, long.id), 'selected')).height - 218), { message: '12 lines' })
    .toBeLessThanOrEqual(4)
  await slip(window, long.id).hover()
  await window.mouse.wheel(0, 300)
  await expect
    .poll(
      () =>
        slip(window, long.id).evaluate((el) => {
          const root = el as unknown as { scrollTop: number; querySelectorAll(s: string): Iterable<{ scrollTop: number }> }
          return [root, ...root.querySelectorAll('*')].some((node) => node.scrollTop > 0)
        }),
      { message: 'the long note scrolls inside itself' }
    )
    .toBe(true)
  await expectShown(window, [2, 3])
  await rest()

  await blur(window)
  await window.keyboard.press('Escape')
  await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBeNull()
  await nextFrames(window)
  await highlightText(window, 2, (await highlightTextSpec()).sentences.S3.lines[0]!.text)
  await expect(slips(window), 'a new highlight has its slip at once').toHaveCount(5)

  await choose(slip(window, s1.id))
  await deleteButton(window).click()
  await expect(slip(window, s1.id)).toHaveCount(0)
  await expect(slips(window)).toHaveCount(4)
  await undoButton(window).click()
  await expect(slip(window, s1.id).locator('[data-slip-text]')).toHaveText('Why he goes to sea.')
  await expect(slips(window)).toHaveCount(5)
  await expect.poll(async () => (await savedById(launched, BOOK())).get(s1.id)?.['note']).toBe('Why he goes to sea.')
})

// Catches: slips on top of each other or far from their lines, excerpts kept before notes, the
// selected slip folded, a list that Escape can't close or that also drops the selection.
test('F065_AC5_crowdedFold', async () => {
  test.setTimeout(150_000)
  const items = crowded()
  const id = (n: number): string => items[n - 1]!.id
  const { window } = await launch({ settings: { marginNotes: true }, saved: [[BOOK(), items]] })
  await openAt(window, BOOK())

  await expect(fold(window)).toHaveText('+3')
  await expect(fold(window)).toHaveAccessibleName('3 more notes')
  await expect(slips(window)).toHaveCount(3)
  expect(await idsOf(slips(window)), 'the notes take room first').toEqual([id(1), id(3), id(5)])
  near((await boxOf(fold(window), '+3')).height, 36, 0.5, '+3 height')
  expect(await hasFrame(fold(window), INK), '2 px ink frame').toBe(true)

  const paper = await pageRect(window, 2)
  const rects = await highlightBoxes(window, 2)
  const stacked: Box[] = [await boxOf(fold(window), '+3')]
  for (const n of [1, 3, 5]) {
    const box = await boxOf(slip(window, id(n)), `note ${n}`)
    const wanted = paper.y + rects.find((h) => h.id === id(n))!.rects[0]!.y - 6
    expect(box.y - wanted, `note ${n}: pushed down at most 48`).toBeLessThanOrEqual(48.5)
    expect(box.y - wanted, `note ${n}: not above its line`).toBeGreaterThanOrEqual(-1)
    stacked.push(box)
  }
  stacked.sort((a, b) => a.y - b.y)
  stacked.forEach((box, i) => {
    expect(box.x + box.width, 'not over the page').toBeLessThanOrEqual(paper.x + 0.5)
    expect(box.y).toBeGreaterThanOrEqual(paper.y - 0.5)
    expect(box.y + box.height).toBeLessThanOrEqual(paper.y + paper.height + 0.5)
    if (i > 0) expect(box.y - (stacked[i - 1]!.y + stacked[i - 1]!.height), '8 px apart').toBeGreaterThanOrEqual(7.5)
  })

  // J to a folded one brings it out and folds another.
  await choose(slip(window, id(1)))
  await blur(window)
  await window.keyboard.press('j')
  await expectSelected(window, id(2))
  const shown = await idsOf(slips(window))
  expect([3, 5].some((n) => !shown.includes(id(n))), 'another is folded').toBe(true)
  await expect(fold(window)).toHaveAccessibleName(`${6 - shown.length} more notes`)

  await choose(slip(window, id(1)))
  await expect(slips(window)).toHaveCount(3)
  await fold(window).click()
  await expect(foldList(window)).toBeVisible()
  await expect(foldRows(window)).toHaveCount(3)
  expect(await idsOf(foldRows(window))).toEqual([id(2), id(4), id(6)])
  await expect(foldRows(window).first()).toContainText('Sample sentence 2.')
  await window.keyboard.press('Escape')
  await expect(foldList(window)).toHaveCount(0)
  await expect(fold(window), 'the focus is back on +3').toBeFocused()
  expect((await getHighlightSelection(window)).selectedId, 'the selection is kept').toBe(id(1))
  await nextFrames(window)
  await window.keyboard.press('Escape')
  await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBeNull()

  await fold(window).focus()
  await window.keyboard.press('Enter')
  await expect(foldList(window), 'Enter opens it').toBeVisible()
  const third = await pageRect(window, 3)
  await window.mouse.click(third.x + third.width + 90, third.y + third.height - 20)
  await expect(foldList(window), 'a click outside closes it').toHaveCount(0)

  await fold(window).click()
  await foldRows(window).nth(1).click()
  await expect(foldList(window)).toHaveCount(0)
  await expectSelected(window, id(4))
})

// Catches: margins kept where the page would be too small or the zoom is not Fit spread, the badge
// not coming back, a button that turns itself off, and a list left open after the margins go.
test('F065_AC6_whenTheyCannotShow', async () => {
  test.setTimeout(180_000)
  const items = crowded()
  const launched = await launch({ settings: { marginNotes: true }, saved: [[BOOK(), items]] })
  const { window } = launched
  await openAt(window, BOOK())
  const button = notesButton(window)

  const expectShowing = async (what: string): Promise<void> => {
    await expect(slips(window), what).toHaveCount(3)
    await expect(badges(window), what).toHaveCount(0)
    await expect(notesLabel(window)).toHaveText('Margin notes (M)')
    await expectWidths(window, 404, what)
    expect((await getOpenBook(window))?.currentPage, what).toBe(2)
  }
  /** No margins: no slips, the badges, the hint, and pages as with the choice off. */
  const expectHidden = async (hint: string, what: string): Promise<void> => {
    await expect(slips(window), what).toHaveCount(0)
    await expect(fold(window), what).toHaveCount(0)
    await expect(badges(window).first(), `${what}: the badge is back`).toBeVisible()
    await expect(button, what).toHaveAttribute('aria-pressed', 'true')
    await expect(button, what).toHaveAccessibleName('Margin notes')
    await expect(button, what).toHaveAccessibleDescription(hint)
    await expect(notesLabel(window), what).toHaveText(hint)
    await button.focus()
    await expect(button, `${what}: focusable`).toBeFocused()
    await nextFrames(window)
    const withChoice = await pageSizes(window)
    await window.keyboard.press('m')
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await nextFrames(window)
    expect(await pageSizes(window), `${what}: pages as with the choice off`).toEqual(withChoice)
    await window.keyboard.press('m')
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await blur(window)
  }

  await expectShowing('at the start')

  await railButton(window, 'View').click()
  await window.getByTestId('view-menu').getByRole('button', { name: /^Fit width/ }).click()
  await window.keyboard.press('Escape')
  await expect(window.getByTestId('view-menu')).toBeHidden()
  await expectHidden(HINT_ZOOM, 'Fit width')
  await window.keyboard.press('Control+0')
  await expectShowing('Ctrl+0 after Fit width')
  await blur(window)
  await window.keyboard.press('Control+=')
  await expectHidden(HINT_ZOOM, 'a percent')
  await window.keyboard.press('Control+0')
  await expectShowing('Ctrl+0')

  await fold(window).click()
  await expect(foldList(window)).toBeVisible()
  await resize(launched, 1100, 800)
  await expect(foldList(window), 'an open list is closed').toHaveCount(0)
  await expectHidden(HINT_NARROW, 'a 1100 px window')
  await resize(launched, 1280, 800)
  await expectShowing('widened again')
  await expect(foldList(window)).toHaveCount(0)

  await railButton(window, 'Contents').click()
  await expect(window.getByTestId('contents-panel')).toBeVisible()
  await expectHidden(HINT_NARROW, 'Contents open')
  await closeContents(window).click()
  await expectShowing('the panel closed')

  await resize(launched, 940, 800)
  await expect.poll(() => bookViewMode(window)).toBe('single')
  await expectHidden(HINT_NARROW, 'one page')
})

// Catches: sides not mirrored, two slips for a cross-page pair, a lone page's slip on the far side,
// and margins that don't follow the reading direction.
test('F065_AC7_directionPairClassic', async () => {
  test.setTimeout(240_000)
  // Right to left.
  const rtl = generated('rtl.pdf')
  const two = sampleHighlight(1, 2)
  const three = sampleHighlight(2, 3)
  const mirrored = await launch({ settings: { marginNotes: true }, saved: [[rtl, [two, three]]] })
  await openAt(mirrored.window, rtl)
  await expect(slips(mirrored.window)).toHaveCount(2)
  const pages = await shownPages(mirrored.window)
  expect(pageOf(pages, 2).side, 'right to left').toBe('right')
  const right = pageOf(pages, 2).box
  const left = pageOf(pages, 3).box
  near((await boxOf(slip(mirrored.window, two.id), 'page 2')).x, right.x + right.width + 10, 1, 'page 2: right margin')
  near((await boxOf(slip(mirrored.window, three.id), 'page 3')).x, left.x - 170, 1, 'page 3: left margin')

  // A pair across two pages, and the cover.
  const group = '00000000-0000-4000-8000-000000000900'
  const pair = (await highlightTextSpec()).sentences.S3.lines.map((line, i) => ({
    ...sampleHighlight(10 + i, line.page),
    rects: [[...line.box]],
    text: line.text,
    groupId: group
  }))
  const onCover = sampleHighlight(20, 1)
  const { window } = await launch({ settings: { marginNotes: true }, saved: [[BOOK(), [onCover, ...pair]]] })
  await openAt(window, BOOK())
  await expect(slips(window), 'one slip for the pair').toHaveCount(1)
  const second = await pageRect(window, 2)
  const one = await boxOf(slip(window, pair[0]!.id), 'S3')
  near(one.x, second.x - 170, 1, 'in the margin of page 2')
  await slip(window, pair[0]!.id).hover()
  await expect(pointed(window)).toHaveCount(2)
  const third = await pageRect(window, 3)
  const outlined = [(await pointed(window).nth(0).boundingBox())!, (await pointed(window).nth(1).boundingBox())!]
  expect(outlined.filter((b) => b.x >= third.x).length, 'one part on each page').toBe(1)

  await setCurrentPage(window, 1)
  await expectShown(window, [1])
  await waitRendered(window, 1)
  const cover = await pageRect(window, 1)
  near((await boxOf(slip(window, onCover.id), 'the cover')).x, cover.x + cover.width + 10, 1, "the cover's own side")

  // The pictures for Gate 2 (AC-5's page).
  for (const [theme, file] of [['light', 'margin-notes.png'], ['dark', 'margin-notes-dark.png']] as const) {
    const shot = await launch({ settings: { theme, marginNotes: true }, saved: [[BOOK(), crowded()]] })
    await openAt(shot.window, BOOK())
    await expect(fold(shot.window)).toBeVisible()
    await shot.window.mouse.move(1270, 400)
    await screenshot(shot.window, `test-results/${file}`)
  }
})

// ---- F-066: write in the margin ----------------------------------------------------------------

const doneButton = (window: Page): Locator => noteEditor(window).getByRole('button', { name: 'Done', exact: true })

const savedNote = async (launched: LaunchedApp, id: string): Promise<unknown> =>
  (await savedById(launched, BOOK())).get(id)?.['note']

const expectSaved = (launched: LaunchedApp, id: string, note: string, what: string): Promise<void> =>
  expect.poll(() => savedNote(launched, id), { message: what }).toBe(note)

const selected = async (window: Page): Promise<string | null> => (await getHighlightSelection(window)).selectedId

/** The one editor there is: `id`'s, in `page`'s margin. */
async function expectEditor(window: Page, id: string, page = 2): Promise<void> {
  await expect(marginEditor(window, page), 'the editor in the margin').toHaveAttribute('data-highlight-id', id)
  await expect(noteEditor(window), 'one editor').toHaveCount(1)
}

/** A click on the slip opens its editor, with the focus in the box. */
async function openFromSlip(window: Page, id: string, page = 2): Promise<void> {
  await slip(window, id).click()
  await expectEditor(window, id, page)
  await expect(noteBox(window)).toBeFocused()
}

async function retype(window: Page, text: string): Promise<void> {
  await window.keyboard.press('Control+a')
  await window.keyboard.type(text)
}

const caret = (window: Page): Promise<number[]> =>
  noteBox(window).evaluate((el) => {
    const box = el as unknown as { selectionStart: number; selectionEnd: number }
    return [box.selectionStart, box.selectionEnd]
  })

// Catches: a popover still drawn beside the highlight, an editor somewhere else than the slip's
// place, a focus left outside the box, two editors, and Enter opening it like a click.
test('F066_AC1_slipBecomesTheEditor', async () => {
  const { s1, s2 } = await threeSaved()
  const { window } = await launch({ settings: { marginNotes: true }, saved: [[BOOK(), [s1, s2]]] })
  await openAt(window, BOOK())
  await waitTextLayers(window, [2, 3])
  await expect(slips(window)).toHaveCount(2)
  const before = await boxOf(slip(window, s2.id), "S2's slip")

  const expectS2Editor = async (how: string): Promise<void> => {
    await expectEditor(window, s2.id)
    const box = await boxOf(noteEditor(window), how)
    near(box.width, 160, 0.5, `${how}: width`)
    near(box.x, before.x, 1, `${how}: in the slip's margin`)
    near(box.y, before.y, 1, `${how}: the slip's top`)
    await expect(noteBox(window), how).toBeFocused()
    await expect(noteBox(window), how).toHaveValue('')
    await expect(slip(window, s2.id), `${how}: the slip is replaced`).toHaveCount(0)
    await expect(addNoteButton(window), `${how}: buttons hidden`).toBeHidden()
    await expect(deleteButton(window), `${how}: buttons hidden`).toBeHidden()
    expect(await selected(window), how).toBe(s2.id)
    await window.keyboard.press('Escape')
    await expect(noteEditor(window)).toHaveCount(0)
  }

  await slip(window, s2.id).click()
  await expectS2Editor('a click on the slip')

  await selectHighlight(window, 2, s2.id)
  await window.keyboard.press('n')
  await expectS2Editor('N')

  await selectHighlight(window, 2, s2.id)
  await addNoteButton(window).click()
  await expectS2Editor('Add note')

  await openFromSlip(window, s1.id)
  await expect(noteBox(window)).toHaveValue('Why he goes to sea.')
  const end = 'Why he goes to sea.'.length
  expect(await caret(window), 'the caret at the end').toEqual([end, end])
  await openFromSlip(window, s2.id)

  await window.keyboard.press('Escape')
  await window.keyboard.press('Escape')
  await expect.poll(() => selected(window)).toBeNull()
  await choose(slip(window, s2.id))
  await expectSelected(window, s2.id)
  await expect(addNoteButton(window), 'Enter only selects: the buttons').toBeVisible()
  await expect(noteEditor(window), 'Enter only selects').toHaveCount(0)
  await window.keyboard.press('n')
  await expectEditor(window, s2.id)
})

// Catches: the popover's styles and width in the margin, a box that doesn't grow or never stops, an
// editor pushed up by the slips under it, one that runs past the foot of the page, and slips lost.
test('F066_AC2_looksAndGrows', async () => {
  test.setTimeout(120_000)
  const foot = await s3Line(7, 0, 'At the foot.')
  const items = [...crowded(), foot]
  const first = items[0]!
  const { window } = await launch({ settings: { marginNotes: true }, saved: [[BOOK(), items]] })
  await openAt(window, BOOK())
  const paper = await pageRect(window, 2)

  const margin = window.locator('[data-margin-slips][data-page="2"]')
  const parts = margin.locator('[data-testid="margin-slip"], [data-testid="slip-fold"], [data-testid="note-editor"]')
  const layout = async (): Promise<Array<{ key: string; box: Box }>> => {
    const found = []
    for (const part of await parts.all()) {
      const key = (await part.getAttribute('data-highlight-id')) ?? (await part.innerText())
      found.push({ key, box: (await part.boundingBox())! })
    }
    return found.sort((a, b) => a.box.y - b.box.y)
  }
  const expectTidy = async (what: string): Promise<void> => {
    const found = await layout()
    found.forEach(({ key, box }, i) => {
      expect(box.x + box.width, `${what} ${key}: not over the page`).toBeLessThanOrEqual(paper.x + 0.5)
      expect(box.y, `${what} ${key}: not above the margin`).toBeGreaterThanOrEqual(paper.y - 0.5)
      expect(box.y + box.height, `${what} ${key}: not below the margin`).toBeLessThanOrEqual(paper.y + paper.height + 0.5)
      const above = found[i - 1]?.box
      if (above !== undefined) expect(box.y - (above.y + above.height), `${what} ${key}: 8 px apart`).toBeGreaterThanOrEqual(7.5)
    })
    const folded = (await fold(window).allInnerTexts()).reduce((sum, text) => sum + Number(text.replace('+', '')), 0)
    const shown = (await margin.getByTestId('margin-slip').count()) + (await marginEditor(window, 2).count())
    expect(shown + folded, `${what}: every highlight is a slip or in a fold`).toBe(items.length)
  }

  await choose(slip(window, first.id))
  await expectSelected(window, first.id)
  await window.mouse.move(1270, 400)
  await nextFrames(window)
  const asBefore = await layout()

  await window.keyboard.press('n')
  await expectEditor(window, first.id)
  const editor = noteEditor(window)
  const styles = (target: Locator, names: string[]): Promise<string[]> => Promise.all(names.map((n) => css(target, n)))
  expect(await css(editor, 'background-color')).toBe(PAPER)
  expect(await styles(editor, ['border-top-width', 'border-top-style', 'border-top-color', 'border-top-left-radius'])).toEqual(['2px', 'solid', INK, '4px'])
  expect(await styles(editor, ['padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'row-gap'])).toEqual(['8px', '8px', '8px', '8px', '6px'])

  const mark = await boxOf(editor.locator('[data-slip-mark]'), 'the mark')
  expect([mark.width, mark.height]).toEqual([12, 12])
  const words = editor.getByText('Sample sentence 1.')
  expect(await styles(words, ['color', 'text-overflow', 'white-space'])).toEqual([MUTED, 'ellipsis', 'nowrap'])
  const label = editor.getByText('Note', { exact: true })
  expect(await css(label, 'font-weight')).toBe('600')
  expect(await styles(noteBox(window), ['font-size', 'line-height', 'border-top-width'])).toEqual(['13px', '17px', '1px'])
  await expect(editor.getByRole('button', { name: 'Close note' })).toHaveCount(0)

  const top = (await boxOf(editor, 'the editor')).y
  const head = await boxOf(words, 'the line')
  const name = await boxOf(label, 'Note')
  const box = await boxOf(noteBox(window), 'the box')
  const done = await boxOf(doneButton(window), 'Done')
  near(name.y - (head.y + head.height), 6, 1.5, 'line to Note')
  near(box.y - (name.y + name.height), 6, 1, 'Note to box')
  near(done.y - (box.y + box.height), 6, 1, 'box to Done')
  near(box.height, 46, 1, 'two lines')
  near(done.height, 36, 0.5, 'Done height')
  expect(await css(doneButton(window), 'background-color'), 'ink-filled').toBe(INK)
  const whole = await boxOf(editor, 'the editor')
  near(done.x + done.width, whole.x + whole.width - 10, 1, 'Done at the right')
  await expectTidy('two lines')

  const lines = (n: number): string => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join('\n')
  const grownTo = async (count: number, height: number): Promise<void> => {
    await noteBox(window).fill(lines(count))
    await expect
      .poll(async () => Math.abs((await boxOf(noteBox(window), 'the box')).height - height), { message: `${count} lines` })
      .toBeLessThanOrEqual(2)
    near((await boxOf(editor, 'the editor')).y, top, 1, `${count} lines: the top stays`)
    await expectTidy(`${count} lines`)
  }
  await grownTo(5, 97)
  await grownTo(10, 182)
  await grownTo(16, 182)
  await window.keyboard.press('Control+Home')
  const scrolled = (): Promise<number> => noteBox(window).evaluate((el) => (el as unknown as { scrollTop: number }).scrollTop)
  await expect.poll(scrolled).toBe(0)
  await noteBox(window).hover()
  await window.mouse.wheel(0, 100)
  await expect.poll(scrolled, { message: 'the box scrolls inside itself' }).toBeGreaterThan(0)
  await expectShown(window, [2, 3])

  await noteBox(window).fill('Note 1')
  await doneButton(window).click()
  await expect(noteEditor(window)).toHaveCount(0)
  await window.mouse.move(1270, 400)
  await expect
    .poll(async () => (await layout()).map((p) => `${p.key} ${Math.round(p.box.y)}`), { message: 'the slips as before' })
    .toEqual(asBefore.map((p) => `${p.key} ${Math.round(p.box.y)}`))

  // S3, near the foot of page 2: the editor is moved up so that it ends inside the margin.
  const low = await boxOf(slip(window, foot.id), "S3's slip")
  await openFromSlip(window, foot.id)
  const raised = await boxOf(noteEditor(window), "S3's editor")
  expect(raised.y, 'moved up').toBeLessThan(low.y - 10)
  near(raised.y + raised.height, paper.y + paper.height, 2, 'ends at the foot of the margin')
  await expectTidy('at the foot')

  // Sepia and Dark: the fill and the ink frame.
  for (const theme of ['sepia', 'dark']) {
    const other = await launch({ settings: { theme, marginNotes: true }, saved: [[BOOK(), items]] })
    await openAt(other.window, BOOK())
    await openFromSlip(other.window, first.id)
    const framed = noteEditor(other.window)
    expect(await css(framed, 'background-color'), `${theme}: a fill`).not.toBe(CLEAR)
    expect(await styles(framed, ['border-top-width', 'border-top-style']), theme).toEqual(['2px', 'solid'])
    expect(await css(framed, 'border-top-color'), `${theme}: the frame`).not.toBe(CLEAR)
  }
})

// Catches: a note only saved on closing, an editor made again by its own save (caret or text lost),
// page keys working in the box, and every way out that drops text typed a moment before.
test('F066_AC3_typedTextIsSaved', async () => {
  test.setTimeout(90_000)
  const { s1, s2 } = await threeSaved()
  const first = await launch({ settings: { marginNotes: true }, saved: [[BOOK(), [s1, s2]]] })
  const { window, userDataDir } = first
  await openAt(window, BOOK())

  await openFromSlip(window, s2.id)
  await window.keyboard.type('First line')
  await window.keyboard.press('Enter')
  await window.keyboard.type('second line')
  for (let i = 0; i < 4; i++) await window.keyboard.press('ArrowLeft')
  const text = 'First line\nsecond line'
  await expectSaved(first, s2.id, text, 'saved after 1 s')
  await nextFrames(window)
  await expectEditor(window, s2.id)
  await expect(noteBox(window)).toBeFocused()
  await expect(noteBox(window)).toHaveValue(text)
  expect(await caret(window), 'the caret stays').toEqual([text.length - 4, text.length - 4])

  const expectClosedOnSlip = async (words: string): Promise<void> => {
    await expect(noteEditor(window)).toHaveCount(0)
    await expect(slip(window, s2.id).locator('[data-slip-text]')).toHaveText(words)
    await expect(slip(window, s2.id), 'the focus is on the slip').toBeFocused()
    await expectSelected(window, s2.id)
  }
  await doneButton(window).click()
  await expectClosedOnSlip('First line second line')

  await openFromSlip(window, s2.id)
  await window.keyboard.press('Control+End')
  await window.keyboard.type('.')
  await window.keyboard.press('Escape')
  await expectClosedOnSlip('First line second line.')
  await expectSaved(first, s2.id, `${text}.`, 'Escape saved')
  await window.keyboard.press('Escape')
  await expect.poll(() => selected(window), { message: 'a second Escape deselects' }).toBeNull()

  // Keys typed in the box type or move the caret, and nothing else.
  await openFromSlip(window, s2.id)
  await retype(window, 'h1nmjk')
  for (const key of ['Home', 'Delete', 'ArrowRight']) await window.keyboard.press(key)
  await expect(noteBox(window)).toHaveValue('1nmjk')
  expect(await caret(window)).toEqual([1, 1])
  await expectEditor(window, s2.id)
  expect(await selected(window)).toBe(s2.id)
  await expectShown(window, [2, 3])
  await expect(notesButton(window)).toHaveAttribute('aria-pressed', 'true')
  await window.keyboard.press('Escape')
  await expectSaved(first, s2.id, '1nmjk', 'the typed keys')
  const items = await savedById(first, BOOK())
  expect([items.size, items.get(s2.id)?.['color']]).toEqual([2, 'pink'])

  // (a) a click on another slip, above and then below the editor: one click, both texts saved.
  await openFromSlip(window, s2.id)
  await retype(window, 'tide a')
  await slip(window, s1.id).click()
  await expectSaved(first, s2.id, 'tide a', 'a click on the slip above')
  await expectEditor(window, s1.id)
  await expect(noteBox(window), "S1's editor stays open").toBeFocused()
  await expect(noteBox(window)).toHaveValue('Why he goes to sea.')
  expect(await savedNote(first, s1.id)).toBe('Why he goes to sea.')
  await window.keyboard.type(' Still.')
  await slip(window, s2.id).click()
  await expectSaved(first, s1.id, 'Why he goes to sea. Still.', 'a click on the slip below')
  await expectEditor(window, s2.id)
  await expect(noteBox(window)).toHaveValue('tide a')
  expect(await savedNote(first, s2.id)).toBe('tide a')

  // (b) a click on a page.
  await retype(window, 'tide b')
  const paper = await pageRect(window, 2)
  await window.mouse.click(paper.x + paper.width / 2, paper.y + paper.height * 0.6)
  await expect(noteEditor(window)).toHaveCount(0)
  await expectSaved(first, s2.id, 'tide b', 'a click on a page')

  // (c) the bar's arrow.
  await openFromSlip(window, s2.id)
  await retype(window, 'tide c')
  await arrow(window, 'Next spread').click()
  await expectShown(window, [4])
  await expectSaved(first, s2.id, 'tide c', 'a page turn')
  await expect(noteEditor(window), 'no editor after the turn').toHaveCount(0)
  await setCurrentPage(window, 2)
  await expectShown(window, [2, 3])
  await waitRendered(window, 2)

  // (d) the window closed.
  await openFromSlip(window, s2.id)
  await retype(window, 'tide d')
  await first.close({ keepUserData: true })
  launches.splice(launches.indexOf(first), 1)
  const second = await start(userDataDir)
  await openAt(second.window, BOOK())
  await expectSaved(second, s2.id, 'tide d', 'closing the window')
  await expect(slip(second.window, s2.id).locator('[data-slip-text]')).toHaveText('tide d')

  // (e) a row of the "+n" list: the button leaves the editor open, the row closes it and selects.
  const many = crowded()
  const [one, two] = [many[0]!, many[1]!]
  const full = await launch({ settings: { marginNotes: true }, saved: [[BOOK(), many]] })
  await openAt(full.window, BOOK())
  await openFromSlip(full.window, one.id)
  await retype(full.window, 'tide e')
  await fold(full.window).click()
  await expectEditor(full.window, one.id)
  await foldRows(full.window).filter({ hasText: two.text }).click()
  await expectSaved(full, one.id, 'tide e', 'a row of the list')
  await expectSelected(full.window, two.id)
  await expect(noteEditor(full.window)).toHaveCount(0)
})

// Catches: text dropped when the margins go (or come) with the editor open, the editor moved
// instead of closed, a failed save that lets the editor close or be replaced, and an editor on a
// file that can't be written.
test('F066_AC4_marginsGoFailedSaveReadOnly', async () => {
  test.setTimeout(120_000)
  const { s1, s2 } = await threeSaved()
  const launched = await launch({ settings: { marginNotes: true }, saved: [[BOOK(), [s1, s2]]] })
  const { window, userDataDir } = launched
  await openAt(window, BOOK())

  const ways: Array<[string, () => Promise<void>, () => Promise<void>]> = [
    // Zoom keys type nothing and do nothing from a text box (Input map); Ctrl + wheel zooms from there too.
    ['another zoom', () => ctrlWheel(window, -100, 1), () => window.keyboard.press('Control+0')],
    ['Contents', () => window.keyboard.press('Control+Shift+C'), () => closeContents(window).click()],
    ['a 1100 px window', () => resize(launched, 1100, 800), () => resize(launched, 1280, 800)],
    ['the rail button', () => notesButton(window).click(), () => notesButton(window).click()]
  ]
  for (const [what, away, back] of ways) {
    await openFromSlip(window, s2.id)
    const text = `tide, ${what}`
    await retype(window, text)
    await away()
    await expect(slips(window), `${what}: no margins`).toHaveCount(0)
    await expect(noteEditor(window), `${what}: closed, not moved`).toHaveCount(0)
    await expectSaved(launched, s2.id, text, what)
    await expect(badges(window), `${what}: both badges`).toHaveCount(2)
    await blur(window)
    await window.keyboard.press('n')
    await expect(noteBox(window), `${what}: today's popover`).toHaveValue(text)
    await expect(noteEditor(window).getByRole('button', { name: 'Close note' })).toBeVisible()
    await window.keyboard.press('Escape')
    await expect(noteEditor(window)).toHaveCount(0)
    await back()
    await expect(slips(window), `${what}: margins back`).toHaveCount(2)
    await nextFrames(window)
  }

  // The popover, and the margins come back under it.
  await blur(window)
  await window.keyboard.press('Control+=')
  await expect(slips(window)).toHaveCount(0)
  await selectHighlight(window, 2, s2.id)
  await window.keyboard.press('n')
  await expect(noteBox(window)).toBeFocused()
  await retype(window, 'from the popover')
  // The box keeps the zoom keys; leaving it saves and closes nothing by itself.
  await blur(window)
  await window.keyboard.press('Control+0')
  await expect(slip(window, s2.id).locator('[data-slip-text]')).toHaveText('from the popover')
  await expect(noteEditor(window), 'the popover closed').toHaveCount(0)
  await expectSaved(launched, s2.id, 'from the popover', 'Ctrl+0')

  // A failed save.
  await openFromSlip(window, s2.id)
  const file = highlightsFilePath(userDataDir, BOOK())
  const bytes = await readHighlightsFile(userDataDir, BOOK())
  await mkdir(`${file}.tmp`, { recursive: true })
  await retype(window, 'kept in the box')
  await expect(notSavedLine(window)).toBeVisible({ timeout: 10_000 })
  const failures = async (): Promise<number> =>
    (await toastTexts(window)).filter((t) => t === SAVE_FAILED_TOAST('highlight-text.pdf')).length
  await expect.poll(failures).toBe(1)
  const line = await boxOf(notSavedLine(window), 'Not saved yet')
  expect(line.y + line.height, 'above Done').toBeLessThanOrEqual((await boxOf(doneButton(window), 'Done')).y + 0.5)
  const stillOpen = async (what: string): Promise<void> => {
    // Nothing changes on screen when a close is refused, so only a fixed time can let it answer.
    await window.waitForTimeout(500)
    await expectEditor(window, s2.id)
    await expect(noteBox(window), what).toHaveValue('kept in the box')
    await expect(notSavedLine(window), what).toBeVisible()
    expect(await readHighlightsFile(userDataDir, BOOK()), `${what}: the old file`).toBe(bytes)
  }
  await doneButton(window).click()
  await stillOpen('Done')
  await noteBox(window).focus()
  await window.keyboard.press('Escape')
  await stillOpen('Escape')
  await slip(window, s1.id).click()
  await stillOpen('a click on another slip')

  await rm(`${file}.tmp`, { recursive: true, force: true })
  await noteBox(window).focus()
  await window.keyboard.press('Control+End')
  await window.keyboard.type('!')
  await expectSaved(launched, s2.id, 'kept in the box!', 'saving works again')
  await expect(notSavedLine(window)).toBeHidden()
  await expectEditor(window, s2.id)
  await doneButton(window).click()
  await expect(noteEditor(window)).toHaveCount(0)

  // A read-only file (a newer version): a click only selects.
  const readOnlyDir = await makeUserDataDir()
  folders.push(readOnlyDir)
  await writeSettingsFile(readOnlyDir, { schemaVersion: 1, theme: 'light', look: 'margin', ocr: 'off', marginNotes: true })
  await writeHighlightsFile(readOnlyDir, BOOK(), [s1, s2], { schemaVersion: 999 })
  const newer = await readHighlightsFile(readOnlyDir, BOOK())
  const readOnly = await start(readOnlyDir)
  await openAt(readOnly.window, BOOK())
  await slip(readOnly.window, s2.id).click()
  await expectSelected(readOnly.window, s2.id)
  await readOnly.window.keyboard.press('n')
  await nextFrames(readOnly.window)
  await expect(noteEditor(readOnly.window)).toHaveCount(0)
  expect(await readHighlightsFile(readOnlyDir, BOOK())).toBe(newer)
})

// Catches: an empty note saved as "", a toast left at the right over the margin's slips or centred
// on the window instead of the pages, an Undo without the note, and the toast moved when no margins.
test('F066_AC5_emptyNoteDeleteUndo', async () => {
  const { s1, s2 } = await threeSaved()
  const launched = await launch({ settings: { marginNotes: true }, saved: [[BOOK(), [s1, s2]]] })
  const { window } = launched
  await openAt(window, BOOK())

  await openFromSlip(window, s1.id)
  await window.keyboard.press('Control+a')
  await window.keyboard.press('Delete')
  await doneButton(window).click()
  await expect(noteEditor(window)).toHaveCount(0)
  await expect.poll(async () => 'note' in (await savedById(launched, BOOK())).get(s1.id)!, { message: 'no note key' }).toBe(false)
  await expect(slip(window, s1.id)).toHaveAttribute('data-slip', 'excerpt')
  near((await boxOf(slip(window, s1.id), 'S1')).height, 32, 0.5, 'an excerpt slip')

  await openFromSlip(window, s1.id)
  await window.keyboard.type('Why he goes to sea.')
  await doneButton(window).click()
  await expect(slip(window, s1.id)).toBeFocused()

  const toast = window.getByTestId('toast').filter({ hasText: 'Highlight deleted.' })
  const deleteAndUndo = async (check: () => Promise<void>): Promise<void> => {
    await window.keyboard.press('Delete')
    await expect(toast).toBeVisible()
    await check()
    await undoButton(window).click()
    await expect(toast).toHaveCount(0)
    await expectSaved(launched, s1.id, 'Why he goes to sea.', 'Undo brings the note back')
  }
  await deleteAndUndo(async () => {
    await expect(slip(window, s1.id), 'its slip is gone').toHaveCount(0)
    const left = await pageRect(window, 2)
    const right = await pageRect(window, 3)
    const bar = await boxOf(window.getByTestId('margin-bar'), 'the bar')
    await expect
      .poll(async () => {
        const box = await boxOf(toast, 'the toast')
        return Math.abs(box.x + box.width / 2 - (left.x + right.x + right.width) / 2)
      }, { message: 'centred on the spread' })
      .toBeLessThanOrEqual(2)
    const box = await boxOf(toast, 'the toast')
    near(bar.y - (box.y + box.height), 16, 1, '16 px above the bar')
    expect(box.x, 'not over the left margin').toBeGreaterThanOrEqual(left.x)
    expect(box.x + box.width, 'not over the right margin').toBeLessThanOrEqual(right.x + right.width)
  })
  await expect(slip(window, s1.id).locator('[data-slip-text]')).toHaveText('Why he goes to sea.')

  await blur(window)
  await window.keyboard.press('m')
  await expect(slips(window)).toHaveCount(0)
  await selectHighlight(window, 2, s1.id)
  await deleteAndUndo(async () => {
    const box = await boxOf(toast, 'the toast')
    near(box.x + box.width, 1280 - 16, 1, 'margins off: bottom right, as today')
  })
})

/** What has the focus, in the words of the Tab order. */
const focused = (window: Page): Promise<string> =>
  window.evaluate(`(() => {
    const e = document.activeElement
    if (!e || e === document.body) return 'none'
    if (e.closest('nav[aria-label="Tools"]')) return 'rail'
    if (e.closest('[data-margin-bar]')) return 'bar'
    if (e.dataset.testid === 'margin-slip') return e.dataset.highlightId
    if (e.dataset.testid === 'slip-fold') return 'fold'
    if (e.closest('[data-ui="float"]')) return 'selection buttons'
    return 'other: ' + (e.getAttribute('aria-label') || e.tagName)
  })()`) as Promise<string>

/** Presses `key` until the focus is in `end`; what had the focus on the way. */
async function walk(window: Page, key: 'Tab' | 'Shift+Tab', end: 'bar' | 'rail'): Promise<string[]> {
  const seen: string[] = []
  for (let i = 0; i < 40; i++) {
    await window.keyboard.press(key)
    const now = await focused(window)
    if (now === end) return seen
    seen.push(now)
  }
  throw new Error(`${key} never reached the ${end}: ${seen.join(', ')}`)
}

// Catches: the slips after the pages in the Tab order, "+n" after all its page's slips, sides not
// mirrored, and two editors for a cross-page pair.
test('F066_AC6_tabDirectionLooksPictures', async () => {
  test.setTimeout(150_000)
  const { area } = await threeSaved()
  const items = crowded()
  // A slip lower down, past the "+n": so the button's place is between slips, not after them all.
  const foot = await s3Line(7, 0, 'At the foot.')
  const { window } = await launch({ settings: { marginNotes: true }, saved: [[BOOK(), [...items, foot, area]]] })
  await openAt(window, BOOK())
  await expect(fold(window)).toBeVisible()

  const lastRailButton = rail(window).locator('button:visible').last()
  /** Page 2's slips and its "+n", top to bottom. */
  const leftMargin = async (): Promise<string[]> => {
    const parts = window.locator('[data-margin-slips][data-page="2"]').locator('[data-testid="margin-slip"], [data-testid="slip-fold"]')
    const found = []
    for (const part of await parts.all()) {
      found.push({ key: (await part.getAttribute('data-highlight-id')) ?? 'fold', y: (await part.boundingBox())!.y })
    }
    return found.sort((a, b) => a.y - b.y).map((p) => p.key)
  }

  const order = await leftMargin()
  expect(order).toContain('fold')
  expect(order.at(-1), 'a slip stands below the "+n"').toBe(foot.id)
  await lastRailButton.focus()
  const forward = await walk(window, 'Tab', 'bar')
  expect(forward, "page 2's margin, page 3's, the bar").toEqual([...order, area.id])
  const backward = await walk(window, 'Shift+Tab', 'rail')
  expect(backward, 'Shift+Tab goes back the same way').toEqual([...forward].reverse())

  // With a selection, its buttons stand between the two margins.
  await choose(slip(window, items[0]!.id))
  await expectSelected(window, items[0]!.id)
  const chosen = await leftMargin()
  await lastRailButton.focus()
  const withButtons = await walk(window, 'Tab', 'bar')
  expect(withButtons.slice(0, chosen.length)).toEqual(chosen)
  expect(withButtons.at(-1)).toBe(area.id)
  const between = withButtons.slice(chosen.length, -1)
  expect(between.length).toBeGreaterThan(0)
  expect(new Set(between)).toEqual(new Set(['selection buttons']))

  // In the editor Tab goes from the box to Done and types nothing.
  await openFromSlip(window, items[0]!.id)
  await window.keyboard.press('Tab')
  await expect(doneButton(window)).toBeFocused()
  await expect(noteBox(window)).toHaveValue('Note 1')

  // Right to left: each editor in its own page's margin; the right page's margin first.
  const rtl = generated('rtl.pdf')
  const two = sampleHighlight(1, 2)
  const three = sampleHighlight(2, 3)
  const mirrored = await launch({ settings: { marginNotes: true }, saved: [[rtl, [two, three]]] })
  await openAt(mirrored.window, rtl)
  await expect(slips(mirrored.window)).toHaveCount(2)
  await rail(mirrored.window).locator('button:visible').last().focus()
  expect(await walk(mirrored.window, 'Tab', 'bar')).toEqual([two.id, three.id])
  const right = await pageRect(mirrored.window, 2)
  const left = await pageRect(mirrored.window, 3)
  await openFromSlip(mirrored.window, two.id, 2)
  near((await boxOf(noteEditor(mirrored.window), 'page 2')).x, right.x + right.width + 10, 1, 'page 2: right margin')
  await openFromSlip(mirrored.window, three.id, 3)
  near((await boxOf(noteEditor(mirrored.window), 'page 3')).x, left.x - 170, 1, 'page 3: left margin')

  // S3 across two pages: one editor, in page 2's margin.
  const group = '00000000-0000-4000-8000-000000000900'
  const pair = (await highlightTextSpec()).sentences.S3.lines.map((part, i) => ({
    ...sampleHighlight(10 + i, part.page),
    rects: [[...part.box]],
    text: part.text,
    groupId: group
  }))
  const across = await launch({ settings: { marginNotes: true }, saved: [[BOOK(), pair]] })
  await openAt(across.window, BOOK())
  await openFromSlip(across.window, pair[0]!.id, 2)

  // The pictures for Gate 2: an editor open above a "+n".
  for (const [theme, picture] of [['light', 'margin-note-editor.png'], ['dark', 'margin-note-editor-dark.png']] as const) {
    const shot = await launch({ settings: { theme, marginNotes: true }, saved: [[BOOK(), crowded()]] })
    await openAt(shot.window, BOOK())
    await openFromSlip(shot.window, crowded()[0]!.id)
    await expect(fold(shot.window)).toBeVisible()
    await shot.window.mouse.move(1270, 400)
    await screenshot(shot.window, `test-results/${picture}`)
  }
})
