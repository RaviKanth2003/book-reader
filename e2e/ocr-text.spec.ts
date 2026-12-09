// F-020: text features on recognized scanned pages: the OCR text layer (select, H, Ctrl+C, notes),
// the tool rule (word drag = text, elsewhere = area), search over OCR words and its notes, markup
// words as text only, and F-029's linked pairs across OCR pages.
// Fixtures: ocr-text.pdf (4 scanned pages, S1..S4), mixed-scanned.pdf (pages 3, 4, 6 are images),
// scanned.pdf. Every test that needs recognition seeds ocr: 'auto' itself.
import { expect, test, type Page } from '@playwright/test'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { areaSelection, cursorAt, pointAt, savedHighlights, waitAreaTools, dragFractions } from './helpers/area-highlighter'
import { expectNoPageErrors, expectShown } from './helpers/book-spread'
import { generated } from './helpers/fixtures'
import { getHighlights, UUID_V4, settledHighlights } from './helpers/highlights'
import { bookIdentity } from './helpers/highlights-file'
import { noteEditor } from './helpers/highlight-notes'
import { hookRows, openPanel } from './helpers/highlights-panel'
import { logText, makeUserDataDir, requests, type LaunchedApp } from './helpers/launch'
import { openPath, setCurrentPage, toastTexts } from './helpers/open-book'
import { cer, holdOcr, ocrBookFolder, ocrFolder, ocrState, sentences, waitOcrDone } from './helpers/ocr'
import {
  clearClipboard,
  highlightOcrText,
  inkSpot,
  lastTextSpanBox,
  ocrLayerCount,
  ocrLayerText,
  ocrWordBoxes,
  readClipboard,
  waitOcrLayer,
  waitOcrLayerBoxes
} from './helpers/ocr-text'
import {
  SCANNED_ONLY_AUTO_SENTENCE,
  SCANNED_ONLY_OFF_SENTENCE,
  countText,
  currentMarkPage,
  offNote,
  openSearch,
  searchBox,
  searchMarkBoxes,
  searchNote,
  stepAround,
  typeQuery,
  unreadNote,
  waitSearchDone
} from './helpers/search'
import { chooseSetting, openSettingsWithButton, settingsClose, settingsDialog } from './helpers/settings'
import {
  centerOf,
  deleteButton,
  deletedToasts,
  dragBetween,
  dragPoints,
  domSelectionText,
  edgeDiff,
  expectBoxClose,
  getHighlightSelection,
  highlightBoxes,
  highlightSession,
  highlightTextSpec,
  openBookAt,
  outlines,
  pageRect,
  undoButton,
  union
} from './helpers/text-highlighter'
import { nextFrames } from './helpers/zoom'

const OCR_TEXT = 'ocr-text.pdf'
const MIXED = 'mixed-scanned.pdf'
const SCANNED = 'scanned.pdf'
const DIRECTIONS = ['ltr', 'rtl'] as const
const GROUP = 'Read text on scanned pages' as const
const CER_LIMIT = 0.02

type Rect4 = readonly number[]

test.describe('text features on scanned pages', () => {
  const session = highlightSession()
  test.afterEach(() => session.cleanup())

  async function finish(launched: LaunchedApp): Promise<void> {
    expect((await requests(launched.app)).blocked).toEqual([])
    await expectNoPageErrors(launched)
  }

  /** Every coordinate of `got` is within `tol` PDF units of `want`. */
  function expectRectNear(got: unknown, want: Rect4, tol: number, what: string): void {
    expect(Array.isArray(got), `${what}: a rect`).toBe(true)
    const rect = got as number[]
    for (let i = 0; i < 4; i++) {
      expect(Math.abs(rect[i] - want[i]), `${what}: coordinate ${i} is ${rect[i]}, want ${want[i]}`).toBeLessThanOrEqual(tol)
    }
  }

  // ---- AC-1 ------------------------------------------------------------------------------

  // Wrong implementation each check catches (F020 AC-1):
  //   Ctrl+C text           an OCR layer that isn't selectable (user-select none) or has no space nodes ("quickbrown")
  //   one text item, page 2 a layer without F-008's .textLayer marker (H does nothing), or text with words run together
  //   boxes within 1 px     span boxes taller than the line band, or a wrong scaleX / top (drawn boxes drift from the glyph run)
  //   rect within 4 units   a layer whose spans ignore the page's origin or scale (rect lands elsewhere)
  //   selected after H      the new highlight is not selected, or the DOM selection stays (ADV-25)
  //   N opens its note      focus left in a state where N is ignored
  //   S2 -> 2 rects         one rect per word, or one rect for both lines
  //   S4 on page 4          a layout that ignores /Rotate 90
  //   relaunch, ocr\ gone   a highlight that is positioned from the OCR layer instead of its own rects
  test('F020_AC1_highlightCopyRotateRestart_bothDirections', async () => {
    test.setTimeout(480_000)
    const { S1, S2, S4 } = await sentences()
    const path = generated(OCR_TEXT)

    for (const direction of DIRECTIONS) {
      const label = direction
      const launched = await session.launch({ ocr: 'auto' })
      const { window, app } = launched
      await openBookAt(launched, path, { page: 2, direction })
      await waitOcrDone(window, 4, 150_000)
      await expectShown(window, [2, 3])
      await waitOcrLayer(window, [2, 3])

      // Ctrl+C with S1 selected puts that text on the clipboard.
      const s1Boxes = await waitOcrLayerBoxes(window, 2, S1.text)
      await dragBetween(window, { page: 2, box: s1Boxes[0] }, { page: 2, box: s1Boxes[s1Boxes.length - 1] })
      await expect.poll(async () => (await getHighlightSelection(window)).selection, { message: `${label}: a text selection` }).toBe('text')
      await clearClipboard(app)
      await window.keyboard.press('Control+c')
      await expect.poll(() => readClipboard(app), { message: `${label}: the clipboard` }).not.toBe('')
      expect(cer(await readClipboard(app), S1.text), `${label}: clipboard vs S1`).toBeLessThanOrEqual(CER_LIMIT)

      // H on that selection: one text highlight on page 2.
      await window.keyboard.press('h')
      await expect.poll(async () => (await highlightBoxes(window, 2)).length, { timeout: 15_000 }).toBe(1)
      await expect.poll(async () => (await savedHighlights(launched, path)).length, { timeout: 15_000 }).toBe(1)
      const saved1 = (await savedHighlights(launched, path))[0]
      expect(saved1).toMatchObject({ kind: 'text', page: 2 })
      expect(cer(String(saved1['text']), S1.text), `${label}: S1 text`).toBeLessThanOrEqual(CER_LIMIT)
      expectRectNear((saved1['rects'] as number[][])[0], S1.lines[0].box, 4, `${label}: S1 stored rect`)
      const drawn1 = (await highlightBoxes(window, 2))[0]
      expect(drawn1.rects.length, `${label}: S1 drawn rects`).toBe(s1Boxes.length)
      expectBoxClose(union(drawn1.rects), union(s1Boxes), 1, `${label}: S1 drawn vs OCR layer`)
      for (let i = 0; i < s1Boxes.length; i++) {
        expect(edgeDiff(drawn1.rects[i], s1Boxes[i]), `${label}: S1 box ${i}`).toBeLessThanOrEqual(1)
      }

      // ADV-25: the selection is cleared, the new highlight is selected, N opens its note with no click.
      expect(await domSelectionText(window), `${label}: no DOM selection after H`).toBe('')
      await expect.poll(async () => (await getHighlightSelection(window)).selectedId, { message: `${label}: selected after H` }).toBe(String(saved1['id']))
      await window.keyboard.press('n')
      await expect(noteEditor(window), `${label}: N opens the note`).toBeVisible()
      await window.keyboard.press('Escape')
      await expect(noteEditor(window)).toBeHidden()

      // S2: two lines, two rects.
      await highlightOcrText(window, 2, S2.text)
      await expect.poll(async () => (await savedHighlights(launched, path)).length, { timeout: 15_000 }).toBe(2)
      const s2 = (await savedHighlights(launched, path)).find((item) => item['id'] !== saved1['id'])!
      expect(cer(String(s2['text']), S2.text), `${label}: S2 text`).toBeLessThanOrEqual(CER_LIMIT)
      const s2Rects = s2['rects'] as number[][]
      expect(s2Rects, `${label}: S2 has 2 stored rects`).toHaveLength(2)
      expectRectNear(s2Rects[0], S2.lines[0].box, 4, `${label}: S2 line 1`)
      expectRectNear(s2Rects[1], S2.lines[1].box, 4, `${label}: S2 line 2`)
      const drawn2 = (await highlightBoxes(window, 2)).find((h) => h.id === String(s2['id']))
      expect(drawn2?.rects, `${label}: S2 drawn as 2 rects`).toHaveLength(2)

      // S4 on the /Rotate 90 page 4 works the same.
      await setCurrentPage(window, 4)
      await waitOcrLayer(window, [4])
      await highlightOcrText(window, 4, S4.text)
      await expect.poll(async () => (await savedHighlights(launched, path)).length, { timeout: 15_000 }).toBe(3)
      const s4 = (await savedHighlights(launched, path)).find((item) => item['page'] === 4)!
      expect(s4['kind']).toBe('text')
      expect(cer(String(s4['text']), S4.text), `${label}: S4 text`).toBeLessThanOrEqual(CER_LIMIT)
      expectRectNear((s4['rects'] as number[][])[0], S4.lines[0].box, 4, `${label}: S4 stored rect`)

      // Restart with ocr\ deleted: page 2's highlights are drawn in the same place before OCR runs again.
      await setCurrentPage(window, 2)
      await expectShown(window, [2, 3])
      const before = await highlightBoxes(window, 2)
      expect(before).toHaveLength(2)
      await finish(launched)
      await launched.close({ keepUserData: true })
      await rm(ocrFolder(launched.userDataDir), { recursive: true, force: true })
      const second = await session.launch({ userDataDir: launched.userDataDir, ocr: 'auto' })
      await holdOcr(second.window, true)
      await openBookAt(second, path, { page: 2, direction })
      await settledHighlights(second.window)
      await expect.poll(async () => (await highlightBoxes(second.window, 2)).length, { timeout: 20_000 }).toBe(2)
      const after = await highlightBoxes(second.window, 2)
      for (const item of before) {
        const same = after.find((h) => h.id === item.id)
        expect(same, `${label}: highlight ${item.id} after the restart`).toBeDefined()
        expectBoxClose(union(same!.rects), union(item.rects), 1, `${label}: highlight after the restart`)
      }
      await finish(second)
      await second.close()
    }
  })

  // ---- AC-2 ------------------------------------------------------------------------------

  // Wrong implementation each check catches (F020 AC-2):
  //   cursor text / crosshair   a layer container with pointer-events auto (text cursor everywhere), or none on words
  //   word drag = text          the area tool still gets the press (an area box, no text)
  //   margin drag = area        a full-page layer that swallows the press and starts a text selection
  //   area highlight kind       H after an area drag stores text, or nothing
  //   click selects highlight   spans that eat the click so the highlight can't be selected
  //   drag across highlight     the highlight selected instead of text (F-008 click-versus-drag rule broken)
  test('F020_AC2_wordDragSelectsMarginDrawsArea', async () => {
    test.setTimeout(300_000)
    const path = generated(MIXED)
    const launched = await session.launch({ ocr: 'auto' })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitOcrDone(window, 3, 150_000)
    await expectShown(window, [2, 3])
    await waitOcrLayer(window, [3])
    await waitAreaTools(window, [3])

    const words = await ocrWordBoxes(window, 3)
    const pageWord = words.find((w) => /^page/i.test(w.text))
    expect(pageWord, 'the OCR layer of page 3 holds the word "Page"').toBeDefined()
    const wordBox = pageWord!.box
    const wordCentre = await centerOf(window, 3, wordBox)
    const rect3 = await pageRect(window, 3)
    const margin = await pointAt(window, 3, [0.5, 0.96])
    expect(await cursorAt(window, wordCentre), 'text cursor over "Page"').toBe('text')
    expect(await cursorAt(window, margin), 'crosshair in the bottom margin').toBe('crosshair')

    // A drag that starts on "Page" selects text and draws no area selection.
    await dragPoints(
      window,
      { x: rect3.x + wordBox.x + 1, y: wordCentre.y },
      { x: rect3.x + wordBox.x + wordBox.width - 1, y: wordCentre.y }
    )
    await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('text')
    expect(await areaSelection(window), 'no area selection after a word drag').toBeNull()
    expect((await domSelectionText(window)).trim().length, 'text is selected').toBeGreaterThan(0)
    await window.keyboard.press('h')
    await expect.poll(async () => (await highlightBoxes(window, 3)).length, { timeout: 15_000 }).toBe(1)
    await expect.poll(async () => (await savedHighlights(launched, path)).length, { timeout: 15_000 }).toBe(1)
    const textHighlight = (await savedHighlights(launched, path))[0]
    expect(textHighlight).toMatchObject({ kind: 'text', page: 3 })

    // A drag that starts in the blank bottom margin draws the area box, selects no text, and H makes an area highlight.
    await dragFractions(window, 3, [0.2, 0.9], [0.6, 0.97])
    await expect.poll(async () => (await areaSelection(window))?.page ?? null).toBe(3)
    expect((await getHighlightSelection(window)).selection).toBe('area')
    expect(await domSelectionText(window), 'no text selected by the area drag').toBe('')
    await window.keyboard.press('h')
    await expect.poll(async () => (await savedHighlights(launched, path)).length, { timeout: 15_000 }).toBe(2)
    expect((await savedHighlights(launched, path)).filter((item) => item['kind'] === 'area')).toHaveLength(1)

    // A click on the highlight over the words selects it.
    const drawn = (await highlightBoxes(window, 3)).find((h) => h.id === String(textHighlight['id']))
    expect(drawn, 'the text highlight is drawn on page 3').toBeDefined()
    const hit = await centerOf(window, 3, union(drawn!.rects))
    await window.mouse.click(hit.x, hit.y)
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(String(textHighlight['id']))

    // A drag that starts on another word and crosses the highlight selects text; the highlight is not selected.
    const highlightBox = union(drawn!.rects)
    const other = (await ocrWordBoxes(window, 3)).find(
      (w) => w.box.x >= highlightBox.x + highlightBox.width && Math.abs(w.box.y - highlightBox.y) < highlightBox.height
    )
    expect(other, 'page 3 has a word to the right of the highlighted one, to start the drag on').toBeDefined()
    const start = await centerOf(window, 3, other!.box)
    await dragPoints(window, start, { x: rect3.x + highlightBox.x - 6, y: start.y })
    await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('text')
    expect((await getHighlightSelection(window)).selectedId, 'the highlight is not selected by a drag').toBeNull()
    expect(await areaSelection(window)).toBeNull()
    await finish(launched)
  })

  // Wrong implementation: a layer that appears only after a page turn (never within 500 ms), a layer
  // that cancels the area drag in progress, or one whose build blocks the drag so no area ever completes.
  test('F020_AC2_layerAppearsDuringAreaDrag', async () => {
    test.setTimeout(240_000)
    const path = generated(MIXED)
    const launched = await session.launch({ ocr: 'auto' })
    const { window } = launched
    await holdOcr(window, true)
    await openBookAt(launched, path, { page: 2 })
    await expectShown(window, [2, 3])
    await waitAreaTools(window, [3])

    // Still being recognized: no layer, F-009's area tool only (crosshair even where the words are).
    expect(await ocrLayerCount(window, 3)).toBe(0)
    const ink = await inkSpot(window, 3)
    const spot = await centerOf(window, 3, ink)
    expect(await cursorAt(window, spot), 'crosshair over the word before its result arrives').toBe('crosshair')

    // An area drag starts in the margin.
    const from = await pointAt(window, 3, [0.2, 0.9])
    const mid = await pointAt(window, 3, [0.35, 0.93])
    const to = await pointAt(window, 3, [0.6, 0.97])
    await window.mouse.move(from.x, from.y)
    await window.mouse.down()
    await window.mouse.move(mid.x, mid.y, { steps: 5 })

    // Release the hold with the button still down; an in-page frame probe times the layer.
    await window.evaluate(`(() => {
      const hook = window.__bookReaderTest
      const base = hook.ocrState().done
      const probe = { doneAt: null, layerAt: null }
      window.__ocrProbe = probe
      const tick = () => {
        const now = performance.now()
        if (probe.doneAt === null && hook.ocrState().done > base) probe.doneAt = now
        if (probe.layerAt === null && document.querySelector('[data-page="3"] [data-testid="ocr-text-layer"] > .endOfContent')) probe.layerAt = now
        if (probe.doneAt === null || probe.layerAt === null) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })()`)
    await holdOcr(window, false)
    await waitOcrLayer(window, [3], 120_000)
    const probe = (await window.evaluate(`window.__ocrProbe`)) as { doneAt: number | null; layerAt: number | null }
    expect(probe.doneAt, 'a result arrived').not.toBeNull()
    expect(probe.layerAt, 'the layer appeared').not.toBeNull()
    expect((probe.layerAt ?? 0) - (probe.doneAt ?? 0), 'the layer appears within 500 ms of the result').toBeLessThanOrEqual(500)

    // The drag in progress still completes as an area drag.
    await window.mouse.move(to.x, to.y, { steps: 8 })
    await window.mouse.up()
    await nextFrames(window)
    const area = await areaSelection(window)
    expect(area?.page, 'the area drag completed on page 3').toBe(3)
    expect(area?.box.width ?? 0).toBeGreaterThan(10)
    expect(await domSelectionText(window), 'no text selected by the drag').toBe('')
    await finish(launched)
  })

  // ---- AC-3 ------------------------------------------------------------------------------

  // Wrong implementation each check catches (F020 AC-3):
  //   "1 of 1" for S2 in capitals   OCR words joined without spaces (S2 never matches), or search that ignores OCR pages
  //   mark within 2 px              marks that don't go through the OCR layer's spans (no .endOfContent: no marks at all)
  //   "page" on 1..6                a runner that skips recognized scanned pages, or reads only the window's pages
  //   no note when all read         a note that still counts recognized pages as skipped
  //   unread note (3)               counting unread pages as "off", or the old "3 scanned pages weren't searched."
  //   worker never started          search that starts OCR (recognitions > 0, workerAlive)
  //   off sentences (3 / only)      the 'off' mode shown with the 'auto' wording, or the F-014 sentence
  test('F020_AC3_searchRecognizedNotesAndOff', async () => {
    test.setTimeout(480_000)
    const { S2 } = await sentences()

    // Launch A: auto, everything recognized.
    const a = await session.launch({ ocr: 'auto' })
    {
      const { window } = a
      await openBookAt(a, generated(OCR_TEXT), { page: 2 })
      await waitOcrDone(window, 4, 150_000)
      await waitOcrLayer(window, [2])
      await openSearch(window)
      await typeQuery(window, S2.text.toUpperCase())
      await waitSearchDone(window)
      await expect.poll(() => countText(window), { timeout: 10_000 }).toBe('1 of 1')
      expect(await currentMarkPage(window)).toBe(2)
      const layerBoxes = await waitOcrLayerBoxes(window, 2, S2.text)
      await expect
        .poll(async () => (await searchMarkBoxes(window)).filter((m) => m.current && m.page === 2).length, {
          message: 'the current mark has boxes on page 2'
        })
        .toBeGreaterThan(0)
      const marks = (await searchMarkBoxes(window)).filter((m) => m.current && m.page === 2)
      expect(marks.length, 'S2 spans two lines').toBe(layerBoxes.length)
      expectBoxClose(union(marks), union(layerBoxes), 2, 'the mark vs the OCR layer boxes of S2')
      await window.keyboard.press('Escape')
      await expect(searchBox(window)).toHaveCount(0)

      await openBookAt(a, generated(MIXED), { page: 1 })
      await waitOcrDone(window, 3, 150_000)
      await openSearch(window)
      await typeQuery(window, 'page')
      const done = await waitSearchDone(window)
      expect(done.count).toBeGreaterThanOrEqual(6)
      expect(done.unreadSkipped + done.offSkipped).toBe(0)
      const pages = new Set<number>([await currentMarkPage(window)])
      for (const page of await stepAround(window, 1, done.count, done.count, done.current)) pages.add(page)
      for (const page of [1, 2, 3, 4, 5, 6]) expect([...pages], `"page" has a match on page ${page}`).toContain(page)
      expect((await searchNote(window).allTextContents()).join('').trim(), 'the box shows no note').toBe('')
      await finish(a)
    }
    await a.close()

    // Launch B: auto, the queue held, so no page is read.
    const b = await session.launch({ ocr: 'auto' })
    {
      const { window } = b
      await holdOcr(window, true)
      await openBookAt(b, generated(MIXED), { page: 1 })
      await openSearch(window)
      await typeQuery(window, 'page')
      const done = await waitSearchDone(window)
      expect(done.unreadSkipped).toBe(3)
      expect(done.offSkipped).toBe(0)
      expect(done.count, 'the text pages are still searched').toBeGreaterThan(0)
      await expect(searchNote(window)).toHaveText(unreadNote(3))
      await window.keyboard.press('Escape')
      await expect(searchBox(window)).toHaveCount(0)

      expect(await openPath(window, generated(SCANNED))).toBe('opened')
      await expectShown(window, [1])
      await openSearch(window)
      await typeQuery(window, 'page')
      const scanned = await waitSearchDone(window)
      expect(scanned.count).toBe(0)
      expect(scanned.unreadSkipped).toBe(6)
      await expect(searchBox(window).getByText(SCANNED_ONLY_AUTO_SENTENCE, { exact: true })).toBeVisible()
      await expect(searchBox(window).getByText("so it can't be searched yet")).toHaveCount(0)
      const state = await ocrState(window)
      expect(state.workerAlive, 'search never starts the worker').toBe(false)
      expect(state.recognitions, 'search never recognizes a page').toBe(0)
      await window.keyboard.press('Escape')
      await expect(searchBox(window)).toHaveCount(0)

      // Off in Settings: the same books say "off".
      await openSettingsWithButton(window)
      await chooseSetting(window, GROUP, 'Off')
      await settingsClose(window).click()
      // The browser returns focus at once, but the dialog's close event (which clears modalOpen)
      // fires a little later; Ctrl+F is ignored until then. Wait for the dialog, then the frames.
      await expect(settingsDialog(window)).toBeHidden()
      await nextFrames(window)
      await openSearch(window)
      await typeQuery(window, 'page')
      const off = await waitSearchDone(window)
      expect(off.offSkipped).toBe(6)
      expect(off.unreadSkipped).toBe(0)
      await expect(searchBox(window).getByText(SCANNED_ONLY_OFF_SENTENCE, { exact: true })).toBeVisible()
      await window.keyboard.press('Escape')
      await expect(searchBox(window)).toHaveCount(0)

      expect(await openPath(window, generated(MIXED))).toBe('opened')
      await expectShown(window, [1])
      await openSearch(window)
      await typeQuery(window, 'page')
      const mixedOff = await waitSearchDone(window)
      expect(mixedOff.offSkipped).toBe(3)
      expect(mixedOff.unreadSkipped).toBe(0)
      await expect(searchNote(window)).toHaveText(offNote(3))
      await finish(b)
    }
  })

  // ---- AC-4 ------------------------------------------------------------------------------

  // Wrong implementation: a layer that sets innerHTML (an img element appears, onerror runs and sets
  // window.__xss), or one that logs the word (main.log or console holds zebra-quartz-7).
  test('F020_AC4_markupWordsStayText', async () => {
    test.setTimeout(240_000)
    const MARKUP = '<img src=x onerror="window.__xss=1">'
    const ZEBRA = 'zebra-quartz-7'
    const path = generated(SCANNED)
    const userDataDir = await makeUserDataDir()
    session.track(userDataDir)
    const identity = await bookIdentity(path)
    const folder = ocrBookFolder(userDataDir, path)
    await mkdir(folder, { recursive: true })
    await writeFile(
      join(folder, 'page-2.json'),
      JSON.stringify({
        format: 1,
        lang: 'eng',
        engine: 'tesseract.js test',
        book: { fingerprint: identity.fingerprint, pageCount: identity.pageCount, fileSize: identity.fileSize },
        page: 2,
        lines: [
          { words: [{ text: MARKUP, rect: [54, 560, 330, 584], conf: 90 }] },
          { words: [{ text: ZEBRA, rect: [54, 520, 200, 544], conf: 90 }] }
        ],
        createdAt: '2026-11-28T10:00:00.000Z'
      }),
      'utf8'
    )

    const launched = await session.launch({ userDataDir, ocr: 'auto' })
    const { window } = launched
    await holdOcr(window, true)
    const imgsBefore = (await window.evaluate(`document.querySelectorAll('img').length`)) as number
    await openBookAt(launched, path, { page: 2 })
    await expectShown(window, [2, 3])
    await waitOcrLayer(window, [2])
    await window.waitForTimeout(500) // an onerror handler would have run by now

    const text = await ocrLayerText(window, 2)
    expect(text).toContain(MARKUP)
    expect(text).toContain(ZEBRA)
    expect(await window.evaluate(`document.querySelectorAll('[data-page="2"] img').length`), 'no img in the page').toBe(0)
    expect(await window.evaluate(`document.querySelectorAll('img').length`), 'the document has no new img').toBe(imgsBefore)
    expect(await window.evaluate(`typeof window.__xss`), 'the markup never ran').toBe('undefined')

    // Highlight and search the word; it never reaches main.log (D10).
    await highlightOcrText(window, 2, ZEBRA)
    await expect.poll(async () => (await savedHighlights(launched, path)).length, { timeout: 15_000 }).toBe(1)
    expect((await savedHighlights(launched, path))[0]).toMatchObject({ kind: 'text', page: 2, text: ZEBRA })
    await openSearch(window)
    await typeQuery(window, ZEBRA)
    await waitSearchDone(window)
    await expect.poll(() => countText(window), { timeout: 10_000 }).toBe('1 of 1')
    await window.waitForTimeout(500)
    expect(await logText(launched)).not.toContain(ZEBRA)
    expect(JSON.stringify(launched.messages)).not.toContain(ZEBRA)
    expect(await window.evaluate(`typeof window.__xss`)).toBe('undefined')
    await finish(launched)
  })

  // ---- AC-5 ------------------------------------------------------------------------------

  /** The page numbers on which a selected-outline is drawn (pages 2 and 3). */
  async function outlinedPages(window: Page): Promise<number[]> {
    const found = new Set<number>()
    for (const outline of await outlines(window).all()) {
      const box = await outline.boundingBox()
      if (box === null) continue
      for (const page of [2, 3]) {
        const rect = await pageRect(window, page)
        const cx = box.x + box.width / 2
        const cy = box.y + box.height / 2
        if (cx >= rect.x && cx <= rect.x + rect.width && cy >= rect.y && cy <= rect.y + rect.height) found.add(page)
      }
    }
    return [...found].sort()
  }

  async function expectPair(launched: LaunchedApp, path: string, joinedWant: string, label: string): Promise<void> {
    await expect.poll(async () => (await savedHighlights(launched, path)).length, { timeout: 15_000 }).toBe(2)
    const saved = await savedHighlights(launched, path)
    const first = saved.find((item) => item['page'] === 2)
    const second = saved.find((item) => item['page'] === 3)
    expect(first, `${label}: an item on page 2`).toMatchObject({ kind: 'text' })
    expect(second, `${label}: an item on page 3`).toMatchObject({ kind: 'text' })
    expect(String(first?.['groupId']), `${label}: groupId`).toMatch(UUID_V4)
    expect(second?.['groupId'], `${label}: same groupId`).toBe(first?.['groupId'])
    expect(
      cer(`${String(first?.['text'])} ${String(second?.['text'])}`, joinedWant),
      `${label}: the two texts joined with one space`
    ).toBeLessThanOrEqual(CER_LIMIT)
  }

  // Wrong implementation each check catches (F020 AC-5):
  //   two kind:'text' items, one groupId   a selection read from one layer only (second page lost), or main not told it is a pair
  //   one panel row "Pages 2-3"            two separate highlights (no groupId)
  //   both selected after H                only one half selected (ADV-25 for pairs)
  //   Delete straight after H removes both focus or selection lost after H, or only one half deleted
  //   one Undo restores both               Undo bringing back one half
  //   both directions                      layer order in the DOM that follows left-to-right instead of page order in RTL
  test('F020_AC5_crossPagePairs_bothDirections', async () => {
    test.setTimeout(480_000)
    const spec = await highlightTextSpec()
    const { S3 } = spec.sentences
    const [part1, part2] = S3.lines
    const path = generated(OCR_TEXT)

    for (const direction of DIRECTIONS) {
      const launched = await session.launch({ ocr: 'auto' })
      const { window } = launched
      await openBookAt(launched, path, { page: 2, direction })
      await waitOcrDone(window, 4, 150_000)
      await expectShown(window, [2, 3])
      await waitOcrLayer(window, [2, 3])
      // panelRows is empty while the panel is closed; open it by key (no click)
      await openPanel(window, 'key')
      await waitOcrLayer(window, [2, 3])

      const first = await waitOcrLayerBoxes(window, 2, part1.text)
      const second = await waitOcrLayerBoxes(window, 3, part2.text)
      await dragBetween(window, { page: 2, box: first[0] }, { page: 3, box: second[second.length - 1] })
      await expect.poll(async () => (await getHighlightSelection(window)).selection, { message: `${direction}: a text selection` }).toBe('text')
      await window.keyboard.press('h')
      await expectPair(launched, path, S3.text, direction)

      // one row "Pages 2–3", both halves selected after H
      await expect.poll(async () => (await hookRows(window)).length).toBe(1)
      const row = (await hookRows(window))[0]
      expect(row.label).toBe('Pages 2–3')
      expect(row.ids).toHaveLength(2)
      await expect
        .poll(async () => row.ids.includes((await getHighlightSelection(window)).selectedId ?? ''), { message: `${direction}: the pair is selected` })
        .toBe(true)
      await expect.poll(() => outlinedPages(window), { message: `${direction}: outlines on both pages` }).toEqual([2, 3])
      expect(await domSelectionText(window), `${direction}: no DOM selection after H`).toBe('')

      // Delete straight after H, with no click, removes both; one Undo restores both.
      await window.keyboard.press('Delete')
      await expect.poll(async () => (await savedHighlights(launched, path)).length, { timeout: 15_000 }).toBe(0)
      await expect.poll(async () => (await getHighlights(window)).highlights.length).toBe(0)
      expect(await deletedToasts(window)).toEqual(['Highlight deleted.'])
      await undoButton(window).click()
      await expectPair(launched, path, S3.text, `${direction} after Undo`)
      expect(await deleteButton(window).count()).toBeLessThanOrEqual(1)
      await finish(launched)
      await launched.close()
    }
  })

  // Wrong implementation each check catches (F020 AC-5, text + OCR and held page):
  //   (a) pair across layers     a selection that stops at the page-2 text layer, or an OCR layer that is not in its page's slot
  //   (b) held page: one item    a toast or a note about the missing page, or a groupId with one item
  //   (c) selection kept         an OCR layer rebuild (or a re-render of the other page) that clears the selection
  test('F020_AC5_mixedTextPlusOcrAndHeldPage', async () => {
    test.setTimeout(480_000)
    const path = generated(MIXED)

    // (a) page 3 recognized: the same pair, text layer plus OCR layer.
    const a = await session.launch({ ocr: 'auto' })
    {
      const { window } = a
      await openBookAt(a, path, { page: 2 })
      await waitOcrDone(window, 3, 150_000)
      await expectShown(window, [2, 3])
      await waitOcrLayer(window, [3])
      await openPanel(window, 'key')
      await waitOcrLayer(window, [3])
      const lastLine = await lastTextSpanBox(window, 2)
      const word = (await ocrWordBoxes(window, 3)).find((w) => /^page/i.test(w.text))
      expect(word, 'page 3 has the word "Page" in its OCR layer').toBeDefined()
      const rect2 = await pageRect(window, 2)
      const rect3 = await pageRect(window, 3)
      await dragPoints(
        window,
        { x: rect2.x + lastLine.x + 2, y: rect2.y + lastLine.y + lastLine.height / 2 },
        { x: rect3.x + word!.box.x + word!.box.width + 2, y: rect3.y + word!.box.y + word!.box.height / 2 }
      )
      await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('text')
      await window.keyboard.press('h')
      await expect.poll(async () => (await savedHighlights(a, path)).length, { timeout: 15_000 }).toBe(2)
      const saved = await savedHighlights(a, path)
      expect(saved.map((item) => item['page']).sort()).toEqual([2, 3])
      expect(saved.every((item) => item['kind'] === 'text')).toBe(true)
      expect(String(saved[0]['groupId'])).toMatch(UUID_V4)
      expect(saved[1]['groupId']).toBe(saved[0]['groupId'])
      await expect.poll(async () => (await hookRows(window)).map((r) => r.label)).toEqual(['Pages 2–3'])
      await finish(a)
    }
    await a.close()

    // (b) page 3 not recognized yet: one single highlight on page 2, nothing says page 3 was left out.
    const b = await session.launch({ ocr: 'auto' })
    {
      const { window } = b
      await holdOcr(window, true)
      await openBookAt(b, path, { page: 2 })
      await expectShown(window, [2, 3])
      await waitAreaTools(window, [3])
      expect(await ocrLayerCount(window, 3)).toBe(0)
      const lastLine = await lastTextSpanBox(window, 2)
      const ink = await inkSpot(window, 3)
      const rect2 = await pageRect(window, 2)
      const rect3 = await pageRect(window, 3)
      const from = { x: rect2.x + lastLine.x + 2, y: rect2.y + lastLine.y + lastLine.height / 2 }
      await dragPoints(window, from, { x: rect3.x + ink.x + ink.width + 2, y: rect3.y + ink.y + ink.height / 2 })
      await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('text')
      await window.keyboard.press('h')
      await expect.poll(async () => (await savedHighlights(b, path)).length, { timeout: 15_000 }).toBe(1)
      const single = (await savedHighlights(b, path))[0]
      expect(single).toMatchObject({ kind: 'text', page: 2 })
      expect(Object.keys(single)).not.toContain('groupId')
      expect(await toastTexts(window), 'no toast about the page that was left out').toEqual([])

      // (c) a selection on page 2 survives page 3's result arriving.
      const firstLine = await lastTextSpanBox(window, 2)
      await dragPoints(
        window,
        { x: rect2.x + firstLine.x + 2, y: rect2.y + firstLine.y + firstLine.height / 2 },
        { x: rect2.x + firstLine.x + Math.min(firstLine.width, 60), y: rect2.y + firstLine.y + firstLine.height / 2 }
      )
      await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('text')
      const selected = await domSelectionText(window)
      expect(selected.trim().length).toBeGreaterThan(0)
      await holdOcr(window, false)
      await waitOcrLayer(window, [3], 120_000)
      expect(await domSelectionText(window), 'the selection on page 2 is kept').toBe(selected)
      expect((await getHighlightSelection(window)).selection).toBe('text')
      await finish(b)
    }
  })

})
