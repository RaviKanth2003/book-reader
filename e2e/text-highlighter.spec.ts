import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { expectInnerSize, expectNoPageErrors, expectShown, pageOf, setContentSize, shownPages, type Box } from './helpers/book-spread'
import { generated } from './helpers/fixtures'
import { getHighlights, settledHighlights } from './helpers/highlights'
import { highlightsFilePath, highlightsListing, readHighlightsFile } from './helpers/highlights-file'
import { requests, type LaunchedApp } from './helpers/launch'
import { goToInput } from './helpers/navigation'
import { getOpenBook, openPath, setCurrentPage } from './helpers/open-book'
import {
  centerOf,
  deleteButton,
  deletedToasts,
  domSelectionText,
  dragAcross,
  dragBetween,
  dragPoints,
  drawnUnion,
  expectBoxClose,
  fixtureHighlight,
  getHighlightSelection,
  hebrewHeadingOf,
  highlightBoxes,
  highlightButton,
  highlightSession,
  highlightText,
  highlightTextSpec,
  openBookAt,
  outlines,
  inkBox,
  pageRect,
  screenshotRegion,
  textLayerCount,
  textLayerSpanCount,
  undoButton,
  union,
  waitTextBoxes,
  waitTextLayers
} from './helpers/text-highlighter'

const FILE = 'highlight-text.pdf'
const DIRECTIONS = ['ltr', 'rtl'] as const

/** The highlights saved in the book's file, parsed (empty while there is no file). */
async function savedHighlights(launched: LaunchedApp, path: string): Promise<Array<Record<string, unknown>>> {
  const text = await readHighlightsFile(launched.userDataDir, path)
  if (text === null) return []
  return (JSON.parse(text) as { highlights: Array<Record<string, unknown>> }).highlights
}

test.describe('text highlighter', () => {
  const session = highlightSession()
  test.afterEach(() => session.cleanup())

  async function finish(launched: LaunchedApp) {
    expect((await requests(launched.app)).blocked).toEqual([])
    await expectNoPageErrors(launched)
  }

  // ---- AC-1 ------------------------------------------------------------------------------

  // One direction (e2e pruning 2026-11-27): the drag and the highlight are inside one page, measured
  // against that page's own box, so RTL only moves the page; spread sides are F-003's tests. F008_AC1_rtlBook covers an RTL book.
  for (const direction of ['ltr'] as const) {
    test(`F008_AC1_dragAndHighlightButton_${direction}`, async () => {
      test.setTimeout(120_000)
      const spec = await highlightTextSpec()
      const S1 = spec.sentences.S1
      const path = generated(FILE)
      const launched = await session.launch()
      const { window } = launched
      await openBookAt(launched, path, { page: 2, direction })
      await expectShown(window, [2, 3])
      await waitTextLayers(window, [2, 3])

      const boxes = await waitTextBoxes(window, 2, S1.text)
      await dragAcross(window, 2, boxes)

      // The pill shows, 8 px above the first selected line (ADV-02: it never covers the next line).
      const pill = highlightButton(window)
      await expect(pill).toBeVisible()
      expect((await getHighlightSelection(window)).selection).toBe('text')
      const pillBox = await pill.boundingBox()
      const page2 = await pageRect(window, 2)
      const lineTop = page2.y + Math.min(...boxes.map((b) => b.y))
      expect(
        Math.abs((pillBox?.y ?? -100) + (pillBox?.height ?? 0) - (lineTop - 8)),
        'the pill is 8 px above the first line'
      ).toBeLessThanOrEqual(2)

      // Click it: one drawn highlight, within 1 px of the selected text's boxes.
      await pill.click()
      const drawn = await drawnUnion(window, 2)
      expect((await highlightBoxes(window, 2))).toHaveLength(1)
      expectBoxClose(drawn, union(await waitTextBoxes(window, 2, S1.text)), 1, `S1 highlight (${direction})`)

      // The selection is cleared and the pill is gone.
      expect(await domSelectionText(window)).toBe('')
      await expect(highlightButton(window)).toHaveCount(0)
      expect((await getHighlightSelection(window)).selection).toBeNull()

      // The store and the saved file hold it.
      const inStore = (await getHighlights(window)).highlights
      expect(inStore).toHaveLength(1)
      expect(inStore[0]).toMatchObject({ kind: 'text', page: 2, text: S1.text })
      const saved = await savedHighlights(launched, path)
      expect(saved).toHaveLength(1)
      expect(saved[0]).toMatchObject({ kind: 'text', page: 2, text: S1.text })
      await finish(launched)
    })
  }

  test('ADV02_selectionIsSeeThroughAndPillClearOfIt', async () => {
    test.setTimeout(120_000)
    const spec = await highlightTextSpec()
    const S1 = spec.sentences.S1
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, generated(FILE), { page: 2 })
    await waitTextLayers(window, [2, 3])
    const boxes = await waitTextBoxes(window, 2, S1.text)
    await dragAcross(window, 2, boxes)
    const pill = highlightButton(window)
    await expect(pill).toBeVisible()
    const page2 = await pageRect(window, 2)
    const sel = union(boxes)
    const region = { x: page2.x + sel.x - 2, y: page2.y + sel.y - 2, width: sel.width + 4, height: sel.height + 4 }

    // The words show through the selection: dark ink pixels inside the selected area.
    const png = await screenshotRegion(window, region)
    expect(await inkBox(png), 'dark text pixels show through the selection').not.toBeNull()

    // The pill's box doesn't overlap the selection's painted box.
    const pillBox = await pill.boundingBox()
    expect(pillBox).not.toBeNull()
    const rects = (await window.evaluate(`(() => {
      const r = getSelection().getRangeAt(0).getClientRects()
      return Array.from(r).map((b) => ({ x: b.x, y: b.y, width: b.width, height: b.height }))
    })()`)) as Array<{ x: number; y: number; width: number; height: number }>
    const top = Math.min(...rects.map((b) => b.y))
    expect((pillBox?.y ?? 0) + (pillBox?.height ?? 0), 'the pill ends above every selected rect').toBeLessThanOrEqual(top)
    await finish(launched)
  })

  test('ADV02_pillIsAboveTheFirstSelectedLineAndCoversNoText', async () => {
    test.setTimeout(120_000)
    const spec = await highlightTextSpec()
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, generated(FILE), { page: 2 })
    await waitTextLayers(window, [2, 3])
    const first = await waitTextBoxes(window, 2, spec.sentences.S1.text)
    const second = await waitTextBoxes(window, 2, spec.sentences.S2.text)
    // A selection over two sentences (two lines) in the middle of the page.
    await dragBetween(window, { page: 2, box: first[0] }, { page: 2, box: second[second.length - 1] })
    const pill = highlightButton(window)
    await expect(pill).toBeVisible()
    const pillBox = await pill.boundingBox()
    expect(pillBox).not.toBeNull()
    const page2 = await pageRect(window, 2)
    const top = page2.y + Math.min(...first.map((b) => b.y))
    expect((pillBox?.y ?? 0) + (pillBox?.height ?? 0), 'the pill ends above the first selected line').toBeLessThanOrEqual(top)
    // It overlaps no text line of the page.
    const lines = (await window.evaluate(`(() => {
      const out = []
      for (const s of document.querySelectorAll('[data-page="2"] .textLayer span')) {
        if ((s.textContent || '').trim() === '') continue
        const b = s.getBoundingClientRect()
        out.push({ x: b.x, y: b.y, width: b.width, height: b.height })
      }
      return out
    })()`)) as Box[]
    const p = pillBox as Box
    const overlaps = lines.filter(
      (l) => l.x < p.x + p.width && l.x + l.width > p.x && l.y < p.y + p.height && l.y + l.height > p.y
    )
    expect(overlaps, 'the pill covers no text line').toEqual([])
    await finish(launched)
  })

  test('F008_AC1_keyHAndRestart', async () => {
    test.setTimeout(180_000)
    const spec = await highlightTextSpec()
    const S1 = spec.sentences.S1
    const path = generated(FILE)
    const first = await session.launch()
    await openBookAt(first, path, { page: 2 })
    await waitTextLayers(first.window, [2, 3])

    const boxes = await waitTextBoxes(first.window, 2, S1.text)
    await dragAcross(first.window, 2, boxes)
    await expect.poll(async () => (await getHighlightSelection(first.window)).selection).toBe('text')
    await first.window.keyboard.press('h')
    const before = await drawnUnion(first.window, 2)
    expectBoxClose(before, union(await waitTextBoxes(first.window, 2, S1.text)), 1, 'S1 highlight after H')
    expect(await domSelectionText(first.window)).toBe('')
    expect((await savedHighlights(first, path))).toHaveLength(1)
    await first.close({ keepUserData: true })

    // Restart with the same user data: the book is opened again (D20: the start shows the Library);
    // the highlight is drawn in the same place.
    const second = await session.launch({ userDataDir: first.userDataDir, reload: false })
    await openBookAt(second, path, { page: 2 })
    await expect.poll(async () => (await getOpenBook(second.window))?.fileName ?? null, { timeout: 30_000 }).toBe(FILE)
    const after = await drawnUnion(second.window, 2)
    expectBoxClose(after, before, 1, 'S1 highlight after the restart')
    await finish(second)
  })

  test('F008_AC1_blankSelectionNoButton', async () => {
    test.setTimeout(120_000)
    const spec = await highlightTextSpec()
    const path = generated(FILE)
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitTextLayers(window, [2, 3])

    // A drag in the empty space between S1 (baseline 520) and S2 (baseline 400): no pill, `H` does nothing.
    const page2 = await pageRect(window, 2)
    const scale = page2.width / spec.size[0]
    const y = page2.y + (spec.size[1] - 460) * scale
    await dragPoints(window, { x: page2.x + 100 * scale, y }, { x: page2.x + 300 * scale, y })
    await expect(highlightButton(window)).toHaveCount(0)
    await window.keyboard.press('h')
    await window.waitForTimeout(300)
    expect((await getHighlights(window)).highlights).toHaveLength(0)
    expect(await highlightsListing(launched.userDataDir)).toEqual([])
    expect((await getHighlightSelection(window)).selection).toBeNull()

    // The same drag over a real sentence does show the pill: the test is not passing because nothing works.
    const boxes = await waitTextBoxes(window, 2, spec.sentences.S1.text)
    await dragAcross(window, 2, boxes)
    await expect(highlightButton(window)).toBeVisible()
    await finish(launched)
  })

  test('F008_AC1_rtlBook', async () => {
    test.setTimeout(120_000)
    const heading = await hebrewHeadingOf(2)
    const path = generated('rtl.pdf')
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, path, { page: 2, direction: 'rtl' })
    await expectShown(window, [2, 3])
    await waitTextLayers(window, [2, 3])
    // In the RTL spread page 3 is on the left of page 2.
    const shown = await shownPages(window)
    expect(pageOf(shown, 3).box.x).toBeLessThan(pageOf(shown, 2).box.x)

    const boxes = await waitTextBoxes(window, 2, heading)
    await dragAcross(window, 2, boxes)
    await window.keyboard.press('h')
    const drawn = await drawnUnion(window, 2)
    expectBoxClose(drawn, union(await waitTextBoxes(window, 2, heading)), 1, 'the heading highlight')
    const stored = (await getHighlights(window)).highlights
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({ kind: 'text', page: 2, text: heading })
    await finish(launched)
  })

  // ---- AC-3 ------------------------------------------------------------------------------

  // One direction (e2e pruning 2026-11-27): the drag and the highlight are inside one page, measured
  // against that page's own box, so RTL only moves the page; spread sides are F-003's tests.
  for (const direction of ['ltr'] as const) {
    test(`F008_AC3_twoLinesTwoRects_${direction}`, async () => {
      test.setTimeout(120_000)
      const spec = await highlightTextSpec()
      const S2 = spec.sentences.S2
      const launched = await session.launch()
      const { window } = launched
      await openBookAt(launched, generated(FILE), { page: 2, direction })
      await waitTextLayers(window, [2, 3])

      const boxes = await highlightText(window, 2, S2.text, 'key')
      expect(boxes).toHaveLength(2)
      const highlights = await highlightBoxes(window, 2)
      expect(highlights).toHaveLength(1)
      const rects = highlights[0].rects
      expect(rects, 'one rect per line').toHaveLength(2)
      const lines = await waitTextBoxes(window, 2, S2.text)
      expect(lines).toHaveLength(2)
      for (let i = 0; i < 2; i++) expectBoxClose(rects[i], lines[i], 1, `S2 line ${i + 1} (${direction})`)
      // Nothing is drawn between the lines.
      const gapTop = lines[0].y + lines[0].height
      const gapBottom = lines[1].y
      if (gapBottom > gapTop) {
        for (const rect of rects) {
          const overlap = Math.min(rect.y + rect.height, gapBottom) - Math.max(rect.y, gapTop)
          expect(overlap, 'no rect covers the gap between the lines').toBeLessThanOrEqual(0.5)
        }
      }
      await finish(launched)
    })
  }

  for (const direction of DIRECTIONS) {
    test(`F008_AC3_acrossPagesTwoHighlights_${direction}`, async () => {
      test.setTimeout(120_000)
      const spec = await highlightTextSpec()
      const [part1, part2] = spec.sentences.S3.lines
      const launched = await session.launch()
      const { window } = launched
      await openBookAt(launched, generated(FILE), { page: 2, direction })
      await expectShown(window, [2, 3])
      await waitTextLayers(window, [2, 3])

      const first = await waitTextBoxes(window, 2, part1.text)
      const second = await waitTextBoxes(window, 3, part2.text)
      await dragBetween(window, { page: 2, box: first[0] }, { page: 3, box: second[second.length - 1] })
      await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('text')
      await window.keyboard.press('h')

      // One action, two highlights: one per page, each with its own part of S3.
      await expect.poll(async () => (await getHighlights(window)).highlights.length, { timeout: 15_000 }).toBe(2)
      const stored = (await getHighlights(window)).highlights
      const byPage = (page: number) => stored.find((h) => h.page === page)
      expect(byPage(2)).toMatchObject({ kind: 'text', text: part1.text })
      expect(byPage(3)).toMatchObject({ kind: 'text', text: part2.text })
      expectBoxClose(await drawnUnion(window, 2), union(await waitTextBoxes(window, 2, part1.text)), 1, 'S3 part 1')
      expectBoxClose(await drawnUnion(window, 3), union(await waitTextBoxes(window, 3, part2.text)), 1, 'S3 part 2')
      expect(await highlightBoxes(window, 2)).toHaveLength(1)
      expect(await highlightBoxes(window, 3)).toHaveLength(1)
      expect(await domSelectionText(window)).toBe('')
      await finish(launched)
    })
  }

  // ---- AC-4 ------------------------------------------------------------------------------

  test('F008_AC4_selectDeleteUndo', async () => {
    test.setTimeout(120_000)
    const path = generated(FILE)
    const saved = await fixtureHighlight(1, 'S1')
    const launched = await session.launch({ saved: { book: path, items: [saved] } })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitTextLayers(window, [2, 3])
    const drawnBefore = await drawnUnion(window, 2)
    const rects = (await highlightBoxes(window, 2))[0].rects

    // A click (no drag) on the highlight selects it: the outline and the "Delete highlight" pill.
    const point = await centerOf(window, 2, rects[0])
    await window.mouse.click(point.x, point.y)
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(saved.id)
    await expect(outlines(window).first()).toBeVisible()
    await expect(deleteButton(window)).toBeVisible()

    // The pill deletes it: not drawn, not in the file, the toast offers Undo.
    await deleteButton(window).click()
    await expect.poll(async () => (await highlightBoxes(window, 2)).length).toBe(0)
    expect(await savedHighlights(launched, path)).toEqual([])
    await expect(undoButton(window)).toBeVisible()
    expect(await deletedToasts(window)).toEqual(['Highlight deleted.'])

    // Undo: drawn again in the same place; the file has the same id, page, rects and text.
    await undoButton(window).click()
    expectBoxClose(await drawnUnion(window, 2), drawnBefore, 1, 'the restored highlight')
    const back = await savedHighlights(launched, path)
    expect(back).toHaveLength(1)
    expect(back[0]).toMatchObject({ id: saved.id, page: saved.page, rects: saved.rects, text: saved.text })
    expect(await deletedToasts(window)).toEqual([])
    await finish(launched)
  })

  test('F008_AC4_keysEscapeClickAndPageTurn', async () => {
    test.setTimeout(180_000)
    const spec = await highlightTextSpec()
    const path = generated(FILE)
    const s1 = await fixtureHighlight(1, 'S1')
    const s2 = await fixtureHighlight(2, 'S2')
    const launched = await session.launch({ saved: { book: path, items: [s1, s2] } })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitTextLayers(window, [2, 3])
    await expect.poll(async () => (await highlightBoxes(window, 2)).length).toBe(2)
    const rectOf = async (id: string) => (await highlightBoxes(window, 2)).find((h) => h.id === id)!.rects[0]
    const clickHighlight = async (id: string) => {
      const point = await centerOf(window, 2, await rectOf(id))
      await window.mouse.click(point.x, point.y)
      await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(id)
    }
    const drawnIds = async () => (await highlightBoxes(window, 2)).map((h) => h.id)

    // Delete removes the selected highlight; Backspace the next one; only the latest toast stays.
    await clickHighlight(s1.id)
    await window.keyboard.press('Delete')
    await expect.poll(drawnIds).toEqual([s2.id])
    await clickHighlight(s2.id)
    await window.keyboard.press('Backspace')
    await expect.poll(drawnIds).toEqual([])
    expect(await savedHighlights(launched, path)).toEqual([])
    expect(await deletedToasts(window)).toEqual(['Highlight deleted.'])

    // Undo brings back S2; Escape deselects it; a click on bare page deselects it too.
    await undoButton(window).click()
    await expect.poll(drawnIds).toEqual([s2.id])
    await clickHighlight(s2.id)
    await window.keyboard.press('Escape')
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBeNull()
    await clickHighlight(s2.id)
    const page2 = await pageRect(window, 2)
    const scale = page2.width / spec.size[0]
    await window.mouse.click(page2.x + 200 * scale, page2.y + (spec.size[1] - 460) * scale)
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBeNull()
    expect(await drawnIds()).toEqual([s2.id])

    // A page turn deselects a highlight ...
    await clickHighlight(s2.id)
    await window.keyboard.press('ArrowRight')
    await expectShown(window, [4])
    expect(await getHighlightSelection(window)).toEqual({ selection: null, selectedId: null })
    await setCurrentPage(window, 2)
    await expectShown(window, [2, 3])

    // ... and clears a text selection and the DOM selection.
    await waitTextLayers(window, [2, 3])
    const boxes = await waitTextBoxes(window, 3, spec.sentences.S3.lines[1].text)
    await dragAcross(window, 3, boxes)
    await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('text')
    expect(await domSelectionText(window)).not.toBe('')
    await window.keyboard.press('ArrowRight')
    await expectShown(window, [4])
    expect(await getHighlightSelection(window)).toEqual({ selection: null, selectedId: null })
    expect(await domSelectionText(window)).toBe('')
    await finish(launched)
  })

  test('F008_AC4_undoExpiresAfter10s', async () => {
    test.setTimeout(120_000)
    const path = generated(FILE)
    const saved = await fixtureHighlight(1, 'S1')
    const launched = await session.launch({ saved: { book: path, items: [saved] } })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitTextLayers(window, [2, 3])
    await drawnUnion(window, 2)

    const point = await centerOf(window, 2, (await highlightBoxes(window, 2))[0].rects[0])
    await window.mouse.click(point.x, point.y)
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(saved.id)
    await window.keyboard.press('Delete')
    await expect(undoButton(window)).toBeVisible()
    expect(await deletedToasts(window)).toEqual(['Highlight deleted.'])

    // After 10 s the toast is gone and the highlight stays deleted.
    await window.waitForTimeout(10_500)
    await expect(undoButton(window)).toHaveCount(0)
    expect(await deletedToasts(window)).toEqual([])
    expect(await savedHighlights(launched, path)).toEqual([])
    expect((await getHighlights(window)).highlights).toEqual([])
    await finish(launched)
  })

  // ---- AC-7 ------------------------------------------------------------------------------

  test('F008_AC7_scannedPageHasNoTextLayer', async () => {
    test.setTimeout(120_000)
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, generated('mixed-scanned.pdf'), { page: 2 })
    await expectShown(window, [2, 3])
    // Page 2 is a text page and has its layer; page 3 is scanned and has none.
    await waitTextLayers(window, [2])
    expect(await textLayerCount(window, 3)).toBe(0)
    expect(await textLayerSpanCount(window, 3)).toBe(0)

    // A drag across page 3 selects no text (since F-009 it draws an area instead).
    const page3 = await pageRect(window, 3)
    await dragPoints(
      window,
      { x: page3.x + page3.width * 0.15, y: page3.y + page3.height * 0.2 },
      { x: page3.x + page3.width * 0.85, y: page3.y + page3.height * 0.6 }
    )
    expect(await domSelectionText(window)).toBe('')
    await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('area')
    expect((await getHighlightSelection(window)).selection).not.toBe('text')
    await finish(launched)
  })

  test('F008_AC7_goToInputAndCtrlA', async () => {
    test.setTimeout(120_000)
    const spec = await highlightTextSpec()
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, generated(FILE), { page: 2 })
    await waitTextLayers(window, [2, 3])

    // A text selection exists, then the go-to input takes `h`: it types, and nothing is highlighted.
    const boxes = await waitTextBoxes(window, 2, spec.sentences.S1.text)
    await dragAcross(window, 2, boxes)
    await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('text')
    await window.keyboard.press('Control+g')
    await expect(goToInput(window)).toBeFocused()
    await window.keyboard.type('h')
    await expect(goToInput(window)).toHaveValue('h')
    await window.waitForTimeout(300)
    expect((await getHighlights(window)).highlights).toHaveLength(0)
    expect(await highlightsListing(launched.userDataDir)).toEqual([])

    // Escape, blur, empty selection: Ctrl+A outside a text input selects nothing on the pages.
    await window.keyboard.press('Escape')
    await window.evaluate(`(() => { const el = document.activeElement; if (el && el.blur) el.blur(); window.getSelection().removeAllRanges() })()`)
    expect(await domSelectionText(window)).toBe('')
    await window.keyboard.press('Control+a')
    await window.waitForTimeout(200)
    expect(await domSelectionText(window)).toBe('')
    await finish(launched)
  })

  test('F008_AC7_idleWhileLoading', async () => {
    test.setTimeout(120_000)
    const spec = await highlightTextSpec()
    const launched = await session.launch()
    const { window, app } = launched
    await setContentSize(app, 1600, 900)
    await expectInnerSize(window, 1600, 900)
    await window.evaluate(() =>
      (globalThis as unknown as { __bookReaderTest: { setHighlightsLoadDelay(ms: number): void } }).__bookReaderTest.setHighlightsLoadDelay(3000)
    )
    expect(['opened', 'unchanged']).toContain(await openPath(window, generated(FILE)))
    await setCurrentPage(window, 2)
    await expectShown(window, [2, 3])
    await waitTextLayers(window, [2, 3])
    expect((await getHighlights(window)).status).toBe('loading')

    // While loading: a drag shows no pill and `H` does nothing.
    const boxes = await waitTextBoxes(window, 2, spec.sentences.S1.text)
    await dragAcross(window, 2, boxes)
    await expect(highlightButton(window)).toHaveCount(0)
    await window.keyboard.press('h')
    await window.waitForTimeout(200)
    expect((await getHighlights(window)).status).toBe('loading')
    expect((await getHighlights(window)).highlights).toHaveLength(0)

    // After the load: the same gesture works.
    await settledHighlights(window)
    await expect.poll(async () => (await getHighlights(window)).status).toBe('ok')
    await highlightText(window, 2, spec.sentences.S1.text, 'key')
    expect((await getHighlights(window)).highlights).toHaveLength(1)
    await finish(launched)
  })

  test('F008_AC7_readOnlyFile', async () => {
    test.setTimeout(120_000)
    const spec = await highlightTextSpec()
    const path = generated(FILE)
    const s2 = await fixtureHighlight(2, 'S2')
    const launched = await session.launch({ saved: { book: path, items: [s2], schemaVersion: 2 } })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitTextLayers(window, [2, 3])
    expect((await getHighlights(window)).readOnly).toBe(true)
    await expect.poll(async () => (await highlightBoxes(window, 2)).length).toBe(1)
    const fileBefore = await readFile(highlightsFilePath(launched.userDataDir, path), 'utf8')

    // Drag S1: the pill is there but disabled, with the tooltip; `H` adds nothing.
    const boxes = await waitTextBoxes(window, 2, spec.sentences.S1.text)
    await dragAcross(window, 2, boxes)
    const pill = highlightButton(window)
    await expect(pill).toBeVisible()
    await expect(pill).toBeDisabled()
    await expect(pill).toHaveAttribute('title', "Highlights for this book can't be changed")
    await window.keyboard.press('h')
    await window.waitForTimeout(300)
    expect((await getHighlights(window)).highlights).toHaveLength(1)
    expect(await highlightBoxes(window, 2)).toHaveLength(1)

    // Select S2 (selecting works) and press Delete: still drawn and in the file.
    const rect = (await highlightBoxes(window, 2))[0].rects[0]
    const point = await centerOf(window, 2, rect)
    await window.mouse.click(point.x, point.y)
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(s2.id)
    await window.keyboard.press('Delete')
    await window.waitForTimeout(300)
    expect(await highlightBoxes(window, 2)).toHaveLength(1)
    expect((await getHighlights(window)).highlights).toHaveLength(1)
    expect(
      await readFile(highlightsFilePath(launched.userDataDir, path), 'utf8')
    ).toBe(fileBefore)
    expect(await deletedToasts(window)).toEqual([])
    await finish(launched)
  })
})
