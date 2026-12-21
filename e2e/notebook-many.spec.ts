// F-050 AC-7: many highlights. @slow (BOOK_READER_FULL=1) and @serial: run alone, never next to another test run.
import { expect, test } from '@playwright/test'
import { SERIAL } from './helpers/serial'
import { generated } from './helpers/fixtures'
import { makeUserDataDir } from './helpers/launch'
import { libraryScope, libraryHeading } from './helpers/library'
import {
  booksTab,
  footers,
  manyHighlights,
  mountedItems,
  notebookState,
  notebookTab,
  rows,
  scrollNotebook,
  writeSyntheticHighlights
} from './helpers/notebook'
import { workingSetByType } from './helpers/render-window'
import { writeSettingsFile } from './helpers/settings'

test.describe('notebook with many highlights', SERIAL, () => {
  const scope = libraryScope()
  test.afterEach(() => scope.cleanup())

  async function start(files: number) {
    const lib = await scope.folder({ 'two-pages.pdf': generated('two-pages.pdf') })
    const userDataDir = await makeUserDataDir()
    await writeSettingsFile(userDataDir, { schemaVersion: 1, libraryFolders: [lib.dir] })
    for (let i = 0; i < files; i += 1) {
      await writeSyntheticHighlights(userDataDir, `D:\\gone\\many-${i}.pdf`, manyHighlights(5000, 200, 0))
    }
    const launched = await scope.launch({ userDataDir })
    await expect(libraryHeading(launched.window)).toBeVisible()
    return launched
  }

  // catches: every row mounted (no windowing), a last row that cannot be reached, a slow or memory-hungry list,
  // rows kept in the store after leaving
  test('F050_AC7_manyHighlightsWindowedAndFast @slow', async () => {
    test.setTimeout(10 * 60_000)
    const { app, window } = await start(3)
    await window.waitForTimeout(3000)
    const baseline = (await workingSetByType(app)).byType.Tab

    const started = Date.now()
    await notebookTab(window).click()
    await expect(rows(window).first()).toBeVisible({ timeout: 3_000 })
    expect(Date.now() - started).toBeLessThan(3_000)
    await expect.poll(async () => (await notebookState(window)).status, { timeout: 30_000 }).toBe('ok')
    expect((await notebookState(window)).rows).toBe(15_000)

    const reached: number[] = []
    for (const top of [0, 50_000, 400_000, 'end'] as const) {
      await scrollNotebook(window, top)
      await window.waitForTimeout(200)
      reached.push(await mountedItems(window))
    }
    for (const count of reached) expect(count).toBeLessThanOrEqual(40)
    await scrollNotebook(window, 'end')
    await expect(rows(window).last()).toBeInViewport()

    const during = (await workingSetByType(app)).byType.Tab
    expect(during - baseline).toBeLessThanOrEqual(100)

    await booksTab(window).click()
    expect((await notebookState(window)).rows).toBe(0)
  })

  // catches: no row cap (25,000 rows through IPC), a missing "Showing ... of ..." line
  test('F050_AC7_25000HighlightsListed20000 @slow', async () => {
    test.setTimeout(10 * 60_000)
    const { window } = await start(5)
    await notebookTab(window).click()
    await expect.poll(async () => (await notebookState(window)).status, { timeout: 60_000 }).toBe('ok')
    const state = await notebookState(window)
    expect(state.rows).toBe(20_000)
    expect(state.truncated).toEqual({ shown: 20_000, total: 25_000 })
    await scrollNotebook(window, 'end')
    await expect(footers(window).last()).toHaveText('Showing 20,000 of 25,000 highlights.')
  })
})
