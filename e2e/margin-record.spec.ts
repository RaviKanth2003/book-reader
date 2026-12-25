// F-062: the book record of the Margin look: a click selects a spine and shows the book, a
// double-click or a second Enter opens it. The element names are in helpers/record.ts.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFile, rename, rm } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { expectInnerSize, setContentSize } from './helpers/book-spread'
import { expectCurrentPage, readBookStateText, writeBookState } from './helpers/book-state'
import { stubOpenDialog } from './helpers/dialog'
import { book, generated } from './helpers/fixtures'
import { expectFullscreen } from './helpers/fullscreen'
import { highlightsListing, readHighlightsFile, sampleHighlight, writeHighlightsFile } from './helpers/highlights-file'
import { makeUserDataDir } from './helpers/launch'
import { bookKey, coverFiles, coverStats, libraryScope, libraryState } from './helpers/library'
import { areaHl, notebookBody, notebookTab, textHl } from './helpers/notebook'
import { getOpenBook, toastTexts } from './helpers/open-book'
import {
  closeRecord,
  doubleClickAt,
  record,
  recordButton,
  recordCover,
  recordHighlights,
  recordShimmers,
  recordTitle
} from './helpers/record'
import { readSession } from './helpers/reopen'
import { SUCCESS_TOAST, makeMovedBook, relocateButton } from './helpers/relocate'
import { writeStorageFile } from './helpers/saved'
import { writeSettingsFile } from './helpers/settings'
import { expectedTitleOf, readTitlesFile } from './helpers/titles'

const ONE = generated('one-page.pdf')
const TWO = generated('two-pages.pdf')
const OUTLINE = generated('outline.pdf')

const INK = 'rgb(20, 23, 26)'

const scope = libraryScope()
const tempDirs: string[] = []
test.afterEach(async () => {
  await scope.cleanup()
  for (const dir of tempDirs.splice(0)) await rm(dir, { recursive: true, force: true })
})

/** A user-data folder in the Margin look, Light, with these library folders and Recent books. */
async function marginData(folders: string[], recent: string[] = [], userDataDir?: string): Promise<string> {
  const dir = userDataDir ?? (await makeUserDataDir())
  await writeSettingsFile(dir, { schemaVersion: 1, look: 'margin', theme: 'light', libraryFolders: folders })
  if (recent.length > 0) {
    await writeStorageFile(
      dir,
      'session.json',
      JSON.stringify({
        schemaVersion: 1,
        lastBook: null,
        recentBooks: recent.map((path, i) => ({ path, openedAt: `2026-11-2${9 - i}T10:00:00.000Z` }))
      })
    )
  }
  return dir
}

const recentRow = (window: Page): Locator => window.locator('[data-shelf-row][data-recent-books]')
const folderRows = (window: Page): Locator => window.locator('[data-shelf-row]:not([data-recent-books])')
const stem = (name: string): string => `[data-spine][data-file-stem=${JSON.stringify(name)}]`
const recentSpine = (window: Page, name: string): Locator => recentRow(window).locator(stem(name))
const folderSpine = (window: Page, name: string): Locator => folderRows(window).locator(stem(name))

async function box(locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  const found = await locator.boundingBox()
  if (found === null) throw new Error('element has no box')
  return found
}

const css = (locator: Locator, property: string): Promise<string> =>
  locator.evaluate(
    (el, name) =>
      (
        globalThis as unknown as { getComputedStyle(e: unknown): { getPropertyValue(n: string): string } }
      ).getComputedStyle(el).getPropertyValue(name),
    property
  )

/** The 2 px ink outline, on the spine's button or its wrapper. */
const hasRing = (spine: Locator): Promise<boolean> =>
  spine.evaluate((el, ink) => {
    const style = (
      globalThis as unknown as {
        getComputedStyle(e: unknown): { outlineStyle: string; outlineWidth: string; outlineColor: string }
      }
    ).getComputedStyle
    return [el, el.parentElement].some((node) => {
      const s = style(node)
      return s.outlineStyle === 'solid' && s.outlineWidth === '2px' && s.outlineColor === ink
    })
  }, INK)

async function expectSelected(spine: Locator, selected: boolean): Promise<void> {
  await expect(spine).toHaveAttribute('aria-pressed', String(selected))
  await expect.poll(() => hasRing(spine), { message: `ink ring ${selected}` }).toBe(selected)
}

/** Some visible focus mark on the focused element or its wrapper. */
const focusShows = (window: Page): Promise<boolean> =>
  window.evaluate(`(() => {
    const el = document.activeElement
    return [el, el.parentElement].some((node) => {
      const s = getComputedStyle(node)
      return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'
    })
  })()`) as Promise<boolean>

async function showLibrary(window: Page): Promise<void> {
  await window.keyboard.press('Control+l')
  await expect.poll(async () => (await libraryState(window)).shown).toBe(true)
  await expect(folderRows(window).first()).toBeVisible()
}

const openFileName = (window: Page) => async (): Promise<string | undefined> => (await getOpenBook(window))?.fileName

async function expectOpen(window: Page, fileName: string): Promise<void> {
  await expect.poll(openFileName(window), { timeout: 10_000 }).toBe(fileName)
}

test.describe('Margin library: the book record', () => {
  // Catches: a click that still opens; no ring or aria-pressed; a record that covers or pushes the
  // rows; a click on the selected spine toggling it off or opening it; a double-click that opens
  // nothing once the record covers the spine; Enter that opens at once or loses focus; Escape
  // closing the library or leaving fullscreen with it; a record remembered for the next visit.
  test('F062_AC1_selectThenOpen', async () => {
    test.setTimeout(180_000)
    const folder = await scope.folder({ 'outline.pdf': OUTLINE, 'two-pages.pdf': TWO })
    const userDataDir = await marginData([folder.dir])
    await writeBookState(userDataDir, folder.path('outline.pdf'), 4)
    const { app, window } = await scope.launch({ userDataDir })
    await setContentSize(app, 1200, 800)
    await expectInnerSize(window, 1200, 800)

    const outline = folderSpine(window, 'outline')
    const two = folderSpine(window, 'two-pages')
    await expect(outline).toBeVisible()
    await expect(record(window)).toHaveCount(0)
    const before = await box(outline)

    await outline.click()
    await expect(record(window)).toBeVisible()
    await expectSelected(outline, true)
    await expectSelected(two, false)
    const panel = await box(record(window))
    expect(Math.abs(panel.width - 360)).toBeLessThanOrEqual(1)
    expect(panel.x + panel.width).toBeGreaterThan(1200 - 20)
    const after = await box(outline)
    expect([after.x, after.y]).toEqual([before.x, before.y])
    expect(await getOpenBook(window)).toBeNull()

    await two.click()
    await expectSelected(two, true)
    await expectSelected(outline, false)
    await expect(record(window).getByText('two-pages.pdf', { exact: true })).toBeVisible()
    await two.click()
    await expect(record(window)).toBeVisible()
    await expectSelected(two, true)
    expect(await getOpenBook(window)).toBeNull()

    await closeRecord(window).click()
    await expect(record(window)).toHaveCount(0)
    await expect(two).toBeFocused()
    await expectSelected(two, false)

    // Enter selects and keeps the focus; Escape closes and brings the focus back
    await outline.focus()
    await window.keyboard.press('Enter')
    await expect(record(window)).toBeVisible()
    await expect(outline).toBeFocused()
    await window.keyboard.press('Tab')
    await expect(outline).not.toBeFocused()
    await window.keyboard.press('Escape')
    await expect(record(window)).toHaveCount(0)
    await expect(outline).toBeFocused()

    await window.keyboard.press('Enter')
    await expect(record(window)).toBeVisible()
    await window.keyboard.press('Enter')
    await expectOpen(window, 'outline.pdf')
    await expectCurrentPage(window, 4)

    // a double-click on a spine that isn't selected, then on the selected one
    await showLibrary(window)
    await expect(record(window)).toHaveCount(0)
    await doubleClickAt(window, folderSpine(window, 'two-pages'))
    await expectOpen(window, 'two-pages.pdf')
    await showLibrary(window)
    await folderSpine(window, 'outline').click()
    await expect(record(window)).toBeVisible()
    await doubleClickAt(window, folderSpine(window, 'outline'))
    await expectOpen(window, 'outline.pdf')
    await expectCurrentPage(window, 4)

    // closing the Library with a record open forgets it
    await showLibrary(window)
    await folderSpine(window, 'two-pages').click()
    await expect(record(window)).toBeVisible()
    await window.keyboard.press('Control+l')
    await expect.poll(async () => (await libraryState(window)).shown).toBe(false)
    await showLibrary(window)
    await expect(record(window)).toHaveCount(0)
    await window.keyboard.press('Control+l')

    // over a book in fullscreen: the record, then the library, then fullscreen
    await window.keyboard.press('F11')
    await expectFullscreen(window, true)
    await showLibrary(window)
    await folderSpine(window, 'two-pages').click()
    await expect(record(window)).toBeVisible()
    await window.keyboard.press('Escape')
    await expect(record(window)).toHaveCount(0)
    expect((await libraryState(window)).shown).toBe(true)
    await expectFullscreen(window, true)
    await window.keyboard.press('Escape')
    await expect.poll(async () => (await libraryState(window)).shown).toBe(false)
    await expectFullscreen(window, true)
    await window.keyboard.press('Escape')
    await expectFullscreen(window, false)

    // 640 x 480: the record covers the spine after the first click
    await setContentSize(app, 640, 480)
    await expectInnerSize(window, 640, 480)
    await showLibrary(window)
    await doubleClickAt(window, folderSpine(window, 'two-pages'))
    await expectOpen(window, 'two-pages.pdf')
  })

  // Catches: texts out of order or in another form; a cover never made for a book whose title was
  // just read (the queue had "seen" it); covers made for every spine; Continue not opening at the
  // page; the printed-page offset ignored.
  test('F062_AC2_recordShowsTheBook', async () => {
    test.setTimeout(180_000)
    const deep = await scope.folder({ 'DeepWork.pdf': book('DeepWork.pdf'), 'one-page.pdf': ONE })
    const userDataDir = await marginData([deep.dir])
    await writeBookState(userDataDir, deep.path('DeepWork.pdf'), 95)
    const { window } = await scope.launch({ userDataDir })
    await expect
      .poll(async () => Object.keys((await readTitlesFile(userDataDir))?.titles ?? {}).length, { timeout: 30_000 })
      .toBe(2)
    expect((await coverStats(window)).made).toBe(0)
    await expect(window.locator('img')).toHaveCount(0)

    await folderSpine(window, 'DeepWork').click()
    await expect(recordCover(window)).toBeVisible({ timeout: 20_000 })
    expect((await coverStats(window)).made).toBe(1)
    await expect(window.locator('img')).toHaveCount(1)
    await expect(recordShimmers(window)).toHaveCount(0)

    await expect(recordTitle(window)).toHaveText(await expectedTitleOf(book('DeepWork.pdf')))
    expect(await css(recordTitle(window), '-webkit-line-clamp')).toBe('3')
    const cover = await box(recordCover(window))
    expect(Math.abs(cover.width - 96)).toBeLessThanOrEqual(1)
    expect(Math.abs(cover.height - 136)).toBeLessThanOrEqual(1)
    const go = recordButton(window, 'Continue on page 95')
    expect(Math.abs((await box(go)).height - 44)).toBeLessThanOrEqual(1)
    const tops: number[] = []
    for (const part of [
      recordCover(window),
      recordTitle(window),
      record(window).getByText('DeepWork.pdf', { exact: true }),
      record(window).getByText('Page 95 of 190', { exact: true }),
      go
    ]) {
      tops.push((await box(part)).y)
    }
    expect(tops).toEqual([...tops].sort((a, b) => a - b))

    await folderSpine(window, 'one-page').click()
    await expect(record(window).getByText('Not started', { exact: true })).toBeVisible()
    await expect(recordButton(window, 'Start reading')).toBeVisible()
    await expect(recordButton(window, /^Continue/)).toHaveCount(0)

    await folderSpine(window, 'DeepWork').click()
    await go.click()
    await expectOpen(window, 'DeepWork.pdf')
    await expectCurrentPage(window, 95)

    // a printed-page offset of 2: PDF page 4 is printed page 2
    const offset = await scope.folder({ 'outline.pdf': OUTLINE })
    const offsetData = await marginData([offset.dir])
    await writeBookState(offsetData, offset.path('outline.pdf'), 4, { pageOffset: 2 })
    await writeHighlightsFile(offsetData, offset.path('outline.pdf'), [sampleHighlight(1, 4)])
    const second = await scope.launch({ userDataDir: offsetData })
    await folderSpine(second.window, 'outline').click()
    await expect(record(second.window).getByText('Page 2 (4 of 8)', { exact: true })).toBeVisible()
    await expect(recordButton(second.window, 'Continue on page 2')).toBeVisible()
    await expect(recordHighlights(second.window)).toContainText(['2 · page 4'])
  })

  // Catches: the oldest, the first stored or page-ordered highlights; more than three; the Notebook
  // line at three or fewer, or one that does nothing; another book's rows left after switching; a
  // damaged file renamed or rewritten, or taking the whole record with it.
  test('F062_AC3_latestThreeHighlights', async () => {
    test.setTimeout(120_000)
    const folder = await scope.folder({
      'highlight-text.pdf': generated('highlight-text.pdf'),
      'two-pages.pdf': TWO,
      'one-page.pdf': ONE,
      'outline.pdf': OUTLINE
    })
    const userDataDir = await marginData([folder.dir])
    const at = (hour: number): { createdAt: string } => ({ createdAt: `2026-11-20T${hour}:00:00.000Z` })
    const long = 'A long highlighted sentence that goes on and on. '.repeat(8).trim()
    await writeHighlightsFile(userDataDir, folder.path('highlight-text.pdf'), [
      textHl(1, 3, long, { ...at(12), color: 'mint', note: 'a note' }),
      textHl(2, 2, 'The oldest one.', at(10)),
      textHl(3, 1, 'The newest one.', { ...at(14), color: 'pink' }),
      textHl(4, 3, 'The second oldest.', at(11)),
      areaHl(5, 4, { ...at(13), color: 'sky' })
    ])
    await writeHighlightsFile(userDataDir, folder.path('two-pages.pdf'), [
      textHl(1, 1, 'Only here.', at(10)),
      textHl(2, 2, 'And here.', at(11))
    ])
    const damagedRaw = '{ "schemaVersion": 1, "highlights": ['
    await writeHighlightsFile(userDataDir, folder.path('outline.pdf'), [], { raw: damagedRaw })
    const listing = await highlightsListing(userDataDir)
    const { window } = await scope.launch({ userDataDir })

    await folderSpine(window, 'highlight-text').click()
    await expect(record(window).getByText('Latest highlights', { exact: true })).toBeVisible()
    const rows = recordHighlights(window)
    await expect(rows).toHaveCount(3)
    await expect(rows.nth(0)).toContainText('The newest one.')
    await expect(rows.nth(0)).toContainText('Page 1')
    await expect(rows.nth(0).getByLabel('Pink')).toHaveCount(1)
    await expect(rows.nth(1)).toContainText('Area highlight')
    await expect(rows.nth(1)).toContainText('Page 4')
    await expect(rows.nth(1).getByLabel('Sky')).toHaveCount(1)
    await expect(rows.nth(2)).toContainText('A long highlighted sentence')
    await expect(rows.nth(2)).toContainText('Page 3')
    await expect(rows.nth(2).getByLabel('Mint')).toHaveCount(1)
    expect(await css(rows.nth(2).getByText(/^A long highlighted sentence/), '-webkit-line-clamp')).toBe('2')
    await expect(rows.getByRole('button')).toHaveCount(0)
    const allLine = record(window).getByText('All 5 highlights in the Notebook', { exact: true })
    await expect(allLine).toBeVisible()

    await folderSpine(window, 'two-pages').click()
    await expect(rows).toHaveCount(2)
    await expect(rows).toContainText(['And here.', 'Only here.'])
    await expect(record(window).getByText(/highlights in the Notebook/)).toHaveCount(0)

    await folderSpine(window, 'one-page').click()
    await expect(record(window).getByText('No highlights yet.', { exact: true })).toBeVisible()
    await expect(rows).toHaveCount(0)

    await folderSpine(window, 'outline').click()
    await expect(record(window).getByText('Highlights can\'t be shown.', { exact: true })).toBeVisible()
    await expect(recordButton(window, 'Start reading')).toBeVisible()
    await expect(record(window).getByText('No highlights yet.')).toHaveCount(0)
    expect(await readHighlightsFile(userDataDir, folder.path('outline.pdf'))).toBe(damagedRaw)
    expect(await highlightsListing(userDataDir)).toEqual(listing)

    await folderSpine(window, 'highlight-text').click()
    await allLine.click()
    await expect(notebookTab(window)).toHaveAttribute('aria-selected', 'true')
    await expect(notebookBody(window)).toBeVisible()
    await expect(record(window)).toHaveCount(0)
  })

  // Catches: Remove still on the spine; removing that also loses the saved page or highlights, or
  // closes the record of a book still on a shelf; a ring on both spines of one book; a missing
  // book with Continue, a shimmer for ever, no cached cover or a dead Relocate; a damaged file
  // with a cover or a silent button.
  test('F062_AC4_recentMissingUnreadable', async () => {
    test.setTimeout(240_000)
    const folder = await scope.folder({ 'kept.pdf': TWO, 'corrupt.pdf': generated('corrupt.pdf') })
    const outside = await scope.folder({ 'outside.pdf': TWO })
    const userDataDir = await marginData([folder.dir], [outside.path('outside.pdf'), folder.path('kept.pdf')])
    await writeBookState(userDataDir, folder.path('kept.pdf'), 2)
    await writeHighlightsFile(userDataDir, outside.path('outside.pdf'), [sampleHighlight(1, 1)])
    const page = await readBookStateText(userDataDir, folder.path('kept.pdf'))
    const highlights = await readHighlightsFile(userDataDir, outside.path('outside.pdf'))
    const { window } = await scope.launch({ userDataDir })
    const recentPaths = async (): Promise<string[]> =>
      (((await readSession(userDataDir))?.['recentBooks'] ?? []) as Array<{ path: string }>).map((e) => e.path)

    await expect(recentSpine(window, 'outside')).toBeVisible()
    await expect(recentRow(window).getByRole('button', { name: 'Remove from recent', exact: true })).toHaveCount(0)

    await recentSpine(window, 'outside').click()
    await recordButton(window, 'Remove from recent').click()
    await expect(record(window)).toHaveCount(0)
    await expect(recentSpine(window, 'outside')).toHaveCount(0)
    await expect(recentSpine(window, 'kept')).toBeFocused()

    await recentSpine(window, 'kept').click()
    await expectSelected(recentSpine(window, 'kept'), true)
    await expectSelected(folderSpine(window, 'kept'), false)
    await recordButton(window, 'Remove from recent').click()
    await expect(recentRow(window)).toHaveCount(0)
    await expect(record(window)).toBeVisible()
    await expect(recordButton(window, 'Remove from recent')).toHaveCount(0)
    await expect(recordButton(window, 'Continue on page 2')).toBeFocused()
    await expect.poll(recentPaths).toEqual([])
    expect(await readBookStateText(userDataDir, folder.path('kept.pdf'))).toBe(page)
    expect(await readHighlightsFile(userDataDir, outside.path('outside.pdf'))).toBe(highlights)

    // a damaged file
    await folderSpine(window, 'corrupt').click()
    await expect(record(window).getByText('Damaged', { exact: true })).toBeVisible({ timeout: 20_000 })
    await expect(recordCover(window)).toHaveCount(0)
    await expect(recordShimmers(window).and(window.locator('[data-record-shimmer="cover"]'))).toHaveCount(0)
    await recordButton(window, 'Start reading').click()
    await expect
      .poll(() => toastTexts(window), { timeout: 10_000 })
      .toContain('"corrupt.pdf" is damaged and can\'t be opened.')

    // a missing book whose cover was made in an earlier run, and one that never had a cover
    const moved = await makeMovedBook()
    tempDirs.push(moved.dir)
    await rename(moved.newPath, moved.oldPath)
    const gonePath = join(moved.dir, 'a', 'gone.pdf')
    await marginData([], [moved.oldPath, gonePath], moved.userDataDir)
    const first = await scope.launch({ userDataDir: moved.userDataDir })
    await recentSpine(first.window, 'book').click()
    await expect(recordCover(first.window)).toBeVisible({ timeout: 20_000 })
    await expect
      .poll(async () => (await coverFiles(first.app)).some((n) => n.startsWith(bookKey(moved.oldPath)) && n.endsWith('.webp')), {
        timeout: 20_000
      })
      .toBe(true)
    await first.close({ keepUserData: true })
    await rename(moved.oldPath, moved.newPath)

    const second = await scope.launch({ userDataDir: moved.userDataDir })
    const w = second.window
    await recentSpine(w, 'gone').click()
    await expect(record(w).getByText('Missing', { exact: true })).toBeVisible()
    await expect(recordCover(w)).toHaveCount(0)
    await expect(recordShimmers(w).and(w.locator('[data-record-shimmer="cover"]'))).toHaveCount(0)

    await recentSpine(w, 'book').click()
    await expect(record(w).getByText('Missing', { exact: true })).toBeVisible()
    await expect(recordCover(w)).toBeVisible({ timeout: 10_000 })
    await expect(recordShimmers(w).and(w.locator('[data-record-shimmer="cover"]'))).toHaveCount(0)
    await expect(recordButton(w, /^Continue|^Start reading/)).toHaveCount(0)
    await expect(recordHighlights(w)).toHaveCount(2)
    await stubOpenDialog(second.app, moved.newPath)
    await relocateButton(record(w)).click()
    await expect
      .poll(() => toastTexts(w), { timeout: 20_000 })
      .toContain(SUCCESS_TOAST(basename(moved.newPath)))
    await expect(recentSpine(w, 'renamed book')).toHaveAccessibleName(/, page 3 of 4$/, { timeout: 10_000 })
    expect((await readFile(moved.newPath)).length).toBeGreaterThan(0)
  })

  // Catches: no button, a third line, a button on a short row, a row that doesn't collapse again,
  // focus lost on the click.
  test('F062_AC6_showAll', async () => {
    test.setTimeout(120_000)
    const many = Object.fromEntries(
      Array.from({ length: 40 }, (_, i) => [`b${String(i + 1).padStart(2, '0')}.pdf`, ONE])
    )
    const big = await scope.folder(many)
    const small = await scope.folder({ 'two-pages.pdf': TWO })
    const { app, window } = await scope.launch({ userDataDir: await marginData([big.dir, small.dir]) })
    await setContentSize(app, 900, 700)
    await expectInnerSize(window, 900, 700)
    const row = folderRows(window).nth(0)
    await expect(row.locator('[data-spine]').first()).toBeVisible()

    /** The spines a reader can see (not hidden, not clipped away): how many, on how many lines. */
    const seen = (): Promise<{ count: number; lines: number }> =>
      row.evaluate((el) => {
        interface Rect {
          top: number
          bottom: number
        }
        interface Node {
          parentElement: Node | null
          getBoundingClientRect(): Rect
          checkVisibility(o: object): boolean
          querySelectorAll(s: string): ArrayLike<Node>
        }
        const style = (globalThis as unknown as { getComputedStyle(e: unknown): { overflowY: string } })
          .getComputedStyle
        const root = el as unknown as Node
        const tops: number[] = []
        for (const spine of Array.from(root.querySelectorAll('[data-spine]'))) {
          if (!spine.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue
          const rect = spine.getBoundingClientRect()
          let clipped = false
          for (let node = spine.parentElement; node !== null && node !== root.parentElement; node = node.parentElement) {
            if (style(node).overflowY !== 'visible' && rect.top >= node.getBoundingClientRect().bottom - 1) clipped = true
          }
          if (!clipped) tops.push(Math.round(rect.top))
        }
        return { count: tops.length, lines: new Set(tops).size }
      })

    const all = row.getByRole('button', { name: 'Show all 40', exact: true })
    await expect(all).toBeVisible()
    const collapsed = await seen()
    expect(collapsed.lines).toBe(2)
    expect(collapsed.count).toBeLessThan(40)
    await expect(folderRows(window).nth(1).getByRole('button', { name: /^Show / })).toHaveCount(0)

    await all.click()
    const fewer = row.getByRole('button', { name: 'Show fewer', exact: true })
    await expect(fewer).toBeFocused()
    await expect.poll(async () => (await seen()).count).toBe(40)
    await fewer.click()
    await expect(all).toBeFocused()
    await expect.poll(seen).toEqual(collapsed)
  })

  // Catches: a narrow record beside the rows or without Close in view; rows that still take Tab
  // behind it; the scroll place lost; Enter Enter not opening there; beside the rows, a Tab order
  // that goes through every spine before the record, or no way back; an invisible focus.
  test('F062_AC7_narrowAndKeyboard', async () => {
    test.setTimeout(150_000)
    const a = await scope.folder({ 'two-pages.pdf': TWO })
    const b = await scope.folder({ 'one-page.pdf': ONE })
    const c = await scope.folder({ 'outline.pdf': OUTLINE })
    // Recent: two books, so a Recent spine has a next spine right after it
    const userDataDir = await marginData([a.dir, b.dir, c.dir], [a.path('two-pages.pdf'), b.path('one-page.pdf')])
    const { app, window } = await scope.launch({ userDataDir })
    await setContentSize(app, 640, 480)
    await expectInnerSize(window, 640, 480)
    const outline = folderSpine(window, 'outline')
    await outline.scrollIntoViewIfNeeded()
    const scrollPlace = (): Promise<number> =>
      outline.evaluate((el) => {
        for (let node = el.parentElement; node !== null; node = node.parentElement) {
          if (node.scrollTop > 0) return node.scrollTop
        }
        return 0
      })
    const place = await scrollPlace()
    expect(place).toBeGreaterThan(0)
    const inert = (): Promise<boolean> => outline.evaluate((el) => el.closest('[inert]') !== null)

    await outline.click()
    await expect(record(window)).toBeVisible()
    const panel = await box(record(window))
    expect(panel.x).toBeLessThanOrEqual(1)
    expect(panel.width).toBeGreaterThanOrEqual(620)
    const close = await box(closeRecord(window))
    expect(close.y).toBeGreaterThanOrEqual(0)
    expect(close.y + close.height).toBeLessThanOrEqual(480)
    expect(await inert()).toBe(true)

    let reachedClose = false
    for (let presses = 0; presses < 14; presses++) {
      await window.keyboard.press('Tab')
      expect(
        await window.evaluate(`document.activeElement.closest('[data-shelf-row]') === null`),
        'Tab stays in the header and the record'
      ).toBe(true)
      if (await closeRecord(window).evaluate((el) => el === el.ownerDocument.activeElement)) {
        reachedClose = true
        expect(await focusShows(window)).toBe(true)
      }
    }
    expect(reachedClose).toBe(true)

    await closeRecord(window).click()
    await expect(record(window)).toHaveCount(0)
    expect(await inert()).toBe(false)
    expect(await scrollPlace()).toBe(place)

    // under 900 px an inert spine can't hold the focus: it goes to the main button
    await outline.focus()
    await window.keyboard.press('Enter')
    await expect(recordButton(window, 'Start reading')).toBeFocused()
    await window.keyboard.press('Enter')
    await expectOpen(window, 'outline.pdf')

    // beside the rows
    await setContentSize(app, 1280, 720)
    await expectInnerSize(window, 1280, 720)
    await showLibrary(window)
    const recent = recentSpine(window, 'outline')
    await recent.focus()
    await window.keyboard.press('Enter')
    await expect(record(window)).toBeVisible()
    await expect(recent).toBeFocused()
    expect(await inert()).toBe(false)
    const main = recordButton(window, /^Continue|^Start reading/)
    const steps = [
      main,
      recordButton(window, 'Remove from recent'),
      closeRecord(window),
      recentSpine(window, 'two-pages')
    ]
    for (const step of steps) {
      await window.keyboard.press('Tab')
      await expect(step).toBeFocused()
      expect(await focusShows(window)).toBe(true)
    }
    await window.keyboard.press('Shift+Tab')
    await expect(closeRecord(window)).toBeFocused()
    await main.focus()
    await window.keyboard.press('Shift+Tab')
    await expect(recent).toBeFocused()
  })
})
