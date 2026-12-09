// Backlog (gap v0.1b #5): the memory probe at 200% with text layers. @slow: it runs at the release
// gate only (BOOK_READER_FULL=1), one team at a time, and its number is recorded next to F-024's.
import { expect, test } from '@playwright/test'
import { SERIAL } from './helpers/serial'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expectNoPageErrors } from './helpers/book-spread'
import { book } from './helpers/fixtures'
import { requests } from './helpers/launch'
import { blur } from './helpers/navigation'
import { getOpenBook } from './helpers/open-book'
import { workingSetByType, type WorkingSetByType } from './helpers/render-window'
import { highlightSession, openBookAt, waitTextLayers } from './helpers/text-highlighter'
import { waitNewSpreadRendered } from './helpers/themes'
import { zoomToPercent } from './helpers/zoom'

const JAVA = 'java precisely.pdf'
const SPREADS = 20

test.describe('highlight memory', SERIAL, () => {
  const session = highlightSession()
  test.afterEach(() => session.cleanup())

  test('memory at 200% with text layers (java precisely) @slow', async () => {
    test.setTimeout(15 * 60_000)
    const launched = await session.launch()
    const { window, app } = launched
    await openBookAt(launched, book(JAVA), { page: 1 })
    await zoomToPercent(window, 200)

    const samples: Array<{ spread: number; page: number | undefined; mb: number; byType: WorkingSetByType }> = []
    try {
      for (let spread = 1; spread <= SPREADS; spread++) {
        const before = (await getOpenBook(window))?.currentPage
        await blur(window)
        await window.keyboard.press('PageDown') // at 200% the spread overflows sideways, so → scrolls (F-006); PageDown turns
        await expect.poll(async () => (await getOpenBook(window))?.currentPage, { timeout: 15_000 }).not.toBe(before)
        await waitNewSpreadRendered(window, null)
        const shown = (await getOpenBook(window))?.currentPage ?? 1
        await waitTextLayers(window, [shown]).catch(() => undefined) // a scanned page has no layer
        await window.waitForTimeout(500)
        const { total, byType } = await workingSetByType(app) // F-032 AC-6: the per-process split
        samples.push({ spread, page: shown, mb: total, byType })
      }
    } finally {
      const folder = join('test-results', 'f008')
      await mkdir(folder, { recursive: true })
      await writeFile(join(folder, 'memory.json'), JSON.stringify({ samples }, null, 2))
    }

    for (const sample of samples) {
      expect(sample.mb, `working set after spread ${sample.spread}`).toBeLessThan(1024)
    }
    expect((await requests(app)).blocked).toEqual([])
    await expectNoPageErrors(launched)
  })
})
