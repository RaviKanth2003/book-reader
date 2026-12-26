// F-059: the Margin look's bottom bar. Fixtures: outline.pdf (8 pages; labels Cover, i, ii, 1-5;
// chapters Preface 2-3, Part One 4-7, Part Two 8), rtl.pdf, highlight-text.pdf (generated) and
// DeepWork.pdf (190 pages, no labels). e2e code has no DOM types: page-side code is a string.
//
// The bar's test contract (the builder must give the elements these):
//   [data-testid="margin-bar"][data-margin-bar][data-overlay="indicator"]   the bar
//   [data-testid="bar-chapter"]          the chapter line; its title is an element of its own
//   [data-testid="page-indicator"]       the page numbers (opens go-to-page)
//   [data-testid="scrubber-mark"][data-kind][data-page]   a highlight or chapter mark
//   [data-testid="scrubber-flag"][data-page]              a bookmark mark
//   [data-testid="scrubber-label"]       the track's label
import { expect, test, type Locator, type Page } from '@playwright/test'
import { rm } from 'node:fs/promises'
import { altLeft, backButton, expectBackButton, expectNoBackButton, goTo } from './helpers/back-after-jump'
import { ribbon } from './helpers/bookmarks'
import { expectInnerSize, expectShown, setContentSize, shownPages, waitRendered, type Box } from './helpers/book-spread'
import { closeContents, openContents, outlinePdf, rowButton } from './helpers/contents-panel'
import { book, generated } from './helpers/fixtures'
import {
  armClock,
  elapsed,
  enterFullscreen,
  expectHidden,
  expectSeen,
  innerSize,
  pointerToMiddle,
  seen
} from './helpers/fullscreen'
import { addViaStore, settledHighlights, textInput } from './helpers/highlights'
import { launchApp, makeUserDataDir, type LaunchedApp } from './helpers/launch'
import { htmlLook } from './helpers/look'
import { arrow, blur, goToInput, indicator, setDirection } from './helpers/navigation'
import { getOpenBook, openPath, pushStorageNotice, setCurrentPage } from './helpers/open-book'
import { drawnBar, slider, xOfPage } from './helpers/scrubber'
import { writeSettingsFile } from './helpers/settings'

/** Margin Light: ink, muted text and paper, as computed styles. */
const INK = 'rgb(20, 23, 26)'
const MUTED = 'rgb(74, 79, 75)'
const PAPER = 'rgb(255, 255, 255)'
const DEEPWORK = 'DeepWork.pdf'

const launches: LaunchedApp[] = []
const folders: string[] = []

test.afterEach(async () => {
  for (const launched of launches.splice(0).reverse()) await launched.close({ keepUserData: true })
  for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true })
})

/** The app in Margin, Light, 1280 x 800, with `file` open on the spread `pages`, drawn. */
async function openInMargin(file: string, pages: number[]): Promise<LaunchedApp> {
  const userDataDir = await makeUserDataDir()
  folders.push(userDataDir)
  await writeSettingsFile(userDataDir, { schemaVersion: 1, theme: 'light', look: 'margin' })
  const launched = await launchApp({ userDataDir })
  launches.push(launched)
  const { app, window } = launched
  await expect.poll(() => htmlLook(window), { message: 'the saved look is Margin' }).toBe('margin')
  await setContentSize(app, 1280, 800)
  await expectInnerSize(window, 1280, 800)
  expect(await openPath(window, file)).toBe('opened')
  if (pages[0] !== 1) await setCurrentPage(window, pages[0]!)
  await expectShown(window, pages)
  await waitRendered(window, pages.length)
  return launched
}

const marginBar = (window: Page): Locator => window.getByTestId('margin-bar')
const chapterLine = (window: Page): Locator => window.getByTestId('bar-chapter')
const label = (window: Page): Locator => window.getByTestId('scrubber-label')
const mark = (window: Page, kind: string, page: number): Locator =>
  window.locator(`[data-testid="scrubber-mark"][data-kind="${kind}"][data-page="${page}"]`)

async function boxOf(target: Locator, what: string): Promise<Box> {
  await expect(target, what).toBeVisible()
  return (await target.boundingBox())!
}

const background = (target: Locator): Promise<string> =>
  target.evaluate((el) =>
    (globalThis as unknown as { getComputedStyle(e: unknown): { backgroundColor: string } }).getComputedStyle(el)
      .backgroundColor
  )

const expectPage = (window: Page, page: number): Promise<void> =>
  expect.poll(async () => (await getOpenBook(window))?.currentPage, { message: 'the current page' }).toBe(page)

const pageBoxes = async (window: Page): Promise<Box[]> => (await shownPages(window)).map((p) => p.box)

/** The `aria-label` of the focused element, or ''. */
const focusedName = (window: Page): Promise<string> =>
  window.evaluate(`document.activeElement?.getAttribute('aria-label') ?? ''`) as Promise<string>

/** Presses Tab until the focused element's name matches (at most 40 presses). */
async function tabTo(window: Page, name: RegExp): Promise<void> {
  for (let i = 0; i < 40; i++) {
    await window.keyboard.press('Tab')
    if (name.test(await focusedName(window))) return
  }
  throw new Error(`Tab never reached ${String(name)}`)
}

// Catches: the old row kept (no bar), a bar hidden or see-through at rest, controls in the wrong
// order, small or side-strip arrows, and a reading area that keeps the 80 px strips.
test('F059_AC1_barAlwaysThere', async () => {
  test.setTimeout(120_000)
  const { window } = await openInMargin(outlinePdf(), [2, 3])
  await blur(window)
  await pointerToMiddle(window)
  // Longer than the track's and F-041's 1,500 ms: nothing may hide the bar (there is no state to wait for).
  await window.waitForTimeout(2_000)

  await expect(marginBar(window), 'the Margin bar').toHaveCount(1)
  const bar = await boxOf(marginBar(window), 'the bar')
  // F-061 AC-1: the 56 px rail is at the left; the reading view and the bar take the rest.
  expect([bar.x, bar.width, bar.height, bar.y + bar.height], 'x, width, height, bottom').toEqual([56, 1224, 48, 800])
  expect(await background(marginBar(window)), 'paper').toBe(PAPER)
  expect((await seen(marginBar(window))).opacity).toBe(1)

  await expect
    .poll(async () => ((await chapterLine(window).textContent()) ?? '').replace(/\s*·\s*/, ' · ').trim())
    .toBe('Preface · ends here')
  const parts: Array<[string, Locator]> = [
    ['the previous arrow', arrow(window, 'Previous spread')],
    ['the chapter line', chapterLine(window)],
    ['the track', slider(window)],
    ['the ribbon', ribbon(window)],
    ['the page numbers', indicator(window)],
    ['the next arrow', arrow(window, 'Next spread')]
  ]
  let right = bar.x
  for (const [what, part] of parts) {
    await expect(marginBar(window).locator(part), `${what} is on the bar`).toHaveCount(1)
    expect((await seen(part)).opacity, `${what} is visible`).toBe(1)
    const box = await boxOf(part, what)
    expect(box.x, `${what} is to the right of what comes before it`).toBeGreaterThanOrEqual(right - 0.5)
    expect(box.y, `${what} is inside the bar`).toBeGreaterThanOrEqual(bar.y - 0.5)
    right = box.x + box.width
  }
  expect(right, 'all inside the window').toBeLessThanOrEqual(1280)
  for (const name of ['Previous spread', 'Next spread'] as const) {
    const box = await boxOf(arrow(window, name), name)
    expect([box.width, box.height], name).toEqual([44, 44])
  }
  await expect(window.locator('[data-overlay^="arrow"]'), 'no arrow strips beside the pages').toHaveCount(0)

  const area = await boxOf(window.getByTestId('book-view'), 'the reading area')
  expect([area.x, area.width], 'the reading area takes all the width right of the rail').toEqual([56, 1224])
  expect(area.y + area.height, 'it ends at the bar').toBeCloseTo(bar.y, 0)
  // F-006's fit: this window is height-bound, so the pages leave 24 px above and below.
  for (const box of await pageBoxes(window)) {
    expect(Math.abs(box.height - (area.height - 48)), 'the pages fit the area above the bar').toBeLessThanOrEqual(1)
  }
})

// Catches: a bar that isn't mirrored in a right-to-left book, arrows that swap their places but
// not their meaning, Back at the left end, and keys or the wheel changed by the bar.
test('F059_AC2_rightToLeft', async () => {
  test.setTimeout(120_000)
  const { window } = await openInMargin(generated('rtl.pdf'), [2, 3])
  await expect(marginBar(window), 'the Margin bar').toHaveCount(1)

  async function ends(): Promise<{ left: Locator; right: Locator }> {
    const previous = arrow(window, 'Previous spread')
    const next = arrow(window, 'Next spread')
    const previousFirst = (await boxOf(previous, 'previous')).x < (await boxOf(next, 'next')).x
    await expect(marginBar(window).locator(previous)).toHaveCount(1)
    await expect(marginBar(window).locator(next)).toHaveCount(1)
    return previousFirst ? { left: previous, right: next } : { left: next, right: previous }
  }

  let { left, right } = await ends()
  await left.click()
  await expectPage(window, 4)
  await right.click()
  await expectPage(window, 2)

  for (const [key, page] of [['ArrowLeft', 4], ['ArrowRight', 2], ['PageDown', 4], ['PageUp', 2], ['Space', 4]] as const) {
    await blur(window)
    await window.keyboard.press(key)
    await expectPage(window, page)
  }
  await blur(window)
  await pointerToMiddle(window)
  await window.mouse.wheel(0, 100)
  await expectPage(window, 6)

  const track = await boxOf(slider(window), 'the track')
  const knob = await drawnBar(window)
  expect(knob.knobs[0]!.cx, 'page 6 of 12 is right of the middle').toBeGreaterThan(track.x + track.width / 2)

  await goTo(window, '10')
  await expectPage(window, 10)
  const back = await boxOf(backButton(window), 'Back')
  const rightArrow = await boxOf(right, 'the right arrow')
  const trackNow = await boxOf(slider(window), 'the track')
  expect(back.x, 'Back is at the right of the track').toBeGreaterThanOrEqual(trackNow.x + trackNow.width - 0.5)
  expect(back.x + back.width, 'and before the right arrow').toBeLessThanOrEqual(rightArrow.x + 0.5)

  await setDirection(window, 'ltr')
  ;({ left, right } = await ends())
  const before = (await getOpenBook(window))!.currentPage
  await left.click()
  await expect.poll(async () => (await getOpenBook(window))!.currentPage).toBeLessThan(before)
  await right.click()
  await expectPage(window, before)
})

// Catches: marks left in one colour, the page tint used instead of the mark colour, the oldest
// highlight of a page colouring its mark instead of the first on the page, and coloured ink marks.
test('F059_AC3_marksInHighlightColour', async () => {
  test.setTimeout(120_000)
  const { window } = await openInMargin(generated('highlight-text.pdf'), [2, 3])
  await settledHighlights(window)
  // Page 2: the pink one is made first and sits lower on the page.
  await addViaStore(window, { ...textInput(2, 'lower'), rects: [[72, 200, 300, 214]], color: 'pink' })
  await addViaStore(window, { ...textInput(2, 'upper'), color: 'sunny' })
  await addViaStore(window, { ...textInput(3, 'other'), color: 'sky' })
  await blur(window)
  await window.keyboard.press('b')

  await expect(mark(window, 'highlight', 2), 'one mark on page 2').toHaveCount(1)
  await expect.poll(() => background(mark(window, 'highlight', 2))).toBe('rgb(163, 122, 0)')
  await expect.poll(() => background(mark(window, 'highlight', 3))).toBe('rgb(42, 127, 208)')
  const flag = window.locator('[data-testid="scrubber-flag"][data-page="2"]')
  await expect.poll(() => background(flag), { message: 'the bookmark mark is ink' }).toBe(INK)
})

// Catches: go-to-page left in the middle of the window or under the bar, F-041's clicked-control
// blur taking the focus from the printed-page box, focus lost on Escape, and a Back button that
// is missing, in the wrong place or stays after use.
test('F059_AC4_goToAndBack', async () => {
  test.setTimeout(180_000)
  const { window } = await openInMargin(book(DEEPWORK), [2, 3])
  await expect(marginBar(window), 'the Margin bar').toHaveCount(1)
  const bar = await boxOf(marginBar(window), 'the bar')
  const panel = window.getByTestId('go-to-page')

  for (const open of [
    () => indicator(window).click(),
    async () => {
      await blur(window)
      await window.keyboard.press('Control+g')
    }
  ]) {
    await open()
    const box = await boxOf(panel, 'go-to-page')
    const numbers = await boxOf(indicator(window), 'the page numbers')
    expect(box.y + box.height, 'above the bar').toBeLessThanOrEqual(bar.y)
    expect(Math.abs(box.x + box.width - (numbers.x + numbers.width)), 'on the numbers').toBeLessThanOrEqual(1)
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.y).toBeGreaterThanOrEqual(0)
    await panel.getByRole('button', { name: 'Set printed page number…' }).click()
    const printed = panel.getByRole('textbox', { name: /is printed page/ })
    await expect(printed).toBeFocused()
    await panel.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(goToInput(window)).toBeFocused()
    await window.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    await expect(indicator(window), 'focus returns to the page numbers').toBeFocused()
  }
  await blur(window)
  await window.keyboard.press('Control+g')
  await goToInput(window).fill('120')
  await window.keyboard.press('Enter')
  await expectShown(window, [120, 121])

  expect(await openPath(window, outlinePdf())).toBe('opened')
  await setCurrentPage(window, 2)
  await expectShown(window, [2, 3])
  for (const goBack of [() => backButton(window).click(), () => altLeft(window)]) {
    await openContents(window)
    await rowButton(window, 'Chapter 2 Orchid').click()
    await expectPage(window, 6)
    await closeContents(window).click()
    // The panel slides out before it goes: until then the bar is 320 px further right, and boxes taken
    // on both sides of that moment can't be compared.
    await expect(window.getByTestId('contents-panel')).toHaveCount(0)
    await expectBackButton(window, 'Back to page i')
    await expect(marginBar(window).locator(backButton(window)), 'Back is on the bar').toHaveCount(1)
    const back = await boxOf(backButton(window), 'Back')
    const previous = await boxOf(arrow(window, 'Previous spread'), 'the previous arrow')
    const chapter = await boxOf(chapterLine(window), 'the chapter line')
    expect(back.height).toBe(36)
    expect(back.x, 'after the previous arrow').toBeGreaterThanOrEqual(previous.x + previous.width - 0.5)
    expect(back.x + back.width, 'before the chapter line').toBeLessThanOrEqual(chapter.x + 0.5)
    await goBack()
    await expectPage(window, 2)
    await expectNoBackButton(window)
  }
})

// Catches: a track that still fades away, a line or chapter mark in the old colours, a keyboard
// reader who sees no label until an arrow key, a label over the bar, and lost keys or clicks.
test('F059_AC5_trackAtRestAndInUse', async () => {
  test.setTimeout(120_000)
  const { window } = await openInMargin(outlinePdf(), [2, 3])
  await blur(window)
  await pointerToMiddle(window)
  await expect(marginBar(window), 'the Margin bar').toHaveCount(1)
  const bar = await boxOf(marginBar(window), 'the bar')
  expect((await seen(slider(window))).opacity, 'the track is drawn at rest').toBe(1)
  await expect.poll(async () => (await drawnBar(window)).track?.color, { message: 'the muted line' }).toBe(MUTED)
  expect((await drawnBar(window)).track?.seen).toBe(true)
  for (const page of [2, 4, 8]) {
    await expect.poll(() => background(mark(window, 'chapter', page)), { message: `chapter mark ${page}` }).toBe(INK)
  }
  await expect(label(window)).toHaveCount(0)

  await tabTo(window, /^Position in book$/)
  await expect(label(window), 'focus alone shows the current page').toHaveText('Preface · i (2 of 8)')
  const shown = await boxOf(label(window), 'the label')
  expect(shown.y + shown.height, 'above the bar').toBeLessThanOrEqual(bar.y)
  await window.keyboard.press('ArrowRight')
  await expect(label(window)).toHaveText('Part One · 1 (4 of 8)')
  await expectPage(window, 2)
  await window.keyboard.press('Enter')
  await expectPage(window, 4)

  await blur(window)
  await expect(label(window)).toHaveCount(0)
  const track = await boxOf(slider(window), 'the track')
  const x = xOfPage(track, 8, 8)
  const y = track.y + track.height / 2
  await window.mouse.move(x, y)
  await expect(label(window)).toHaveText('Part Two · 5 (8 of 8)')
  await window.mouse.click(x, y)
  await expectPage(window, 8)
})

// Catches: a bar that stays in fullscreen, arrows that hide or return apart from it, a bar that
// takes clicks while hidden, pages that move with it, and a focused arrow on an invisible bar.
test('F059_AC6_fullscreenBarStepsBack', async () => {
  test.setTimeout(120_000)
  const { window } = await openInMargin(outlinePdf(), [2, 3])
  await expect(marginBar(window), 'the Margin bar').toHaveCount(1)
  await enterFullscreen(window)
  const { width, height } = await innerSize(window)
  await expectHidden(marginBar(window), 'the bar')
  expect((await seen(arrow(window, 'Next spread'))).opacity, 'the arrows go with the bar').toBe(0)
  await expect
    .poll(async () => (await window.getByTestId('book-view').boundingBox())?.height, { message: 'the full window' })
    .toBe(height)
  await waitRendered(window, 2)
  const pages = await pageBoxes(window)

  await armClock(window, 'pointermove', '[data-testid="margin-bar"]', 'shown')
  await window.mouse.move(width / 2, height - 10)
  expect(await elapsed(window), 'visible within 200 ms').toBeLessThanOrEqual(200)
  await expectSeen(marginBar(window), 'the bar')
  await expectSeen(arrow(window, 'Previous spread'), 'the previous arrow')
  await expectSeen(arrow(window, 'Next spread'), 'the next arrow')
  expect(await pageBoxes(window), 'the pages do not move').toEqual(pages)

  await pointerToMiddle(window)
  await expectHidden(marginBar(window), 'the bar')
  expect(await pageBoxes(window)).toEqual(pages)

  await blur(window)
  await tabTo(window, /^(Previous|Next) spread$/)
  await expectSeen(marginBar(window), 'the bar with a focused arrow')
  await expectSeen(window.locator(':focus'), 'the focused arrow')
})

// Catches: a message or the go-to area over the bar, numbers or an arrow pushed out of a narrow
// window, a book title that keeps its width while the chapter line is cut, and a chapter title that wraps or squeezes its neighbours instead of ending in "…".
test('F059_AC7_messagesAboveAndNarrow', async () => {
  test.setTimeout(120_000)
  const { app, window } = await openInMargin(outlinePdf(), [2, 3])
  await expect(marginBar(window), 'the Margin bar').toHaveCount(1)
  const bar = await boxOf(marginBar(window), 'the bar')
  await pushStorageNotice(app, {
    kind: 'save-failed',
    file: 'highlights.json',
    message: "Your highlights couldn't be saved. Check that the disk isn't full."
  })
  const toast = window.getByTestId('toast')
  await expect(toast).toHaveCount(1)
  await expect
    .poll(async () => {
      const box = await toast.boundingBox()
      return box === null ? null : Math.round(bar.y - (box.y + box.height))
    }, { message: 'the message ends 16 px above the bar' })
    .toBe(16)

  await setContentSize(app, 900, 800)
  await expectInnerSize(window, 900, 800)
  const kept: Array<[string, Locator]> = [
    ['the previous arrow', arrow(window, 'Previous spread')],
    ['the ribbon', ribbon(window)],
    ['the page numbers', indicator(window)],
    ['the next arrow', arrow(window, 'Next spread')]
  ]
  const widths = async (): Promise<number[]> => {
    const out: number[] = []
    for (const [what, part] of kept) out.push(Math.round((await boxOf(part, what)).width))
    return out
  }
  const before = await widths()
  // F-061: the book's title is on the bar, and it shortens before the chapter line does.
  const bookTitle = window.getByTestId('bar-title')
  const whole = (await boxOf(bookTitle, 'the book title')).width
  const title = chapterLine(window).getByText('Preface', { exact: true })
  // One step in the page: once the text changes, the locator above no longer finds the element.
  const cut = await title.evaluate((el) => {
    const node = el as unknown as { textContent: string; scrollWidth: number; clientWidth: number }
    const host = globalThis as unknown as { getComputedStyle(e: unknown): { textOverflow: string } }
    node.textContent = 'A very long chapter title '.repeat(12)
    return { over: node.scrollWidth > node.clientWidth, overflow: host.getComputedStyle(el).textOverflow }
  })
  expect(cut).toEqual({ over: true, overflow: 'ellipsis' })
  expect((await boxOf(bookTitle, 'the book title')).width, 'the book title gave up width first').toBeLessThan(whole)
  expect(await widths(), 'the other controls keep their widths').toEqual(before)
  expect((await boxOf(slider(window), 'the track')).width).toBeGreaterThanOrEqual(160)
  for (const [what, part] of kept) {
    const box = await boxOf(part, what)
    expect(box.x, what).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width, what).toBeLessThanOrEqual(900)
    expect(box.y + box.height, what).toBeLessThanOrEqual(800)
  }
})
