// F-050 (Notebook, step 1): AC-1 .. AC-6. AC-7 (5,000-highlight files) is e2e/notebook-many.spec.ts.
// Every test names the wrong implementation it catches in a comment above it.
import { expect, test, type Page } from '@playwright/test'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import {
  backUpButton,
  confirmButton,
  expectResult,
  restoreButton,
  restoreConfirm,
  savedMessage,
  stableSnapshot,
  waitQuit
} from './helpers/backup'
import { writeBookState } from './helpers/book-state'
import { stubOpenDialog } from './helpers/dialog'
import { setNextSavePath } from './helpers/export'
import { generated } from './helpers/fixtures'
import { addViaStore, removeViaPreload, settledHighlights, textInput } from './helpers/highlights'
import { highlightsFolder, highlightsListing, keyOf, sampleHighlight, writeHighlightsFile } from './helpers/highlights-file'
import { logLines, makeUserDataDir, storageFolder, type LaunchedApp } from './helpers/launch'
import { addFolderButton, bookCards, libraryButton, libraryHeading, libraryScope, rescanButton } from './helpers/library'
import { setWindowContentSize } from './helpers/look'
import {
  areaHl,
  booksTab,
  boxOf,
  countLine,
  emptyState,
  failedState,
  failNextNotebookLoad,
  footers,
  groups,
  groupTitles,
  listShape,
  notebookBody,
  NOTEBOOK_EMPTY,
  notebookRows,
  notebookState,
  notebookTab,
  pairHl,
  rows,
  scrollNotebook,
  setNotebookDelay,
  shimmers,
  showNotebook,
  tablist,
  textHl,
  tryAgain,
  writeSyntheticHighlights
} from './helpers/notebook'
import { openPath, toastTexts } from './helpers/open-book'
import { makeMovedBook, NEW_NAME, oldWrapper, relocateButton, SUCCESS_TOAST } from './helpers/relocate'
import { openSettingsWithButton, settingsClose, writeSettingsFile } from './helpers/settings'
import { firstAppearance, recordFirstAppearance } from './helpers/shimmer'
import { readTitlesFile } from './helpers/titles'

const HIGHLIGHT_TEXT = generated('highlight-text.pdf')
const OUTLINE = generated('outline.pdf')
const SCANNED = generated('scanned.pdf')
const TWO = generated('two-pages.pdf')

test.describe('notebook', () => {
  const scope = libraryScope()
  test.afterEach(() => scope.cleanup())

  /** A library folder of fixture copies and a user-data folder that points at it. */
  async function world(
    files: Record<string, string>,
    settings: Record<string, unknown> = {}
  ): Promise<{ userDataDir: string; dir: string; path(name: string): string }> {
    const lib = await scope.folder(files)
    const userDataDir = await makeUserDataDir()
    await writeSettingsFile(userDataDir, { schemaVersion: 1, libraryFolders: [lib.dir], ...settings })
    return { userDataDir, dir: lib.dir, path: lib.path }
  }

  async function launchOn(userDataDir: string): Promise<LaunchedApp> {
    const launched = await scope.launch({ userDataDir })
    await expect(libraryHeading(launched.window)).toBeVisible()
    return launched
  }

  /**
   * F-027 caches the PDF title of every book the Library shows (a race with the Notebook's first load), and the
   * Notebook shows that title. Waits until titles.json holds `count` entries (one per grid book), so every
   * later read, and the snapshots of AC-4, see the settled titles.
   */
  const settleTitles = (userDataDir: string, count: number) =>
    expect
      .poll(async () => Object.keys((await readTitlesFile(userDataDir))?.titles ?? {}).length, { timeout: 20_000 })
      .toBe(count)

  const rowPart = (window: Page, index: number, part: 'page' | 'text' | 'note') =>
    rows(window).nth(index).locator(`[data-testid="notebook-row-${part}"]`)

  // catches: groups in the wrong order (oldest first, by name), rows not in page order, a count line that
  // counts wrongly, a Books tab that leaves the list on screen, no switch over an open book
  test('F050_AC1_notebookListsBooksNewestFirst', async () => {
    test.setTimeout(120_000)
    const w = await world({ 'highlight-text.pdf': HIGHLIGHT_TEXT, 'outline.pdf': OUTLINE, 'scanned.pdf': SCANNED })
    const text = w.path('highlight-text.pdf')
    await writeHighlightsFile(w.userDataDir, text, [
      textHl(1, 3, 'Third page sentence.', { createdAt: '2026-11-20T10:00:00.000Z' }),
      textHl(2, 2, 'Second page sentence.', { createdAt: '2026-11-20T09:00:00.000Z' })
    ])
    await writeHighlightsFile(w.userDataDir, w.path('outline.pdf'), [
      textHl(3, 5, 'Outline sentence.', { createdAt: '2026-11-20T11:00:00.000Z' })
    ])
    const { window } = await launchOn(w.userDataDir)
    await settleTitles(w.userDataDir, 3)

    // after an app start the Library shows Books, and no Notebook is shown or loaded
    await expect(booksTab(window)).toHaveAttribute('aria-selected', 'true')
    await expect(notebookBody(window)).toHaveCount(0)
    expect((await notebookState(window)).status).toBe('idle')

    await showNotebook(window)
    expect(await groupTitles(window)).toEqual(['Outline', 'Highlight text'])
    await expect(groups(window).nth(0)).toContainText('1 highlight')
    await expect(groups(window).nth(1)).toContainText('2 highlights')
    expect(await listShape(window)).toEqual([
      'notebook-group',
      'notebook-row',
      'notebook-group',
      'notebook-row',
      'notebook-row'
    ])
    expect((await notebookRows(window)).map((r) => [r.bookTitle, r.pageText])).toEqual([
      ['Outline', 'Page 5'],
      ['Highlight text', 'Page 2'],
      ['Highlight text', 'Page 3']
    ])
    await expect(countLine(window)).toHaveText('3 highlights in 2 books')
    // the Notebook replaces the folders, Recent row and grid
    await expect(bookCards(window)).toHaveCount(0)
    await expect(rescanButton(window)).toHaveCount(0)

    // Books: the Library as before
    await booksTab(window).click()
    await expect(notebookBody(window)).toHaveCount(0)
    await expect(bookCards(window)).toHaveCount(3)
    await expect(rescanButton(window)).toBeVisible()

    // a book open and the Library shown over it (Ctrl+L): the same switch and list
    expect(await openPath(window, text)).toMatch(/opened|unchanged/)
    await window.keyboard.press('Control+L')
    await expect(libraryHeading(window)).toBeVisible()
    await expect(tablist(window)).toBeVisible()
    await showNotebook(window)
    expect(await groupTitles(window)).toEqual(['Outline', 'Highlight text'])
  })

  // catches: no dot colour, a note without its line, a cross-page highlight as two rows, "Area highlight"
  // missing, an unknown colour not Sunny, a number shown as a note
  test('F050_AC2_rowShowsColourPageTextNote', async () => {
    test.setTimeout(120_000)
    const w = await world({ 'highlight-text.pdf': HIGHLIGHT_TEXT, 'scanned.pdf': SCANNED })
    await writeHighlightsFile(w.userDataDir, w.path('highlight-text.pdf'), [
      textHl(1, 2, 'S1 sentence text.', { color: 'mint', note: 'check this', rects: [[72, 600, 300, 614]] }),
      ...pairHl(2, 2, ['S3 first half', 'S3 second half']),
      textHl(4, 4, 'odd values', { color: 'teal', note: 42 })
    ])
    await writeHighlightsFile(w.userDataDir, w.path('scanned.pdf'), [
      areaHl(5, 4, { createdAt: '2026-12-01T12:00:00.000Z' })
    ])
    const { window } = await launchOn(w.userDataDir)
    await showNotebook(window)

    // scanned has the newest highlight, so its group is first
    await expect(rows(window)).toHaveCount(4)
    const dot = (i: number) => rows(window).nth(i).locator('[data-testid="notebook-row-dot"]')
    await expect(rowPart(window, 0, 'page')).toHaveText('Page 4')
    await expect(rowPart(window, 0, 'text')).toHaveText('Area highlight')
    await expect(rowPart(window, 1, 'page')).toHaveText('Page 2')
    await expect(rowPart(window, 1, 'text')).toHaveText('S1 sentence text.')
    await expect(dot(1)).toHaveAttribute('data-color', 'mint')
    await expect(rowPart(window, 1, 'note')).toHaveText('check this')
    await expect(rowPart(window, 1, 'note').locator('svg')).toHaveCount(1)
    // one row for the pair, both pages, the text as the panel joins it
    await expect(rowPart(window, 2, 'page')).toHaveText('Pages 2–3')
    await expect(rowPart(window, 2, 'text')).toHaveText('S3 first half S3 second half')
    // unknown colour: Sunny; a note that is not a string: no note line
    await expect(dot(3)).toHaveAttribute('data-color', 'sunny')
    await expect(rows(window).nth(3).locator('[data-testid="notebook-row-note"]')).toHaveCount(0)
    expect((await notebookRows(window)).map((r) => r.color)).toEqual(['sunny', 'mint', 'sunny', 'sunny'])
  })

  // catches: the saved page offset ignored (plain "Page 3"), or applied to a book that has none
  test('F050_AC2_pageTextWithSavedOffset', async () => {
    test.setTimeout(120_000)
    const w = await world({ 'highlight-text.pdf': HIGHLIGHT_TEXT, 'outline.pdf': OUTLINE })
    const text = w.path('highlight-text.pdf')
    await writeHighlightsFile(w.userDataDir, text, [
      textHl(1, 3, 'page three'),
      ...pairHl(2, 2, ['pair a', 'pair b'], { createdAt: '2026-11-20T08:00:00.000Z' })
    ])
    await writeBookState(w.userDataDir, text, 1, { pageOffset: 2 })
    await writeHighlightsFile(w.userDataDir, w.path('outline.pdf'), [
      textHl(5, 3, 'no offset here', { createdAt: '2026-11-19T00:00:00.000Z' })
    ])
    const { window } = await launchOn(w.userDataDir)
    await showNotebook(window)
    const pages = (await notebookRows(window)).map((r) => [r.bookTitle, r.pageText])
    expect(pages).toEqual([
      ['highlight-text', 'ii–1 · pages 2–3'],
      ['highlight-text', '1 · page 3'],
      ['outline', 'Page 3']
    ])
  })

  // catches: a gone book dropped (D4), a share path shown as Missing or checked, kept-aside names listed as books
  test('F050_AC3_missingNetworkAndKeptAsideFiles', async () => {
    test.setTimeout(120_000)
    const w = await world({ 'highlight-text.pdf': HIGHLIGHT_TEXT })
    const gone = join(tmpdir(), 'book-reader-f050-gone', 'old-book.pdf')
    const far = '\\\\nas\\books\\far.pdf'
    await writeHighlightsFile(w.userDataDir, w.path('highlight-text.pdf'), [
      textHl(1, 2, 'on disk', { createdAt: '2026-11-20T08:00:00.000Z' })
    ])
    await writeSyntheticHighlights(w.userDataDir, gone, [
      textHl(2, 1, 'gone one', { createdAt: '2026-11-20T09:00:00.000Z' }),
      textHl(3, 2, 'gone two', { createdAt: '2026-11-20T09:00:00.000Z' })
    ])
    await writeSyntheticHighlights(w.userDataDir, far, [textHl(4, 1, 'far one', { createdAt: '2026-11-20T10:00:00.000Z' })])
    // kept-aside and temporary names, holding a book that would otherwise be listed
    const ghost = join(tmpdir(), 'book-reader-f050-gone', 'ghost.pdf')
    const ghostText = JSON.stringify({
      schemaVersion: 1,
      book: { path: ghost, fingerprint: 'fp-ghost', pageCount: 100, fileSize: 1 },
      highlights: [textHl(9, 1, 'ghost text')]
    })
    const dir = highlightsFolder(w.userDataDir)
    const key = keyOf(ghost)
    await writeFile(join(dir, `${key}.corrupt-20261201-101500.json`), ghostText)
    await writeFile(join(dir, `${key}.changed-20261201-101500.json`), ghostText)
    await writeFile(join(dir, `${key}.json.tmp`), ghostText)
    await writeFile(join(dir, `${key}.bak`), ghostText)
    const { window } = await launchOn(w.userDataDir)
    await showNotebook(window)

    expect(await groupTitles(window)).toEqual(['far', 'old-book', 'highlight-text'])
    const badge = (i: number) => groups(window).nth(i).locator('[data-testid="notebook-badge"]')
    await expect(badge(0)).toHaveText('Network drive')
    await expect(badge(1)).toHaveText('Missing')
    await expect(badge(2)).toHaveCount(0)
    await expect(groups(window).nth(1)).toContainText('2 highlights')
    const listed = await notebookRows(window)
    expect(listed.filter((r) => r.bookTitle === 'old-book')).toHaveLength(2)
    expect(listed.map((r) => r.text)).not.toContain('ghost text')
    await expect(footers(window)).toHaveCount(0)
  })

  // catches: a book relocated with F-030 listed under its old path, or twice (the kept-aside old file read)
  test('F050_AC3_relocatedBookListedOnceUnderItsNewPath', async () => {
    test.setTimeout(180_000)
    const book = await makeMovedBook()
    const launched = await scope.launch({ userDataDir: book.userDataDir })
    const { app, window } = launched
    await expect(relocateButton(oldWrapper(window))).toBeVisible({ timeout: 20_000 })
    await stubOpenDialog(app, book.newPath)
    await relocateButton(oldWrapper(window)).click()
    await expect.poll(() => toastTexts(window), { timeout: 20_000 }).toEqual([SUCCESS_TOAST(NEW_NAME)])
    await expect
      .poll(async () => Object.values((await readTitlesFile(book.userDataDir))?.titles ?? {}).map((t) => t.title), { timeout: 20_000 })
      .toContain('Highlight text')
    await showNotebook(window)
    expect(await groupTitles(window)).toEqual(['Highlight text'])
    await expect(groups(window).first().locator('[data-testid="notebook-badge"]')).toHaveCount(0)
    await expect(rows(window)).toHaveCount(2)
  })

  // catches: a file written, migrated or kept aside because the reader looked (.corrupt-, .bak, .tmp), a toast for a
  // damaged file, v999 skipped, the older format listed or not counted, a wrong "unreadable" line, F-007's own
  // damaged-file handling lost when the book is opened later
  test('F050_AC4_lookingChangesNoFile', async () => {
    test.setTimeout(120_000)
    const w = await world({ 'highlight-text.pdf': HIGHLIGHT_TEXT, 'outline.pdf': OUTLINE, 'scanned.pdf': SCANNED })
    const damaged = w.path('scanned.pdf')
    await writeHighlightsFile(w.userDataDir, w.path('highlight-text.pdf'), [textHl(1, 2, 'good one')])
    await writeHighlightsFile(w.userDataDir, w.path('outline.pdf'), [textHl(2, 3, 'good two')])
    await writeSyntheticHighlights(w.userDataDir, damaged, [], { raw: '{ this is not json' })
    await writeSyntheticHighlights(w.userDataDir, 'D:\\gone\\v999.pdf', [textHl(3, 1, 'newer version')], { schemaVersion: 999 })
    await writeSyntheticHighlights(w.userDataDir, 'D:\\gone\\v0.pdf', [textHl(4, 1, 'older version')], { schemaVersion: 0 })
    const launched = await launchOn(w.userDataDir)
    const { window } = launched
    await settleTitles(w.userDataDir, 3)
    const before = await stableSnapshot(w.userDataDir)
    const listingBefore = await highlightsListing(w.userDataDir)

    await showNotebook(window)
    expect((await groupTitles(window)).sort()).toEqual(['Highlight text', 'Outline', 'v999'])
    await expect(footers(window)).toHaveText(["2 books' highlights couldn't be read."])
    expect(await toastTexts(window)).toEqual([])
    await booksTab(window).click()

    expect(await stableSnapshot(w.userDataDir)).toEqual(before)
    expect(await highlightsListing(w.userDataDir)).toEqual(listingBefore)
    expect((await highlightsListing(w.userDataDir)).filter((name) => /corrupt|bak|tmp|changed/.test(name))).toEqual([])
    expect(await toastTexts(window)).toEqual([])

    // F-007's own handling when the damaged book itself is opened
    expect(await openPath(window, damaged)).toMatch(/opened|unchanged/)
    const opened = await settledHighlights(window)
    expect(opened.highlights).toEqual([])
    await expect
      .poll(async () => (await highlightsListing(w.userDataDir)).some((name) => name.includes('.corrupt-')), { timeout: 10_000 })
      .toBe(true)
  })

  // catches: an answer carrying a field outside the interface, or a text over the cap
  test('F050_AC4_answerHoldsOnlyTheListedFieldsAndCappedText', async () => {
    test.setTimeout(120_000)
    const w = await world({ 'two-pages.pdf': TWO })
    await writeSyntheticHighlights(w.userDataDir, 'D:\\gone\\long.pdf', [
      textHl(1, 1, 'y'.repeat(900), { note: 'n'.repeat(2000) })
    ])
    const { window } = await launchOn(w.userDataDir)
    const answer = (await window.evaluate(() =>
      (globalThis as unknown as { bookReader: { loadNotebook(): Promise<unknown> } }).bookReader.loadNotebook()
    )) as { books: Array<{ rows: Array<Record<string, unknown>> } & Record<string, unknown>> } & Record<string, unknown>
    expect(Object.keys(answer).sort()).toEqual(['books', 'filesLeftOut', 'truncated', 'unreadable'])
    expect(Object.keys(answer.books[0] as object).sort()).toEqual(
      ['fileName', 'key', 'pageCount', 'pageOffset', 'path', 'place', 'rows', 'title']
    )
    const row = answer.books[0]?.rows[0] as Record<string, unknown>
    expect(Object.keys(row).sort()).toEqual(['color', 'createdAt', 'id', 'kind', 'lastPage', 'note', 'page', 'text'])
    expect((row['text'] as string).length).toBeLessThanOrEqual(601)
    expect((row['text'] as string).endsWith('…')).toBe(true)
    expect((row['note'] as string).length).toBe(2000)
  })

  // catches: a list cached from the last visit, a snapshot of the file instead of the open book's loaded entry
  test('F050_AC5_listIsFreshEveryTime', async () => {
    test.setTimeout(120_000)
    const w = await world({ 'highlight-text.pdf': HIGHLIGHT_TEXT })
    const path = w.path('highlight-text.pdf')
    await writeHighlightsFile(w.userDataDir, path, [textHl(1, 2, 'already saved')])
    const { window } = await launchOn(w.userDataDir)
    expect(await openPath(window, path)).toMatch(/opened|unchanged/)
    await settledHighlights(window)

    const added = await addViaStore(window, textInput(3, 'added a second ago'))
    await window.keyboard.press('Control+L')
    await showNotebook(window)
    expect((await notebookRows(window)).map((r) => r.text)).toEqual(['already saved', 'added a second ago'])

    // back to the book, delete it, show the Notebook again
    await window.keyboard.press('Control+L')
    await expect(libraryHeading(window)).toBeHidden()
    await removeViaPreload(window, keyOf(path), added.id)
    await window.keyboard.press('Control+L')
    await showNotebook(window)
    expect((await notebookRows(window)).map((r) => r.text)).toEqual(['already saved'])
  })

  // catches: a Notebook that keeps its list across a restore (restart): the five come back
  test('F050_AC5_backupThenRestoreShowsFiveAgain', async () => {
    test.setTimeout(180_000)
    const w = await world({ 'two-pages.pdf': TWO, 'highlight-text.pdf': HIGHLIGHT_TEXT })
    const first = w.path('two-pages.pdf')
    const second = w.path('highlight-text.pdf')
    const keep = { ...sampleHighlight(1, 1), note: 'A note on the first one' }
    await writeHighlightsFile(w.userDataDir, first, [keep, sampleHighlight(2, 1), sampleHighlight(3, 2)])
    await writeHighlightsFile(w.userDataDir, second, [sampleHighlight(4, 1), sampleHighlight(5, 2)])
    const launched = await launchOn(w.userDataDir)
    const { app, window } = launched
    expect(await openPath(window, first)).toMatch(/opened|unchanged/)
    expect(await openPath(window, second)).toMatch(/opened|unchanged/)
    await libraryButton(window).click()
    await expect(libraryHeading(window)).toBeVisible()
    await showNotebook(window)
    await expect(countLine(window)).toHaveText('5 highlights in 2 books')

    const backupDir = join(w.dir, '..', `f050-backup-${Date.now()}`)
    await mkdir(backupDir, { recursive: true })
    const backupPath = join(backupDir, 'five.json')
    await openSettingsWithButton(window)
    await setNextSavePath(app, backupPath)
    await backUpButton(window).click()
    await expectResult(window, savedMessage(basename(backupPath), 2, 5), 'success')
    await settingsClose(window).click()

    expect(await openPath(window, first)).toMatch(/opened|unchanged/)
    await removeViaPreload(window, keyOf(first), keep.id)
    await libraryButton(window).click()
    await showNotebook(window)
    await expect(countLine(window)).toHaveText('4 highlights in 2 books')

    await openSettingsWithButton(window)
    await stubOpenDialog(app, backupPath)
    await restoreButton(window).click()
    await expect(restoreConfirm(window)).toBeVisible()
    await confirmButton(window).click()
    await waitQuit(app)
    await launched.close({ keepUserData: true })

    const again = await scope.launch({ userDataDir: w.userDataDir })
    await expect(libraryHeading(again.window)).toBeVisible()
    await showNotebook(again.window)
    await expect(countLine(again.window)).toHaveText('5 highlights in 2 books')
  })

  // catches: no empty text, a Notebook tab that starts selected, a tablist without two tabs, arrows that do
  // nothing, a Rescan button left on the Notebook tab
  test('F050_AC6_emptyStateTabsAndRescan', async () => {
    const w = await world({ 'two-pages.pdf': TWO })
    const { window } = await launchOn(w.userDataDir)
    await expect(tablist(window)).toHaveCount(1)
    await expect(window.getByRole('tab')).toHaveCount(2)
    await expect(booksTab(window)).toHaveAttribute('aria-selected', 'true')
    await expect(rescanButton(window)).toBeVisible()

    await showNotebook(window)
    await expect(emptyState(window)).toHaveText(NOTEBOOK_EMPTY)
    await expect(countLine(window)).toHaveCount(0)
    await expect(notebookTab(window)).toHaveAttribute('aria-selected', 'true')
    await expect(rescanButton(window)).toHaveCount(0)
    await expect(addFolderButton(window)).toBeVisible()

    // arrow keys move between the two tabs; the focus ring is drawn
    await booksTab(window).focus()
    await window.keyboard.press('ArrowRight')
    await expect(notebookTab(window)).toBeFocused()
    const ring = (await notebookTab(window).evaluate(
      `(() => { const el = document.activeElement; const style = getComputedStyle(el); return style.outlineStyle + '|' + style.boxShadow })()`
    )) as string
    expect(ring).not.toBe('none|none')
    await window.keyboard.press('ArrowLeft')
    await expect(booksTab(window)).toBeFocused()
  })

  // catches: a shimmer shown at once (flicker), none at all, other than three groups, a shimmer on a quick load
  test('F050_AC6_shimmerOnlyAfter300ms', async () => {
    const w = await world({ 'two-pages.pdf': TWO })
    await writeSyntheticHighlights(w.userDataDir, 'D:\\gone\\one.pdf', [textHl(1, 1, 'one')])
    const { window } = await launchOn(w.userDataDir)

    await setNotebookDelay(window, 1500)
    await recordFirstAppearance(window, 'notebook-shimmer')
    await notebookTab(window).click()
    await expect(shimmers(window).first()).toBeVisible({ timeout: 3_000 })
    const seen = await firstAppearance(window)
    expect(seen.shownAt).not.toBeNull()
    expect((seen.shownAt ?? 0) - seen.installedAt).toBeGreaterThanOrEqual(300)
    expect(seen.firstCount).toBe(3)
    await expect.poll(async () => (await notebookState(window)).status, { timeout: 10_000 }).toBe('ok')
    await expect(shimmers(window)).toHaveCount(0)

    // a load that is quick shows no shimmer at all
    await booksTab(window).click()
    await recordFirstAppearance(window, 'notebook-shimmer')
    await showNotebook(window)
    await window.waitForTimeout(500)
    expect((await firstAppearance(window)).shownAt).toBeNull()
  })

  // catches: no failure text or reason, no Try again, a Try again that doesn't load, an error or toast after leaving
  // while it loads, a late answer that reappears on the next visit
  test('F050_AC6_failureRetryAndLeavingWhileLoading', async () => {
    test.setTimeout(120_000)
    const w = await world({ 'two-pages.pdf': TWO })
    await writeSyntheticHighlights(w.userDataDir, 'D:\\gone\\one.pdf', [textHl(1, 1, 'one')])
    const { window } = await launchOn(w.userDataDir)

    await failNextNotebookLoad(window, 'the disk said no')
    await notebookTab(window).click()
    await expect(failedState(window)).toContainText("Couldn't read your highlights. the disk said no")
    expect((await notebookState(window)).status).toBe('failed')
    await tryAgain(window).click()
    await expect.poll(async () => (await notebookState(window)).status, { timeout: 15_000 }).toBe('ok')
    await expect(failedState(window)).toHaveCount(0)
    await expect(rows(window)).toHaveCount(1)

    // leave while a load is running: no error, no toast, and the next visit loads anew
    await booksTab(window).click()
    await setNotebookDelay(window, 1000)
    await failNextNotebookLoad(window, 'too late')
    await notebookTab(window).click()
    await booksTab(window).click()
    await window.waitForTimeout(1600)
    expect(await toastTexts(window)).toEqual([])
    await expect(failedState(window)).toHaveCount(0)
    expect(await notebookState(window)).toMatchObject({ status: 'idle', rows: 0 })
    await showNotebook(window)
    await expect(rows(window)).toHaveCount(1)
  })

  // catches: a switch that scrolls away with the list
  test('F050_AC6_switchStaysInViewWhileTheListScrolls', async () => {
    test.setTimeout(120_000)
    const w = await world({ 'two-pages.pdf': TWO })
    for (let b = 0; b < 3; b += 1) {
      await writeSyntheticHighlights(
        w.userDataDir,
        `D:\\gone\\many-${b}.pdf`,
        Array.from({ length: 60 }, (_, i) => textHl(b * 100 + i + 1, 1 + (i % 50), `row ${b}-${i}`))
      )
    }
    const { window } = await launchOn(w.userDataDir)
    await showNotebook(window)
    const top = (await boxOf(tablist(window))).y
    expect(await scrollNotebook(window, 3000)).toBeGreaterThan(1000)
    await expect(tablist(window)).toBeInViewport()
    expect(Math.abs((await boxOf(tablist(window))).y - top)).toBeLessThan(2)
  })

  // catches: a header whose title, count and badge wrap or overlap in 640 x 480, in any theme or in the Japanese look
  for (const look of ['classic', 'japanese'] as const) {
    for (const theme of ['light', 'sepia', 'dark'] as const) {
      test(`F050_AC6_groupHeaderOnOneLine_${look}_${theme}`, async () => {
        test.setTimeout(120_000)
        const w = await world({ 'two-pages.pdf': TWO }, { theme, look })
        const long = 'A Very Long Book Title That Keeps Going And Going '.repeat(4).trim()
        await writeSyntheticHighlights(
          w.userDataDir,
          `D:\\gone\\${long}.pdf`,
          Array.from({ length: 12 }, (_, i) => textHl(i + 1, 1 + i, `row ${i}`))
        )
        await writeSyntheticHighlights(w.userDataDir, `\\\\nas\\books\\${long} two.pdf`, [textHl(30, 1, 'far')])
        const { app, window } = await launchOn(w.userDataDir)
        await setWindowContentSize(app, 640, 480)
        await showNotebook(window)
        await expect(groups(window)).toHaveCount(2)
        for (let i = 0; i < 2; i += 1) {
          const header = groups(window).nth(i)
          const parts = [
            header.locator('[data-testid="notebook-group-title"]'),
            header.locator('[data-testid="notebook-group-count"]'),
            header.locator('[data-testid="notebook-badge"]')
          ]
          const h = await boxOf(header)
          const boxes = await Promise.all(parts.map((part) => boxOf(part)))
          const middle = h.y + h.height / 2
          for (const b of boxes) {
            expect(Math.abs(b.y + b.height / 2 - middle), 'one line').toBeLessThan(h.height / 2)
            expect(b.x).toBeGreaterThanOrEqual(h.x - 1)
            expect(b.x + b.width).toBeLessThanOrEqual(h.x + h.width + 1)
          }
          const byX = [...boxes].sort((a, b) => a.x - b.x)
          for (let k = 1; k < byX.length; k += 1) {
            const prev = byX[k - 1]
            expect((prev?.x ?? 0) + (prev?.width ?? 0), 'no overlap').toBeLessThanOrEqual((byX[k]?.x ?? 0) + 1)
          }
        }
        // the long title is cut with an ellipsis, not wrapped: it keeps one line's height
        const title = groups(window).first().locator('[data-testid="notebook-group-title"]')
        expect((await boxOf(title)).height).toBeLessThan(40)
      })
    }
  }

  // catches: a highlight's text, a note, a book title or a path in a log; a load that logs nothing
  test('F050_AC6_logsHoldCountsOnly', async () => {
    test.setTimeout(120_000)
    const w = await world({ 'two-pages.pdf': TWO })
    await writeSyntheticHighlights(w.userDataDir, 'D:\\Secret Place\\Zebra Quarterly.pdf', [
      textHl(1, 1, 'purple elephants', { note: 'remember the zebra' }),
      textHl(2, 2, 'green giraffes')
    ])
    await writeSyntheticHighlights(w.userDataDir, 'D:\\Secret Place\\Second.pdf', [textHl(3, 1, 'blue whales')])
    await writeSyntheticHighlights(w.userDataDir, 'D:\\Secret Place\\Third.pdf', [
      textHl(4, 1, 'red foxes'),
      textHl(5, 2, 'tan owls')
    ])
    const launched = await launchOn(w.userDataDir)
    await showNotebook(launched.window)
    await expect.poll(async () => (await logLines(launched, '[notebook]')).length, { timeout: 10_000 }).toBeGreaterThan(0)
    const lines = await logLines(launched, '[notebook]')
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('[notebook] 3 books, 5 highlights, 0 unreadable')
    await launched.close({ keepUserData: true })
    const logs = join(storageFolder(w.userDataDir), 'logs')
    let all = ''
    for (const name of await readdir(logs)) all += await readFile(join(logs, name), 'utf8').catch(() => '')
    for (const secret of ['purple elephants', 'remember the zebra', 'Zebra Quarterly', 'Secret Place', 'green giraffes', 'blue whales']) {
      expect(all, secret).not.toContain(secret)
    }
  })
})
