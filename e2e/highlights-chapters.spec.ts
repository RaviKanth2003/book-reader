// F-048: the highlights panel by chapter and colour. outline.pdf's chapters (F-038's rule) are
// Preface (pages 2-3), Part One (4-7) and Part Two (8); page 1 is before the first chapter.
import { expect, test, type Page } from '@playwright/test'
import { mkdtemp, copyFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { HIGHLIGHT_COLORS } from '../src/shared/ipc'
import { expectNoPageErrors, shownPages } from './helpers/book-spread'
import { readBookStateText } from './helpers/book-state'
import {
  contentsRows,
  failNextOutline,
  openContents,
  outlinePdf,
  setOutlineDelay
} from './helpers/contents-panel'
import { exportButton, expectToast, savedToast, setNextSavePath } from './helpers/export'
import { book, generated } from './helpers/fixtures'
import { addViaStore, textInput, updateViaStore } from './helpers/highlights'
import { readHighlightsFile, sampleHighlight, writeHighlightsFile } from './helpers/highlights-file'
import {
  EMPTY_SENTENCE,
  JAVA_PRECISELY,
  SHORTCUT,
  closeButton,
  colourButton,
  colourRow,
  failNextHighlightsLoad,
  focusInfo,
  hookHeaders,
  hookRows,
  keysLine,
  listItems,
  noMatch,
  openPanel,
  panel,
  panelBox,
  panelTitle,
  pressColour,
  rowButtonOf,
  rowDeleteOf,
  rowElements,
  setLoadDelay,
  showAll
} from './helpers/highlights-panel'
import { logLines, logText, makeUserDataDir, requests, type LaunchedApp } from './helpers/launch'
import { markPages, scrubber } from './helpers/scrubber'
import { blur, setDirection } from './helpers/navigation'
import { getOpenBook, openPath, setCurrentPage, toastTexts } from './helpers/open-book'
import { SERIAL } from './helpers/serial'
import {
  chooseSetting,
  openSettingsWithKey,
  readSettingsBytes,
  settingsClose,
  settingsDialog
} from './helpers/settings'
import {
  centerOf,
  getHighlightSelection,
  highlightBoxes,
  highlightSession,
  openBookAt,
  undoButton
} from './helpers/text-highlighter'
import { computed, htmlTheme, THEME_NAMES, themeValue, tokenValue } from './helpers/themes'
import { nextFrames } from './helpers/zoom'

const COLOURS = ['Sunny', 'Mint', 'Sky', 'Pink', 'Lavender']
const KEYS_LINE = 'J / K: next / previous highlight'

const item = (n: number, page: number, color: string, text: string) => ({ ...sampleHighlight(n, page), color, text })
/** The spec's five highlights. */
const X = item(1, 1, 'sunny', 'xenon words')
const A = item(2, 2, 'sunny', 'alpha words')
const C = item(3, 5, 'mint', 'cedar words')
const E = item(4, 6, 'pink', 'ember words')
const D = item(5, 8, 'sunny', 'delta words')
const FIVE = [X, A, C, E, D]
const FULL_LIST = [X.id, 'Preface · 1', A.id, 'Part One · 2', C.id, E.id, 'Part Two · 1', D.id]
const FULL_HEADERS = [
  { title: 'Preface', count: 1 },
  { title: 'Part One', count: 2 },
  { title: 'Part Two', count: 1 }
]

test.describe('highlights panel by chapter and colour', () => {
  const session = highlightSession()
  test.afterEach(() => session.cleanup())

  async function finish(launched: LaunchedApp) {
    expect((await requests(launched.app)).blocked).toEqual([])
    await expectNoPageErrors(launched)
  }

  /** outline.pdf with the five highlights, open at page 1, the panel open. */
  async function fixture(options: { schemaVersion?: number; width?: number; height?: number } = {}) {
    const path = outlinePdf()
    const launched = await session.launch({ saved: { book: path, items: FIVE, schemaVersion: options.schemaVersion } })
    await openBookAt(launched, path, options)
    await openPanel(launched.window, 'button', 5)
    return { launched, window: launched.window, path }
  }

  const expectList = (window: Page, items: string[]) =>
    expect.poll(() => listItems(window), { timeout: 15_000, message: 'headers and rows, top to bottom' }).toEqual(items)
  const rowIds = async (window: Page) => (await hookRows(window)).map((row) => row.id)

  async function clickHighlight(window: Page, page: number, id: string): Promise<void> {
    await setCurrentPage(window, page)
    await expect.poll(async () => (await highlightBoxes(window, page)).map((h) => h.id), { timeout: 15_000 }).toContain(id)
    const drawn = (await highlightBoxes(window, page)).find((h) => h.id === id)!
    const point = await centerOf(window, page, drawn.rects[0]!)
    await window.mouse.click(point.x, point.y)
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(id)
  }

  // ---- AC-1 ------------------------------------------------------------------------------

  // Catches: no headers; a header above page 1's row; counts of the whole book; headers placed after
  // their rows; a header that is not a level 3 heading; row indexes that count headers (the jump).
  test('F048_AC1_chapterHeadersAndJump', async () => {
    test.setTimeout(150_000)
    const { launched, window } = await fixture()
    for (const direction of ['ltr', 'rtl'] as const) {
      if (direction === 'rtl') {
        await setDirection(window, 'rtl')
        await setCurrentPage(window, 1)
      }
      await expectList(window, FULL_LIST)
      await expect(panel(window).getByRole('heading', { level: 3 })).toHaveText(['Preface · 1', 'Part One · 2', 'Part Two · 1'])
      await expect(panelTitle(window)).toHaveText('Highlights (5)')
      expect(await hookHeaders(window)).toEqual(FULL_HEADERS)
      expect((await hookRows(window)).map((row) => row.label)).toEqual([
        'Cover · page 1',
        'i · page 2',
        '2 · page 5',
        '3 · page 6',
        '5 · page 8'
      ])
      // Where they are drawn, not only the DOM order.
      const tops = (await window.evaluate(`Array.from(document.querySelectorAll(
        '[data-testid="panel-list"] [data-testid="panel-header"], [data-testid="panel-list"] [data-testid="panel-row"]'
      )).map((el) => el.getBoundingClientRect().top)`)) as number[]
      expect(tops).toEqual([...tops].sort((a, b) => a - b))
      expect(new Set(tops).size).toBe(FULL_LIST.length)

      // A header collapses nothing (Decisions 2).
      await panel(window).getByTestId('panel-header').nth(1).click()
      await nextFrames(window)
      await expectList(window, FULL_LIST)

      await rowButtonOf(window, E.id).click()
      await expect.poll(async () => (await shownPages(window)).map((p) => p.page)).toContain(6)
      expect((await getOpenBook(window))?.currentPage).toBe(6)
      await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(E.id)
    }
    await finish(launched)
  })

  // ---- AC-2 ------------------------------------------------------------------------------

  // Catches: headers made up for a book without chapters; a list that waits for the outline; headers
  // that never appear when it arrives late; focus lost or moved to the first row by the new headers;
  // a toast or dialog for a failed outline.
  test('F048_AC2_noChaptersLateOrFailedOutline', async () => {
    test.setTimeout(240_000)
    for (const path of [generated('highlight-text.pdf'), book(JAVA_PRECISELY)]) {
      const two = [sampleHighlight(1, 2), sampleHighlight(2, 3)]
      const launched = await session.launch({ saved: { book: path, items: two } })
      const { window } = launched
      await openBookAt(launched, path)
      if (path === book(JAVA_PRECISELY)) {
        // Its outline has arrived once the contents panel lists it. Its first chapter (the level
        // below the one root entry, F-038) starts on page 4, so pages 2 and 3 have no header.
        await openContents(window)
        await expect.poll(async () => (await contentsRows(window)).length, { timeout: 15_000 }).toBeGreaterThan(0)
      }
      await openPanel(window, 'button', 2)
      await expectList(window, two.map((h) => h.id))
      await finish(launched)
    }

    const late = await session.launch({ saved: { book: outlinePdf(), items: FIVE } })
    await setOutlineDelay(late.window, 8000)
    await openBookAt(late, outlinePdf())
    await openPanel(late.window, 'button', 5)
    await expectList(late.window, FIVE.map((h) => h.id))
    await expect.poll(async () => (await focusInfo(late.window)).rowId).toBe(X.id)
    await late.window.keyboard.press('ArrowDown')
    await late.window.keyboard.press('ArrowDown')
    await expect.poll(async () => (await focusInfo(late.window)).rowId).toBe(C.id)
    await expectList(late.window, FULL_LIST)
    await expect.poll(async () => await focusInfo(late.window)).toMatchObject({ rowId: C.id, testId: 'panel-row-button' })
    expect(await rowIds(late.window)).toEqual(FIVE.map((h) => h.id))
    await finish(late)

    const failed = await session.launch({ saved: { book: outlinePdf(), items: FIVE } })
    await failNextOutline(failed.window)
    await openBookAt(failed, outlinePdf())
    await expect.poll(async () => (await logLines(failed, 'FormatError')).length, { timeout: 15_000 }).toBe(1)
    await openPanel(failed.window, 'button', 5)
    await expectList(failed.window, FIVE.map((h) => h.id))
    expect(await toastTexts(failed.window)).toEqual([])
    await expect(failed.window.getByRole('dialog')).toHaveCount(0)
    expect(failed.dialogs).toEqual([])
    await finish(failed)
  })

  // ---- AC-3 ------------------------------------------------------------------------------

  // Catches: buttons in another order; one colour at a time only; header counts before the filter;
  // empty chapters keeping their header; a title without "of"; a "Show all" that leaves the focus lost;
  // swatches all filled with one colour, or with the wrong colour's token.
  test('F048_AC3_colourFilter', async () => {
    test.setTimeout(120_000)
    const { launched, window } = await fixture()
    await expect(colourRow(window).getByRole('button')).toHaveCount(5)
    expect(
      await colourRow(window)
        .getByRole('button')
        .evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label')))
    ).toEqual(COLOURS.map((c) => `Show only ${c} highlights`))
    for (const colour of COLOURS) await expect(colourButton(window, colour)).toHaveAttribute('aria-pressed', 'false')
    // F-016's swatch look: each button's round fill is its own colour's token.
    for (const colour of COLOURS) {
      const fill = colourButton(window, colour).locator('span').first()
      const token = await tokenValue(window, 'backgroundColor', `--highlight-${colour.toLowerCase()}`)
      await expect(fill, `the ${colour} swatch is drawn`).toBeVisible()
      await expect(fill, `the ${colour} swatch is --highlight-${colour.toLowerCase()}`).toHaveCSS('background-color', token)
    }

    // No animation when the filter changes (the panel's UI rule): none starts inside the list.
    await window.evaluate(`globalThis.__animations = 0;
      document.querySelector('[data-testid="panel-list"]').addEventListener('animationstart', () => { globalThis.__animations += 1 })`)
    await pressColour(window, 'Pink')
    await expectList(window, ['Part One · 1', E.id])
    await expect(panelTitle(window)).toHaveText('Highlights (1 of 5)')
    await nextFrames(window)
    expect(await window.evaluate(`globalThis.__animations`), 'no animation in the list').toBe(0)
    expect(await rowIds(window)).toEqual([E.id])
    expect(await hookHeaders(window)).toEqual([{ title: 'Part One', count: 1 }])

    await pressColour(window, 'Mint')
    await expectList(window, ['Part One · 2', C.id, E.id])
    await expect(panelTitle(window)).toHaveText('Highlights (2 of 5)')

    await pressColour(window, 'Pink', false)
    await pressColour(window, 'Mint', false)
    await expectList(window, FULL_LIST)
    await expect(panelTitle(window)).toHaveText('Highlights (5)')

    await pressColour(window, 'Lavender')
    await expectList(window, [])
    await expect(panelTitle(window)).toHaveText('Highlights (0 of 5)')
    await expect(noMatch(window)).toContainText('No Lavender highlights in this book.')
    const muted = await tokenValue(window, 'backgroundColor', '--text-muted')
    await expect(noMatch(window).locator('p'), 'the sentence is --text-muted').toHaveCSS('color', muted)
    await expect(showAll(window), 'a ghost button').toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await showAll(window).click()
    await expectList(window, FULL_LIST)
    await expect(colourButton(window, 'Lavender')).toHaveAttribute('aria-pressed', 'false')
    await expect(rowButtonOf(window, X.id)).toBeFocused()
    await expect(noMatch(window)).toHaveCount(0)
    await finish(launched)
  })

  // ---- AC-4 ------------------------------------------------------------------------------

  // Catches: a filter applied only when pressed; focus pulled into the panel by a recolour from the
  // page, or dropped to the body by one from the row; headers not updated on add, delete and Undo;
  // a filter that unpresses or marks a hidden row on a page click; the page or the export filtered.
  test('F048_AC4_listStaysTrue', async () => {
    test.setTimeout(240_000)
    const { launched, window } = await fixture()
    await pressColour(window, 'Pink')
    await expectList(window, ['Part One · 1', E.id])

    // Recolour from the page.
    await clickHighlight(window, 6, E.id)
    await window.evaluate(`globalThis.__focusBefore = document.activeElement`)
    await window.keyboard.press('1')
    await expectList(window, [])
    await expect(noMatch(window)).toContainText('No Pink highlights in this book.')
    await expect(showAll(window)).toBeVisible()
    await nextFrames(window)
    expect((await getHighlightSelection(window)).selectedId).toBe(E.id)
    expect(await window.evaluate(`document.activeElement === globalThis.__focusBefore`), 'the focus did not move').toBe(true)
    await expect(exportButton(window)).toBeEnabled()

    // Recolour from the row, no row left: the focus goes to "Show all".
    await updateViaStore(window, E.id, { color: 'pink' })
    await expectList(window, ['Part One · 1', E.id])
    await rowButtonOf(window, E.id).click()
    await expect(rowButtonOf(window, E.id)).toBeFocused()
    await window.keyboard.press('1')
    await expectList(window, [])
    await expect(showAll(window)).toBeFocused()

    // Add, delete and Undo with Sunny on (E is Pink again first).
    await updateViaStore(window, E.id, { color: 'pink' })
    await pressColour(window, 'Pink', false)
    await pressColour(window, 'Sunny')
    const sunny = [X.id, 'Preface · 1', A.id, 'Part Two · 1', D.id]
    await expectList(window, sunny)

    // Recolour from the row with rows left: the focus goes to the next row.
    await rowButtonOf(window, A.id).click()
    await expect(rowButtonOf(window, A.id)).toBeFocused()
    await window.keyboard.press('2')
    await expectList(window, [X.id, 'Part Two · 1', D.id])
    await expect(rowButtonOf(window, D.id)).toBeFocused()
    await updateViaStore(window, A.id, { color: 'sunny' })
    await expectList(window, sunny)

    const added = await addViaStore(window, textInput(5, 'added words'))
    await expectList(window, [X.id, 'Preface · 1', A.id, 'Part One · 1', added.id, 'Part Two · 1', D.id])
    await expect(panelTitle(window)).toHaveText('Highlights (4 of 6)')
    await rowDeleteOf(window, A.id).click()
    await expectList(window, [X.id, 'Part One · 1', added.id, 'Part Two · 1', D.id])
    await undoButton(window).click()
    await expectList(window, [X.id, 'Preface · 1', A.id, 'Part One · 1', added.id, 'Part Two · 1', D.id])
    await rowDeleteOf(window, added.id).click()
    await expectList(window, sunny)

    // A page click on a highlight the filter hides.
    await pressColour(window, 'Sunny', false)
    await pressColour(window, 'Pink')
    await clickHighlight(window, 5, C.id)
    await expect(colourButton(window, 'Pink')).toHaveAttribute('aria-pressed', 'true')
    await expectList(window, ['Part One · 1', E.id])
    await expect(panel(window).locator('[aria-current="true"]')).toHaveCount(0)

    // The page draws all five, and the export holds all five.
    for (const highlight of FIVE) {
      await setCurrentPage(window, highlight.page)
      await expect
        .poll(async () => (await highlightBoxes(window, highlight.page)).map((h) => h.id), { timeout: 15_000 })
        .toEqual([highlight.id])
    }
    const out = await mkdtemp(join(tmpdir(), 'book-reader-f048-'))
    session.track(out)
    await setNextSavePath(launched.app, join(out, 'all.md'))
    await exportButton(window).click()
    await expectToast(window, savedToast(5, 'all.md'))
    const markdown = await readFile(join(out, 'all.md'), 'utf8')
    for (const highlight of FIVE) expect(markdown).toContain(highlight.text)

    // With Pink still on, F-038's dots and F-047's J key use every highlight.
    await expect.poll(async () => markPages(await scrubber(window), 'highlight')).toEqual([1, 2, 5, 6, 8])
    await setCurrentPage(window, 1)
    await window.keyboard.press('Escape')
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBeNull()
    await window.keyboard.press('j')
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId, { message: 'J walks the hidden X too' }).toBe(X.id)

    // The last matching row deleted: the "no match" state; Undo brings the row back.
    await rowDeleteOf(window, E.id).click()
    await expect(noMatch(window)).toContainText('No Pink highlights in this book.')
    await expect(showAll(window)).toBeFocused()
    await undoButton(window).click()
    await expectList(window, ['Part One · 1', E.id])

    // Added in a colour that isn't shown: drawn and counted, not listed.
    await setCurrentPage(window, 3)
    const hidden = await addViaStore(window, textInput(3, 'hidden words'))
    await expect.poll(async () => (await highlightBoxes(window, 3)).map((h) => h.id), { timeout: 15_000 }).toEqual([hidden.id])
    await expect(panelTitle(window)).toHaveText('Highlights (1 of 6)')
    await expectList(window, ['Part One · 1', E.id])
    await finish(launched)
  })

  // ---- AC-7: the empty state with a filter on ---------------------------------------------

  // Catches: the "m of n" title whenever a colour is pressed, so the empty state reads "(0 of 0)";
  // a filter dropped when the last highlight goes, so Undo shows "(1)".
  test('F048_AC7_emptyStateWithFilterOn', async () => {
    test.setTimeout(120_000)
    const path = outlinePdf()
    const launched = await session.launch({ saved: { book: path, items: [E] } })
    const { window } = launched
    await openBookAt(launched, path)
    await openPanel(window, 'button', 1)
    await pressColour(window, 'Pink')
    await expect(panelTitle(window)).toHaveText('Highlights (1 of 1)')

    await rowDeleteOf(window, E.id).click()
    await expect(window.getByTestId('panel-empty')).toContainText(EMPTY_SENTENCE)
    await expect(colourRow(window)).toHaveCount(0)
    await expect(noMatch(window)).toHaveCount(0)
    await expect(panelTitle(window), 'the empty state looks as before F-048').toHaveText('Highlights (0)')

    await undoButton(window).click()
    await expectList(window, ['Part One · 1', E.id])
    await expect(panelTitle(window)).toHaveText('Highlights (1 of 1)')
    await expect(colourButton(window, 'Pink')).toHaveAttribute('aria-pressed', 'true')
    await finish(launched)
  })

  // ---- AC-5 ------------------------------------------------------------------------------

  // Catches: a filter kept in the panel component (lost on close); one that survives another book or
  // a restart; one written to the highlights, book or settings file.
  test('F048_AC5_filterLifetime', async () => {
    test.setTimeout(180_000)
    const { launched, window, path } = await fixture()
    const dir = launched.userDataDir
    const files = async () => ({
      highlights: await readHighlightsFile(dir, path),
      book: await readBookStateText(dir, path),
      settings: (await readSettingsBytes(dir))?.toString('base64') ?? null
    })
    await expect.poll(async () => (await files()).book, { timeout: 15_000 }).not.toBeNull()
    const before = await files()

    await pressColour(window, 'Pink')
    await window.keyboard.press(SHORTCUT)
    await expect(panel(window)).toBeHidden()
    await window.keyboard.press(SHORTCUT)
    await expect(colourButton(window, 'Pink')).toHaveAttribute('aria-pressed', 'true')
    await expectList(window, ['Part One · 1', E.id])
    expect(await files()).toEqual(before)

    // Another book and back, with the panel closed meanwhile.
    await window.keyboard.press(SHORTCUT)
    await expect(panel(window)).toBeHidden()
    expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
    expect(await openPath(window, path)).toBe('opened')
    await openPanel(window, 'key', 5)
    await expectList(window, FULL_LIST)
    for (const colour of COLOURS) await expect(colourButton(window, colour)).toHaveAttribute('aria-pressed', 'false')

    // A restart.
    await pressColour(window, 'Pink')
    await launched.close({ keepUserData: true })
    const after = await files()
    expect(after.highlights).toBe(before.highlights)
    expect(after.settings).toBe(before.settings)
    const again = await session.launch({ userDataDir: dir })
    await openBookAt(again, path)
    await openPanel(again.window, 'button', 5)
    await expectList(again.window, FULL_LIST)
    for (const colour of COLOURS) await expect(colourButton(again.window, colour)).toHaveAttribute('aria-pressed', 'false')
    await finish(again)
  })

  // ---- AC-6 ------------------------------------------------------------------------------

  // Catches: every row or header mounted; a height that ignores the 32 px headers (last row out of
  // reach); a slow filter or an empty list after it (stale scrollTop); arrow keys that count headers;
  // colour buttons outside the Tab order or after the list.
  test('F048_AC6_longListAndKeys', SERIAL, async () => {
    test.setTimeout(300_000)
    const many = Array.from({ length: 5000 }, (_, i) => ({
      ...sampleHighlight(i, 1 + Math.floor(i / 625)),
      color: HIGHLIGHT_COLORS[i % 5]!
    }))
    const path = outlinePdf()
    const launched = await session.launch({ saved: { book: path, items: many } })
    const { window } = launched
    await openBookAt(launched, path)
    await openPanel(window, 'button', 5000)
    const scrollTo = async (top: number): Promise<void> => {
      await window.evaluate(`document.querySelector('[data-testid="panel-list"]').scrollTop = ${top}`)
      await nextFrames(window)
    }
    const mounted = () => window.locator('[data-testid="panel-row"], [data-testid="panel-header"]').count()
    const header = (name: string) => panel(window).getByRole('heading', { level: 3, name, exact: true })
    const height = 5000 * 76 + 3 * 32
    await expect
      .poll(() => window.evaluate(`document.querySelector('[data-testid="panel-list"]').scrollHeight`), {
        message: 'the list is 5,000 rows of 76 px and three headers of 32 px high'
      })
      .toBe(height)
    expect(await hookHeaders(window)).toEqual([
      { title: 'Preface', count: 1250 },
      { title: 'Part One', count: 2500 },
      { title: 'Part Two', count: 625 }
    ])

    // The headers are at 625, 1875 and 4375 rows down.
    const stops: Array<[number, string | null]> = [
      [0, null],
      [625 * 76 - 100, 'Preface · 1250'],
      [1875 * 76 + 32 - 100, 'Part One · 2500'],
      [3000 * 76, null],
      [4375 * 76 + 64 - 100, 'Part Two · 625'],
      [height, null]
    ]
    for (const [top, name] of stops) {
      await scrollTo(top)
      if (name !== null) await expect(header(name)).toBeInViewport()
      await expect(rowElements(window).first()).toBeAttached()
      expect(await mounted(), `mounted at ${top}`).toBeLessThanOrEqual(40)
    }
    await expect(rowButtonOf(window, sampleHighlight(4999).id)).toBeInViewport()

    // Headers are not sticky (Decisions 2): just past one, it has scrolled away with its rows.
    await scrollTo(625 * 76 + 150)
    await expect(header('Preface · 1250')).toBeAttached()
    await expect(header('Preface · 1250')).not.toBeInViewport()
    await scrollTo(height)

    // Mint, pressed while scrolled to the end; timed inside the page.
    const elapsed = (await window.evaluate(`new Promise((resolve) => {
      const button = document.querySelector('[data-testid="panel-colours"] button[aria-label="Show only Mint highlights"]')
      const started = performance.now()
      const look = () => {
        const title = (document.querySelector('[data-testid="highlights-panel"] h2')?.textContent || '').trim()
        const dots = Array.from(document.querySelectorAll('[data-testid="panel-row-dot"]'))
        if (title === 'Highlights (1000 of 5000)' && dots.length > 0 && dots.every((d) => d.getAttribute('aria-label') === 'Mint')) {
          resolve(performance.now() - started)
        } else if (performance.now() - started > 10000) resolve(-1)
        else requestAnimationFrame(look)
      }
      button.click()
      requestAnimationFrame(look)
    })`)) as number
    expect(elapsed, 'the filtered list showed').toBeGreaterThanOrEqual(0)
    expect(elapsed, 'within 300 ms of the click').toBeLessThanOrEqual(300)
    expect(await mounted()).toBeLessThanOrEqual(40)

    // Arrows across the Preface header: 125 Mint rows of page 1 come before it.
    await scrollTo(125 * 76 - 200)
    const focusedIndex = () =>
      window.evaluate(`(() => {
        const el = document.activeElement
        return el?.getAttribute('data-testid') === 'panel-row-button' ? Number(el.closest('[data-testid="panel-row"]').getAttribute('data-row-index')) : null
      })()`)
    await window.locator('[data-testid="panel-row"][data-row-index="123"] [data-testid="panel-row-button"]').focus()
    for (const [key, index] of [['ArrowDown', 124], ['ArrowDown', 125], ['ArrowDown', 126], ['ArrowUp', 125], ['ArrowUp', 124]] as const) {
      await window.keyboard.press(key)
      await expect.poll(focusedIndex, { message: `${key} to row ${index}` }).toBe(index)
    }

    // Tab order.
    await scrollTo(0)
    await exportButton(window).focus()
    await window.keyboard.press('Tab')
    await expect(closeButton(window)).toBeFocused()
    for (const colour of COLOURS) {
      await window.keyboard.press('Tab')
      await expect(colourButton(window, colour)).toBeFocused()
    }
    await window.keyboard.press('Tab')
    await expect.poll(focusedIndex).toBe(0)
    await finish(launched)
  })

  // ---- AC-7 ------------------------------------------------------------------------------

  const boxOf = async (window: Page, selector: string) =>
    (await window.evaluate(`(() => {
      const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    })()`)) as { x: number; y: number; width: number; height: number }

  /** The text style of the element the selector finds, next to the muted colour and the xs size. */
  const textStyle = (window: Page, selector: string) =>
    window.evaluate(`(() => {
      const cs = getComputedStyle(document.querySelector(${JSON.stringify(selector)}))
      const probe = document.createElement('div')
      probe.style.fontSize = 'var(--text-xs)'
      probe.style.color = 'var(--text-muted)'
      document.body.appendChild(probe)
      const want = getComputedStyle(probe)
      const result = { color: cs.color, size: cs.fontSize, muted: want.color, xs: want.fontSize }
      probe.remove()
      return result
    })()`) as Promise<{ color: string; size: string; muted: string; xs: string }>

  async function expectMutedXs(window: Page, selector: string): Promise<void> {
    await expect.poll(async () => {
      const s = await textStyle(window, selector)
      return [s.color === s.muted, s.size === s.xs]
    }, { message: `${selector} is --text-muted, --text-xs` }).toEqual([true, true])
  }

  const boxShadow = (window: Page, colour: string) =>
    colourButton(window, colour).evaluate((el) => (globalThis as unknown as { getComputedStyle(e: unknown): { boxShadow: string } }).getComputedStyle(el).boxShadow)

  // Catches: small or unnamed buttons; no ring (or one not in --accent); the focus ring replaced by
  // the pressed ring; headers as buttons or body text; buttons that wrap at 640 x 480; a long title
  // that wraps or pushes the count away; the colour row shown with no list; a title in the log.
  test('F048_AC7_lookStatesAndLogs', async () => {
    test.setTimeout(240_000)
    const { launched, window } = await fixture({ width: 640, height: 480 })
    await expect(colourRow(window).getByRole('button')).toHaveCount(5)

    for (const theme of THEME_NAMES) {
      // The toolbar's Theme group is hidden below 800 px (F-013): choose the theme in Settings.
      await openSettingsWithKey(window)
      await chooseSetting(window, 'Theme', theme)
      await settingsClose(window).click()
      await expect(settingsDialog(window)).toBeHidden()
      await expect.poll(() => htmlTheme(window), { message: `data-theme after "${theme}"` }).toBe(themeValue(theme))
      const surface = await tokenValue(window, 'backgroundColor', '--surface')
      await expect
        .poll(() => computed(window, 'header', 'backgroundColor'), { message: `toolbar background in ${theme}` })
        .toBe(surface)
      await expect.poll(() => listItems(window), { timeout: 15_000 }).toContain('Preface · 1')
      const side = await panelBox(window)
      expect(side.width).toBe(320)
      const boxes = []
      for (const colour of COLOURS) {
        const button = colourButton(window, colour)
        await expect(button).toHaveAttribute('aria-pressed', 'false')
        const box = (await button.boundingBox())!
        expect(box.width, `${colour} width`).toBeGreaterThanOrEqual(24)
        expect(box.height, `${colour} height`).toBeGreaterThanOrEqual(24)
        boxes.push(box)
      }
      expect(new Set(boxes.map((b) => Math.round(b.y))).size, `${theme}: one line of buttons`).toBe(1)
      expect(boxes[0]!.x).toBeGreaterThanOrEqual(side.x)
      expect(boxes[4]!.x + boxes[4]!.width).toBeLessThanOrEqual(side.x + side.width)
      // 8 px gaps, left-aligned (16 px padding after the panel's 1 px border).
      for (let i = 1; i < boxes.length; i += 1) {
        expect(boxes[i]!.x - (boxes[i - 1]!.x + boxes[i - 1]!.width), 'gap between buttons').toBeCloseTo(8, 0)
      }
      expect(boxes[0]!.x - side.x, 'left-aligned').toBeLessThanOrEqual(18)

      // Headers: title at the left, count at the right, dir="auto"; one hairline above (the row's).
      const lines = (await window.evaluate(`Array.from(document.querySelectorAll('[data-testid="panel-header"]')).map((header) => {
        const title = header.querySelector('[dir="auto"]')
        const h = header.getBoundingClientRect()
        return {
          dirAuto: title !== null,
          left: title === null ? null : title.getBoundingClientRect().left - h.left,
          right: h.right - header.lastElementChild.getBoundingClientRect().right,
          own: getComputedStyle(header).borderTopWidth,
          above: getComputedStyle(header.parentElement.previousElementSibling).borderBottomWidth
        }
      })`)) as Array<{ dirAuto: boolean; left: number; right: number; own: string; above: string }>
      expect(lines).toHaveLength(3)
      for (const line of lines) {
        expect(line).toMatchObject({ dirAuto: true, own: '0px', above: '1px' })
        expect(line.left, 'title at the left').toBeLessThanOrEqual(17)
        expect(line.right, 'count at the right').toBeLessThanOrEqual(17)
      }
      // A header that is the first item has no line above it.
      await pressColour(window, 'Pink')
      await expect.poll(() => listItems(window)).toEqual(['Part One · 1', E.id])
      await expect(panel(window).getByTestId('panel-header')).toHaveCSS('border-top-width', '0px')
      await pressColour(window, 'Pink', false)

      // The pressed ring.
      const accent = await tokenValue(window, 'backgroundColor', '--accent')
      expect(await boxShadow(window, 'Sunny')).not.toContain(accent)
      await pressColour(window, 'Sunny')
      await expect.poll(() => boxShadow(window, 'Sunny'), { message: `${theme}: the pressed ring` }).toContain(accent)
      await pressColour(window, 'Sunny', false)

      // The focus ring.
      await closeButton(window).focus()
      await window.keyboard.press('Tab')
      await expect(colourButton(window, 'Sunny')).toBeFocused()
      const ring = await tokenValue(window, 'backgroundColor', '--focus-ring')
      await expect
        .poll(() =>
          window.evaluate(`(() => {
            const cs = getComputedStyle(document.activeElement)
            return [cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0, cs.outlineColor]
          })()`)
        )
        .toEqual([true, ring])

      // The keys line, under the buttons.
      await expect(keysLine(window)).toHaveText(KEYS_LINE)
      await expectMutedXs(window, '[data-testid="panel-keys"]')
      expect((await keysLine(window).boundingBox())!.y).toBeGreaterThanOrEqual(boxes[0]!.y + boxes[0]!.height)

      // Headers: headings, not buttons, muted, title left of the count.
      await expectMutedXs(window, '[data-testid="panel-header"]')
      await expect(panel(window).getByTestId('panel-header').first()).toHaveAttribute('role', 'heading')
      await expect(panel(window).getByTestId('panel-header').locator('button, [role="button"]')).toHaveCount(0)
      await expect(panel(window).getByTestId('panel-header').first()).toHaveAttribute('title', 'Preface')
    }

    // A long title (put into the first header: the fixture has none) stays on one line, cut, with
    // the count beside it.
    const layout = (await window.evaluate(`(() => {
      const header = document.querySelector('[data-testid="panel-header"]')
      const title = header.querySelector('[dir="auto"]')
      const count = Array.from(header.querySelectorAll('*')).find((el) => /^· \\d+$/.test((el.textContent || '').trim()))
      title.textContent = 'A very long chapter title that goes on and on '.repeat(5)
      const t = title.getBoundingClientRect()
      const c = count.getBoundingClientRect()
      const h = header.getBoundingClientRect()
      const cs = getComputedStyle(title)
      return {
        ellipsis: cs.textOverflow, wrap: cs.whiteSpace, cut: title.scrollWidth > title.clientWidth,
        gap: c.left - t.right, countInside: h.right - c.right, countWidth: c.width, height: h.height
      }
    })()`)) as { ellipsis: string; wrap: string; cut: boolean; gap: number; countInside: number; countWidth: number; height: number }
    expect(layout).toMatchObject({ ellipsis: 'ellipsis', wrap: 'nowrap', cut: true })
    expect(layout.gap, 'the title ends before the count').toBeGreaterThanOrEqual(0)
    expect(layout.countInside, 'the count stays inside the header').toBeGreaterThanOrEqual(0)
    expect(layout.countWidth).toBeGreaterThan(0)
    expect(layout.height).toBeLessThanOrEqual(33)
    expect((await boxOf(window, '[data-testid="panel-header"]')).width).toBeLessThanOrEqual(320)

    // No colour row: empty, loading, failed.
    const noColourRow = async (): Promise<void> => {
      await expect(colourRow(window)).toHaveCount(0)
      await expect(keysLine(window)).toHaveCount(0)
    }
    await blur(window)
    expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
    await expect(panel(window).getByTestId('panel-empty')).toBeVisible()
    await noColourRow()

    await setLoadDelay(window, 6000)
    expect(await openPath(window, outlinePdf())).toBe('opened')
    await expect(panel(window).getByTestId('panel-shimmer').first()).toBeVisible()
    await noColourRow()
    await expect(colourRow(window)).toHaveCount(1, { timeout: 15_000 })
    await setLoadDelay(window, 0)

    expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
    await failNextHighlightsLoad(window)
    expect(await openPath(window, outlinePdf())).toBe('opened')
    await expect(panel(window).getByTestId('panel-error')).toBeVisible()
    await noColourRow()

    const log = await logText(launched)
    for (const secret of ['Preface', 'Part One', 'Part Two', ...FIVE.map((h) => h.text)]) expect(log).not.toContain(secret)
    await finish(launched)

    // A changed book.
    const folder = await mkdtemp(join(tmpdir(), 'book-reader-f048-'))
    session.track(folder)
    const copy = join(folder, JAVA_PRECISELY)
    await copyFile(book(JAVA_PRECISELY), copy)
    const userDataDir = await makeUserDataDir()
    session.track(userDataDir)
    await writeHighlightsFile(userDataDir, copy, [sampleHighlight(1, 10)])
    await copyFile(generated('one-page.pdf'), copy)
    const changed = await session.launch({ userDataDir })
    await openBookAt(changed, copy)
    await openPanel(changed.window, 'button')
    await expect(changed.window.getByTestId('panel-changed')).toBeVisible()
    await expect(colourRow(changed.window)).toHaveCount(0)
    await expect(keysLine(changed.window)).toHaveCount(0)
    await finish(changed)

    // A read-only file: the filter still works.
    const readOnly = await fixture({ schemaVersion: 2 })
    await pressColour(readOnly.window, 'Pink')
    await expectList(readOnly.window, ['Part One · 1', E.id])
    await finish(readOnly.launched)
  })
})
