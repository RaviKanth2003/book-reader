// F-032 AC-1 and AC-2: the memory budget above fit. @slow: BOOK_READER_FULL=1, the laptop alone, one run
// at a time, run twice (`--repeat-each=2`). Each run writes its samples with the per-process split to
// test-results/f032/<test>-<run>.json; the main session compares the two files at Gate 2 (the rule's
// "allowance used in both runs" part). The rule itself (spec "Memory measurement rule"): every sample below
// the limit, one sample in [limit, limit + 20) allowed and reported, anything else fails.
import { expect, test } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expectInnerSize, expectNoPageErrors, setContentSize, shownPages } from './helpers/book-spread'
import {
  coverageReport,
  expectDetailSharp,
  pageDrawing,
  watchCoverage
} from './helpers/detail'
import { book } from './helpers/fixtures'
import { launchApp, requests, type LaunchedApp } from './helpers/launch'
import { memoryRuleVerdict, level } from './helpers/memory-rule'
import { blur } from './helpers/navigation'
import { getOpenBook, openPath, setCurrentPage } from './helpers/open-book'
import { workingSetByType, type WorkingSetByType } from './helpers/render-window'
import { SERIAL } from './helpers/serial'
import { waitTextLayers } from './helpers/text-highlighter'
import { waitNewSpreadRendered } from './helpers/themes'
import { zoomToPercent } from './helpers/zoom'

const JAVA = 'java precisely.pdf'
const DPR = 1.5
const BACKDROP_MAX = 2_000_000
const DETAIL_MAX = 16_777_216

interface Sample {
  step: string
  mb: number
  byType: WorkingSetByType
}

test.describe('memory budget', SERIAL, () => {
  let launched: LaunchedApp | null = null
  test.afterEach(async () => {
    await launched?.close()
    launched = null
  })

  const shownNumbers = async (window: LaunchedApp['window']): Promise<number[]> => (await shownPages(window)).map((p) => p.page)

  /** Every shown page: a backdrop of at most 2 MP and at most one detail canvas of at most 16 MP. */
  async function expectCanvasBudget(window: LaunchedApp['window'], label: string): Promise<void> {
    for (const n of await shownNumbers(window)) {
      const drawing = await pageDrawing(window, n)
      expect(drawing.backdrop, `${label}: page ${n} has a backdrop`).not.toBeNull()
      expect(drawing.backdrop?.pixels ?? Infinity, `${label}: page ${n} backdrop pixels`).toBeLessThanOrEqual(BACKDROP_MAX)
      const details = await window.locator(`[data-testid="page-canvas"][data-page-number="${n}"] [data-testid="page-detail"]`).count()
      expect(details, `${label}: page ${n} has at most one detail canvas`).toBeLessThanOrEqual(1)
      if (drawing.detail !== null) {
        expect(drawing.detail.pixelWidth * drawing.detail.pixelHeight, `${label}: page ${n} detail pixels`).toBeLessThanOrEqual(DETAIL_MAX)
      }
    }
  }

  async function sampleWhenIdle(launchedApp: LaunchedApp, step: string, since: number, samples: Sample[]): Promise<void> {
    const { window, app } = launchedApp
    for (const n of await shownNumbers(window)) await expectDetailSharp(window, n, step, 30_000, since)
    await expectCanvasBudget(window, step)
    await window.waitForTimeout(250)
    const { total, byType } = await workingSetByType(app)
    samples.push({ step, mb: total, byType })
  }

  async function writeSamples(name: string, samples: Sample[], verdict: unknown): Promise<void> {
    const folder = join('test-results', 'f032')
    await mkdir(folder, { recursive: true })
    const run = test.info().repeatEachIndex + 1
    await writeFile(join(folder, `${name}-${run}.json`), JSON.stringify({ samples, verdict }, null, 2))
  }

  // Wrong implementations this catches:
  //   a detail kept for a page that left            working set over 1500 MB after the turns
  //   a detail or backdrop above its pixel cap      a canvas over 2 MP (backdrop) or 16 MP (detail)
  //   a sample without the per-process split        byType missing from the result file (AC-6)
  test('F032_AC1_zoom400ScrollAndTurnUnder1500 @slow', async () => {
    test.setTimeout(20 * 60_000)
    launched = await launchApp({ args: [`--force-device-scale-factor=${DPR}`], ocr: 'off' })
    const { window, app } = launched
    await setContentSize(app, 1600, 900)
    await expectInnerSize(window, 1600, 900)
    expect(await openPath(window, book(JAVA))).toBe('opened')
    await setCurrentPage(window, 2)
    await zoomToPercent(window, 400)
    await window.evaluate(`document.querySelector('[data-testid="book-view"]').scrollTop = 0`)
    for (const n of await shownNumbers(window)) await expectDetailSharp(window, n, 'at 400%', 30_000)

    const samples: Sample[] = []
    try {
      // 10 wheel steps, top to bottom.
      const room = (await window.evaluate(
        `(() => { const v = document.querySelector('[data-testid="book-view"]'); return v.scrollHeight - v.clientHeight })()`
      )) as number
      expect(room, 'the spread at 400% overflows the window').toBeGreaterThan(900)
      await window.mouse.move(800, 450)
      for (let i = 1; i <= 10; i++) {
        const since = Date.now()
        await window.mouse.wheel(0, Math.ceil(room / 10))
        await sampleWhenIdle(launched, `wheel ${i}`, since, samples)
      }
      // 10 turns.
      for (let i = 1; i <= 10; i++) {
        const before = await shownNumbers(window)
        await blur(window)
        const since = Date.now()
        await window.keyboard.press('PageDown')
        await waitNewSpreadRendered(window, before)
        await sampleWhenIdle(launched, `turn ${i}`, since, samples)
      }
    } finally {
      await writeSamples('F032_AC1', samples, memoryRuleVerdict(samples.map((s) => s.mb), 1500))
    }

    expect(samples, 'a sample after each of the 20 steps').toHaveLength(20)
    for (const sample of samples) expect(Object.keys(sample.byType).sort()).toEqual(['Browser', 'GPU', 'Other', 'Tab', 'Utility'])
    const verdict = memoryRuleVerdict(samples.map((s) => s.mb), 1500)
    expect(verdict.pass, `the memory rule at 1500 MB: ${verdict.reason} (max ${verdict.max.toFixed(1)}; levels ${level(samples.map((s) => s.mb), 0, 19).toFixed(1)})`).toBe(true)
    await expectNoPageErrors(launched)
    expect((await requests(app)).blocked).toEqual([])
  })

  // Wrong implementations this catches:
  //   a turn that shows a blank or placeholder page   a coverage violation on some frame
  //   a detail slower than 500 ms after a turn         expectDetailSharp's wait (AC-4's turn rule)
  //   text layers keeping detail canvases alive        working set over 960 MB
  test('F032_AC2_zoom200TextLayersUnder960 @slow', async () => {
    test.setTimeout(20 * 60_000)
    // The highlight-memory.spec.ts scenario (spec AC-2): dpr 1 and the default window, unlike AC-1.
    launched = await launchApp({ ocr: 'off' })
    const { window, app } = launched
    expect(await openPath(window, book(JAVA))).toBe('opened')
    await zoomToPercent(window, 200)
    for (const n of await shownNumbers(window)) await expectDetailSharp(window, n, 'at 200%', 30_000)
    await watchCoverage(window)

    const samples: Sample[] = []
    try {
      for (let spread = 1; spread <= 20; spread++) {
        const before = (await getOpenBook(window))?.currentPage
        await blur(window)
        const since = Date.now()
        await window.keyboard.press('PageDown')
        await expect.poll(async () => (await getOpenBook(window))?.currentPage, { timeout: 15_000 }).not.toBe(before)
        const shown = (await getOpenBook(window))?.currentPage ?? 1
        // AC-4's turn rule: the detail of every shown page covers what is visible within 500 ms of the turn.
        await expect.poll(async () => (await shownNumbers(window)).length, { timeout: 15_000 }).toBeGreaterThan(0)
        for (const n of await shownNumbers(window)) await expectDetailSharp(window, n, `turn ${spread}`, 500, since)
        await waitTextLayers(window, [shown]).catch(() => undefined) // a scanned page has no layer
        await sampleWhenIdle(launched, `turn ${spread}`, since, samples)
      }
    } finally {
      await writeSamples('F032_AC2', samples, memoryRuleVerdict(samples.map((s) => s.mb), 960))
    }

    const report = await coverageReport(window)
    expect(report.violations, 'a shown page was not covered at some frame of the 20 turns').toEqual([])
    expect(samples, 'a sample after each of the 20 turns').toHaveLength(20)
    for (const sample of samples) expect(Object.keys(sample.byType).sort()).toEqual(['Browser', 'GPU', 'Other', 'Tab', 'Utility'])
    const verdict = memoryRuleVerdict(samples.map((s) => s.mb), 960)
    expect(verdict.pass, `the memory rule at 960 MB: ${verdict.reason} (max ${verdict.max.toFixed(1)})`).toBe(true)
    await expectNoPageErrors(launched)
    expect((await requests(app)).blocked).toEqual([])
  })
})

// The rule is what AC-1 and AC-2 are judged by: its own cases, both ways (no app, fast).
test.describe('memory rule', () => {
  test('F032_memoryRule_verdictCases', () => {
    expect(memoryRuleVerdict([900, 1000, 1099.9], 1100)).toMatchObject({ pass: true, allowance: null, max: 1099.9 })
    expect(memoryRuleVerdict([900, 1110, 1000], 1100)).toMatchObject({ pass: true, allowance: 1110 })
    expect(memoryRuleVerdict([900, 1100], 1100)).toMatchObject({ pass: true, allowance: 1100 })
    expect(memoryRuleVerdict([900, 1120], 1100).pass).toBe(false)
    expect(memoryRuleVerdict([1105, 1110], 1100).pass).toBe(false)
    expect(memoryRuleVerdict([], 960).pass).toBe(false)
    expect(level([5, 1, 3], 0, 2)).toBe(3)
    expect(level([1, 2, 3, 4], 1, 2)).toBe(2.5)
  })
})
