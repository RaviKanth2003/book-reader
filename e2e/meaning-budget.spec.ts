// F-036 AC-5: the measured budgets. @slow (BOOK_READER_FULL=1) and @serial: run alone, never next to another test
// or a memory measurement. Time is read in the renderer (the hook's shownMs: key press to the popup in the page);
// memory is main's working set (the Browser part), each level a median of 21 samples (F-032's rule).
import { expect, test } from '@playwright/test'
import { launchApp, makeUserDataDir, type LaunchedApp } from './helpers/launch'
import { level } from './helpers/memory-rule'
import { meaningOpens, meaningState, pageLookup, popupOf, selectByDrag, selectByRange, writeMeaningBook } from './helpers/meaning'
import { expectNoPageErrors, expectInnerSize, setContentSize } from './helpers/book-spread'
import { openPath, setCurrentPage } from './helpers/open-book'
import { workingSetByType } from './helpers/render-window'
import { SERIAL } from './helpers/serial'
import { waitTextLayers } from './helpers/text-highlighter'
import { rm } from 'node:fs/promises'
import { settledHighlights } from './helpers/highlights'
import { waitShownRendered } from './helpers/render-window'

const median = (values: number[]): number => level(values, 0, values.length - 1)

async function start(): Promise<{ launched: LaunchedApp; folder: string }> {
  const launched = await launchApp({ userDataDir: await makeUserDataDir(), ocr: 'off' })
  const book = await writeMeaningBook()
  const { window, app } = launched
  await setContentSize(app, 1600, 900)
  await expectInnerSize(window, 1600, 900)
  expect(['opened', 'unchanged']).toContain(await openPath(window, book.path))
  await setCurrentPage(window, 2)
  await settledHighlights(window)
  await waitShownRendered(window, 2)
  await waitTextLayers(window, [2, 3])
  return { launched, folder: book.folder }
}

/** The Browser working set in MB, 21 samples one after another: the level is their median. */
async function browserLevel(launched: LaunchedApp): Promise<number> {
  const samples: number[] = []
  for (let i = 0; i < 21; i++) {
    samples.push((await workingSetByType(launched.app)).byType.Browser)
    await launched.window.waitForTimeout(100)
  }
  return median(samples)
}

test.describe('meaning budgets', SERIAL, () => {
  // Catches: an index read on every lookup (warm over 100 ms), a whole index parsed into JS strings (memory over
  // 20 MB after the first lookup), a leak per lookup (over 5 MB between lookup 1 and 50), a slow first lookup
  // (over 300 ms), a measurement that is not the press-to-popup time (the hook's shownMs is checked to be a number).
  test('F036_AC5_measuredBudgets @slow', async () => {
    test.setTimeout(600_000)
    const folders: string[] = []
    try {
      // Cold: the first lookup after an app start, median of 3 starts.
      const cold: number[] = []
      for (let run = 0; run < 3; run++) {
        const { launched, folder } = await start()
        folders.push(folder)
        await selectByDrag(launched.window, 2, 'walk')
        await launched.window.keyboard.press('d')
        await expect(popupOf(launched.window)).toBeVisible({ timeout: 15_000 })
        const state = await meaningState(launched.window)
        expect(typeof state.shownMs, 'the hook reports the time').toBe('number')
        cold.push(state.shownMs as number)
        await expectNoPageErrors(launched)
        await launched.close()
      }
      expect(median(cold), `first lookup medians of ${cold.map((c) => c.toFixed(0)).join(', ')} ms`).toBeLessThanOrEqual(300)

      // Warm and memory in one run.
      const { launched, folder } = await start()
      folders.push(folder)
      const { window, app } = launched
      const before = await browserLevel(launched)
      await selectByDrag(window, 2, 'walk')
      await window.keyboard.press('d')
      await expect(popupOf(window)).toBeVisible({ timeout: 15_000 })
      expect(await meaningOpens(app)).toBe(1)
      const afterFirst = await browserLevel(launched)

      // 20 presses of D on single words, each different from the one before
      const words = ['run', 'walked', 'children', 'running', 'xylophone', 'florbish', 'strange', 'answer', 'program', 'bright']
      const warm: number[] = []
      for (let i = 0; i < 20; i++) {
        await selectByRange(window, 2, words[i % words.length])
        await window.keyboard.press('d')
        await expect(popupOf(window)).toBeVisible()
        const state = await meaningState(window)
        expect(typeof state.shownMs).toBe('number')
        warm.push(state.shownMs as number)
      }
      expect(median(warm), `later lookups: ${warm.map((w) => w.toFixed(0)).join(', ')} ms`).toBeLessThanOrEqual(100)

      // up to 50 lookups of different words
      for (let i = 0; i < 30; i++) {
        const result = await pageLookup(window, `w${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}xq`)
        expect('ok' in result).toBe(true)
      }
      const after50 = await browserLevel(launched)
      expect(await meaningOpens(app), 'one open for all of it').toBe(1)
      expect(afterFirst - before, `main grew ${(afterFirst - before).toFixed(1)} MB at the first lookup`).toBeLessThanOrEqual(20)
      expect(after50 - afterFirst, `main grew ${(after50 - afterFirst).toFixed(1)} MB from lookup 1 to 50`).toBeLessThanOrEqual(5)
      await expectNoPageErrors(launched)
      await launched.close()
    } finally {
      for (const folder of folders) await rm(folder, { recursive: true, force: true })
    }
  })
})
