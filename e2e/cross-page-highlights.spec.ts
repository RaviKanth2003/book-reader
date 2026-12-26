// F-029: a highlight across two pages is one highlight for the reader (a linked pair of items with
// one groupId). Fixture: highlight-text.pdf; S3 runs from page 2 onto page 3.
import { expect, test, type Page } from '@playwright/test'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { savedHighlights } from './helpers/area-highlighter'
import { expectInnerSize, expectNoPageErrors, expectShown, setContentSize, shownPages } from './helpers/book-spread'
import { exportButton, expectToast, savedToast, setNextSavePath, readBytes } from './helpers/export'
import { generated } from './helpers/fixtures'
import { UUID_V4, getHighlights, settledHighlights } from './helpers/highlights'
import { highlightsFilePath, readHighlightsFile, sampleHighlight } from './helpers/highlights-file'
import { badges, drawnHighlights, noteBox, noteEditor, selectHighlight } from './helpers/highlight-notes'
import { hookRows, openPanel, panelTitle, rowButtonOf } from './helpers/highlights-panel'
import { logLines, logText, requests, type LaunchedApp } from './helpers/launch'
import { getOpenBook, setCurrentPage, toastTexts } from './helpers/open-book'
import {
  deleteButton,
  deletedToasts,
  dragBetween,
  fixtureHighlight,
  getHighlightSelection,
  highlightSession,
  highlightText,
  highlightTextSpec,
  openBookAt,
  outlines,
  pageRect,
  undoButton,
  waitTextBoxes,
  waitTextLayers
} from './helpers/text-highlighter'

const FILE = 'highlight-text.pdf'
const DIRECTIONS = ['ltr', 'rtl'] as const
const GROUP = '00000000-0000-4000-8000-000000000900'

test.describe('cross-page highlights', () => {
  const session = highlightSession()
  test.afterEach(() => session.cleanup())

  async function finish(launched: LaunchedApp) {
    expect((await requests(launched.app)).blocked).toEqual([])
    await expectNoPageErrors(launched)
  }

  /** Drags S3 from its page-2 line to its page-3 line and presses `H`. */
  async function makeS3(window: Page): Promise<void> {
    const spec = await highlightTextSpec()
    const [part1, part2] = spec.sentences.S3.lines
    await expectShown(window, [2, 3])
    await waitTextLayers(window, [2, 3])
    const first = await waitTextBoxes(window, 2, part1.text)
    const second = await waitTextBoxes(window, 3, part2.text)
    await dragBetween(window, { page: 2, box: first[0] }, { page: 3, box: second[second.length - 1] })
    await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('text')
    await window.keyboard.press('h')
  }

  /** S3 as two saved items with one groupId (what main writes), plus `extra` on both. */
  async function savedPair(firstNumber: number, extra: Record<string, unknown> = {}) {
    const spec = await highlightTextSpec()
    return spec.sentences.S3.lines.map((line: { page: number; text: string; box: number[] }, i: number) => ({
      ...sampleHighlight(firstNumber + i, line.page),
      rects: [[...line.box]],
      text: line.text,
      groupId: GROUP,
      ...extra
    }))
  }

  const byPage = (items: Array<Record<string, unknown>>, page: number) => items.find((item) => item['page'] === page)

  /** The page numbers (2 or 3) on which at least one selected-outline is drawn. */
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

  // ---- AC-1 ------------------------------------------------------------------------------

  for (const direction of DIRECTIONS) {
    test(`F029_AC1_pairSavedInOneSave_${direction}`, async () => {
      test.setTimeout(120_000)
      const spec = await highlightTextSpec()
      const { S1, S3 } = spec.sentences
      const path = generated(FILE)
      const launched = await session.launch()
      const { window } = launched
      await openBookAt(launched, path, { page: 2, direction })
      await makeS3(window)

      await expect.poll(async () => (await savedHighlights(launched, path)).length, { timeout: 15_000 }).toBe(2)
      const saved = await savedHighlights(launched, path)
      const part2 = byPage(saved, 2)
      const part3 = byPage(saved, 3)
      expect(part2).toMatchObject({ kind: 'text' })
      expect(part3).toMatchObject({ kind: 'text' })
      expect(`${String(part2?.['text'])} ${String(part3?.['text'])}`).toBe(S3.text)
      expect(String(part2?.['groupId'])).toMatch(UUID_V4)
      expect(part3?.['groupId']).toBe(part2?.['groupId'])
      expect(part2?.['id']).not.toBe(part3?.['id'])
      const file = JSON.parse((await readHighlightsFile(launched.userDataDir, path)) ?? 'null') as {
        schemaVersion: number
      }
      expect(file.schemaVersion).toBe(1)

      // main.log: one line for the pair, counts only, never the text
      await expect.poll(async () => (await logLines(launched, 'added a pair')).length).toBe(1)
      const log = await logText(launched)
      expect(log).not.toContain(S3.text)
      expect(log).not.toContain(S3.lines[0].text)
      expect(log).not.toContain(S3.lines[1].text)

      // a highlight on one page has no groupId
      await highlightText(window, 2, S1.text, 'key')
      await expect.poll(async () => (await savedHighlights(launched, path)).length, { timeout: 15_000 }).toBe(3)
      const single = (await savedHighlights(launched, path)).find((item) => item['text'] === S1.text)
      expect(single).toBeDefined()
      expect(Object.keys(single ?? {})).not.toContain('groupId')
      await finish(launched)
    })
  }

  // ---- AC-2 ------------------------------------------------------------------------------

  test('F029_AC2_panelOneRowCountJumpSelectsBoth', async () => {
    test.setTimeout(150_000)
    const spec = await highlightTextSpec()
    const { S3 } = spec.sentences
    const path = generated(FILE)
    const s1 = await fixtureHighlight(1, 'S1')
    const s2 = await fixtureHighlight(2, 'S2')
    const launched = await session.launch({ saved: { book: path, items: [s1, s2] } })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await makeS3(window)
    await expect.poll(async () => (await getHighlights(window)).highlights.length, { timeout: 15_000 }).toBe(4)

    await openPanel(window, 'button')
    await expect(panelTitle(window)).toHaveText('Highlights (3)')
    await expect.poll(async () => (await hookRows(window)).length).toBe(3)
    const rows = await hookRows(window)
    const row = rows.find((r) => r.ids.length === 2)
    expect(row, 'one row holds the two parts of S3').toBeDefined()
    expect(row?.label).toBe('Pages 2–3')
    expect(row?.text).toBe(S3.text)
    expect(rows.filter((r) => r.ids.length === 1)).toHaveLength(2)

    // from page 4, a click on the row goes to page 2 and selects both parts
    await setCurrentPage(window, 4)
    await expectShown(window, [4])
    await rowButtonOf(window, row!.id).click()
    await expectShown(window, [2, 3])
    expect((await getOpenBook(window))?.currentPage).toBe(2)
    await expect.poll(async () => row!.ids.includes((await getHighlightSelection(window)).selectedId ?? '')).toBe(true)
    await expect.poll(() => outlinedPages(window), { timeout: 15_000 }).toEqual([2, 3])
    await finish(launched)
  })

  // ---- AC-3 ------------------------------------------------------------------------------

  test('F029_AC3_colourNoteDeleteUndoActOnPair', async () => {
    test.setTimeout(240_000)
    const path = generated(FILE)
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await makeS3(window)
    await expect.poll(async () => (await getHighlights(window)).highlights.length, { timeout: 15_000 }).toBe(2)
    const items = (await getHighlights(window)).highlights
    const id2 = items.find((h) => h.page === 2)!.id
    const id3 = items.find((h) => h.page === 3)!.id

    // select from the page-3 half, then Sky (3): both items are Sky
    await selectHighlight(window, 3, id3)
    await window.keyboard.press('3')
    await expect
      .poll(async () => (await savedHighlights(launched, path)).map((item) => item['color']), { timeout: 15_000 })
      .toEqual(['sky', 'sky'])

    // a note on one half is saved on both; one badge, on the first part
    await window.keyboard.press('n')
    await expect(noteEditor(window)).toBeVisible()
    await window.keyboard.type('Across the page')
    await window.keyboard.press('Escape')
    await expect(noteEditor(window)).toBeHidden()
    await expect
      .poll(async () => (await savedHighlights(launched, path)).map((item) => item['note']), { timeout: 15_000 })
      .toEqual(['Across the page', 'Across the page'])
    expect(await drawnHighlights(window, 2)).toEqual([expect.objectContaining({ id: id2, hasNote: true })])
    expect(await drawnHighlights(window, 3)).toEqual([expect.objectContaining({ id: id3, hasNote: false })])
    await expect(badges(window)).toHaveCount(1)

    // page 3 shown alone (single-page mode): the badge and the controls are on page 3
    await setContentSize(launched.app, 800, 700)
    await expectInnerSize(window, 800, 700)
    await setCurrentPage(window, 3)
    await expect.poll(async () => (await shownPages(window)).map((p) => p.page), { timeout: 15_000 }).toEqual([3])
    await expect(badges(window)).toHaveCount(1)
    const page3 = await pageRect(window, 3)
    const inPage3 = (box: { x: number; y: number; width: number; height: number } | null): boolean =>
      box !== null &&
      box.x >= page3.x - 1 &&
      box.y >= page3.y - 1 &&
      box.x + box.width <= page3.x + page3.width + 1 &&
      box.y + box.height <= page3.y + page3.height + 1
    expect(inPage3(await badges(window).first().boundingBox()), 'the badge is on page 3').toBe(true)
    await badges(window).first().click()
    await expect(noteEditor(window)).toBeVisible()
    await expect(noteBox(window)).toHaveValue('Across the page')
    await window.keyboard.press('Escape')
    await expect(noteEditor(window)).toBeHidden()
    await expect(deleteButton(window)).toBeVisible()
    // the selected pill (380 px) can be wider than a 360 px page, so check it is anchored to page 3:
    // its vertical centre is inside the page and its box overlaps the page horizontally
    const pill = await deleteButton(window).locator('xpath=ancestor::*[@data-ui="float"][1]').boundingBox()
    expect(pill, 'the pill has a box').not.toBeNull()
    if (pill) {
      const centreY = pill.y + pill.height / 2
      expect(centreY >= page3.y && centreY <= page3.y + page3.height, 'the pill sits on page 3 (vertically)').toBe(true)
      expect(pill.x < page3.x + page3.width && pill.x + pill.width > page3.x, 'the pill overlaps page 3 (horizontally)').toBe(true)
    }

    // the pill may end past a small page; its last button stays in the window
    const last = await deleteButton(window).boundingBox()
    expect(last, 'the Delete button has a box').not.toBeNull()
    if (last) expect(last.x + last.width, 'the Delete button ends inside the window').toBeLessThanOrEqual(800)

    // Delete removes both; one toast
    await deleteButton(window).click()
    await expect.poll(async () => (await savedHighlights(launched, path)).length, { timeout: 15_000 }).toBe(0)
    await expect.poll(async () => (await getHighlights(window)).highlights.length).toBe(0)
    expect(await deletedToasts(window)).toEqual(['Highlight deleted.'])

    // one Undo brings both back: same groupId, colour and note
    await undoButton(window).click()
    await expect.poll(async () => (await savedHighlights(launched, path)).length, { timeout: 15_000 }).toBe(2)
    const restored = await savedHighlights(launched, path)
    expect(restored.map((item) => item['page']).sort()).toEqual([2, 3])
    expect(String(restored[0]?.['groupId'])).toMatch(UUID_V4)
    expect(restored[1]?.['groupId']).toBe(restored[0]?.['groupId'])
    expect(restored.map((item) => item['color'])).toEqual(['sky', 'sky'])
    expect(restored.map((item) => item['note'])).toEqual(['Across the page', 'Across the page'])
    await finish(launched)

    // after a restart nothing is half done
    await launched.close({ keepUserData: true })
    const second = await session.launch({ userDataDir: launched.userDataDir })
    await openBookAt(second, path, { page: 2 })
    const reloaded = await settledHighlights(second.window)
    expect(reloaded.highlights).toHaveLength(2)
    const after = await savedHighlights(second, path)
    expect(after).toHaveLength(2)
    expect(after[1]?.['groupId']).toBe(after[0]?.['groupId'])
    expect(after.map((item) => item['color'])).toEqual(['sky', 'sky'])
    expect(after.map((item) => item['note'])).toEqual(['Across the page', 'Across the page'])
    await finish(second)
  })

  test('F029_AC3_halvesWithDifferentColoursDrawnInFirstPartColour', async () => {
    test.setTimeout(120_000)
    const path = generated(FILE)
    const [first, second] = await savedPair(1)
    const launched = await session.launch({
      saved: { book: path, items: [{ ...first, color: 'mint' }, { ...second, color: 'pink' }] }
    })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await expectShown(window, [2, 3])
    for (const page of [2, 3]) {
      const rects = window.locator(`[data-testid="highlight-layer"][data-page="${page}"] [data-testid="highlight-rect"]`)
      await expect(rects.first()).toBeVisible({ timeout: 15_000 })
      const colours = await rects.evaluateAll((els) => els.map((el) => el.getAttribute('data-highlight-color')))
      expect(colours.length).toBeGreaterThan(0)
      expect(new Set(colours)).toEqual(new Set(['mint']))
    }
    await finish(launched)
  })

  // ADV-25 follow-up: N right after H on a cross-page pair opens the note editor, the note is saved on both halves.
  test('F029_ADV25_noteRightAfterHighlightKeyOnPair', async () => {
    test.setTimeout(150_000)
    const path = generated(FILE)
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await makeS3(window)
    await expect.poll(async () => (await getHighlights(window)).highlights.length, { timeout: 15_000 }).toBe(2)
    const items = (await getHighlights(window)).highlights
    const id2 = items.find((h) => h.page === 2)!.id
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(id2)
    await window.keyboard.press('n')
    await expect(noteEditor(window)).toBeVisible()
    await window.keyboard.type('pair note')
    await expect(noteBox(window)).toHaveValue('pair note')
    await expect
      .poll(async () => (await savedHighlights(launched, path)).map((item) => item['note']), { timeout: 15_000 })
      .toEqual(['pair note', 'pair note'])
    await finish(launched)
  })

  // ---- AC-4 ------------------------------------------------------------------------------

  test('F029_AC4_exportOneQuote', async () => {
    test.setTimeout(150_000)
    const spec = await highlightTextSpec()
    const { S3 } = spec.sentences
    const path = generated(FILE)
    const s1 = await fixtureHighlight(1, 'S1')
    const s2 = await fixtureHighlight(2, 'S2')
    const pair = await savedPair(3, { note: 'Pair note' })
    const launched = await session.launch({ saved: { book: path, items: [s1, s2, ...pair] } })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await openPanel(window, 'button', 3)

    const out = await mkdtemp(join(tmpdir(), 'book-reader-f029-'))
    session.track(out)
    const fileName = 'highlight-text - highlights.md'
    const target = join(out, fileName)
    await window.clock.setFixedTime(new Date(2026, 10, 21, 12, 0, 0))
    await setNextSavePath(launched.app, target)
    await exportButton(window).click()

    await expectToast(window, savedToast(3, fileName))
    const md = (await readBytes(target)).toString('utf8')
    expect(md).toContain('3 highlights, exported from Book Reader on 2026-11-21.')
    expect(md.match(/^## Page 2$/gm)).toHaveLength(1)
    expect(md).not.toContain('## Page 3')
    expect(md).toContain(`> ${S3.text}\n\n*Sunny* — Pair note\n`)
    expect(md.match(/Pair note/g)).toHaveLength(1)
    expect((await toastTexts(window)).filter((t) => t.startsWith('Saved '))).toEqual([savedToast(3, fileName)])
    await finish(launched)
  })

  // ---- AC-6 ------------------------------------------------------------------------------

  test('F029_AC6_limitPairRefusedToastOnce', async () => {
    test.setTimeout(180_000)
    const path = generated(FILE)
    const items = Array.from({ length: 4999 }, (_, i) => sampleHighlight(i + 1, i % 2 === 0 ? 1 : 4))
    const launched = await session.launch({ saved: { book: path, items } })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    const before = await readHighlightsFile(launched.userDataDir, path)
    expect(before).not.toBeNull()
    expect(highlightsFilePath(launched.userDataDir, path)).toContain('.json')
    expect((await getHighlights(window)).highlights).toHaveLength(4999)

    // count every limit toast that ever appears (a toast closes by itself after a while)
    const limitToast = '"highlight-text.pdf" already has 5,000 highlights, the most Book Reader keeps for one book.'
    await window.evaluate(`(() => {
      const w = globalThis
      w.__limitToasts = 0
      const seen = new WeakSet()
      const scan = () => {
        for (const p of document.querySelectorAll('[data-testid="toast"] p')) {
          if (p.textContent === ${JSON.stringify(limitToast)} && !seen.has(p)) {
            seen.add(p)
            w.__limitToasts += 1
          }
        }
      }
      new MutationObserver(scan).observe(document.body, { childList: true, subtree: true, characterData: true })
      scan()
    })()`)
    const limitToastCount = (): Promise<number> =>
      window.evaluate(`globalThis.__limitToasts`) as Promise<number>

    await makeS3(window)

    await expect.poll(limitToastCount, { timeout: 15_000 }).toBe(1)
    // exactly once, and nothing was saved, not even one half
    await window.waitForTimeout(700)
    expect(await limitToastCount()).toBe(1)
    expect(await readHighlightsFile(launched.userDataDir, path)).toBe(before)
    expect((await getHighlights(window)).highlights).toHaveLength(4999)
    await finish(launched)
  })
})
