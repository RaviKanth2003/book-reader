// F-047: J and K walk the highlights. Fixtures: outline.pdf (8 pages; labels Cover, i, ii, 1-5; at
// 1600 x 900 the spreads are [1] [2, 3] [4, 5] [6, 7] [8]) with A and B on page 2 (A higher), C on
// page 5, D on page 8; highlight-text.pdf ([1] [2, 3] [4]); links.pdf; rtl.pdf; two-pages.pdf.
import { expect, test, type Page } from '@playwright/test'
import { copyFile, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expectBackButton, expectHistory, sendKey } from './helpers/back-after-jump'
import { expectInnerSize, expectNoPageErrors, expectShown, readingArea, setContentSize } from './helpers/book-spread'
import { outlinePdf } from './helpers/contents-panel'
import { book, generated } from './helpers/fixtures'
import { badges, noteBox, noteEditor, savedById, selectHighlight } from './helpers/highlight-notes'
import { getHighlights, settledHighlights } from './helpers/highlights'
import { readHighlightsFile, sampleHighlight, writeHighlightsFile } from './helpers/highlights-file'
import { highlightsButton, openPanel, rowButtonOf, setLoadDelay } from './helpers/highlights-panel'
import { logText, makeUserDataDir, requests, type LaunchedApp } from './helpers/launch'
import { libraryButton, libraryHeading } from './helpers/library'
import {
  clickWebLink,
  expectDialogClosed,
  expectDialogOpen,
  openLinksBook,
  sendLinkDialogInput,
  stubOpenExternal
} from './helpers/links'
import { blur, goToInput } from './helpers/navigation'
import { getOpenBook, openPath, setCurrentPage, toastTexts } from './helpers/open-book'
import { waitShownRendered } from './helpers/render-window'
import { openSearch, searchInput } from './helpers/search'
import { SERIAL } from './helpers/serial'
import { openSettingsWithKey, settingsClose, settingsDialog } from './helpers/settings'
import {
  deletedToasts,
  domSelectionText,
  dragAcross,
  getHighlightSelection,
  highlightBoxes,
  highlightSession,
  highlightTextSpec,
  fixtureHighlight,
  openBookAt,
  outlines,
  pageRect,
  undoButton,
  waitTextBoxes
} from './helpers/text-highlighter'
import { nextFrames, zoomToPercent } from './helpers/zoom'

const LAST = 'This is the last highlight.'
const FIRST = 'This is the first highlight.'
const NONE = 'This book has no highlights yet.'

type Rect = [number, number, number, number]

/** AC-1's highlights. Ids and the file's order disagree with the page order on purpose. */
const on = (n: number, page: number, y: number) => ({
  ...sampleHighlight(n, page),
  rects: [[72, y, 300, y + 14]] as Rect[]
})
const A = on(2, 2, 500)
const B = on(1, 2, 300)
const C = on(4, 5, 500)
const D = on(3, 8, 60) // near the bottom of the page: out of view at 200%
const ITEMS = [D, B, C, A]

const session = highlightSession()
test.afterEach(() => session.cleanup())

async function finish(launched: LaunchedApp) {
  expect((await requests(launched.app)).blocked).toEqual([])
  await expectNoPageErrors(launched)
}

async function openOutline(options: { schemaVersion?: number } = {}) {
  const path = outlinePdf()
  const launched = await session.launch({ saved: { book: path, items: ITEMS, schemaVersion: options.schemaVersion } })
  // The file as seeded, read before the app has opened the book.
  const seeded = await readHighlightsFile(launched.userDataDir, path)
  await openBookAt(launched, path)
  await blur(launched.window)
  return { launched, window: launched.window, path, seeded }
}

const selectedId = async (window: Page) => (await getHighlightSelection(window)).selectedId
const currentPage = async (window: Page) => (await getOpenBook(window))?.currentPage
const stepToasts = async (window: Page) => (await toastTexts(window)).filter((t) => [LAST, FIRST, NONE].includes(t))

async function expectSelected(window: Page, id: string | null, what = 'the selected highlight') {
  await expect.poll(() => selectedId(window), { timeout: 10_000, message: what }).toBe(id)
}

/** Presses `key`, then waits for the highlight and the spread. */
async function step(window: Page, key: string, id: string, spread: number[]) {
  await window.keyboard.press(key)
  await expectSelected(window, id, `after ${key}`)
  await expectShown(window, spread)
}

async function goToPage(window: Page, page: number, spread: number[]) {
  await setCurrentPage(window, page)
  await expectShown(window, spread)
  await waitShownRendered(window, page)
}

// Catches: walking the file's, id or created order; setting the page without selecting; wrapping
// around at the end; a toast per press; a toast that never closes or closes at once.
test('F047_AC1_nextWalksTheBook', SERIAL, async () => {
  test.setTimeout(120_000)
  const { launched, window } = await openOutline()
  expect(await selectedId(window)).toBeNull()

  await step(window, 'j', A.id, [2, 3])
  await step(window, 'j', B.id, [2, 3])
  await step(window, 'j', C.id, [4, 5])
  await step(window, 'j', D.id, [8])
  expect(await stepToasts(window)).toEqual([])

  await window.keyboard.press('j')
  await expect.poll(() => stepToasts(window)).toEqual([LAST])
  await expect(window.locator('[data-testid="toast"]').filter({ hasText: LAST })).toHaveAttribute('data-tone', 'info')
  expect(await selectedId(window)).toBe(D.id)
  await expectShown(window, [8])

  // An info toast of 4 s: still one after another press, and it closes by itself.
  const pressed = Date.now()
  await window.keyboard.press('j')
  await nextFrames(window)
  expect(await stepToasts(window)).toEqual([LAST])
  await expect.poll(() => stepToasts(window), { timeout: 12_000, intervals: [100] }).toEqual([])
  const stayed = Date.now() - pressed
  expect(stayed, 'the toast stayed about 4 s').toBeGreaterThanOrEqual(3500)
  expect(stayed, 'the toast stayed about 4 s').toBeLessThan(5500)
  await finish(launched)
})

// Catches: K stepping forward, wrapping at the first row, stacked toasts (also the first-row toast
// left up beside the last-row one: not one notice group).
test('F047_AC2_previousWalksBack', async () => {
  test.setTimeout(120_000)
  const { launched, window } = await openOutline()
  await goToPage(window, 8, [8])
  await step(window, 'j', D.id, [8])

  await step(window, 'k', C.id, [4, 5])
  await step(window, 'k', B.id, [2, 3])
  await step(window, 'k', A.id, [2, 3])
  expect(await stepToasts(window)).toEqual([])

  await window.keyboard.press('k')
  await expect.poll(() => stepToasts(window)).toEqual([FIRST])
  expect(await selectedId(window)).toBe(A.id)
  for (let i = 0; i < 5; i++) await window.keyboard.press('k')
  await nextFrames(window)
  expect(await stepToasts(window)).toEqual([FIRST])
  expect(await selectedId(window)).toBe(A.id)
  await expectShown(window, [2, 3])

  // The other end's toast replaces it: the two share one notice group. The pointer holds the first
  // one open (its timeout pauses), so it can't just have timed out by the time of the second.
  await window.locator('[data-testid="toast"]').filter({ hasText: FIRST }).hover()
  await step(window, 'j', B.id, [2, 3])
  await step(window, 'j', C.id, [4, 5])
  await step(window, 'j', D.id, [8])
  expect(await stepToasts(window), 'the first toast is still held').toEqual([FIRST])
  await window.keyboard.press('j')
  await expect.poll(() => stepToasts(window)).toEqual([LAST])
  await finish(launched)
})

// Catches: a start at the first or last highlight of the book whatever is shown; a start from the
// current page alone (K on [4, 5] with page 4 current would give B).
test('F047_AC3_startsFromTheShownSpread', async () => {
  test.setTimeout(120_000)
  const { launched, window } = await openOutline()

  for (const key of ['j', 'k']) {
    await goToPage(window, 1, [1])
    await goToPage(window, 4, [4, 5])
    await window.keyboard.press('Escape')
    await expectSelected(window, null, 'nothing selected on [4, 5]')
    await step(window, key, C.id, [4, 5])
  }

  await goToPage(window, 6, [6, 7])
  await expectSelected(window, null)
  await step(window, 'j', D.id, [8])
  await goToPage(window, 6, [6, 7])
  await expectSelected(window, null)
  await step(window, 'k', C.id, [4, 5])

  await goToPage(window, 1, [1])
  await expectSelected(window, null)
  expect(await stepToasts(window)).toEqual([])
  await window.keyboard.press('k')
  await expect.poll(() => stepToasts(window)).toEqual([FIRST])
  expect(await selectedId(window)).toBeNull()
  await expectShown(window, [1])
  await finish(launched)
})

// Catches: a pair walked as two stops; only one part drawn selected; a step that shows the page but
// leaves 3, N or Delete without a target; a pair selected by its second part treated as unselected.
test('F047_AC4_selectionIsUsableAndAPairIsOneStop', async () => {
  test.setTimeout(180_000)
  const spec = await highlightTextSpec()
  const s1 = await fixtureHighlight(1, 'S1')
  const s4 = await fixtureHighlight(4, 'S4')
  const groupId = '11111111-1111-4111-8111-111111111111'
  const [part2, part3] = spec.sentences.S3.lines.map(
    (line: { page: number; text: string; box: number[] }, i: number) => ({
      ...sampleHighlight(2 + i, line.page),
      rects: [[...line.box]],
      text: line.text,
      groupId
    })
  )
  const path = generated('highlight-text.pdf')
  const launched = await session.launch({ saved: { book: path, items: [s4, part3, s1, part2] } })
  const { window } = launched
  await openBookAt(launched, path)
  await blur(window)

  /** The pages (2, 3) with a selected-outline on them. */
  const outlinedPages = async () => {
    const found = new Set<number>()
    for (const outline of await outlines(window).all()) {
      const box = await outline.boundingBox()
      if (box === null) continue
      for (const page of [2, 3]) {
        const rect = await pageRect(window, page)
        const x = box.x + box.width / 2
        const y = box.y + box.height / 2
        if (x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height) found.add(page)
      }
    }
    return [...found].sort()
  }

  await step(window, 'j', s1.id, [2, 3])
  await step(window, 'j', part2.id, [2, 3])
  await expect.poll(outlinedPages, { message: 'both parts are drawn selected' }).toEqual([2, 3])
  await step(window, 'j', s4.id, [4])

  // Back to the S1 stop, then 3, N and Delete act on it.
  await step(window, 'k', part2.id, [2, 3])
  await step(window, 'k', s1.id, [2, 3])
  await window.keyboard.press('3')
  await expect.poll(async () => (await savedById(launched, path)).get(s1.id)?.['color']).toBe('sky')
  expect(await selectedId(window)).toBe(s1.id)
  await window.keyboard.press('n')
  await expect(noteEditor(window)).toBeVisible()
  await expect(noteBox(window)).toBeFocused()
  await window.keyboard.press('Escape')
  await expect(noteEditor(window)).toBeHidden()
  await expect(badges(window)).toHaveCount(0)
  expect(await selectedId(window)).toBe(s1.id)
  await window.keyboard.press('Delete')
  await expect.poll(async () => (await savedById(launched, path)).has(s1.id)).toBe(false)
  await expect.poll(() => deletedToasts(window)).toHaveLength(1)
  await expect(undoButton(window)).toBeVisible()
  await expectSelected(window, null)
  await step(window, 'j', part2.id, [2, 3])

  // The pair selected by a click on its page-3 part steps from the pair.
  await window.keyboard.press('Escape')
  await expectSelected(window, null)
  await expect.poll(async () => (await highlightBoxes(window, 3)).length).toBe(1)
  await selectHighlight(window, 3, part3.id)
  await step(window, 'j', s4.id, [4])
  await finish(launched)
})

// Catches: modifiers ignored; J typed into an input also stepping; a focused button or panel row
// blocking the key; a held key running through the book; keys acting under settings, the library or
// the link question; a toast with no book open; J and K mirrored in a right-to-left book.
test('F047_AC5_keyRules', async () => {
  test.setTimeout(300_000)

  // No book open.
  {
    const launched = await session.launch()
    await launched.window.keyboard.press('j')
    await launched.window.keyboard.press('k')
    await nextFrames(launched.window)
    expect(await toastTexts(launched.window)).toEqual([])
    await finish(launched)
  }

  {
    const { launched, window } = await openOutline()
    await step(window, 'Shift+J', A.id, [2, 3])
    await step(window, 'Shift+J', B.id, [2, 3])
    await step(window, 'Shift+K', A.id, [2, 3])
    await step(window, 'j', B.id, [2, 3])

    const unchanged = async (what: string) => {
      await nextFrames(window)
      expect(await selectedId(window), what).toBe(B.id)
      expect(await currentPage(window), what).toBe(2)
      expect(await stepToasts(window), what).toEqual([])
    }

    for (const modifier of ['ctrlKey', 'altKey', 'metaKey', 'repeat']) {
      for (const key of ['j', 'k']) {
        await sendKey(window, { key, [modifier]: true })
        await unchanged(`${key} with ${modifier}`)
      }
    }
    // The same way of sending a key does step without those.
    await sendKey(window, { key: 'j' })
    await expectSelected(window, C.id)
    await sendKey(window, { key: 'k' })
    await expectSelected(window, B.id)
    await expectShown(window, [2, 3])

    // The go-to input types them.
    await window.keyboard.press('Control+g')
    await expect(goToInput(window)).toBeFocused()
    await window.keyboard.press('j')
    await window.keyboard.press('k')
    expect(await goToInput(window).inputValue()).toBe('jk')
    await unchanged('in the go-to input')
    await window.keyboard.press('Escape')
    await blur(window)

    // So does the search box.
    await openSearch(window)
    await window.keyboard.press('j')
    await expect(searchInput(window)).toHaveValue('j')
    await unchanged('in the search box')
    await window.keyboard.press('Escape')
    await expect(searchInput(window)).toBeHidden()
    await blur(window)

    // So does the note editor.
    await window.keyboard.press('n')
    await expect(noteBox(window)).toBeFocused()
    await window.keyboard.press('j')
    await window.keyboard.press('k')
    await expect(noteBox(window)).toHaveValue('jk')
    await unchanged('in the note editor')
    await window.keyboard.press('Escape')
    await expect(noteEditor(window)).toBeHidden()

    // Settings open.
    await openSettingsWithKey(window)
    await window.keyboard.press('j')
    await sendKey(window, { key: 'k' })
    await unchanged('with settings open')
    await settingsClose(window).click()
    await expect(settingsDialog(window)).toBeHidden()

    // A focused button and a panel row step.
    await highlightsButton(window).focus()
    await step(window, 'j', C.id, [4, 5])
    await openPanel(window, 'button', 4)
    await rowButtonOf(window, A.id).focus()
    await step(window, 'j', D.id, [8])

    // The library over the book.
    await libraryButton(window).click()
    await expect(libraryHeading(window)).toBeVisible()
    const before = await selectedId(window)
    await window.keyboard.press('k')
    await sendKey(window, { key: 'k' })
    await nextFrames(window)
    expect(await selectedId(window)).toBe(before)
    expect(await currentPage(window)).toBe(8)
    expect(await stepToasts(window)).toEqual([])
    await finish(launched)
  }

  // The link question.
  {
    const path = generated('links.pdf')
    const items = [sampleHighlight(1, 2), sampleHighlight(2, 3)]
    const launched = await session.launch({ saved: { book: path, items } })
    const { app, window } = launched
    await stubOpenExternal(app)
    await openLinksBook(launched)
    await settledHighlights(window)
    await clickWebLink(launched)
    await expectDialogOpen(app)
    await window.keyboard.press('j')
    await sendKey(window, { key: 'j' })
    await nextFrames(window)
    expect(await selectedId(window)).toBeNull()
    expect(await currentPage(window)).toBe(1)
    expect(await stepToasts(window)).toEqual([])
    await sendLinkDialogInput(app, 'escape')
    await expectDialogClosed(app)
    await blur(window)
    await step(window, 'j', items[0].id, [2, 3])
    await finish(launched)
  }

  // Right to left: page order, not mirrored.
  {
    const path = generated('rtl.pdf')
    const items = [sampleHighlight(6, 6), sampleHighlight(2, 2)]
    const launched = await session.launch({ saved: { book: path, items } })
    const { window } = launched
    await openBookAt(launched, path, { direction: 'rtl' })
    await blur(window)
    await window.keyboard.press('j')
    await expectSelected(window, items[1].id)
    expect([2, 3]).toContain(await currentPage(window))
    await window.keyboard.press('j')
    await expectSelected(window, items[0].id)
    expect([6, 7]).toContain(await currentPage(window))
    await finish(launched)
  }
})

// Catches: a step through setCurrentPage (no Back entry) or an entry per press; no reveal when
// zoomed; the panel row not marked; a read-only book blocked, or written to.
test('F047_AC6_backZoomPanelAndReadOnly', async () => {
  test.setTimeout(240_000)
  {
    const { launched, window } = await openOutline()
    await step(window, 'j', A.id, [2, 3])
    await expectHistory(window, [1])
    await expectBackButton(window, 'Back to page Cover')
    await step(window, 'j', B.id, [2, 3])
    await expectHistory(window, [1])
    await window.keyboard.press('Alt+ArrowLeft')
    await expectShown(window, [1])
    expect(await currentPage(window)).toBe(1)

    // The panel open: the row reached is marked. Closed again: the keys work the same.
    await openPanel(window, 'button', 4)
    await blur(window)
    await step(window, 'j', A.id, [2, 3])
    await expect(rowButtonOf(window, A.id)).toHaveAttribute('aria-current', 'true')
    await step(window, 'j', B.id, [2, 3])
    await expect(rowButtonOf(window, B.id)).toHaveAttribute('aria-current', 'true')
    await expect(rowButtonOf(window, A.id)).not.toHaveAttribute('aria-current', 'true')
    await window.keyboard.press('Control+Shift+H')

    // 200%: the highlight reached is scrolled into view.
    await step(window, 'k', A.id, [2, 3])
    await zoomToPercent(window, 200)
    await blur(window)
    expect(await selectedId(window)).toBe(A.id)
    for (const next of [B, C, D]) {
      await window.keyboard.press('j')
      await expectSelected(window, next.id)
    }
    const insideArea = async () => {
      const drawn = (await highlightBoxes(window, 8)).find((h) => h.id === D.id)
      if (drawn === undefined || drawn.rects.length === 0) return 'not drawn'
      const rect = drawn.rects[0]
      const page = await pageRect(window, 8)
      const area = await readingArea(window)
      const left = page.x + rect.x
      const top = page.y + rect.y
      const ok =
        left >= area.x - 1 &&
        left + rect.width <= area.x + area.width + 1 &&
        top >= area.y - 1 &&
        top + rect.height <= area.y + area.height + 1
      return ok ? 'inside' : `outside: ${Math.round(left)},${Math.round(top)}`
    }
    await expect.poll(insideArea, { timeout: 10_000, message: "D's first rectangle is visible" }).toBe('inside')
    await finish(launched)
  }

  // A read-only highlights file.
  {
    const { launched, window, path, seeded } = await openOutline({ schemaVersion: 999 })
    expect(seeded).not.toBeNull()
    await step(window, 'j', A.id, [2, 3])
    await step(window, 'j', B.id, [2, 3])
    await step(window, 'j', C.id, [4, 5])
    await step(window, 'k', B.id, [2, 3])
    expect(await readHighlightsFile(launched.userDataDir, path)).toBe(seeded)
    await finish(launched)
  }
})

// Catches: silence (or "the last highlight") on a book with none or a changed file; a press during
// the load toasting "no highlights" or acting when the load ends; highlight text in the log.
test('F047_AC7_nothingToWalk', async () => {
  test.setTimeout(240_000)

  // No highlights.
  {
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, generated('two-pages.pdf'))
    await blur(window)
    await window.keyboard.press('j')
    await expect.poll(() => stepToasts(window)).toEqual([NONE])
    await window.keyboard.press('k')
    await nextFrames(window)
    expect(await stepToasts(window)).toEqual([NONE])
    expect(await selectedId(window)).toBeNull()
    expect(await currentPage(window)).toBe(1)
    await finish(launched)
  }

  // A changed file: its old highlights are hidden.
  {
    const bookDir = await mkdtemp(join(tmpdir(), 'book-reader-f047-'))
    session.track(bookDir)
    const path = join(bookDir, 'java precisely.pdf')
    await copyFile(book('java precisely.pdf'), path)
    const dir = await makeUserDataDir()
    session.track(dir)
    await writeHighlightsFile(dir, path, [1, 2].map((n) => sampleHighlight(n, 10 * n)))
    await copyFile(generated('two-pages.pdf'), path)
    const launched = await session.launch({ userDataDir: dir })
    const { window } = launched
    await openBookAt(launched, path)
    expect((await getHighlights(window)).status).toBe('changed')
    await blur(window)
    await window.keyboard.press('k')
    await expect.poll(() => stepToasts(window)).toEqual([NONE])
    expect(await selectedId(window)).toBeNull()
    expect(await currentPage(window)).toBe(1)
    await finish(launched)
  }

  // Still loading: inert, and not queued. Then a walk, and nothing of the book reaches the log.
  {
    const folder = await mkdtemp(join(tmpdir(), 'book-reader-f047-'))
    session.track(folder)
    const path = join(folder, 'Zyzzyva Secret Title.pdf')
    await copyFile(generated('highlight-text.pdf'), path)
    const item = { ...(await fixtureHighlight(1, 'S1')), text: 'qzx-secret-text', note: 'qzx-secret-note' }
    const launched = await session.launch({ saved: { book: path, items: [item] } })
    const { window } = launched
    await setContentSize(launched.app, 1600, 900)
    await expectInnerSize(window, 1600, 900)
    await setLoadDelay(window, 5000)
    expect(await openPath(window, path)).toBe('opened')
    await waitShownRendered(window, 1)
    await blur(window)
    await window.keyboard.press('j')
    await window.keyboard.press('k')
    await nextFrames(window)
    expect((await getHighlights(window)).status, 'the keys were pressed during the load').toBe('loading')
    expect(await stepToasts(window)).toEqual([])
    await settledHighlights(window)
    await nextFrames(window)
    expect(await selectedId(window)).toBeNull()
    expect(await currentPage(window)).toBe(1)
    expect(await stepToasts(window)).toEqual([])

    await step(window, 'j', item.id, [2, 3])
    await window.keyboard.press('j')
    await expect.poll(() => stepToasts(window)).toEqual([LAST])
    await expect.poll(() => logText(launched), { message: 'the log has lines about this book' }).toContain('[book-state]')
    const log = await logText(launched)
    expect(log).not.toContain('qzx-secret')
    expect(log).not.toContain('Zyzzyva')
    await finish(launched)
  }
})

// Catches: the row order not reading page geometry until a component drawing the page does (the
// source never started). Page 4 is /Rotate 90: as shown, its top edge is the unrotated left edge, so
// `left` (lower in unrotated terms) comes first.
test('F047_AC1_rotatedPageNotYetDrawnKeepsTheShownOrder', SERIAL, async () => {
  test.setTimeout(120_000)
  const higher = { ...sampleHighlight(1, 4), rects: [[250, 500, 345, 514]] as Rect[] }
  const left = { ...sampleHighlight(2, 4), rects: [[54, 300, 150, 314]] as Rect[] }
  const path = generated('highlight-text.pdf')
  const launched = await session.launch({ saved: { book: path, items: [higher, left] } })
  const { window } = launched
  await openBookAt(launched, path)
  await blur(window)
  expect((await highlightBoxes(window, 4)).length, 'page 4 is not drawn yet').toBe(0)
  // The source reads the geometry once the highlights have loaded; nothing on screen shows when.
  await window.waitForTimeout(1000)
  await step(window, 'j', left.id, [4])
  await step(window, 'j', higher.id, [4])
  await finish(launched)
})

// Catches: a step that leaves the browser's text selection painted when it stays on the spread.
test('F047_AC4_aStepOnTheSameSpreadClearsATextSelection', async () => {
  test.setTimeout(120_000)
  const spec = await highlightTextSpec()
  const s1 = await fixtureHighlight(1, 'S1')
  const path = generated('highlight-text.pdf')
  const launched = await session.launch({ saved: { book: path, items: [s1] } })
  const { window } = launched
  await openBookAt(launched, path, { page: 2 })
  await blur(window)

  const boxes = await waitTextBoxes(window, 2, spec.sentences.S2.lines[0].text)
  await dragAcross(window, 2, boxes)
  await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('text')
  expect(await domSelectionText(window)).not.toBe('')
  expect(await selectedId(window)).toBeNull()

  await step(window, 'j', s1.id, [2, 3])
  await expect.poll(() => domSelectionText(window), { message: 'the text selection is cleared' }).toBe('')
  await finish(launched)
})
