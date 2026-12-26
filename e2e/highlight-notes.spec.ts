// F-016 AC-3, AC-5, AC-7: notes. The UI test contract is at the top of helpers/highlight-notes.ts.
import { expect, test } from '@playwright/test'
import { SERIAL } from './helpers/serial'
import { mkdir, rm } from 'node:fs/promises'
import { win32 } from 'node:path'
import { expectNoPageErrors } from './helpers/book-spread'
import { makeAreaHighlight, savedHighlights as savedAreaFile, SCANNED, waitAreaTools } from './helpers/area-highlighter'
import { book, generated } from './helpers/fixtures'
import { addViaPreload, restoreViaPreload, settledHighlights, textInput, updateViaPreload, updateViaPreloadTimed } from './helpers/highlights'
import { bookIdentity, highlightsFilePath, readHighlightsFile, sampleHighlight, writeHighlightsFile } from './helpers/highlights-file'
import {
  SAVE_FAILED_TOAST,
  addNoteButton,
  badges,
  drawnHighlights,
  editNoteButton,
  hookRowsWithNotes,
  noteBox,
  noteCount,
  noteEditor,
  notSavedLine,
  savedById,
  selectHighlight,
  swatch
} from './helpers/highlight-notes'
import { closeButton, openPanel, panel, rowOf } from './helpers/highlights-panel'
import { logLines, logText, makeUserDataDir, requests, type LaunchedApp } from './helpers/launch'
import { libraryHeading, recentCards } from './helpers/library'
import { getOpenBook, openPath, toastTexts } from './helpers/open-book'
import { copyToTemp, killApp } from './helpers/reopen'
import { pageKind } from './helpers/render-window'
import {
  deleteButton,
  dragAcross,
  firstSpanText,
  fixtureHighlight,
  getHighlightSelection,
  highlightText,
  highlightTextSpec,
  highlightBoxes,
  highlightSession,
  openBookAt,
  undoButton,
  waitTextBoxes,
  waitTextLayers
} from './helpers/text-highlighter'

const FILE = 'highlight-text.pdf'
const DEEPWORK = 'DeepWork.pdf'
const PAGE = 20

test.describe('highlight notes', () => {
  const session = highlightSession()
  test.afterEach(() => session.cleanup())

  async function finish(launched: LaunchedApp) {
    expect((await requests(launched.app)).blocked).toEqual([])
    await expectNoPageErrors(launched)
  }

  const savedNote = async (launched: LaunchedApp, path: string, id: string): Promise<unknown> =>
    (await savedById(launched, path)).get(id)?.['note']

  test('F016_AC3_noteTypeSaveCloseBadgePanel', async () => {
    test.setTimeout(180_000)
    const path = generated(FILE)
    const saved = await fixtureHighlight(1, 'S1')
    const launched = await session.launch({ saved: { book: path, items: [saved] } })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitTextLayers(window, [2, 3])
    await selectHighlight(window, 2, saved.id)

    // "Add note" opens the editor with the focus in its text box
    await addNoteButton(window).click()
    await expect(noteEditor(window)).toBeVisible()
    await expect(noteBox(window)).toBeFocused()
    await expect(badges(window)).toHaveCount(0)

    // "First line", Enter, "second line"; 1 s after the last key it is saved, the editor stays open
    await window.keyboard.type('First line')
    await window.keyboard.press('Enter')
    await window.keyboard.type('second line')
    await window.waitForTimeout(1000)
    await expect.poll(() => savedNote(launched, path, saved.id), { timeout: 5000 }).toBe('First line\nsecond line')
    await expect(noteEditor(window)).toBeVisible()
    await expect(noteBox(window)).toHaveValue('First line\nsecond line')

    // a badge appears at the highlight
    await expect(badges(window)).toHaveCount(1)
    expect(await drawnHighlights(window, 2)).toEqual([expect.objectContaining({ id: saved.id, hasNote: true })])

    // Escape closes the editor (and only the editor)
    await window.keyboard.press('Escape')
    await expect(noteEditor(window)).toBeHidden()
    expect((await getHighlightSelection(window)).selectedId).toBe(saved.id)

    // F-010's row shows the first 2 lines of the note
    await openPanel(window, 'button', 1)
    await expect(rowOf(window, saved.id)).toContainText('First line')
    await expect(rowOf(window, saved.id)).toContainText('second line')
    expect((await hookRowsWithNotes(window))[0]).toMatchObject({ id: saved.id, note: 'First line\nsecond line' })
    await closeButton(window).click()
    await expect(panel(window)).toBeHidden()

    // the button now reads "Edit note"; deselect, then the badge selects the highlight and reopens the editor
    await expect(editNoteButton(window)).toBeVisible()
    await window.keyboard.press('Escape')
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBeNull()
    await badges(window).first().click()
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(saved.id)
    await expect(noteEditor(window)).toBeVisible()
    await expect(noteBox(window)).toHaveValue('First line\nsecond line')

    // N opens it too (after closing with "Done")
    await noteEditor(window).getByRole('button', { name: 'Done', exact: true }).click()
    await expect(noteEditor(window)).toBeHidden()
    await window.keyboard.press('n')
    await expect(noteEditor(window)).toBeVisible()
    await expect(noteBox(window)).toBeFocused()

    // all the text deleted, then closed: no `note` key in the file and the badge is gone
    await window.keyboard.press('Control+a')
    await window.keyboard.press('Delete')
    await window.keyboard.press('Escape')
    await expect(noteEditor(window)).toBeHidden()
    await expect.poll(async () => (await savedById(launched, path)).get(saved.id)).toBeDefined()
    await expect
      .poll(async () => Object.keys((await savedById(launched, path)).get(saved.id) ?? {}), { timeout: 5000 })
      .not.toContain('note')
    await expect(badges(window)).toHaveCount(0)
    expect(await drawnHighlights(window, 2)).toEqual([expect.objectContaining({ id: saved.id, hasNote: false })])
    await finish(launched)
  })

  // One direction (e2e pruning 2026-11-27): the badge sits on the highlight inside its page, the same
  // in both reading directions (note-badge.tsx has no direction rule).
  for (const direction of ['ltr'] as const) {
    test(`F016_ADV11_badgeClearOfHighlightText_${direction}`, async () => {
      test.setTimeout(180_000)
      const path = generated(FILE)
      const saved = { ...(await fixtureHighlight(1, 'S1')), note: 'a note' }
      const launched = await session.launch({ saved: { book: path, items: [saved] } })
      const { window } = launched
      await openBookAt(launched, path, { page: 2, direction })
      await waitTextLayers(window, [2, 3])
      await expect(badges(window)).toHaveCount(1)
      const overlap = (await window.evaluate(`(() => {
        const b = document.querySelector('[data-testid="note-badge"]').getBoundingClientRect()
        return [...document.querySelectorAll('[data-testid="highlight-rect"]')]
          .map((el) => el.getBoundingClientRect())
          .filter((r) => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top).length
      })()`)) as number
      expect(overlap).toBe(0)
      await finish(launched)
    })
  }

  // ADV-25: the new highlight stays selected after H, so N opens its note editor at once.
  test('F016_ADV25_noteRightAfterHighlightKey', async () => {
    test.setTimeout(180_000)
    const path = generated(FILE)
    const S1 = (await highlightTextSpec()).sentences.S1
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitTextLayers(window, [2, 3])
    await highlightText(window, 2, S1.text, 'key')
    await window.keyboard.press('n')
    await window.keyboard.type('why this matters')
    await expect(noteEditor(window)).toBeVisible()
    await expect(noteBox(window)).toHaveValue('why this matters')
    const id = (await drawnHighlights(window, 2))[0].id
    await expect.poll(() => savedNote(launched, path, id), { timeout: 5000 }).toBe('why this matters')
    expect((await getHighlightSelection(window)).selectedId).toBe(id)
    await finish(launched)
  })

  // ADV-25 follow-up: the same holds for an area highlight (a scanned page, no text).
  test('F016_ADV25_noteRightAfterAreaHighlightKey', async () => {
    test.setTimeout(180_000)
    const path = generated(SCANNED)
    const launched = await session.launch()
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitAreaTools(window, [2, 3])
    await makeAreaHighlight(window, 2, 'key')
    const id = (await drawnHighlights(window, 2))[0].id
    await expect.poll(async () => (await getHighlightSelection(window)).selectedId).toBe(id)
    await window.keyboard.press('n')
    await expect(noteEditor(window)).toBeVisible()
    await window.keyboard.type('area note')
    await expect(noteBox(window)).toHaveValue('area note')
    await expect
      .poll(async () => (await savedAreaFile(launched, path)).map((item) => item['note']), { timeout: 15_000 })
      .toEqual(['area note'])
    await finish(launched)
  })

  test('F016_AC3_deleteUndoKeysAndLimit', async () => {
    test.setTimeout(180_000)
    const path = generated(FILE)
    const base = await fixtureHighlight(1, 'S1')
    const original = { ...base, color: 'mint', note: 'keep this note' }
    const launched = await session.launch({ saved: { book: path, items: [original] } })
    const { window } = launched
    await openBookAt(launched, path, { page: 2 })
    await waitTextLayers(window, [2, 3])
    await expect(badges(window)).toHaveCount(1)

    // delete a colored, noted highlight and Undo: both come back
    await selectHighlight(window, 2, original.id)
    await deleteButton(window).click()
    await expect.poll(async () => (await highlightBoxes(window, 2)).length).toBe(0)
    await expect(badges(window)).toHaveCount(0)
    await undoButton(window).click()
    await expect.poll(async () => (await drawnHighlights(window, 2)).length).toBe(1)
    expect((await drawnHighlights(window, 2))[0]).toMatchObject({ id: original.id, color: 'mint', hasNote: true })
    await expect(badges(window)).toHaveCount(1)
    expect((await savedById(launched, path)).get(original.id)).toEqual(original)

    // keys typed in the box type and change nothing else
    await selectHighlight(window, 2, original.id)
    await window.keyboard.press('n')
    await expect(noteBox(window)).toBeFocused()
    await window.keyboard.press('Control+End')
    const pageBefore = (await getOpenBook(window))?.currentPage
    for (const key of ['H', '1', 'N']) await window.keyboard.press(key)
    await window.keyboard.press('Delete')
    await window.keyboard.press('ArrowRight')
    await expect(noteBox(window)).toHaveValue('keep this noteH1N')
    await expect.poll(() => savedNote(launched, path, original.id), { timeout: 5000 }).toBe('keep this noteH1N')
    // still one highlight, still Mint, not deleted, same page, editor still open
    const items = await savedById(launched, path)
    expect(items.size).toBe(1)
    expect(items.get(original.id)).toEqual({ ...original, note: 'keep this noteH1N' })
    expect((await drawnHighlights(window, 2))[0]).toMatchObject({ id: original.id, color: 'mint' })
    expect((await getOpenBook(window))?.currentPage).toBe(pageBefore)
    await expect(noteEditor(window)).toBeVisible()

    // the box stops at 2,000 characters and shows a count from 1,800 on
    await window.keyboard.press('Control+a')
    await window.keyboard.insertText('a'.repeat(1799))
    await expect(noteBox(window)).toHaveValue('a'.repeat(1799))
    await expect(noteCount(window)).toHaveCount(0)
    await window.keyboard.insertText('a')
    await expect(noteCount(window)).toHaveText('1,800 / 2,000')
    await window.keyboard.insertText('b'.repeat(500))
    expect((await noteBox(window).inputValue()).length).toBe(2000)
    await expect(noteCount(window)).toHaveText('2,000 / 2,000')
    await expect(noteBox(window)).toHaveAttribute('maxlength', '2000')
    await finish(launched)
  })

  test('F016_AC5_failedNoteSaveKeepsDraft', async () => {
    test.setTimeout(420_000)
    const copy = await copyToTemp(book(DEEPWORK), DEEPWORK)
    session.track(copy.dir)
    const item = { ...sampleHighlight(1, PAGE), rects: [[72, 600, 300, 614]] as Array<[number, number, number, number]>, note: 'old note' }
    const launched = await session.launch({ saved: { book: copy.path, items: [item] } })
    const { window } = launched
    await openBookAt(launched, copy.path, { page: PAGE })
    const opened = await settledHighlights(window)
    const key = opened.bookKey as string
    const file = highlightsFilePath(launched.userDataDir, copy.path)
    const id = item.id

    // control: a valid update works (so the refusals below are refusals of the rules, not of a missing API)
    expect(await updateViaPreload(window, key, id, { color: 'mint' })).toMatchObject([{ id, color: 'mint' }])
    const bytes = await readHighlightsFile(launched.userDataDir, copy.path)

    // every refusal of the spec's list rejects and changes nothing on disk
    const refused: Array<[string, () => Promise<unknown>]> = [
      ['unknown id', () => updateViaPreload(window, key, '11111111-1111-4111-8111-111111111111', { note: 'x' })],
      ['unknown bookKey', () => updateViaPreload(window, 'f'.repeat(32), id, { note: 'x' })],
      ['missing bookKey', () => updateViaPreload(window, undefined, id, { note: 'x' })],
      ['color outside the five', () => updateViaPreload(window, key, id, { color: 'red' })],
      ['note of 0 characters', () => updateViaPreload(window, key, id, { note: '' })],
      ['note of 2,001 characters', () => updateViaPreload(window, key, id, { note: 'a'.repeat(2001) })],
      ['note not a string', () => updateViaPreload(window, key, id, { note: 5 })],
      ['no change key', () => updateViaPreload(window, key, id, {})],
      ['unknown key', () => updateViaPreload(window, key, id, { colour: 'mint' })],
      ['note of 40,000 characters', () => updateViaPreload(window, key, id, { note: 'a'.repeat(40_000) })],
      ['add with an unknown color', () => addViaPreload(window, key, { ...textInput(3, 'x'), color: 'red' })],
      [
        'restore over 32,768 characters',
        () => restoreViaPreload(window, key, [{ ...sampleHighlight(2, 5), extra: 'x'.repeat(33_000) }])
      ]
    ]
    for (const [label, call] of refused) {
      await expect(call(), label).rejects.toThrow()
      expect(await readHighlightsFile(launched.userDataDir, copy.path), label).toBe(bytes)
    }
    expect(await logLines(launched, '[highlights]')).not.toHaveLength(0)

    // a failed save while typing: one toast, the editor keeps the text and "Not saved yet"
    await expect.poll(async () => (await highlightBoxes(window, PAGE)).length, { timeout: 30_000 }).toBe(1)
    await selectHighlight(window, PAGE, id)
    await window.keyboard.press('n')
    await expect(noteBox(window)).toHaveValue('old note')
    await window.keyboard.press('Control+End')
    const tmpFolder = `${file}.tmp`
    await mkdir(tmpFolder, { recursive: true })
    await window.keyboard.type(' plus more')
    await expect(notSavedLine(window)).toBeVisible({ timeout: 10_000 })
    const toast = SAVE_FAILED_TOAST(DEEPWORK)
    await expect.poll(async () => (await toastTexts(window)).filter((t) => t === toast).length).toBe(1)
    await expect(noteEditor(window)).toBeVisible()
    await expect(noteBox(window)).toHaveValue('old note plus more')
    expect(await readHighlightsFile(launched.userDataDir, copy.path)).toBe(bytes)
    // still once
    await window.waitForTimeout(500)
    expect((await toastTexts(window)).filter((t) => t === toast)).toHaveLength(1)

    // saving works again: the next keystroke saves the text and the line goes away
    await rm(tmpFolder, { recursive: true, force: true })
    await window.keyboard.type('!')
    await expect.poll(() => savedNote(launched, copy.path, id), { timeout: 10_000 }).toBe('old note plus more!')
    await expect(notSavedLine(window)).toBeHidden()
    await expect(noteEditor(window)).toBeVisible()
    await finish(launched)
    await launched.close({ keepUserData: true })

    // a changed book: update and restore are refused, the file is untouched
    const identity = await bookIdentity(copy.path)
    const changedItem = sampleHighlight(3, 5)
    const raw = JSON.stringify({
      schemaVersion: 1,
      book: { ...identity, fileSize: identity.fileSize + 1 },
      highlights: [changedItem]
    })
    const changedDir = await makeUserDataDir()
    session.track(changedDir)
    await writeHighlightsFile(changedDir, copy.path, [], { raw })
    const changedRun = await session.launch({ userDataDir: changedDir })
    expect(['opened', 'unchanged']).toContain(await openPath(changedRun.window, copy.path))
    const changedState = await settledHighlights(changedRun.window)
    expect(changedState.status).toBe('changed')
    const changedBytes = await readHighlightsFile(changedRun.userDataDir, copy.path)
    await expect(
      updateViaPreload(changedRun.window, changedState.bookKey, changedItem.id, { note: 'x' })
    ).rejects.toThrow()
    await expect(
      restoreViaPreload(changedRun.window, changedState.bookKey as string, [sampleHighlight(9, 6)])
    ).rejects.toThrow()
    expect(await readHighlightsFile(changedRun.userDataDir, copy.path)).toBe(changedBytes)
    await finish(changedRun)
    await changedRun.close({ keepUserData: true })

    // a read-only file (a newer version): update, restore and add are refused
    const readOnlyItem = sampleHighlight(4, 6)
    const readOnlyLaunch = await session.launch({
      saved: { book: copy.path, items: [readOnlyItem], schemaVersion: 999 }
    })
    expect(['opened', 'unchanged']).toContain(await openPath(readOnlyLaunch.window, copy.path))
    const readOnlyState = await settledHighlights(readOnlyLaunch.window)
    expect(readOnlyState.readOnly).toBe(true)
    const readOnlyBytes = await readHighlightsFile(readOnlyLaunch.userDataDir, copy.path)
    const roKey = readOnlyState.bookKey as string
    await expect(updateViaPreload(readOnlyLaunch.window, roKey, readOnlyItem.id, { color: 'mint' })).rejects.toThrow()
    await expect(restoreViaPreload(readOnlyLaunch.window, roKey, [sampleHighlight(9, 6)])).rejects.toThrow()
    await expect(addViaPreload(readOnlyLaunch.window, roKey, { ...textInput(3, 'x'), color: 'mint' })).rejects.toThrow()
    expect(await readHighlightsFile(readOnlyLaunch.userDataDir, copy.path)).toBe(readOnlyBytes)
    await finish(readOnlyLaunch)
  })

  test('F016_AC7_noteAndColorSurviveKill', SERIAL, async () => {
    test.setTimeout(300_000)
    const copy = await copyToTemp(book(DEEPWORK), DEEPWORK)
    session.track(copy.dir)
    const first = await session.launch()
    const { window } = first
    await openBookAt(first, copy.path, { page: PAGE })
    expect(await pageKind(window, PAGE), `DeepWork.pdf page ${PAGE} must be a text page`).toBe('text')
    await waitTextLayers(window, [PAGE])

    // a highlight of the page's first line, via the keyboard
    const text = await firstSpanText(window, PAGE)
    await dragAcross(window, PAGE, await waitTextBoxes(window, PAGE, text))
    await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('text')
    await window.keyboard.press('h')
    await expect.poll(async () => (await drawnHighlights(window, PAGE)).length, { timeout: 15_000 }).toBe(1)
    const id = (await drawnHighlights(window, PAGE))[0].id

    // Lavender and the note `zebra-quartz-7 note`
    await selectHighlight(window, PAGE, id)
    await swatch(window, 'lavender').click()
    await expect.poll(async () => (await drawnHighlights(window, PAGE))[0]?.color).toBe('lavender')
    await window.keyboard.press('n')
    await expect(noteBox(window)).toBeFocused()
    await window.keyboard.type('zebra-quartz-7 note')

    // the draft is saved 1 s after the last key; the kill comes just after that
    await window.waitForTimeout(1300)
    await killApp(first.app)
    await first.close({ keepUserData: true })

    // D20: a normal start shows the Library with the killed book first in Recent and opens
    // nothing; its Recent card opens it at the saved page.
    const second = await session.launch({ userDataDir: first.userDataDir, reload: false })
    await expect(libraryHeading(second.window)).toBeVisible({ timeout: 30_000 })
    await expect(recentCards(second.window).first()).toHaveAttribute('data-file-stem', DEEPWORK.replace(/\.pdf$/i, ''))
    expect(await getOpenBook(second.window)).toBeNull()
    await recentCards(second.window).first().dblclick()
    await expect
      .poll(async () => (await getOpenBook(second.window))?.currentPage ?? null, { timeout: 60_000 })
      .toBe(PAGE)
    expect((await getOpenBook(second.window))?.path).toBe(copy.path)
    await openBookAt(second, copy.path, { page: PAGE })
    await expect.poll(async () => (await drawnHighlights(second.window, PAGE)).length, { timeout: 30_000 }).toBe(1)
    expect((await drawnHighlights(second.window, PAGE))[0]).toMatchObject({ id, color: 'lavender', hasNote: true })
    expect((await savedById(second, copy.path)).get(id)).toMatchObject({
      color: 'lavender',
      note: 'zebra-quartz-7 note'
    })
    await expect(badges(second.window)).toHaveCount(1)
    await finish(second)
  })

  test('F016_AC3_noteTypedJustBeforeNormalCloseIsSaved', async () => {
    test.setTimeout(180_000)
    const path = generated(FILE)
    const saved = await fixtureHighlight(1, 'S1')
    const first = await session.launch({ saved: { book: path, items: [saved] } })
    const { window } = first
    await openBookAt(first, path, { page: 2 })
    await waitTextLayers(window, [2, 3])
    await selectHighlight(window, 2, saved.id)
    await addNoteButton(window).click()
    await expect(noteBox(window)).toBeFocused()

    // typed, then the app is closed normally well under the 1 s debounce: nothing was saved yet
    await window.keyboard.type('late-note-kept-9')
    expect(await savedNote(first, path, saved.id)).toBeUndefined()
    await first.close({ keepUserData: true })

    // "the draft is saved by the close": the note is in the file after a relaunch
    const second = await session.launch({ userDataDir: first.userDataDir, reload: false })
    await openBookAt(second, path, { page: 2 })
    await expect.poll(() => savedNote(second, path, saved.id), { timeout: 15_000 }).toBe('late-note-kept-9')
    await finish(second)
  })

  test('F016_AC7_thousandNotedUpdateTimeAndLogClean', SERIAL, async () => {
    test.setTimeout(300_000)
    const copy = await copyToTemp(book(DEEPWORK), DEEPWORK)
    session.track(copy.dir)
    const items = Array.from({ length: 1000 }, (_, i) => ({
      ...sampleHighlight(i + 1, 1 + (i % 190)),
      note: `${i}`.padEnd(2000, 'n')
    }))
    const launched = await session.launch({ saved: { book: copy.path, items } })
    const { window } = launched
    expect(['opened', 'unchanged']).toContain(await openPath(window, copy.path))
    const opened = await settledHighlights(window)
    expect(opened.status).toBe('ok')
    expect(opened.highlights).toHaveLength(1000)
    const key = opened.bookKey as string
    const target = items[500].id

    // change, remove: each resolves within 500 ms
    const changed = await updateViaPreloadTimed(window, key, target, { note: `zebra-quartz-7${'c'.repeat(1986)}` })
    expect(changed.ms, 'update with a new note').toBeLessThan(500)
    expect(changed.highlight).toMatchObject([{ id: target }])
    const colored = await updateViaPreloadTimed(window, key, target, { color: 'pink' })
    expect(colored.ms, 'update with a color').toBeLessThan(500)
    const removed = await updateViaPreloadTimed(window, key, target, { note: null })
    expect(removed.ms, 'update that removes the note').toBeLessThan(500)
    expect(Object.keys(removed.highlight[0] ?? {})).not.toContain('note')

    // 2,001 characters: refused, nothing changes
    const before = await readHighlightsFile(launched.userDataDir, copy.path)
    await expect(updateViaPreload(window, key, target, { note: `zebra-quartz-7${'x'.repeat(1987)}` })).rejects.toThrow()
    expect(await readHighlightsFile(launched.userDataDir, copy.path)).toBe(before)

    // D10: neither the note text nor the book's full path is in main.log
    await expect
      .poll(async () => (await logLines(launched, '[highlights]')).length, { timeout: 10_000 })
      .toBeGreaterThan(0)
    const log = await logText(launched)
    expect(log).not.toContain('zebra-quartz-7')
    expect(log).not.toContain(copy.path)
    expect(log).not.toContain(win32.resolve(copy.path))
    await finish(launched)
  })
})
