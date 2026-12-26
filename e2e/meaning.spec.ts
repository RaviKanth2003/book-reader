// F-036 Meaning popup: a "Meaning" button in the selection pill and the `D` key show the entries of the
// selected word from the bundled offline dictionary, in a small popup that never covers the selection.
// e2e code has no DOM types: page-side code is a string. Every test that searches stubs `shell.openExternal`
// (the recorder in helpers/links.ts) and waits past main's 1,000 ms rate limit between searches.
//
// The fixture book is written by helpers/meaning.ts into a temporary folder (the one copy of its words).
import { expect, test } from '@playwright/test'
import { backgroundPoint, dragAc1, SCANNED, waitAreaTools } from './helpers/area-highlighter'
import { expectInnerSize, expectNoPageErrors, expectShown, setContentSize, shownPages } from './helpers/book-spread'
import { generated } from './helpers/fixtures'
import { addNoteButton, noteBox, selectHighlight } from './helpers/highlight-notes'
import { logLines, logText, makeUserDataDir, requests, type LaunchedApp } from './helpers/launch'
import {
  expectDialogClosed,
  expectDialogOpen,
  linkDialogRun,
  openedUrls,
  pageOpenExternal,
  sendLinkDialogInput,
  stubOpenExternal
} from './helpers/links'
import {
  GOOGLE,
  LONG_FIRST,
  LONG_LAST,
  MEANING_TOO_MANY,
  MEANING_UNREADABLE,
  activeElementKey,
  closeButton,
  formOfLine,
  headword,
  intersects,
  markPopup,
  meaningButton,
  meaningOpens,
  meaningState,
  noEntryText,
  pageLookup,
  popupIsMarked,
  popupOf,
  searchLink,
  selectAcrossLines,
  selectByDrag,
  selectByRange,
  selectionRects,
  senseItems,
  setMeaningUnreadable,
  showMore,
  writeMeaningBook
} from './helpers/meaning'
import { backKey, forwardKey, goToInput, setDirection } from './helpers/navigation'
import { openPath, setCurrentPage, toastTexts } from './helpers/open-book'
import { writeSettingsFile } from './helpers/settings'
import { contrastRatio, htmlTheme, relativeLuminance, THEME_NAMES, tokenValue } from './helpers/themes'
import {
  getHighlightSelection,
  highlightBoxes,
  highlightButton,
  highlightSession,
  highlightText,
  openBookAt,
  waitTextLayers,
  type HighlightLaunchOptions
} from './helpers/text-highlighter'
import { getZoom, setModalOpen, clickZoom } from './helpers/zoom'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
/** Past main's 1,000 ms rate limit between two searches. */
const pastRateLimit = () => sleep(1150)

test.describe('meaning popup', () => {
  const session = highlightSession()
  test.afterEach(() => session.cleanup())

  /** Launches with the search recorder stubbed and writes the fixture book; the book is open at page 2. */
  async function launchBook(
    options: HighlightLaunchOptions & { direction?: 'ltr' | 'rtl'; width?: number; height?: number } = {}
  ) {
    const { direction, width, height, ...launchOptions } = options
    const launched = await session.launch(launchOptions)
    await stubOpenExternal(launched.app)
    const book = await writeMeaningBook()
    session.track(book.folder)
    await openBookAt(launched, book.path, { page: 2, direction, width, height })
    await waitTextLayers(launched.window, [2, 3])
    return launched
  }

  async function finish(launched: LaunchedApp) {
    expect((await requests(launched.app)).blocked, 'no blocked requests').toEqual([])
    await expectNoPageErrors(launched)
  }

  /** Nothing opened: no popup, the hook says closed, and the index file's open count is `opens`. */
  async function expectNoPopup(launched: LaunchedApp, what: string, opens = 0) {
    await sleep(450)
    await expect(popupOf(launched.window), what).toHaveCount(0)
    expect((await meaningState(launched.window)).open, `${what}: hook`).toBe(false)
    expect(await meaningOpens(launched.app), `${what}: the index file`).toBe(opens)
  }

  async function expectPopup(launched: LaunchedApp, what = 'the popup opens') {
    await expect(popupOf(launched.window), what).toBeVisible({ timeout: 15_000 })
  }

  async function expectOpened(launched: LaunchedApp, urls: string[]) {
    await expect.poll(() => openedUrls(launched.app), { timeout: 10_000 }).toEqual(urls)
  }

  // ---- AC-1 ------------------------------------------------------------------------------

  // Catches: a popup that opens on selecting alone, a button or key that does nothing (or only one of them),
  // a popup far from the word, no headword / part of speech / number per sense, 3 or 5 senses first, "Show more"
  // that reveals fewer or more than 12 or stays after use, "Show more" on a word with 4 senses or fewer, a
  // request the app blocks, a selection lost by pressing the button.
  test('F036_AC1_foundButtonAndKeyThenShowMore', async () => {
    test.setTimeout(240_000)
    const launched = await launchBook()
    const { window, app } = launched

    const word = await selectByDrag(window, 2, 'run')
    expect(word).toBe('run')
    await expectNoPopup(launched, 'selecting alone opens nothing')
    await expect(meaningButton(window)).toBeEnabled()
    await expect(meaningButton(window)).toHaveAttribute('title', 'Meaning (D)')

    // The button.
    const rects = await selectionRects(window)
    await meaningButton(window).click()
    await expectPopup(launched)
    expect(await meaningOpens(app), 'the first lookup opened the index file').toBe(1)
    await expect(headword(window)).toHaveText('run')
    expect(await senseItems(window).count(), 'the first 4 senses').toBe(4)
    for (let i = 0; i < 4; i++) {
      const sense = senseItems(window).nth(i)
      await expect(sense.getByTestId('meaning-pos'), `sense ${i + 1} part of speech`).toHaveText(
        /^(noun|verb|adjective|adverb)$/i
      )
      expect((await sense.getByTestId('meaning-gloss').innerText()).trim().length, `sense ${i + 1} definition`).toBeGreaterThan(3)
    }
    // numbered: the list shows its numbers (list markers or written numbers)
    const numbered = (await window.evaluate(`(() => {
      const items = Array.from(document.querySelectorAll('[role="region"] ol > li[data-testid="meaning-sense"]'))
      return items.length > 0 && items.every((li, i) => {
        const cs = getComputedStyle(li)
        const marker = cs.display === 'list-item' && cs.listStyleType !== 'none'
        return marker || new RegExp('^\\\\s*' + (i + 1) + '[.)]').test(li.textContent || '')
      })
    })()`)) as boolean
    expect(numbered, 'the senses are numbered').toBe(true)
    // near the word: just below its last line, not far away
    const box = await popupOf(window).boundingBox()
    const lastBottom = Math.max(...rects.map((r) => r.y + r.height))
    expect(box?.y ?? 0, 'below the word').toBeGreaterThanOrEqual(lastBottom)
    expect((box?.y ?? 1e9) - lastBottom, 'near the word').toBeLessThanOrEqual(80)
    // the selection is kept
    expect((await getHighlightSelection(window)).selection).toBe('text')

    // Show more: the rest, at most 12, and the button is gone.
    await expect(showMore(window)).toBeVisible()
    await showMore(window).click()
    await expect(showMore(window)).toHaveCount(0)
    const all = await senseItems(window).count()
    expect(all, 'more than 4 after "Show more"').toBeGreaterThan(4)
    expect(all, 'at most 12').toBeLessThanOrEqual(12)

    // The key (after Escape closed the popup), starting from the first 4 again.
    await window.keyboard.press('Escape')
    await expect(popupOf(window)).toHaveCount(0)
    await window.keyboard.press('d')
    await expectPopup(launched, 'D opens the popup')
    await expect(headword(window)).toHaveText('run')
    expect(await senseItems(window).count(), 'a new popup starts with 4 senses').toBe(4)
    await expect(showMore(window)).toBeVisible()
    expect(await meaningOpens(app), 'still one open').toBe(1)

    // A word with 4 senses or fewer has no "Show more" (the fixture's xylophone has one sense).
    await window.keyboard.press('Escape')
    await window.keyboard.press('Escape')
    await selectByDrag(window, 2, 'xylophone')
    await window.keyboard.press('d')
    await expectPopup(launched)
    await expect(headword(window)).toHaveText('xylophone')
    const few = await senseItems(window).count()
    expect(few).toBeGreaterThanOrEqual(1)
    expect(few).toBeLessThanOrEqual(4)
    await expect(showMore(window)).toHaveCount(0)
    expect(await toastTexts(window)).toEqual([])
    await finish(launched)
  })

  // ---- AC-2 ------------------------------------------------------------------------------

  // Catches: a popup over the selected text (or above it with room below), one that leaves the window (8 px),
  // a scrim, a dialog role or aria-modal, a popup that takes focus, arrow keys or the wheel swallowed,
  // Escape that also clears the selection (or leaves the popup), a popup that survives an outside click, a page
  // turn, a resize or a zoom, a second D that stacks or recreates the popup, D for another selection that
  // does not replace the content, a layout that only works left to right.
  test('F036_AC2_notInTheWayAndClosing', async () => {
    test.setTimeout(480_000)
    const launched = await launchBook()
    const { window, app } = launched
    const reopen = async (text = 'run') => {
      await waitTextLayers(window, [2, 3]) // text boxes settled after a resize or a zoom, before the drag measures them
      await selectByDrag(window, 2, text)
      await window.keyboard.press('d')
      await expectPopup(launched)
    }
    const backToSpread = async () => {
      await setCurrentPage(window, 2)
      await expectShown(window, [2, 3])
      await waitTextLayers(window, [2, 3])
    }

    for (const direction of ['ltr', 'rtl'] as const) {
      if (direction === 'rtl') {
        await setDirection(window, 'rtl')
        await waitTextLayers(window, [2, 3])
      }
      const where = (what: string) => `${direction}: ${what}`

      // Selecting alone: nothing. D: the popup, with its geometry and roles.
      await selectByDrag(window, 2, 'run')
      await expectNoPopup(launched, where('selecting alone'), await meaningOpens(app))
      const focusBefore = await activeElementKey(window)
      await window.keyboard.press('d')
      await expectPopup(launched)
      const popup = popupOf(window)
      const box = (await popup.boundingBox())!
      const rects = await selectionRects(window)
      expect(rects.length).toBeGreaterThan(0)
      for (const r of rects) expect(intersects(box, r), where('the popup covers the selection')).toBe(false)
      expect(box.y, where('below the last line')).toBeGreaterThanOrEqual(Math.max(...rects.map((r) => r.y + r.height)))
      const inner = (await window.evaluate(`({ w: window.innerWidth, h: window.innerHeight })`)) as { w: number; h: number }
      expect(box.x, where('8 px from the left')).toBeGreaterThanOrEqual(8)
      expect(box.y, where('8 px from the top')).toBeGreaterThanOrEqual(8)
      expect(box.x + box.width, where('8 px from the right')).toBeLessThanOrEqual(inner.w - 8)
      expect(box.y + box.height, where('8 px from the bottom')).toBeLessThanOrEqual(inner.h - 8)
      await expect(popup).toHaveAttribute('role', 'region')
      // only shown dialogs count: the app's closed Settings <dialog> is always in the DOM
      expect(await window.locator('dialog[open]').count(), where('no open dialog')).toBe(0)
      expect(await window.locator('[role="dialog"]:visible, [aria-modal="true"]:visible').count(), where('no visible dialog or modal')).toBe(0)
      expect(await popup.getAttribute('aria-modal'), where('aria-modal')).toBeNull()
      // no scrim: a point of the reading area outside the popup belongs to the book view
      const underMiddle = (await window.evaluate(`(() => {
        const view = document.querySelector('[data-testid="book-view"]').getBoundingClientRect()
        const card = document.querySelector('[role="region"][aria-label^="Meaning of"]').getBoundingClientRect()
        const x = view.left + 12, y = view.top + view.height / 2
        const el = document.elementFromPoint(x, y)
        return { inside: !!(el && el.closest('[data-testid="book-view"]')), inPopup: x >= card.left && x <= card.right && y >= card.top && y <= card.bottom }
      })()`)) as { inside: boolean; inPopup: boolean }
      expect(underMiddle.inPopup).toBe(false)
      expect(underMiddle.inside, where('nothing covers the book view')).toBe(true)
      expect(await activeElementKey(window), where('focus stays where it was')).toBe(focusBefore)

      // D again for the same text: the same popup, no second one.
      await markPopup(window)
      await window.keyboard.press('d')
      await sleep(400)
      expect(await popupOf(window).count(), where('one popup')).toBe(1)
      expect(await popupIsMarked(window), where('the same element, no flicker')).toBe(true)

      // D for another selection replaces the content (the selection changes with no click away).
      await selectByRange(window, 2, 'walked')
      await window.keyboard.press('d')
      await expect(headword(window)).toHaveText('walk')
      expect(await popupOf(window).count(), where('still one popup')).toBe(1)

      // Escape closes only the popup; the selection stays until the next Escape.
      await window.keyboard.press('Escape')
      await expect(popupOf(window)).toHaveCount(0)
      expect((await getHighlightSelection(window)).selection, where('the selection stays')).toBe('text')
      await window.keyboard.press('Escape')
      await expect.poll(async () => (await getHighlightSelection(window)).selection).toBeNull()

      // A click away closes it.
      await reopen()
      const away = await backgroundPoint(window)
      await window.mouse.click(away.x, away.y)
      await expect(popupOf(window), where('closes on a click away')).toHaveCount(0)

      // A page turn by the key closes it; the key still turns the spread (focus was not taken).
      await reopen()
      const shownBefore = (await shownPages(window)).map((p) => p.page)
      await window.keyboard.press(forwardKey(direction))
      await expect
        .poll(async () => (await shownPages(window)).map((p) => p.page), { timeout: 15_000 })
        .not.toEqual(shownBefore)
      await expect(popupOf(window), where('closes on a page turn by key')).toHaveCount(0)
      await window.keyboard.press(backKey(direction))
      await expectShown(window, [2, 3])
      await waitTextLayers(window, [2, 3])

      // ... by the toolbar arrow, and by the wheel.
      await reopen()
      await window.getByRole('button', { name: 'Next spread', exact: true }).click()
      await expect(popupOf(window), where('closes on a page turn by the arrow')).toHaveCount(0)
      await backToSpread()
      await reopen()
      const middle = (await window.evaluate(
        `(() => { const r = document.querySelector('[data-testid="book-view"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`
      )) as { x: number; y: number }
      await window.mouse.move(middle.x, middle.y)
      await window.mouse.wheel(0, 900)
      await expect(popupOf(window), where('closes on a page turn by the wheel')).toHaveCount(0)
      await backToSpread()

      // A resize closes it.
      await reopen()
      const layerWidth = async () => Math.round((await window.locator('[data-page="2"] .textLayer').boundingBox())?.width ?? 0)
      const widthBefore = await layerWidth()
      await setContentSize(app, 1500, 850)
      await expectInnerSize(window, 1500, 850)
      await expect(popupOf(window), where('closes on a resize')).toHaveCount(0)
      await setContentSize(app, 1600, 900)
      await expectInnerSize(window, 1600, 900)
      // The pages are laid out again after the window reports its size: wait for that before the next drag.
      await expect.poll(layerWidth).toBe(widthBefore)
      await waitTextLayers(window, [2, 3])

      // A zoom closes it.
      await reopen()
      await clickZoom(window, 'Zoom in')
      await expect(popupOf(window), where('closes on a zoom')).toHaveCount(0)
      await clickZoom(window, 'Fit spread')
      await waitTextLayers(window, [2, 3])

      // No room below: a word on the last line of page 3. The popup goes above the first line.
      // selectByRange, not a drag: a drag can pick up a neighbouring letter (`s run`) and give the small "No entry" card.
      expect(await selectByRange(window, 3, 'run'), where('exactly "run" is selected on page 3')).toBe('run')
      await window.keyboard.press('d')
      await expectPopup(launched)
      const high = (await popupOf(window).boundingBox())!
      const lowRects = await selectionRects(window)
      for (const r of lowRects) expect(intersects(high, r), where('the popup covers the word at the page bottom')).toBe(false)
      expect(high.y + high.height, where('above the first line')).toBeLessThanOrEqual(Math.min(...lowRects.map((r) => r.y)))
      expect(high.y, where('8 px from the top')).toBeGreaterThanOrEqual(8)
      await window.keyboard.press('Escape')
      await window.keyboard.press('Escape')
    }
    await finish(launched)
  })

  // ---- AC-3 ------------------------------------------------------------------------------

  // Catches: a limit of 5 or more words or of 81 characters, an enabled button or a working D beyond the limits, a
  // wrong disabled title, a button or D on no selection, an area selection or a selected highlight, D typed into
  // go-to or a note swallowed, D with Ctrl/Alt/Meta, while modalOpen, or behind the link question, Shift+D not acting
  // as D, case-sensitive lookup (`Run`), a missing or wrong "Form of" line, a "Form of" line for a word that has its
  // own entry (`running`).
  test('F036_AC3_limitsAndWordForms', async () => {
    test.setTimeout(480_000)
    const launched = await launchBook()
    const { window, app } = launched

    // No selection: no button, D does nothing.
    await window.keyboard.press('d')
    await expectNoPopup(launched, 'D with nothing selected')
    await expect(meaningButton(window)).toHaveCount(0)

    // 5 words: disabled, with its title; D does nothing.
    const five = await selectByDrag(window, 2, 'alpha bravo charlie delta echo')
    expect(five.split(' ').length).toBe(5)
    await expect(meaningButton(window)).toBeDisabled()
    await expect(meaningButton(window)).toHaveAttribute('title', MEANING_TOO_MANY)
    await window.keyboard.press('d')
    await expectNoPopup(launched, 'D on 5 words')
    // over 80 characters (4 words over two lines, 94 characters). Clear the 5-word selection and its pill first, so the
    // drag does not start under the pill.
    await window.keyboard.press('Escape')
    await expect(meaningButton(window)).toHaveCount(0)
    const long = await selectAcrossLines(window, 2, LONG_FIRST, LONG_LAST)
    expect(long.split(' ').length).toBe(4)
    expect(long.length).toBeGreaterThan(80)
    await expect(meaningButton(window)).toBeDisabled()
    await expect(meaningButton(window)).toHaveAttribute('title', MEANING_TOO_MANY)
    await window.keyboard.press('d')
    await expectNoPopup(launched, 'D over 80 characters')
    // 4 words is the largest that works (no entry for it, but the popup opens): Shift+D acts as D
    const four = await selectByDrag(window, 2, 'alpha bravo charlie delta')
    expect(four.split(' ').length).toBe(4)
    await expect(meaningButton(window)).toBeEnabled()
    await window.keyboard.press('Shift+D')
    await expectPopup(launched, 'Shift+D with 4 words')
    await expect(popupOf(window)).toContainText(noEntryText(four))
    await window.keyboard.press('Escape')
    await window.keyboard.press('Escape')

    // Ctrl, Alt or Meta held: nothing.
    await selectByDrag(window, 2, 'run')
    const opens = await meaningOpens(app)
    for (const combo of ['Control+d', 'Alt+d', 'Meta+d']) await window.keyboard.press(combo)
    await expectNoPopup(launched, 'D with Ctrl, Alt or Meta', opens)

    // modalOpen: nothing; then it works again.
    await setModalOpen(window, true)
    await window.keyboard.press('d')
    await expectNoPopup(launched, 'D while modalOpen', opens)
    await setModalOpen(window, false)

    // Focus in go-to-page: D types as normal.
    await window.keyboard.press('Control+g')
    await expect(goToInput(window)).toBeFocused()
    await window.keyboard.press('d')
    await expect(goToInput(window)).toHaveValue('d')
    await expectNoPopup(launched, 'D in go-to-page', opens)
    await goToInput(window).fill('')
    await window.evaluate(`document.activeElement && document.activeElement.blur()`)

    // The link question open: nothing (also real input sent into the main window); closed again: D works.
    await selectByDrag(window, 2, 'run')
    expect(await pageOpenExternal(window, 'https://example.com/')).toBe('shown')
    await expectDialogOpen(app, 'https://example.com/')
    await window.keyboard.press('d')
    await app.evaluate(({ BrowserWindow }) => {
      const contents = BrowserWindow.getAllWindows()[0].webContents
      contents.sendInputEvent({ type: 'keyDown', keyCode: 'D' })
      contents.sendInputEvent({ type: 'keyUp', keyCode: 'D' })
    })
    await expectNoPopup(launched, 'D while the link question is open', opens)
    await sendLinkDialogInput(app, 'click-cancel')
    await expectDialogClosed(app)
    await selectByRange(window, 2, 'run')
    await window.keyboard.press('d')
    await expectPopup(launched, 'D after the question closed')
    await window.keyboard.press('Escape')
    await window.keyboard.press('Escape')

    // Word forms.
    const forms: Array<{ word: string; head: string; formOf: string | null }> = [
      { word: 'Run', head: 'run', formOf: null },
      { word: 'children', head: 'child', formOf: 'child' },
      { word: 'walked', head: 'walk', formOf: 'walk' },
      { word: 'running', head: 'running', formOf: null }
    ]
    for (const form of forms) {
      await selectByDrag(window, 2, form.word)
      await window.keyboard.press('d')
      await expectPopup(launched, `the popup for ${form.word}`)
      await expect(headword(window), form.word).toHaveText(form.head)
      if (form.formOf === null) await expect(formOfLine(window), `${form.word}: no Form of`).toHaveCount(0)
      else await expect(formOfLine(window), `${form.word}: Form of`).toHaveText(`Form of "${form.formOf}"`)
      expect(await senseItems(window).count(), `${form.word}: senses`).toBeGreaterThan(0)
      await window.keyboard.press('Escape')
      await window.keyboard.press('Escape')
    }

    // A text highlight that is only selected (the selection is the highlight): no button, D does nothing.
    await highlightText(window, 2, 'alpha bravo', 'key')
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).not.toBeNull()
    await expect(meaningButton(window)).toHaveCount(0)
    const afterForms = await meaningOpens(app)
    await window.keyboard.press('d')
    await expectNoPopup(launched, 'D with only a highlight selected', afterForms)
    // Focus in a note: D types as normal.
    const id = (await highlightBoxes(window, 2))[0].id
    await selectHighlight(window, 2, id)
    await addNoteButton(window).click()
    await expect(noteBox(window)).toBeFocused()
    await window.keyboard.press('d')
    await expect(noteBox(window)).toHaveValue('d')
    await expectNoPopup(launched, 'D in a note', afterForms)
    await window.keyboard.press('Escape')

    await finish(launched)
  })

  // Catches: a Meaning button on an area selection (it has no text), D opening a popup for it.
  test('F036_AC3_areaSelectionHasNoMeaning', async () => {
    test.setTimeout(180_000)
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, generated(SCANNED), { page: 2 })
    await expectShown(window, [2, 3])
    await waitAreaTools(window, [2, 3])
    await dragAc1(window, 2)
    await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('area')
    await expect(highlightButton(window), 'the area pill is there').toBeVisible()
    await expect(meaningButton(window)).toHaveCount(0)
    await window.keyboard.press('d')
    await expectNoPopup(launched, 'D on an area selection')
    await finish(launched)
  })

  // ---- AC-4 ------------------------------------------------------------------------------

  // Catches: no "No entry" line (or a wrong one), no web link in a state, a link that searches the headword instead of
  // the selection or does not close the popup or calls twice, a number looked up as a word, a book view that changes, an
  // unreadable index that leaves no message (or throws), no log line (or two, or one with the text), an error that stops
  // paging, zoom or highlighting.
  test('F036_AC4_noEntryErrorAndWebLink', async () => {
    test.setTimeout(480_000)
    const launched = await launchBook()
    const { window, app } = launched
    const view = async () => ({ zoom: await getZoom(window), shown: await shownPages(window) })
    const before = await view()

    // found: the link searches the selection's text and closes the popup
    await selectByDrag(window, 2, 'run')
    await window.keyboard.press('d')
    await expectPopup(launched)
    await expect(searchLink(window)).toBeVisible()
    await searchLink(window).click()
    await expectOpened(launched, [GOOGLE + 'run'])
    await expect(popupOf(window), 'the link closes the popup').toHaveCount(0)
    await pastRateLimit()

    // no entry
    await selectByDrag(window, 2, 'florbish')
    await window.keyboard.press('d')
    await expectPopup(launched)
    await expect(popupOf(window)).toContainText(noEntryText('florbish'))
    await expect(senseItems(window)).toHaveCount(0)
    expect(await view(), 'the book view is unchanged').toEqual(before)
    await expect(searchLink(window)).toBeVisible()
    await searchLink(window).click()
    await expectOpened(launched, [GOOGLE + 'run', GOOGLE + 'florbish'])
    await expect(popupOf(window)).toHaveCount(0)
    await pastRateLimit()

    // a number: the same state
    await selectByDrag(window, 2, '12345')
    await window.keyboard.press('d')
    await expectPopup(launched)
    await expect(popupOf(window)).toContainText(noEntryText('12345'))
    await expect(searchLink(window)).toBeVisible()
    await window.keyboard.press('Escape')
    await window.keyboard.press('Escape')

    // the index can't be read
    await setMeaningUnreadable(app, true)
    await selectByDrag(window, 2, 'xylophone')
    await window.keyboard.press('d')
    await expectPopup(launched)
    await expect(popupOf(window)).toContainText(MEANING_UNREADABLE)
    await expect(searchLink(window)).toBeVisible()
    await expect.poll(async () => (await logLines(launched, '[meaning] unreadable')).length, { timeout: 10_000 }).toBe(1)
    expect(await logText(launched), 'the log never holds the text').not.toContain('xylophone')
    // paging, zoom and highlighting keep working
    await window.keyboard.press('Escape')
    await expect(popupOf(window)).toHaveCount(0)
    await window.keyboard.press('h')
    await expect.poll(async () => (await highlightBoxes(window, 2)).length, { timeout: 15_000 }).toBe(1)
    await window.keyboard.press('Escape')
    await window.keyboard.press(forwardKey('ltr'))
    await expect
      .poll(async () => (await shownPages(window)).map((p) => p.page), { timeout: 15_000 })
      .not.toEqual(before.shown.map((p) => p.page))
    await window.keyboard.press(backKey('ltr'))
    await expectShown(window, [2, 3])
    await clickZoom(window, 'Zoom in')
    await expect.poll(async () => (await getZoom(window)).percent).not.toEqual(before.zoom.percent)
    await clickZoom(window, 'Fit spread')
    await waitTextLayers(window, [2, 3])
    // the link in the error state
    await pastRateLimit()
    await selectByDrag(window, 2, 'xylophone')
    await window.keyboard.press('d')
    await expectPopup(launched)
    await expect(popupOf(window)).toContainText(MEANING_UNREADABLE)
    await searchLink(window).click()
    await expectOpened(launched, [GOOGLE + 'run', GOOGLE + 'florbish', GOOGLE + 'xylophone'])
    await expect(popupOf(window)).toHaveCount(0)
    await finish(launched)
  })

  // ---- AC-5 ------------------------------------------------------------------------------

  // Catches: an index opened at app start or when the book opens or a word is selected (count above 0 before the first
  // lookup), one that is re-opened per lookup (count above 1 after 50).
  test('F036_AC5_neverOpenedUntilFirstLookup', async () => {
    test.setTimeout(240_000)
    const launched = await launchBook()
    const { window, app } = launched
    expect(await meaningOpens(app), 'a book is open').toBe(0)
    await selectByDrag(window, 2, 'run')
    await sleep(500)
    expect(await meaningOpens(app), 'selecting never opens the index').toBe(0)
    await window.keyboard.press('Escape')
    await window.keyboard.press(forwardKey('ltr'))
    await window.keyboard.press(backKey('ltr'))
    await sleep(500)
    expect(await meaningOpens(app), 'paging never opens the index').toBe(0)

    await setCurrentPage(window, 2)
    await expectShown(window, [2, 3])
    await waitTextLayers(window, [2, 3])
    await selectByDrag(window, 2, 'run')
    await window.keyboard.press('d')
    await expectPopup(launched)
    expect(await meaningOpens(app), 'the first lookup opens it once').toBe(1)

    const made = Array.from({ length: 50 }, (_, i) => `w${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}x${'abcdefghij'[i % 10]}`)
    const words = ['walk', 'child', 'running', 'xylophone', 'book', ...made].slice(0, 50)
    expect(new Set(words).size, '50 different words').toBe(50)
    for (const word of words) {
      const result = await pageLookup(window, word)
      expect('ok' in result, `lookup of ${word} resolves`).toBe(true)
    }
    expect(await meaningOpens(app), 'still opened once after 50 lookups of different words').toBe(1)
    await finish(launched)
  })

  // ---- AC-6 ------------------------------------------------------------------------------

  // Catches: a handler that checks only some argument types, no length or word limit, a second argument ignored, a log line
  // that holds the text, a call that reads the index before the checks (open count above 0), a handler that trusts any sender
  // (the link-question view).
  test('F036_AC6_refusedPageCallsAndSender', async () => {
    test.setTimeout(180_000)
    const launched = await session.launch()
    const { window, app } = launched
    expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
    const secret = 'zebra-secret-phrase'
    const junk: unknown[][] = [
      [5],
      [{ text: secret }],
      [null],
      [''],
      ['   \n '],
      [secret + 'a'.repeat(80)],
      [`${secret} two three four five`],
      [secret, 'extra'],
      []
    ]
    for (const args of junk) {
      expect(await pageLookup(window, ...args), JSON.stringify(args).slice(0, 40)).toEqual({ rejected: true })
    }
    expect(await meaningOpens(app), 'refused calls open nothing').toBe(0)
    await expect
      .poll(async () => (await logLines(launched, '[meaning] rejected')).length, { timeout: 10_000 })
      .toBe(junk.length)
    expect(await logText(launched), 'the log never holds the text').not.toContain(secret)

    // The link-question view has no way to look a word up.
    expect(await pageOpenExternal(window, 'https://example.com/')).toBe('shown')
    await expectDialogOpen(app, 'https://example.com/')
    const fromView = await linkDialogRun<string>(
      app,
      `(async () => { try { const api = window.bookReader; if (!api || typeof api.lookupMeaning !== 'function') return 'no-api'; await api.lookupMeaning('run'); return 'answered' } catch (e) { return 'rejected' } })()`
    )
    expect(['no-api', 'rejected']).toContain(fromView)
    expect(await meaningOpens(app), 'the question view read nothing').toBe(0)
    await sendLinkDialogInput(app, 'click-cancel')
    await expectDialogClosed(app)

    // A valid call from the main page answers with data only.
    const answer = await pageLookup(window, 'run')
    expect(answer).toMatchObject({ ok: { status: 'found', headword: 'run' } })
    const found = (answer as { ok: { senses: Array<Record<string, unknown>> } }).ok
    expect(found.senses.length).toBeGreaterThan(0)
    expect(found.senses.length).toBeLessThanOrEqual(12)
    for (const sense of found.senses) {
      expect(typeof sense.pos).toBe('string')
      expect(typeof sense.gloss).toBe('string')
      expect(sense.example === null || typeof sense.example === 'string').toBe(true)
    }
    expect(await meaningOpens(app)).toBe(1)
    expect(await pageLookup(window, 'florbish')).toEqual({ ok: { status: 'none' } })
    await finish(launched)
  })

  // ---- AC-7 ------------------------------------------------------------------------------

  // Catches: text below 4.5:1 in any theme, a colour that is not an existing token (the card is --surface with a
  // --border border, text --text, the credit --text-muted), a card wider than 360 px or higher than 320 px (or the window
  // minus 16), a long result that grows past the cap instead of scrolling inside the card, a different layout per direction.
  for (const theme of THEME_NAMES) {
    test(`F036_AC7_looks_${theme.toLowerCase()}`, async () => {
      test.setTimeout(300_000)
      const userDataDir = await makeUserDataDir()
      session.track(userDataDir)
      await writeSettingsFile(userDataDir, { schemaVersion: 1, theme: theme.toLowerCase(), ocr: 'off' })
      const launched = await launchBook({ userDataDir })
      const { window } = launched
      await expect.poll(() => htmlTheme(window)).toBe(theme.toLowerCase())

      for (const direction of ['ltr', 'rtl'] as const) {
        if (direction === 'rtl') {
          await setDirection(window, 'rtl')
          await waitTextLayers(window, [2, 3])
        }
        const where = `${theme} ${direction}`
        await selectByDrag(window, 2, 'run')
        await window.keyboard.press('d')
        await expectPopup(launched)

        // contrast of every kind of text, from the colours the page computes
        const palette = (await window.evaluate(`(() => {
          const rgba = (css) => {
            const c = document.createElement('canvas'); c.width = c.height = 1
            const x = c.getContext('2d'); x.clearRect(0, 0, 1, 1); x.fillStyle = css; x.fillRect(0, 0, 1, 1)
            return Array.from(x.getImageData(0, 0, 1, 1).data)
          }
          const popup = document.querySelector('[role="region"][aria-label^="Meaning of"]')
          const bg = getComputedStyle(popup).backgroundColor
          const item = (el, name) => el ? { name, color: rgba(getComputedStyle(el).color), css: getComputedStyle(el).color } : null
          const link = Array.from(popup.querySelectorAll('button, a')).find((el) => (el.textContent || '').trim() === 'Search the web')
          const items = [
            item(popup.querySelector('[data-testid="meaning-headword"]'), 'headword'),
            item(popup.querySelector('[data-testid="meaning-pos"]'), 'part of speech'),
            item(popup.querySelector('[data-testid="meaning-gloss"]'), 'definition'),
            item(popup.querySelector('[data-testid="meaning-example"]'), 'example'),
            item(popup.querySelector('[data-testid="meaning-credit"]'), 'credit'),
            item(link, 'search link')
          ].filter(Boolean)
          const style = getComputedStyle(popup)
          return { bg: rgba(bg), bgCss: bg, borderCss: style.borderTopColor, borderWidth: style.borderTopWidth, items }
        })()`)) as {
          bg: number[]
          bgCss: string
          borderCss: string
          borderWidth: string
          items: Array<{ name: string; color: number[]; css: string }>
        }
        expect(palette.bg[3], `${where}: the card is opaque`).toBe(255)
        const names = palette.items.map((i) => i.name)
        for (const required of ['headword', 'part of speech', 'definition', 'credit', 'search link']) {
          expect(names, `${where}: ${required} is drawn`).toContain(required)
        }
        const bgLuminance = relativeLuminance(palette.bg[0], palette.bg[1], palette.bg[2])
        for (const item of palette.items) {
          const ratio = contrastRatio(relativeLuminance(item.color[0], item.color[1], item.color[2]), bgLuminance)
          expect(ratio, `${where}: ${item.name} contrast ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
        }
        // existing tokens only
        expect(palette.bgCss, `${where}: the card is --surface`).toBe(await tokenValue(window, 'backgroundColor', '--surface'))
        expect(palette.borderWidth, `${where}: the card has a border`).not.toBe('0px')
        expect(palette.borderCss, `${where}: the border is --border`).toBe(await tokenValue(window, 'color', '--border'))
        const colourOf = (name: string) => palette.items.find((i) => i.name === name)?.css
        expect(colourOf('headword'), `${where}: headword is --text`).toBe(await tokenValue(window, 'color', '--text'))
        expect(colourOf('credit'), `${where}: the credit is --text-muted`).toBe(await tokenValue(window, 'color', '--text-muted'))
        const ownToken = await window.evaluate(
          `Array.from(document.styleSheets).some((s) => { try { return Array.from(s.cssRules).some((r) => /--meaning/.test(r.cssText)) } catch { return false } })`
        )
        expect(ownToken, `${where}: no token of its own`).toBe(false)

        // size: at most 360 x 320 (or the window height minus 16), and long text scrolls inside the card
        await showMore(window).click()
        const size = (await window.evaluate(`(() => {
          const popup = document.querySelector('[role="region"][aria-label^="Meaning of"]')
          const r = popup.getBoundingClientRect()
          const scrollers = [popup, ...popup.querySelectorAll('*')].filter((el) => el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY))
          return { width: r.width, height: r.height, scrolls: scrollers.length, innerHeight: window.innerHeight }
        })()`)) as { width: number; height: number; scrolls: number; innerHeight: number }
        expect(size.width, `${where}: width`).toBeLessThanOrEqual(360.5)
        expect(size.height, `${where}: height`).toBeLessThanOrEqual(Math.min(320, size.innerHeight - 16) + 0.5)
        expect(size.scrolls, `${where}: 12 senses scroll inside the card`).toBeGreaterThan(0)
        await window.keyboard.press('Escape')
        await window.keyboard.press('Escape')
      }
      await finish(launched)
    })
  }

  // Catches: a popup that is not next in the Tab order after the pill (or one with a focus trap), a wrong order, "Show more" or
  // the close button not focusable, a Close by Enter or Space that leaves focus nowhere, an Escape inside the popup that does
  // not close it or does not return focus to "Meaning", text that can't be selected or copied, a copy that closes the popup.
  test('F036_AC7_tabOrderFocusReturnAndCopy', async () => {
    test.setTimeout(300_000)
    const launched = await launchBook()
    const { window, app } = launched

    // D with the focus on the pill's Meaning button (a focused button keeps only Space and Enter).
    await selectByDrag(window, 2, 'run')
    await meaningButton(window).focus()
    await window.keyboard.press('d')
    await expectPopup(launched)
    await expect(meaningButton(window), 'D does not take the focus').toBeFocused()

    // Tab from the pill's last button: Show more, Search the web, Close; then on out of the popup (no trap).
    await window.keyboard.press('Tab')
    await expect(showMore(window)).toBeFocused()
    await window.keyboard.press('Tab')
    await expect(searchLink(window)).toBeFocused()
    await window.keyboard.press('Tab')
    await expect(closeButton(window)).toBeFocused()
    await window.keyboard.press('Tab')
    expect(
      await window.evaluate(`!!document.activeElement && !document.activeElement.closest('[role="region"][aria-label^="Meaning of"]')`),
      'Tab leaves the popup'
    ).toBe(true)

    // Enter on Close: closes, focus back on Meaning.
    await closeButton(window).focus()
    await window.keyboard.press('Enter')
    await expect(popupOf(window)).toHaveCount(0)
    await expect(meaningButton(window)).toBeFocused()
    // Space on Close.
    await window.keyboard.press('d')
    await expectPopup(launched)
    await closeButton(window).focus()
    await window.keyboard.press('Space')
    await expect(popupOf(window)).toHaveCount(0)
    await expect(meaningButton(window)).toBeFocused()
    // Escape with the focus inside the popup closes it and the selection stays.
    await window.keyboard.press('d')
    await expectPopup(launched)
    await searchLink(window).focus()
    await window.keyboard.press('Escape')
    await expect(popupOf(window)).toHaveCount(0)
    await expect(meaningButton(window)).toBeFocused()
    expect((await getHighlightSelection(window)).selection, 'Escape closed only the popup').toBe('text')

    // The popup's text can be selected and copied, and doing so does not close it.
    await window.keyboard.press('d')
    await expectPopup(launched)
    await app.evaluate(({ clipboard }) => clipboard.writeText('sentinel-before-copy'))
    const gloss = senseItems(window).first().getByTestId('meaning-gloss')
    await gloss.dblclick({ position: { x: 30, y: 8 } }) // on the second word: the middle of the box is a space in Margin
    const selected = (await window.evaluate(`String(window.getSelection())`)) as string
    expect(selected.trim().length, 'a word of the definition is selected').toBeGreaterThan(0)
    expect(await gloss.innerText(), 'the selection is part of the definition').toContain(selected.trim())
    await window.keyboard.press('Control+c')
    await expect
      .poll(() => app.evaluate(({ clipboard }) => clipboard.readText()), { message: 'Ctrl+C copies the popup text' })
      .toBe(selected)
    await sleep(300)
    await expect(popupOf(window), 'copying does not close the popup').toBeVisible()
    await finish(launched)
  })
})
