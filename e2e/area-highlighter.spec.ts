import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { expectInnerSize, expectNoPageErrors, expectShown, setContentSize, shownPages } from './helpers/book-spread'
import { generated } from './helpers/fixtures'
import { getHighlights } from './helpers/highlights'
import { highlightsFilePath, readHighlightsFile } from './helpers/highlights-file'
import { requests, type LaunchedApp } from './helpers/launch'
import { getOpenBook } from './helpers/open-book'
import { waitShownRendered } from './helpers/render-window'
import { chooseTheme, expectThemeApplied, pixelLuminances } from './helpers/themes'
import {
  MIXED,
  SCANNED,
  ac1Box,
  expectPendingAreaBox,
  areaDragBox,
  areaSelection,
  areaToolCount,
  backgroundPoint,
  cursorAt,
  dragAc1,
  dragFractions,
  makeAreaHighlight,
  pointAt,
  savedAreaHighlight,
  savedHighlights,
  waitAreaTools
} from './helpers/area-highlighter'
import {
  centerOf,
  deleteButton,
  deletedToasts,
  domSelectionText,
  dragPoints,
  drawnUnion,
  expectBoxClose,
  getHighlightSelection,
  highlightBoxes,
  highlightButton,
  highlightSession,
  openBookAt,
  outlines,
  pageRect,
  screenshotRegion,
  undoButton,
  waitTextBoxes,
  waitTextLayers,
  withoutOverlays
} from './helpers/text-highlighter'
import { expectZoomText, getZoom, nextFrames, zoomButton, zoomToPercent } from './helpers/zoom'

const meanOf = (values: Float64Array): number => values.reduce((sum, v) => sum + v, 0) / values.length
const hasText = (item: Record<string, unknown>): boolean => Object.prototype.hasOwnProperty.call(item, 'text')

test.describe('area highlighter', () => {
  const session = highlightSession()
  test.afterEach(() => session.cleanup())

  async function finish(launched: LaunchedApp) {
    expect((await requests(launched.app)).blocked).toEqual([])
    await expectNoPageErrors(launched)
  }

  // ---- AC-1 ------------------------------------------------------------------------------

  for (const direction of ['ltr', 'rtl'] as const) {
    test(`F009_AC1_dragThenHKeyAddsAreaHighlight_${direction}`, async () => {
      test.setTimeout(120_000)
      const path = generated(SCANNED)
      const launched = await session.launch()
      const { window } = launched
      await openBookAt(launched, path, { page: 2, direction })
      await expectShown(window, [2, 3])
      await waitAreaTools(window, [2, 3])

      await dragAc1(window, 2)
      // While it is pending: the dashed selection stays drawn, and it is not a highlight yet.
      await expectPendingAreaBox(window, 2)
      expect(await highlightBoxes(window, 2)).toHaveLength(0)
      await window.keyboard.press('h')
      const drawn = await drawnUnion(window, 2)
      expectBoxClose(drawn, await ac1Box(window, 2), 1, `the area highlight (${direction})`)
      expect(await highlightBoxes(window, 2)).toHaveLength(1)

      // The dashed selection is gone, and so is the store's selection.
      await expect(areaDragBox(window)).toHaveCount(0)
      expect(await areaSelection(window)).toBeNull()
      expect((await getHighlightSelection(window)).selection).toBeNull()
      await expect(highlightButton(window)).toHaveCount(0)

      // The store and the saved file hold one area highlight: one rect, no `text` key.
      const inStore = (await getHighlights(window)).highlights
      expect(inStore).toHaveLength(1)
      expect(inStore[0]).toMatchObject({ kind: 'area', page: 2 })
      expect(inStore[0].rects).toHaveLength(1)
      expect(hasText(inStore[0] as unknown as Record<string, unknown>)).toBe(false)
      const saved = await savedHighlights(launched, path)
      expect(saved).toHaveLength(1)
      expect(saved[0]).toMatchObject({ kind: 'area', page: 2 })
      expect(saved[0].rects).toHaveLength(1)
      expect(hasText(saved[0])).toBe(false)
      await finish(launched)
    })
  }

  test('F009_AC1_highlightButtonAddsAndSurvivesRestart', async () => {
    test.setTimeout(180_000)
    const path = generated(SCANNED)
    const first = await session.launch()
    await openBookAt(first, path, { page: 2 })
    await waitAreaTools(first.window, [2, 3])

    await dragAc1(first.window, 2)
    // The pill is 8 px above the dashed selection's top edge.
    const pill = highlightButton(first.window)
    await expect(pill).toBeVisible()
    const pillBox = await pill.boundingBox()
    const expected = await ac1Box(first.window, 2)
    const page2 = await pageRect(first.window, 2)
    expect(
      Math.abs((pillBox?.y ?? -100) + (pillBox?.height ?? 0) - (page2.y + expected.y - 8)),
      'the pill is 8 px above the box'
    ).toBeLessThanOrEqual(2)
    await pill.click()
    const before = await drawnUnion(first.window, 2)
    expectBoxClose(before, expected, 1, 'the area highlight after the button')
    expect(await areaSelection(first.window)).toBeNull()
    expect(await savedHighlights(first, path)).toHaveLength(1)
    await first.close({ keepUserData: true })

    // Restart with the same user data: the book is opened again (D20: the start shows the Library);
    // the highlight is in the same place.
    const second = await session.launch({ userDataDir: first.userDataDir, reload: false })
    await openBookAt(second, path, { page: 2 })
    await expect.poll(async () => (await getOpenBook(second.window))?.fileName ?? null, { timeout: 30_000 }).toBe(SCANNED)
    const after = await drawnUnion(second.window, 2)
    expectBoxClose(after, before, 1, 'the area highlight after the restart')
    await finish(second)
  })

  test('F009_AC1_doublePressOfHAddsOnce', async () => {
    test.setTimeout(120_000)
    const path = generated(SCANNED)
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitAreaTools(window, [2, 3])
    await dragAc1(window, 2)

    // In one task, so the first add is still on its way: a first press, a key repeat, a second press.
    await window.evaluate(`(() => {
      for (const repeat of [false, true, false]) {
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', code: 'KeyH', repeat, bubbles: true, cancelable: true }))
      }
    })()`)
    await expect.poll(async () => (await getHighlights(window)).highlights.length, { timeout: 15_000 }).toBeGreaterThan(0)
    await window.waitForTimeout(700)
    expect((await getHighlights(window)).highlights).toHaveLength(1)
    expect(await highlightBoxes(window, 2)).toHaveLength(1)
    const saved = await savedHighlights(launched, path)
    expect(saved).toHaveLength(1)
    expect(hasText(saved[0])).toBe(false)
    await finish(launched)
  })

  // ---- AC-2 ------------------------------------------------------------------------------

  test('F009_AC2_cursorAndToolPerPage', async () => {
    test.setTimeout(120_000)
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, generated(MIXED), { page: 2 })
    await expectShown(window, [2, 3])
    await waitTextLayers(window, [2])
    await waitAreaTools(window, [3])
    // Each page has its own tool: the text page has the text layer and no area tool.
    expect(await areaToolCount(window)).toBe(1)

    const text = (await waitTextBoxes(window, 2, 'Page 2'))[0]
    const onText = await centerOf(window, 2, text)
    expect(await cursorAt(window, onText)).toBe('text')
    expect(await cursorAt(window, await pointAt(window, 3, [0.5, 0.5]))).toBe('crosshair')
    await finish(launched)
  })

  test('F009_AC2_dragOnScannedPageDrawsAreaNotText', async () => {
    test.setTimeout(120_000)
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, generated(MIXED), { page: 2 })
    await waitTextLayers(window, [2])
    await waitAreaTools(window, [3])

    // A drag on page 3 draws an area and selects no text.
    await dragFractions(window, 3, [0.2, 0.2], [0.6, 0.4])
    await expect.poll(async () => (await areaSelection(window))?.page ?? null, { message: 'an area selection on page 3' }).toBe(3)
    expect(await domSelectionText(window)).toBe('')
    expect((await getHighlightSelection(window)).selection).toBe('area')
    // The dashed area selection stays drawn after the release.
    await expectPendingAreaBox(window, 3)

    // A drag across the text of page 2 selects text and draws no area.
    const boxes = await waitTextBoxes(window, 2, 'Page 2')
    const page2 = await pageRect(window, 2)
    const first = boxes[0]
    const y = page2.y + first.y + first.height / 2
    await dragPoints(window, { x: page2.x + first.x - 2, y }, { x: page2.x + first.x + first.width + 2, y })
    await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('text')
    expect(await domSelectionText(window)).toContain('Page 2')
    expect(await areaSelection(window)).toBeNull()
    await expect(areaDragBox(window)).toHaveCount(0)
    await finish(launched)
  })

  // ---- AC-3 ------------------------------------------------------------------------------

  test('F009_AC3_boxMatchesStoredRectAtEveryZoom', async () => {
    test.setTimeout(240_000)
    const path = generated(SCANNED)
    const launched = await session.launch()
    const { window, app } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitAreaTools(window, [2, 3])
    await makeAreaHighlight(window, 2, 'key')
    const storedRects = (await savedHighlights(launched, path))[0].rects

    // The box is the same fraction of the page box at every size; the stored rect never changes.
    const expectSame = async (what: string) => {
      await nextFrames(window)
      await window.waitForTimeout(300)
      expectBoxClose(await drawnUnion(window, 2), await ac1Box(window, 2), 1, `the area highlight ${what}`)
      expect((await savedHighlights(launched, path))[0].rects, `${what}: the stored rect`).toEqual(storedRects)
    }
    for (const percent of [50, 100, 200]) {
      await zoomToPercent(window, percent)
      await expectZoomText(window, `${percent}%`)
      await expectSame(`at ${percent}%`)
    }
    await zoomButton(window, 'Fit width').click()
    await expect.poll(async () => (await getZoom(window)).mode).toBe('fit-width')
    await expectSame('at fit width')

    await zoomButton(window, 'Fit spread').click()
    await setContentSize(app, 800, 900)
    await expectInnerSize(window, 800, 900)
    await expect.poll(async () => (await shownPages(window)).length, { message: 'single-page mode' }).toBe(1)
    await expectShown(window, [2])
    await expectSame('in single-page mode')
    await finish(launched)
  })

  test('F009_AC3_resizeClearsAreaSelection', async () => {
    test.setTimeout(120_000)
    const launched = await session.launch()
    const { window, app } = launched
    await openBookAt(launched, generated(SCANNED), { page: 2 })
    await waitAreaTools(window, [2, 3])

    // A zoom step clears a pending area selection (it is in CSS px and is not converted).
    await dragAc1(window, 2)
    const before = (await getZoom(window)).percent
    await window.keyboard.press('Control+=')
    await expect.poll(async () => (await getZoom(window)).percent, { message: 'a zoom step' }).not.toBe(before)
    await expect.poll(() => areaSelection(window), { message: 'the area selection after the zoom' }).toBeNull()
    expect((await getHighlightSelection(window)).selection).toBeNull()
    await expect(highlightButton(window)).toHaveCount(0)

    // So does a window resize.
    await waitAreaTools(window, [2, 3])
    await dragAc1(window, 2)
    await setContentSize(app, 1300, 900)
    await expectInnerSize(window, 1300, 900)
    await expect.poll(() => areaSelection(window), { message: 'the area selection after the resize' }).toBeNull()
    expect((await getHighlightSelection(window)).selection).toBeNull()
    await finish(launched)
  })

  // ---- AC-4 ------------------------------------------------------------------------------

  test('F009_AC4_clickOnHighlightSelectsIt', async () => {
    test.setTimeout(120_000)
    const path = generated(SCANNED)
    const saved = savedAreaHighlight(1, 2)
    const launched = await session.launch({ saved: { book: path, items: [saved] } })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitAreaTools(window, [2, 3])
    await drawnUnion(window, 2)
    const rect = (await highlightBoxes(window, 2))[0].rects[0]

    // A click (no movement) on the highlight selects it; no area selection comes of it.
    const on = await centerOf(window, 2, rect)
    await window.mouse.click(on.x, on.y)
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(saved.id)
    expect(await areaSelection(window)).toBeNull()
    await expect(outlines(window).first()).toBeVisible()

    // A click elsewhere on the page selects nothing (it deselects).
    const elsewhere = await pointAt(window, 2, [0.9, 0.9])
    await window.mouse.click(elsewhere.x, elsewhere.y)
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBeNull()
    expect(await areaSelection(window)).toBeNull()
    expect(await highlightBoxes(window, 2)).toHaveLength(1)
    await finish(launched)
  })

  test('F009_AC4_smallDragDoesNothing', async () => {
    test.setTimeout(120_000)
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, generated(SCANNED), { page: 2 })
    await waitAreaTools(window, [2, 3])

    // 5 px of travel (4 right, 3 down): a box under 8 x 8. The dashed box shows while it runs ...
    const from = await pointAt(window, 2, [0.3, 0.3])
    await window.mouse.move(from.x, from.y)
    await window.mouse.down()
    await window.mouse.move(from.x + 2, from.y + 1.5, { steps: 2 })
    await window.mouse.move(from.x + 4, from.y + 3, { steps: 2 })
    await expect(areaDragBox(window)).toHaveCount(1)
    await window.mouse.up()
    await nextFrames(window)

    // ... and nothing is left after it: no area selection, no selected highlight, no pill.
    await expect(areaDragBox(window)).toHaveCount(0)
    expect(await areaSelection(window)).toBeNull()
    expect(await getHighlightSelection(window)).toEqual({ selection: null, selectedId: null })
    await expect(highlightButton(window)).toHaveCount(0)
    await window.keyboard.press('h')
    await window.waitForTimeout(300)
    expect((await getHighlights(window)).highlights).toHaveLength(0)

    // A bigger drag from the same point does draw (the test is not passing because nothing works).
    await dragPoints(window, from, { x: from.x + 60, y: from.y + 60 })
    await expect.poll(async () => (await areaSelection(window))?.page ?? null).toBe(2)
    await finish(launched)
  })

  test('F009_AC4_escapeCancelsDrag', async () => {
    test.setTimeout(120_000)
    const path = generated(SCANNED)
    const saved = savedAreaHighlight(1, 2)
    const launched = await session.launch({ saved: { book: path, items: [saved] } })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitAreaTools(window, [2, 3])
    await drawnUnion(window, 2)

    // A highlight is selected.
    const rect = (await highlightBoxes(window, 2))[0].rects[0]
    const on = await centerOf(window, 2, rect)
    await window.mouse.click(on.x, on.y)
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(saved.id)

    // A drag starts and shows its dashed box; Escape removes the box.
    const from = await pointAt(window, 2, [0.2, 0.2])
    const to = await pointAt(window, 2, [0.6, 0.4])
    await window.mouse.move(from.x, from.y)
    await window.mouse.down()
    await window.mouse.move(to.x, to.y, { steps: 10 })
    await expect(areaDragBox(window)).toHaveCount(1)
    await window.keyboard.press('Escape')
    await expect(areaDragBox(window)).toHaveCount(0)

    // Releasing makes no selection; Escape was not passed on (the highlight is still selected).
    await window.mouse.up()
    await nextFrames(window)
    expect(await areaSelection(window)).toBeNull()
    expect(await getHighlightSelection(window)).toEqual({ selection: null, selectedId: saved.id })
    expect(await highlightBoxes(window, 2)).toHaveLength(1)

    // Escape without a drag still does its F-008 job (it deselects).
    await window.keyboard.press('Escape')
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBeNull()
    await finish(launched)
  })

  // ---- AC-5 ------------------------------------------------------------------------------

  test('F009_AC5_dragPastEdgeStopsAtPageEdge', async () => {
    test.setTimeout(120_000)
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, generated(SCANNED), { page: 2 })
    await expectShown(window, [2, 3])
    await waitAreaTools(window, [2, 3])
    const page2 = await pageRect(window, 2)
    const page3 = await pageRect(window, 3)
    expect(page3.x, 'page 3 is right of page 2 (left to right)').toBeGreaterThan(page2.x)

    // From page 2 onto page 3 and past its far edge: the box stops at page 2's right edge.
    await dragPoints(window, await pointAt(window, 2, [0.6, 0.4]), {
      x: page3.x + page3.width * 0.5,
      y: page2.y + page2.height * 0.7
    })
    await expect.poll(async () => (await areaSelection(window))?.page ?? null, { message: 'an area selection' }).toBe(2)
    let selection = (await areaSelection(window))!
    expect(Math.abs(selection.box.x - page2.width * 0.6)).toBeLessThanOrEqual(1)
    expect(Math.abs(selection.box.x + selection.box.width - page2.width), 'the right edge is the page edge').toBeLessThanOrEqual(1)
    expect(Math.abs(selection.box.y - page2.height * 0.4)).toBeLessThanOrEqual(1)
    expect(Math.abs(selection.box.y + selection.box.height - page2.height * 0.7)).toBeLessThanOrEqual(1)

    // Past the left edge and the top edge of the page: stops there too.
    await dragPoints(window, await pointAt(window, 2, [0.5, 0.5]), { x: page2.x - 40, y: page2.y - 30 })
    await expect.poll(async () => (await areaSelection(window))?.box.width ?? -1).toBeGreaterThan(page2.width * 0.4)
    selection = (await areaSelection(window))!
    expect(selection.page).toBe(2)
    expect(Math.abs(selection.box.x), 'the left edge is the page edge').toBeLessThanOrEqual(1)
    expect(Math.abs(selection.box.y), 'the top edge is the page edge').toBeLessThanOrEqual(1)
    expect(Math.abs(selection.box.width - page2.width * 0.5)).toBeLessThanOrEqual(1)
    expect(Math.abs(selection.box.height - page2.height * 0.5)).toBeLessThanOrEqual(1)
    await finish(launched)
  })

  test('F009_AC5_dragFromBackgroundDoesNothing', async () => {
    test.setTimeout(120_000)
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, generated(SCANNED), { page: 2 })
    await waitAreaTools(window, [2, 3])

    // A drag from the reading-area background over a page draws nothing and selects nothing.
    const start = await backgroundPoint(window)
    const over = await pointAt(window, 2, [0.6, 0.6])
    await window.mouse.move(start.x, start.y)
    await window.mouse.down()
    await window.mouse.move(over.x, over.y, { steps: 12 })
    await expect(areaDragBox(window)).toHaveCount(0)
    await window.mouse.up()
    await nextFrames(window)
    expect(await areaSelection(window)).toBeNull()
    expect(await getHighlightSelection(window)).toEqual({ selection: null, selectedId: null })
    await expect(highlightButton(window)).toHaveCount(0)

    // A drag that starts on the page does draw (the test is not passing because nothing works).
    await dragAc1(window, 2)
    await finish(launched)
  })

  // ---- AC-6 ------------------------------------------------------------------------------

  test('F009_AC6_deleteAreaHighlightWithUndo', async () => {
    test.setTimeout(120_000)
    const path = generated(SCANNED)
    const saved = savedAreaHighlight(1, 2)
    const launched = await session.launch({ saved: { book: path, items: [saved] } })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitAreaTools(window, [2, 3])
    const drawnBefore = await drawnUnion(window, 2)
    const rect = (await highlightBoxes(window, 2))[0].rects[0]

    const on = await centerOf(window, 2, rect)
    await window.mouse.click(on.x, on.y)
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(saved.id)
    await expect(deleteButton(window)).toBeVisible()
    await window.keyboard.press('Delete')

    // Gone from the page and the file; the toast offers Undo.
    await expect.poll(async () => (await highlightBoxes(window, 2)).length).toBe(0)
    expect(await savedHighlights(launched, path)).toEqual([])
    await expect(undoButton(window)).toBeVisible()
    expect(await deletedToasts(window)).toEqual(['Highlight deleted.'])

    // Undo restores it in the same place, with the same id, page and rect.
    await undoButton(window).click()
    expectBoxClose(await drawnUnion(window, 2), drawnBefore, 1, 'the restored area highlight')
    const back = await savedHighlights(launched, path)
    expect(back).toHaveLength(1)
    expect(back[0]).toMatchObject({ id: saved.id, kind: 'area', page: 2, rects: saved.rects })
    expect(hasText(back[0])).toBe(false)
    await finish(launched)
  })

  test('F009_AC6_darkLuminanceDiffers', async () => {
    test.setTimeout(180_000)
    const path = generated(SCANNED)
    const saved = savedAreaHighlight(1, 2)
    const launched = await session.launch({ saved: { book: path, items: [saved] } })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitAreaTools(window, [2, 3])
    const drawn = await drawnUnion(window, 2)

    await chooseTheme(window, 'Dark')
    await expectThemeApplied(window, 'Dark')
    await waitShownRendered(window, 2)
    // The theme fade and the highlight's fade-in are over.
    await window.waitForTimeout(700)
    await window.mouse.move(2, 2)

    const rect = await pageRect(window, 2)
    const box = { x: rect.x + drawn.x, y: rect.y + drawn.y, width: drawn.width, height: drawn.height }
    const withHighlight = await pixelLuminances(await screenshotRegion(window, box))
    const bare = await withoutOverlays(window, async () => pixelLuminances(await screenshotRegion(window, box)))
    const difference = Math.abs(meanOf(withHighlight) - meanOf(bare))
    expect(difference, 'mean luminance of the area with and without the highlight (Dark)').toBeGreaterThanOrEqual(0.05)
    await finish(launched)
  })

  test('F009_AC6_readOnlyDisablesHighlight', async () => {
    test.setTimeout(120_000)
    const path = generated(SCANNED)
    const launched = await session.launch({ saved: { book: path, items: [], schemaVersion: 2 } })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitAreaTools(window, [2, 3])
    expect((await getHighlights(window)).readOnly).toBe(true)
    const fileBefore = await readFile(highlightsFilePath(launched.userDataDir, path), 'utf8')

    // The drag still draws the area selection; the pill is there but disabled; `H` adds nothing.
    await dragAc1(window, 2)
    await expectPendingAreaBox(window, 2)
    const pill = highlightButton(window)
    await expect(pill).toBeVisible()
    await expect(pill).toBeDisabled()
    await window.keyboard.press('h')
    await window.waitForTimeout(300)
    expect((await getHighlights(window)).highlights).toHaveLength(0)
    expect(await highlightBoxes(window, 2)).toHaveLength(0)
    expect((await areaSelection(window))?.page).toBe(2)
    expect(await readHighlightsFile(launched.userDataDir, path)).toBe(fileBefore)
    await finish(launched)
  })

  // F-010 plan step 9a (backlog, F-009 review round 2): a new drag clears a pending area box on the
  // facing page too, not only on its own page.
  test('F010_Backlog_areaPointerDownClearsOtherPagesSelection', async () => {
    test.setTimeout(120_000)
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, generated(SCANNED), { page: 2 })
    await waitAreaTools(window, [2, 3])

    // A pending box on page 3.
    await dragFractions(window, 3, [0.2, 0.2], [0.6, 0.4])
    await expect.poll(async () => (await areaSelection(window))?.page ?? null).toBe(3)
    await expectPendingAreaBox(window, 3)

    // A press on page 2 and a drag that is still running: the page-3 box is already gone, so
    // only the new drag's dashed box is drawn and the store holds no area selection.
    const from = await pointAt(window, 2, [0.3, 0.3])
    await window.mouse.move(from.x, from.y)
    await window.mouse.down()
    await window.mouse.move(from.x + 40, from.y + 40, { steps: 4 })
    await nextFrames(window)
    expect(await areaSelection(window), 'the pending box on the other page is cleared at pointerdown').toBeNull()
    await expect(areaDragBox(window), 'only the new drag box is drawn').toHaveCount(1)
    await window.mouse.up()
    await nextFrames(window)
    await expect.poll(async () => (await areaSelection(window))?.page ?? null).toBe(2)
    await expect(areaDragBox(window)).toHaveCount(1)

    // The area tool still works: a real drag on page 2 draws its box.
    await dragFractions(window, 2, [0.2, 0.2], [0.6, 0.4])
    await expect.poll(async () => (await areaSelection(window))?.page ?? null).toBe(2)
    await finish(launched)
  })
})
