// F-016 AC-1, AC-2, AC-4, AC-6: highlight colors. The UI test contract is at the top of
// helpers/highlight-notes.ts.
import { expect, test } from '@playwright/test'
import { SERIAL } from './helpers/serial'
import { expectNoPageErrors } from './helpers/book-spread'
import { book, generated } from './helpers/fixtures'
import { updateViaStore } from './helpers/highlights'
import { sampleHighlight } from './helpers/highlights-file'
import {
  COLORS,
  COLOR_NAMES,
  addNoteButton,
  drawnHighlights,
  highlightToken,
  hookRowsWithNotes,
  rectBackground,
  recolorAndMeasureRedraw,
  savedById,
  selectHighlight,
  swatch,
  type ColorId
} from './helpers/highlight-notes'
import { dragAc1, SCANNED, savedHighlights } from './helpers/area-highlighter'
import { requests, type LaunchedApp } from './helpers/launch'
import { chooseTheme, THEME_NAMES, contrastRatio, expectThemeApplied, percentile, pixelLuminances } from './helpers/themes'
import { copyToTemp } from './helpers/reopen'
import { waitShownRendered } from './helpers/render-window'
import { readSettingsFile } from './helpers/settings'
import { openPanel, panel, rowOf } from './helpers/highlights-panel'
import {
  deleteButton,
  drawnUnion,
  dragAcross,
  fixtureHighlight,
  getHighlightSelection,
  highlightBoxes,
  highlightButton,
  highlightSession,
  highlightText,
  highlightTextSpec,
  openBookAt,
  pageRect,
  screenshotRegion,
  textLayerCount,
  waitTextBoxes,
  waitTextLayers
} from './helpers/text-highlighter'

const FILE = 'highlight-text.pdf'
const DEEPWORK = 'DeepWork.pdf'

test.describe('highlight colors', () => {
  const session = highlightSession()
  test.afterEach(() => session.cleanup())

  async function finish(launched: LaunchedApp) {
    expect((await requests(launched.app)).blocked).toEqual([])
    await expectNoPageErrors(launched)
  }

  const settingsColor = async (launched: LaunchedApp): Promise<unknown> =>
    (await readSettingsFile(launched.userDataDir))?.['highlightColor']

  test('F016_AC1_swatchHAndDigitPickColorAndSurviveRestart', async () => {
    test.setTimeout(420_000)
    const spec = await highlightTextSpec()
    const { S1, S2, S3 } = spec.sentences
    const path = generated(FILE)
    const scanned = generated(SCANNED)

    for (const direction of ['ltr', 'rtl'] as const) {
      const first = await session.launch()
      const { window } = first
      await openBookAt(first, path, { page: 2, direction })
      await waitTextLayers(window, [2, 3])

      // S1: the pill shows "Highlight" and five named swatches, Sunny marked current (a Check icon)
      await dragAcross(window, 2, await waitTextBoxes(window, 2, S1.text))
      await expect(highlightButton(window), `${direction}: the Highlight pill`).toBeVisible()
      for (const color of COLORS) {
        await expect(swatch(window, color), `${direction}: swatch ${COLOR_NAMES[color]}`).toBeVisible()
        await expect(swatch(window, color).locator('svg'), `${direction}: Check icon on ${color}`).toHaveCount(
          color === 'sunny' ? 1 : 0
        )
      }

      // the Mint swatch: S1 is Mint, saved with color 'mint', settings.json has highlightColor 'mint'
      await swatch(window, 'mint').click()
      await expect.poll(async () => (await drawnHighlights(window, 2)).map((h) => h.color)).toEqual(['mint'])
      const s1 = (await drawnHighlights(window, 2))[0]
      await expect.poll(async () => (await savedById(first, path)).get(s1.id)?.['color']).toBe('mint')
      await expect.poll(() => settingsColor(first)).toBe('mint')

      // S2 and H: Mint too
      await highlightText(window, 2, S2.text, 'key')
      expect((await drawnHighlights(window, 2)).map((h) => h.color)).toEqual(['mint', 'mint'])

      // an area on scanned.pdf page 2 and 4: Pink
      await openBookAt(first, scanned, { page: 2, direction })
      await dragAc1(window, 2)
      await window.keyboard.press('4')
      await expect.poll(async () => (await drawnHighlights(window, 2)).map((h) => h.color)).toEqual(['pink'])
      const area = (await savedHighlights(first, scanned))[0]
      expect(area?.['color']).toBe('pink')
      expect(area?.['kind']).toBe('area')
      await expect.poll(() => settingsColor(first)).toBe('pink')

      // restart: both are drawn in their colors and H still uses Pink
      await first.close({ keepUserData: true })
      const second = await session.launch({ userDataDir: first.userDataDir })
      await openBookAt(second, path, { page: 2, direction })
      await waitTextLayers(second.window, [2, 3])
      await expect
        .poll(async () => (await drawnHighlights(second.window, 2)).map((h) => h.color))
        .toEqual(['mint', 'mint'])
      await highlightText(second.window, 2, S3.lines[0].text, 'key')
      const colors = (await drawnHighlights(second.window, 2)).map((h) => h.color)
      expect(colors, `${direction}: H after the restart`).toEqual(['mint', 'mint', 'pink'])
      await openBookAt(second, scanned, { page: 2, direction })
      await expect.poll(async () => (await drawnHighlights(second.window, 2)).map((h) => h.color)).toEqual(['pink'])
      await finish(second)
      await second.close({ keepUserData: true })
    }
  })

  test('F016_AC2_recolorKeepsEverythingElse', SERIAL, async () => {
    test.setTimeout(180_000)
    const path = generated(FILE)
    const saved = await fixtureHighlight(1, 'S1')
    const launched = await session.launch({ saved: { book: path, items: [saved] } })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitTextLayers(window, [2, 3])
    await selectHighlight(window, 2, saved.id)

    // the selected pill: five swatches (Sunny marked), "Add note" and "Delete highlight"
    for (const color of COLORS) {
      await expect(swatch(window, color)).toBeVisible()
      await expect(swatch(window, color)).toHaveAttribute('aria-pressed', color === 'sunny' ? 'true' : 'false')
    }
    await expect(addNoteButton(window)).toBeVisible()
    await expect(deleteButton(window)).toBeVisible()

    // the Sky swatch recolors it; the saved item keeps everything else; settings are unchanged
    await swatch(window, 'sky').click()
    await expect.poll(async () => (await drawnHighlights(window, 2))[0]?.color).toBe('sky')
    await expect.poll(async () => (await savedById(launched, path)).get(saved.id)?.['color']).toBe('sky')
    const item = (await savedById(launched, path)).get(saved.id)
    expect(item).toMatchObject({
      id: saved.id,
      createdAt: saved.createdAt,
      kind: 'text',
      page: saved.page,
      rects: saved.rects,
      text: saved.text
    })
    expect(await settingsColor(launched)).not.toBe('sky')

    // F-010's row: a Sky dot named "Sky"
    await openPanel(window, 'button', 1)
    await expect(rowOf(window, saved.id).getByRole('img', { name: 'Sky', exact: true })).toBeVisible()
    expect((await hookRowsWithNotes(window))[0]).toMatchObject({ id: saved.id, color: 'sky' })
    await window.getByRole('button', { name: 'Close highlights', exact: true }).click()
    await expect(panel(window)).toBeHidden()

    // the digits recolor it too (Mint, then Sky again)
    if ((await getHighlightSelection(window)).selectedId !== saved.id) await selectHighlight(window, 2, saved.id)
    await window.keyboard.press('2')
    await expect.poll(async () => (await drawnHighlights(window, 2))[0]?.color).toBe('mint')
    await window.keyboard.press('3')
    await expect.poll(async () => (await drawnHighlights(window, 2))[0]?.color).toBe('sky')
    await expect.poll(async () => (await savedById(launched, path)).get(saved.id)?.['color']).toBe('sky')
    expect(await settingsColor(launched)).not.toBe('sky')
    expect(await highlightBoxes(window, 2)).toHaveLength(1)

    // redrawn within 100 ms of the save resolving (measured in the page)
    const ms = await recolorAndMeasureRedraw(window, 2, saved.id, 'pink')
    expect(ms, 'the highlight is redrawn in Pink').toBeGreaterThanOrEqual(0)
    expect(ms).toBeLessThan(100)
    await finish(launched)
  })

  test('F016_AC4_oldAndOddValuesDrawnAndKept', async () => {
    test.setTimeout(180_000)
    const copy = await copyToTemp(book(DEEPWORK), DEEPWORK)
    session.track(copy.dir)
    const rectAt = (y: number): [number, number, number, number] => [72, y, 300, y + 14]
    // v0.2 shape: no color, no note
    const plain1 = { ...sampleHighlight(1, 20), rects: [rectAt(600)] }
    const plain2 = { ...sampleHighlight(2, 20), rects: [rectAt(540)] }
    // odd stored values
    const oddColor = { ...sampleHighlight(3, 20), rects: [rectAt(480)], color: 'red' }
    const oddNote = { ...sampleHighlight(4, 20), rects: [rectAt(420)], note: 42 }
    const items = [plain1, plain2, oddColor, oddNote]
    const launched = await session.launch({ saved: { book: copy.path, items } })
    const { window } = launched
    await openBookAt(launched, copy.path, { page: 20 })
    await expect.poll(async () => (await drawnHighlights(window, 20)).length, { timeout: 30_000 }).toBe(4)

    // all drawn as Sunny, no badge
    const drawn = await drawnHighlights(window, 20)
    for (const entry of drawn) {
      expect(entry.color, entry.id).toBe('sunny')
      expect(entry.hasNote, entry.id).toBe(false)
    }
    await expect(window.getByTestId('note-badge')).toHaveCount(0)
    expect(await rectBackground(window, 20)).toBe(await highlightToken(window, 'sunny'))

    // the file is not touched by opening
    expect([...(await savedById(launched, copy.path)).values()]).toEqual(items)

    // recoloring one: only that item gains `color`
    await updateViaStore(window, plain1.id, { color: 'mint' })
    let file = await savedById(launched, copy.path)
    expect(file.get(plain1.id)).toEqual({ ...plain1, color: 'mint' })
    expect(file.get(plain2.id)).toEqual(plain2)
    expect(file.get(oddColor.id)).toEqual(oddColor)
    expect(file.get(oddNote.id)).toEqual(oddNote)

    // another change: the odd values stay exactly as they were
    await updateViaStore(window, plain2.id, { note: 'a real note' })
    file = await savedById(launched, copy.path)
    expect(file.get(plain2.id)).toEqual({ ...plain2, note: 'a real note' })
    expect(file.get(plain1.id)).toEqual({ ...plain1, color: 'mint' })
    expect(file.get(oddColor.id)?.['color']).toBe('red')
    expect(file.get(oddNote.id)?.['note']).toBe(42)
    expect(file.get(oddColor.id)).toEqual(oddColor)
    expect(file.get(oddNote.id)).toEqual(oddNote)
    // and they are still drawn as Sunny without a note
    const after = await drawnHighlights(window, 20)
    expect(after.find((h) => h.id === oddColor.id)).toMatchObject({ color: 'sunny', hasNote: false })
    expect(after.find((h) => h.id === oddNote.id)).toMatchObject({ color: 'sunny', hasNote: false })
    await finish(launched)
  })

  test('F016_AC6_everyColorVisibleInEveryTheme', async () => {
    test.setTimeout(300_000)
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, generated('one-page.pdf'))
    await waitTextLayers(window, [1])
    expect(await textLayerCount(window, 1)).toBeGreaterThan(0)

    // the heading "Page 1" highlighted once; then each color in each theme
    await highlightText(window, 1, 'Page 1', 'key')
    const drawn = await drawnUnion(window, 1)
    expect(drawn.width).toBeGreaterThan(10)
    const id = (await drawnHighlights(window, 1))[0].id
    const meanOf = (values: Float64Array): number => values.reduce((sum, v) => sum + v, 0) / values.length

    for (const name of THEME_NAMES) {
      await chooseTheme(window, name)
      await expectThemeApplied(window, name)
      await waitShownRendered(window, 1)
      for (const color of COLORS as readonly ColorId[]) {
        await updateViaStore(window, id, { color })
        // the theme fade and the highlight's fade are over
        await window.waitForTimeout(500)
        await window.mouse.move(2, 2)
        const label = `${name} ${color}`

        const rect = await pageRect(window, 1)
        const box = { x: rect.x + drawn.x, y: rect.y + drawn.y, width: drawn.width, height: drawn.height }
        const bare = { ...box, x: box.x + box.width + 30 }
        const highlighted = await pixelLuminances(await screenshotRegion(window, box))
        const plain = await pixelLuminances(await screenshotRegion(window, bare))

        // F-008 AC-5's two checks
        expect(Math.abs(meanOf(highlighted) - meanOf(plain)), `${label}: mean luminance vs bare page`).toBeGreaterThanOrEqual(0.05)
        const sorted = Float64Array.from(highlighted).sort()
        const text = name === 'Dark' ? sorted[sorted.length - 1] : sorted[0]
        expect(contrastRatio(text, percentile(highlighted, 50)), `${label}: heading contrast`).toBeGreaterThanOrEqual(4.5)

        // the layer's background is the theme's token
        expect(await rectBackground(window, 1), `${label}: background equals --highlight-${color}`).toBe(
          await highlightToken(window, color)
        )
      }
    }
    // the five tokens differ from each other in every theme (colors are told apart)
    const tokens = new Set<string>()
    for (const color of COLORS) tokens.add(await highlightToken(window, color))
    expect(tokens.size).toBe(5)
    await finish(launched)
  })
})
