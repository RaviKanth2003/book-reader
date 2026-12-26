// F-035 Search the web: the "Search" pill button and the `S` key open the reader's browser on an https
// search URL that main builds. e2e code has no DOM types: page-side code is a string.
//
// Every test stubs `shell.openExternal` (the recorder in helpers/links.ts), so no browser opens; tests
// that search twice wait past main's 1,000 ms rate limit between searches.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { expectNoPageErrors, expectShown, shownPages } from './helpers/book-spread'
import { dragAc1, makeAreaHighlight, SCANNED, savedHighlights as savedAreaHighlights, waitAreaTools } from './helpers/area-highlighter'
import { generated } from './helpers/fixtures'
import { addNoteButton, noteBox, selectHighlight } from './helpers/highlight-notes'
import { highlightsFilePath } from './helpers/highlights-file'
import { openPanel, rowButtonOf } from './helpers/highlights-panel'
import { logLines, logText, makeUserDataDir, requests, type LaunchedApp } from './helpers/launch'
import {
  expectDialogClosed,
  expectDialogOpen,
  linkDialogRun,
  linkDialogState,
  openedUrls,
  pageOpenExternal,
  sendLinkDialogInput,
  setOpenExternalReject,
  stubOpenExternal
} from './helpers/links'
import { goToInput } from './helpers/navigation'
import { sentences, waitOcrDone } from './helpers/ocr'
import { waitOcrLayer, waitOcrLayerBoxes } from './helpers/ocr-text'
import { openPath, toastTexts } from './helpers/open-book'
import {
  readSettingsBytes,
  readSettingsFile,
  settingsButton,
  settingsDialog,
  writeSettingsFile
} from './helpers/settings'
import {
  deleteButton,
  dragAcross,
  dragBetween,
  domSelectionText,
  fixtureHighlight,
  getHighlightSelection,
  highlightBoxes,
  highlightButton,
  highlightSession,
  highlightTextSpec,
  openBookAt,
  waitTextBoxes,
  waitTextLayers
} from './helpers/text-highlighter'
import { getZoom } from './helpers/zoom'

const FILE = 'highlight-text.pdf'
const TOAST_BROWSER = "Couldn't open your browser. Nothing was searched."
const TOAST_CUT = 'Searched for the first 300 characters only.'
const PREFIX = {
  google: 'https://www.google.com/search?q=',
  duckduckgo: 'https://duckduckgo.com/?q=',
  bing: 'https://www.bing.com/search?q=',
  wikipedia: 'https://en.wikipedia.org/w/index.php?search='
} as const
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
/**
 * Waits until main's 1,000 ms rate limit is over. The window starts when main has finished an open, which
 * its "opened" log line shows; only from then on does the wait count. The rest is the rule's own time.
 */
async function pastRateLimit(launched: LaunchedApp): Promise<void> {
  const sent = (await openedUrls(launched.app)).length
  await expect
    .poll(async () => (await logLines(launched, '[search]')).filter((line) => line.includes(': opened (')).length, {
      timeout: 10_000,
      message: 'main finished every open'
    })
    .toBe(sent)
  await sleep(1150)
}

/** The spec's text rule, written out here on purpose (the tests must not import the code they test). */
const normalize = (text: string): string => text.replace(/­/g, '').replace(/\s+/g, ' ').trim()

/** The pill's button, not the rail's "Search". */
const searchButton = (window: Page): Locator =>
  window.locator('[data-ui="float"]').getByRole('button', { name: 'Search', exact: true })
const searchSiteSelect = (window: Page): Locator => settingsDialog(window).getByLabel('Search site', { exact: true })

/** Drags across `words` on `page` and returns what the page selected (normalized: the text searched). */
async function selectWords(window: Page, page: number, words: string): Promise<string> {
  const boxes = await waitTextBoxes(window, page, words)
  await dragAcross(window, page, boxes)
  await expect
    .poll(async () => (await getHighlightSelection(window)).selection, { message: 'a text selection after the drag' })
    .toBe('text')
  const selected = normalize(await domSelectionText(window))
  expect(selected, 'the drag selected the words').toContain(words.split(' ')[1] ?? words)
  return selected
}

async function expectOpened(launched: LaunchedApp, urls: string[]): Promise<void> {
  await expect.poll(() => openedUrls(launched.app), { timeout: 10_000 }).toEqual(urls)
}

/** The recorder holds exactly `urls` after a short wait: a search would have shown within it. */
async function expectNothingMore(launched: LaunchedApp, what: string, urls: string[] = []): Promise<void> {
  await sleep(400)
  expect(await openedUrls(launched.app), what).toEqual(urls)
}

async function openSettings(window: Page): Promise<void> {
  await window.keyboard.press('Control+,')
  await expect(settingsDialog(window)).toBeVisible({ timeout: 15_000 })
}

async function closeSettings(window: Page): Promise<void> {
  await window.keyboard.press('Escape')
  await expect(settingsDialog(window)).toBeHidden()
  // The dialog is hidden before its `close` event has run. The app marks the panel closed in that event and
  // then focuses the gear button: a Ctrl+, sent before it would be lost.
  await expect(settingsButton(window)).toBeFocused()
}

test.describe('search the web', () => {
  const session = highlightSession()
  test.afterEach(() => session.cleanup())

  async function launch(options: Parameters<typeof session.launch>[0] = {}) {
    const launched = await session.launch(options)
    await stubOpenExternal(launched.app)
    return launched
  }

  async function finish(launched: LaunchedApp) {
    expect((await requests(launched.app)).blocked, 'no blocked requests').toEqual([])
    await expectNoPageErrors(launched)
  }

  /** One saved text highlight of highlight-text.pdf's S1 (page 2), optionally with another text. */
  async function savedS1(text?: string) {
    const item = await fixtureHighlight(1, 'S1')
    return { book: generated(FILE), items: [text === undefined ? item : { ...item, text }] }
  }

  // ---- AC-1 ------------------------------------------------------------------------------

  // Catches: a button that does nothing, one that opens a URL for the wrong text (the whole page, the
  // un-normalized text), an unencoded query, a second call from one press, a question dialog before
  // opening, a button that clears the selection or moves the view, `S` not wired, a reject that is
  // swallowed (no toast) or that changes the selection.
  test('F035_AC1_searchSelectionButtonAndKeyThenRejectToast', async () => {
    test.setTimeout(180_000)
    const launched = await launch()
    const { window, app } = launched
    await openBookAt(launched, generated(FILE), { page: 2 })
    await expectShown(window, [2, 3])
    await waitTextLayers(window, [2, 3])
    const zoomBefore = await getZoom(window)
    const shownBefore = await shownPages(window)

    const words = await selectWords(window, 2, 'quick brown fox')
    expect(words.length).toBeGreaterThan(5)
    const expected = PREFIX.google + encodeURIComponent(words)

    await expect(searchButton(window)).toBeEnabled()
    await searchButton(window).click()
    await expectOpened(launched, [expected])
    expect((await linkDialogState(app)).open, 'no dialog opens').toBe(false)
    expect((await getHighlightSelection(window)).selection, 'the selection stays').toBe('text')
    expect(normalize(await domSelectionText(window)), 'the selected text stays').toBe(words)
    expect(await getZoom(window)).toEqual(zoomBefore)
    expect(await shownPages(window)).toEqual(shownBefore)
    expect(await toastTexts(window), 'no toast for a normal search').toEqual([])
    expect((await requests(app)).blocked, '0 blocked requests').toEqual([])

    // The key does the same (a second search, past the rate limit).
    await pastRateLimit(launched)
    await window.keyboard.press('s')
    await expectOpened(launched, [expected, expected])
    expect((await getHighlightSelection(window)).selection).toBe('text')

    // A browser that can't be opened: the toast, and nothing else changes.
    await pastRateLimit(launched)
    await setOpenExternalReject(app, true)
    await searchButton(window).click()
    await expect.poll(() => toastTexts(window), { timeout: 10_000 }).toContain(TOAST_BROWSER)
    expect((await getHighlightSelection(window)).selection).toBe('text')
    expect(normalize(await domSelectionText(window))).toBe(words)
    expect(await getZoom(window)).toEqual(zoomBefore)
    expect(await shownPages(window)).toEqual(shownBefore)
    expect((await linkDialogState(app)).open).toBe(false)
    await finish(launched)
  })

  // ---- AC-2 ------------------------------------------------------------------------------

  // Catches: a Search button missing from the selected-highlight pill (or after Delete), a search for
  // the page's text instead of the highlight's `text`, a search that deselects or rewrites the
  // highlight, `S` that works only for a fresh selection.
  test('F035_AC2_searchSelectedHighlight', async () => {
    test.setTimeout(180_000)
    const spec = await highlightTextSpec()
    const path = generated(FILE)
    const launched = await launch({ saved: await savedS1() })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitTextLayers(window, [2, 3])
    const id = (await highlightBoxes(window, 2))[0].id
    const fileBefore = await readFile(highlightsFilePath(launched.userDataDir, path))
    await selectHighlight(window, 2, id)
    const expected = PREFIX.google + encodeURIComponent(normalize(spec.sentences.S1.text))

    await expect(deleteButton(window)).toBeVisible()
    await expect(searchButton(window)).toHaveCount(1)
    await expect(searchButton(window)).toHaveAttribute('title', 'Search the web (S)')
    // Search comes before Delete in the pill row.
    const search = await searchButton(window).boundingBox()
    const del = await deleteButton(window).boundingBox()
    expect((search?.x ?? 1e9) < (del?.x ?? 0), 'Search is before Delete').toBe(true)

    await searchButton(window).click()
    await expectOpened(launched, [expected])
    expect((await getHighlightSelection(window)).selectedId, 'the highlight stays selected').toBe(id)
    expect(await toastTexts(window)).toEqual([])
    await pastRateLimit(launched)
    await window.keyboard.press('S')
    await expectOpened(launched, [expected, expected])
    expect((await getHighlightSelection(window)).selectedId).toBe(id)
    expect(await readFile(highlightsFilePath(launched.userDataDir, path)), 'highlights.json bytes unchanged').toEqual(
      fileBefore
    )
    await finish(launched)
  })

  // Catches: no button or key on an OCR text layer (only on real PDF text), a search for something
  // other than the words as OCR read them.
  test('F035_AC2_searchOcrText', async () => {
    test.setTimeout(480_000)
    const { S1 } = await sentences()
    const launched = await launch({ ocr: 'auto' })
    const { window } = launched
    await openBookAt(launched, generated('ocr-text.pdf'), { page: 2 })
    await waitOcrDone(window, 4, 150_000)
    await expectShown(window, [2, 3])
    await waitOcrLayer(window, [2, 3])

    const boxes = await waitOcrLayerBoxes(window, 2, S1.text)
    await dragBetween(window, { page: 2, box: boxes[0] }, { page: 2, box: boxes[boxes.length - 1] })
    await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('text')
    const words = normalize(await domSelectionText(window))
    expect(words.length, 'OCR text is selected').toBeGreaterThan(10)

    await expect(searchButton(window)).toBeEnabled()
    await window.keyboard.press('s')
    await expectOpened(launched, [PREFIX.google + encodeURIComponent(words)])
    expect((await getHighlightSelection(window)).selection).toBe('text')
    await finish(launched)
  })

  // ---- AC-3 ------------------------------------------------------------------------------

  // Catches: `S` acting with no selection, a key handler that swallows `s` in the go-to field or the
  // note editor, one that ignores Ctrl/Alt/Meta, one that rejects Shift+S, one that works while
  // settings is open.
  test('F035_AC3_nothingHappensCases', async () => {
    test.setTimeout(240_000)
    const spec = await highlightTextSpec()
    const path = generated(FILE)
    const launched = await launch({ saved: await savedS1() })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitTextLayers(window, [2, 3])
    const id = (await highlightBoxes(window, 2))[0].id

    // No selection, no selected highlight: S does nothing, and there is no button.
    await window.keyboard.press('s')
    await expectNothingMore(launched, 'S with nothing selected')
    await expect(searchButton(window)).toHaveCount(0)

    await selectHighlight(window, 2, id)

    // Focus in go-to-page: S types as normal.
    await window.keyboard.press('Control+g')
    await expect(goToInput(window)).toBeFocused()
    expect((await getHighlightSelection(window)).selectedId, 'the highlight is still selected').toBe(id)
    await window.keyboard.press('s')
    await expect(goToInput(window)).toHaveValue('s')
    await expectNothingMore(launched, 'S in go-to-page')
    await goToInput(window).fill('')
    await window.evaluate(`document.activeElement && document.activeElement.blur()`)

    // Focus in a note: S types as normal.
    expect((await getHighlightSelection(window)).selectedId).toBe(id)
    await addNoteButton(window).click()
    await expect(noteBox(window)).toBeFocused()
    await window.keyboard.press('s')
    await expect(noteBox(window)).toHaveValue('s')
    await expectNothingMore(launched, 'S in a note')
    await window.keyboard.press('Escape')
    await expect(noteBox(window)).toHaveCount(0)
    await selectHighlight(window, 2, id)

    // Ctrl, Alt or Meta held: nothing.
    for (const combo of ['Control+s', 'Alt+s', 'Meta+s']) await window.keyboard.press(combo)
    await expectNothingMore(launched, 'S with Ctrl, Alt or Meta')

    // Settings open: nothing.
    await openSettings(window)
    await window.keyboard.press('s')
    await expectNothingMore(launched, 'S while settings is open')
    await closeSettings(window)
    expect((await getHighlightSelection(window)).selectedId).toBe(id)

    // Something that does happen: Shift+S acts as S.
    await window.keyboard.press('Shift+S')
    await expectOpened(launched, [PREFIX.google + encodeURIComponent(normalize(spec.sentences.S1.text))])
    await finish(launched)
  })

  // Catches: a key handler that forgets the link question (the reader presses S behind the
  // question and a browser opens).
  test('F035_AC3_linkQuestionOpenSearchesNothing', async () => {
    test.setTimeout(180_000)
    const launched = await launch({ saved: await savedS1() })
    const { window, app } = launched
    await openBookAt(launched, generated(FILE), { page: 2 })
    await waitTextLayers(window, [2, 3])
    const id = (await highlightBoxes(window, 2))[0].id
    await selectHighlight(window, 2, id)

    expect(await pageOpenExternal(window, 'https://example.com/')).toBe('shown')
    await expectDialogOpen(app, 'https://example.com/')
    await window.keyboard.press('s')
    await window.keyboard.press('Shift+S')
    await app.evaluate(({ BrowserWindow }) => {
      const contents = BrowserWindow.getAllWindows()[0].webContents
      contents.sendInputEvent({ type: 'keyDown', keyCode: 'S' })
      contents.sendInputEvent({ type: 'keyUp', keyCode: 'S' })
    })
    await expectNothingMore(launched, 'S while the link question is open')
    expect(await linkDialogState(app)).toMatchObject({ open: true, url: 'https://example.com/' })

    // Closed again: the same key searches.
    await sendLinkDialogInput(app, 'click-cancel')
    await expectDialogClosed(app)
    expect(await openedUrls(app), 'cancel opens nothing').toEqual([])
    await window.keyboard.press('s')
    await expect.poll(async () => (await openedUrls(app)).length, { timeout: 10_000 }).toBe(1)
    await finish(launched)
  })

  // Catches: a Search button on an area selection or an area highlight (they have no text), `S`
  // searching an empty string.
  test('F035_AC3_areaSelectionAndAreaHighlightHaveNoSearch', async () => {
    test.setTimeout(180_000)
    const path = generated(SCANNED)
    const launched = await launch()
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await expectShown(window, [2, 3])
    await waitAreaTools(window, [2, 3])

    await dragAc1(window, 2)
    await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('area')
    await expect(highlightButton(window), 'the pill is there').toBeVisible()
    await expect(searchButton(window)).toHaveCount(0)
    await window.keyboard.press('s')
    await expectNothingMore(launched, 'S on an area selection')

    await window.keyboard.press('Escape')
    await makeAreaHighlight(window, 2, 'key')
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).not.toBeNull()
    await expect(deleteButton(window), 'the selected-highlight pill is there').toBeVisible()
    await expect(searchButton(window)).toHaveCount(0)
    await window.keyboard.press('s')
    await expectNothingMore(launched, 'S on an area highlight')
    expect((await savedAreaHighlights(launched, path)).length).toBe(1)
    await finish(launched)
  })

  // Catches: a handler that treats a focused pill button or a focused panel row as a text input (the
  // spec: only Space and Enter belong to a focused button).
  test('F035_AC3_focusOnPillButtonAndPanelStillSearches', async () => {
    test.setTimeout(180_000)
    const spec = await highlightTextSpec()
    const launched = await launch({ saved: await savedS1() })
    const { window } = launched
    await openBookAt(launched, generated(FILE), { page: 2 })
    await waitTextLayers(window, [2, 3])
    const id = (await highlightBoxes(window, 2))[0].id
    const s1Url = PREFIX.google + encodeURIComponent(normalize(spec.sentences.S1.text))

    // Focus on a pill button (a fresh text selection): S searches.
    const other = await selectWords(window, 2, 'lazy dog')
    await highlightButton(window).focus()
    await expect(highlightButton(window)).toBeFocused()
    await window.keyboard.press('s')
    const otherUrl = PREFIX.google + encodeURIComponent(other)
    await expectOpened(launched, [otherUrl])
    expect((await highlightBoxes(window, 2)).length, 'S did not press the focused Highlight button').toBe(1)

    // Focus on a row of the highlights panel: S searches the selected highlight.
    await pastRateLimit(launched)
    await window.keyboard.press('Escape')
    await openPanel(window, 'button', 1)
    await selectHighlight(window, 2, id)
    await rowButtonOf(window, id).focus()
    await expect(rowButtonOf(window, id)).toBeFocused()
    await window.keyboard.press('s')
    await expectOpened(launched, [otherUrl, s1Url])
    await finish(launched)
  })

  // ---- AC-4 ------------------------------------------------------------------------------

  // Catches: a missing select or label, wrong option labels or order, a site that is saved but not
  // used (or used but not saved), a wrong prefix per site, a choice lost at restart, a missing note.
  test('F035_AC4_searchSiteSettingPersists', async () => {
    test.setTimeout(240_000)
    const path = generated(FILE)
    const first = await launch()
    const { window } = first
    await openBookAt(first, path, { page: 2 })
    await waitTextLayers(window, [2, 3])
    const words = await selectWords(window, 2, 'quick brown fox')

    await openSettings(window)
    await expect(searchSiteSelect(window)).toHaveCount(1)
    expect(await searchSiteSelect(window).locator('option').allTextContents()).toEqual([
      'Google',
      'DuckDuckGo',
      'Bing',
      'Wikipedia (English)'
    ])
    await expect(searchSiteSelect(window).locator('option:checked')).toHaveText('Google')
    await expect(
      settingsDialog(window).getByText('Opens your web browser. Book Reader itself stays offline.', { exact: true })
    ).toBeVisible()
    await closeSettings(window)

    const urls: string[] = []
    for (const [label, site] of [
      ['DuckDuckGo', 'duckduckgo'],
      ['Bing', 'bing'],
      ['Wikipedia (English)', 'wikipedia']
    ] as const) {
      await openSettings(window)
      await searchSiteSelect(window).selectOption({ label })
      await expect(searchSiteSelect(window).locator('option:checked')).toHaveText(label)
      await closeSettings(window)
      await expect
        .poll(async () => (await readSettingsFile(first.userDataDir))?.['searchSite'], { timeout: 10_000 })
        .toBe(site)
      await pastRateLimit(first)
      if ((await getHighlightSelection(window)).selection !== 'text') await selectWords(window, 2, 'quick brown fox')
      await searchButton(window).click()
      urls.push(PREFIX[site] + encodeURIComponent(words))
      await expectOpened(first, urls)
    }
    await first.close({ keepUserData: true })

    // The choice survives a restart.
    const second = await launch({ userDataDir: first.userDataDir })
    await openBookAt(second, path, { page: 2 })
    await waitTextLayers(second.window, [2, 3])
    await openSettings(second.window)
    await expect(searchSiteSelect(second.window).locator('option:checked')).toHaveText('Wikipedia (English)')
    await closeSettings(second.window)
    const again = await selectWords(second.window, 2, 'quick brown fox')
    await searchButton(second.window).click()
    await expectOpened(second, [PREFIX.wikipedia + encodeURIComponent(again)])
    await finish(second)
  })

  // Catches: an unknown stored id shown as an empty select or used as part of a URL.
  test('F035_AC4_unknownStoredSiteIsGoogle', async () => {
    test.setTimeout(180_000)
    const userDataDir = await makeUserDataDir()
    session.track(userDataDir)
    await writeSettingsFile(userDataDir, { schemaVersion: 1, ocr: 'off', searchSite: 'yahoo' })
    const launched = await launch({ userDataDir })
    const { window } = launched
    await openBookAt(launched, generated(FILE), { page: 2 })
    await waitTextLayers(window, [2, 3])
    await openSettings(window)
    await expect(searchSiteSelect(window).locator('option:checked')).toHaveText('Google')
    await closeSettings(window)
    const words = await selectWords(window, 2, 'quick brown fox')
    await searchButton(window).click()
    await expectOpened(launched, [PREFIX.google + encodeURIComponent(words)])
    await finish(launched)
  })

  // Catches: a write to a newer file (the byte-identical check), a choice dropped because the file is
  // read-only (it must work in memory).
  test('F035_AC4_newerSettingsFileKeepsChoiceInMemoryOnly', async () => {
    test.setTimeout(180_000)
    const userDataDir = await makeUserDataDir()
    session.track(userDataDir)
    await writeSettingsFile(userDataDir, {
      schemaVersion: 999,
      theme: 'light',
      defaultZoom: 'fit-spread',
      defaultDirection: 'ltr',
      searchSite: 'bing'
    })
    const before = await readSettingsBytes(userDataDir)
    expect(before).not.toBeNull()
    const launched = await launch({ userDataDir })
    const { window } = launched
    await openBookAt(launched, generated(FILE), { page: 2 })
    await waitTextLayers(window, [2, 3])
    const words = await selectWords(window, 2, 'quick brown fox')

    await openSettings(window)
    await expect(searchSiteSelect(window).locator('option:checked')).toHaveText('Bing')
    await closeSettings(window)
    await searchButton(window).click()
    const bingUrl = PREFIX.bing + encodeURIComponent(words)
    await expectOpened(launched, [bingUrl])

    await openSettings(window)
    await searchSiteSelect(window).selectOption({ label: 'DuckDuckGo' })
    await expect(searchSiteSelect(window).locator('option:checked')).toHaveText('DuckDuckGo')
    await closeSettings(window)
    await pastRateLimit(launched)
    if ((await getHighlightSelection(window)).selection !== 'text') await selectWords(window, 2, 'quick brown fox')
    await searchButton(window).click()
    await expectOpened(launched, [bingUrl, PREFIX.duckduckgo + encodeURIComponent(words)])
    expect(await readSettingsBytes(userDataDir), 'settings.json is byte-identical').toEqual(before)
    await finish(launched)
  })

  // ---- AC-5 ------------------------------------------------------------------------------

  // Catches: a cut by UTF-16 units (half an emoji), no cut, a cut at 299 or 301, a missing toast,
  // a button that is enabled for punctuation, a wrong disabled title, `S` that opens an empty search.
  test('F035_AC5_truncatedToastAndDisabledButton', async () => {
    test.setTimeout(180_000)
    const path = generated(FILE)
    const long = '😀a'.repeat(200) // 400 code points
    const punctuation = '. , ... ?! — ( )'
    const s1 = await fixtureHighlight(1, 'S1')
    const s2 = await fixtureHighlight(2, 'S2')
    const launched = await launch({
      saved: { book: path, items: [{ ...s1, text: long }, { ...s2, text: punctuation }] }
    })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitTextLayers(window, [2, 3])
    expect(await highlightBoxes(window, 2)).toHaveLength(2)
    const idOf = async (text: string): Promise<string> => {
      const rows = (await window.evaluate(
        `__bookReaderTest.getHighlights().highlights`
      )) as Array<{ id: string; text?: string }>
      const row = rows.find((r) => r.text === text)
      if (row === undefined) throw new Error('highlight not found')
      return row.id
    }

    await selectHighlight(window, 2, await idOf(long))
    await searchButton(window).click()
    const cutUrl = PREFIX.google + encodeURIComponent('😀a'.repeat(150))
    await expectOpened(launched, [cutUrl])
    await expect.poll(() => toastTexts(window), { timeout: 10_000 }).toContain(TOAST_CUT)

    // Only spaces and punctuation: disabled, titled, and S does nothing.
    await pastRateLimit(launched)
    await window.keyboard.press('Escape')
    await selectHighlight(window, 2, await idOf(punctuation))
    await expect(searchButton(window)).toBeDisabled()
    await expect(searchButton(window)).toHaveAttribute('title', 'Nothing to search')
    await window.keyboard.press('s')
    await expectNothingMore(launched, 'S with nothing to search', [cutUrl])
    await finish(launched)
  })

  // ---- AC-6 ------------------------------------------------------------------------------

  // Catches: a handler that checks only some argument types, no length limit, an unknown site id
  // that falls back, a log line that holds the text, no rate limit, `'too-soon'` shown as a toast.
  test('F035_AC6_pageCallsRefusedAndRateLimited', async () => {
    test.setTimeout(120_000)
    const launched = await launch()
    const { window, app } = launched
    expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
    const call = (text: unknown, site: unknown) =>
      window.evaluate(
        async (args) => {
          try {
            const api = (
              globalThis as unknown as { bookReader: { searchWeb(t: unknown, s: unknown): Promise<unknown> } }
            ).bookReader
            return { ok: await api.searchWeb(args.text, args.site) }
          } catch {
            return { rejected: true }
          }
        },
        { text, site }
      )
    const secret = 'zebra-secret-phrase'
    const junk: Array<[unknown, unknown]> = [
      [5, 'google'],
      [{ text: secret }, 'google'],
      [null, 'google'],
      ['', 'google'],
      ['   \n ', 'google'],
      ['a'.repeat(10_001), 'google'],
      [secret, 'yahoo'],
      [secret, 'https://evil.test/'],
      [secret, 7],
      [secret, undefined]
    ]
    for (const [text, site] of junk) {
      expect(await call(text, site), `${JSON.stringify(text)?.slice(0, 20)} / ${String(site)}`).toEqual({
        rejected: true
      })
    }
    expect(await openedUrls(app), 'nothing opened for refused calls').toEqual([])
    await expect.poll(async () => (await logLines(launched, '[search] rejected')).length, { timeout: 10_000 }).toBe(
      junk.length
    )
    expect(await logText(launched)).not.toContain(secret)

    // A valid call opens; a second one inside 1,000 ms is 'too-soon' with no toast.
    expect(await call(secret, 'google')).toEqual({ ok: 'opened' })
    expect(await call('another phrase', 'google')).toEqual({ ok: 'too-soon' })
    expect(await openedUrls(app)).toEqual([PREFIX.google + encodeURIComponent(secret)])
    await expect
      .poll(async () => (await logLines(launched, '[search] rejected (rate: too soon)')).length, { timeout: 10_000 })
      .toBe(1)
    expect(await toastTexts(window)).toEqual([])
    await pastRateLimit(launched)
    expect(await call('another phrase', 'wikipedia')).toEqual({ ok: 'opened' })
    await finish(launched)
  })

  // Catches: `search:open` that trusts any sender (the link-question view), a link question that
  // doesn't stop a valid call, a search URL let through the PDF-link path while the question is open.
  test('F035_AC6_linkViewAndOpenQuestionCannotSearch', async () => {
    test.setTimeout(120_000)
    const launched = await launch()
    const { window, app } = launched
    expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
    const search = () =>
      window.evaluate(async () => {
        try {
          const api = (
            globalThis as unknown as { bookReader: { searchWeb(t: unknown, s: unknown): Promise<unknown> } }
          ).bookReader
          return { ok: await api.searchWeb('valid words', 'google') }
        } catch {
          return { rejected: true }
        }
      })

    expect(await pageOpenExternal(window, 'https://example.com/')).toBe('shown')
    await expectDialogOpen(app, 'https://example.com/')

    // The link-question view has no way to search: no API, or a refused call.
    const fromView = await linkDialogRun<string>(
      app,
      `(async () => { try { const api = window.bookReader; if (!api || typeof api.searchWeb !== 'function') return 'no-api'; await api.searchWeb('valid words', 'google'); return 'opened' } catch (e) { return 'rejected' } })()`
    )
    expect(['no-api', 'rejected']).toContain(fromView)

    // A valid call from the main page while the question is open rejects.
    expect(await search()).toEqual({ rejected: true })
    // The PDF-link path refuses a second address while the question is open: a search URL too.
    expect(await pageOpenExternal(window, 'https://www.google.com/search?q=valid%20words')).toBe('rejected')
    await expectNothingMore(launched, 'nothing opened while the question is open')
    expect(await linkDialogState(app)).toMatchObject({ open: true, url: 'https://example.com/' })

    await sendLinkDialogInput(app, 'click-cancel')
    await expectDialogClosed(app)
    expect(await search(), 'with the question closed the same valid call opens').toEqual({ ok: 'opened' })
    expect(await openedUrls(app)).toEqual([PREFIX.google + encodeURIComponent('valid words')])
    await finish(launched)
  })

  // ---- AC-7 ------------------------------------------------------------------------------

  // Catches: a log line that holds the searched text or the URL, a log without site id and count.
  test('F035_AC7_logHasNoSearchedText', async () => {
    test.setTimeout(180_000)
    const launched = await launch()
    const { window } = launched
    await openBookAt(launched, generated(FILE), { page: 2 })
    await waitTextLayers(window, [2, 3])
    const words = await selectWords(window, 2, 'quick brown fox')
    await searchButton(window).click()
    await expectOpened(launched, [PREFIX.google + encodeURIComponent(words)])
    await expect.poll(() => logLines(launched, '[search]'), { timeout: 10_000 }).toHaveLength(1)
    expect((await logLines(launched, '[search]'))[0]).toContain(`[search] google: opened (${[...words].length} chars)`)
    const text = await logText(launched)
    for (const word of ['quick', 'brown', 'fox', 'google.com']) expect(text, word).not.toContain(word)
    await finish(launched)
  })
})
