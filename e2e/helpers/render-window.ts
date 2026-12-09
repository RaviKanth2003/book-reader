import type { ElectronApplication, Page } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { BookReaderTestHook, OpenOutcome } from '../../src/shared/e2e'

// F-024's e2e helpers. e2e code has no DOM types: the page-side code is a string, or a function
// that reads the document through `globalThis` (a function, never a string, in `waitForFunction`:
// Playwright evaluates a string predicate with eval, which the app's CSP blocks).

type HookHost = { __bookReaderTest: BookReaderTestHook }

interface El {
  getAttribute(name: string): string | null
  querySelector(selector: string): El | null
}
interface Doc {
  querySelectorAll(selector: string): ArrayLike<El>
}

/** The pages whose canvas holds a render: `__bookReaderTest.renderedPages()`. */
export function renderedPages(window: Page): Promise<number[]> {
  return window.evaluate(() => (globalThis as unknown as HookHost).__bookReaderTest.renderedPages())
}

/** `__bookReaderTest.getPageKind(n)`. */
export function pageKind(window: Page, n: number): Promise<'text' | 'scanned'> {
  return window.evaluate(
    (page) => (globalThis as unknown as HookHost).__bookReaderTest.getPageKind(page),
    n
  )
}

/** Waits until the rendered pages are exactly `pages` (ascending). Fails with what it saw. */
export async function waitWindowIdle(window: Page, pages: number[], timeout = 60_000) {
  try {
    await window.waitForFunction(
      (want) => {
        const have = (globalThis as unknown as HookHost).__bookReaderTest.renderedPages()
        return have.length === want.length && have.every((page, i) => page === want[i])
      },
      pages,
      { timeout }
    )
  } catch (error) {
    const have = await renderedPages(window).catch((reason: unknown) => String(reason))
    throw new Error(
      `the render window never became idle: wanted [${pages.join(', ')}], rendered ` +
        `${Array.isArray(have) ? `[${have.join(', ')}]` : String(have)} (${String(error).split('\n')[0]})`,
      { cause: error }
    )
  }
}

/** Waits until every shown page is rendered, and `mustInclude` is one of the shown pages. */
export async function waitShownRendered(window: Page, mustInclude: number, timeout = 60_000) {
  try {
    await window.waitForFunction(
      (want) => {
        // Everything inline: the predicate runs in the page, where this file's helpers don't exist.
        const doc = (globalThis as unknown as { document: Doc }).document
        const wrappers = Array.from(doc.querySelectorAll('[data-testid="spread-page"]'))
        if (!wrappers.some((w) => Number(w.getAttribute('data-page')) === want)) return false
        return wrappers.every(
          (w) =>
            w.querySelector('[data-testid="page-canvas"]')?.getAttribute('data-state') === 'rendered'
        )
      },
      mustInclude,
      { timeout }
    )
  } catch (error) {
    const seen = (await window.evaluate(`Array.from(document.querySelectorAll(
      '[data-testid="spread-page"]')).map((w) => w.getAttribute('data-page') + ':' +
      ((w.querySelector('[data-testid="page-canvas"]') || w).getAttribute('data-state')))`)) as string[]
    throw new Error(
      `the shown spread never became rendered with page ${mustInclude} in it; shown: ` +
        `${seen.join(', ') || 'nothing'} (${String(error).split('\n')[0]})`,
      { cause: error }
    )
  }
}

/**
 * One entry of the canvas log: a page canvas changed, or was mounted, at `t` (performance.now()).
 * `state: 'started'` marks the moment its render began (the canvas got pixels).
 */
export interface CanvasLogEntry {
  page: number
  state: string | null
  kind: string | null
  /** Inside a `spread-page` wrapper, not a hidden `window-page` one. */
  shown: boolean
  t: number
}

/**
 * Starts the canvas log: a MutationObserver (childList and attributes, subtree) records an entry
 * for every page canvas in the book view whenever its `data-state`, `data-page-kind` or shown
 * wrapper changes, and for every newly mounted canvas. A remount shows up as a new entry (usually
 * `loading`). Safe to call twice.
 */
export async function watchCanvasLog(window: Page): Promise<void> {
  await window.evaluate(`(() => {
    if (window.__canvasLog) return
    const log = []
    const last = new WeakMap()
    const scan = () => {
      document.querySelectorAll('[data-testid="book-view"] [data-testid="page-canvas"]').forEach((el) => {
        const state = el.getAttribute('data-state')
        const kind = el.getAttribute('data-page-kind')
        const shown = !!el.closest('[data-testid="spread-page"]')
        const signature = state + '|' + kind + '|' + shown
        if (last.get(el) === signature) return
        last.set(el, signature)
        log.push({ page: Number(el.getAttribute('data-page-number')), state, kind, shown, t: performance.now() })
      })
    }
    const observer = new MutationObserver(scan)
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-state', 'data-page-kind', 'data-testid']
    })
    // A render starts when its canvas gets pixels (width > 0): recorded as state 'started'.
    const starts = new MutationObserver((records) => {
      for (const record of records) {
        const canvas = record.target
        if (!(canvas.width > 0)) continue
        // F-032: a detail canvas is no page render (F-024's meanings stay).
        if (canvas.getAttribute('data-testid') === 'page-detail') continue
        const wrapper = canvas.closest('[data-testid="page-canvas"]')
        if (!wrapper || !wrapper.closest('[data-testid="book-view"]')) continue
        log.push({
          page: Number(wrapper.getAttribute('data-page-number')),
          state: 'started',
          kind: null,
          shown: !!wrapper.closest('[data-testid="spread-page"]'),
          t: performance.now()
        })
      }
    })
    starts.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['width'] })
    window.__canvasLog = { log, scan }
    scan()
  })()`)
}

/** The log entries from index `from` on (all by default). */
export function canvasLog(window: Page, from = 0): Promise<CanvasLogEntry[]> {
  return window.evaluate(`(() => {
    const host = window.__canvasLog
    if (!host) throw new Error('watchCanvasLog was not called')
    host.scan()
    return host.log.slice(${from})
  })()`) as Promise<CanvasLogEntry[]>
}

/** The log length now, and each canvas's `data-state` by page number at this moment. */
export function logMark(window: Page): Promise<{ length: number; last: Record<number, string> }> {
  return window.evaluate(`(() => {
    const host = window.__canvasLog
    if (!host) throw new Error('watchCanvasLog was not called')
    host.scan()
    const last = {}
    document.querySelectorAll('[data-testid="book-view"] [data-testid="page-canvas"]').forEach((el) => {
      last[el.getAttribute('data-page-number')] = el.getAttribute('data-state')
    })
    return { length: host.log.length, last }
  })()`) as Promise<{ length: number; last: Record<number, string> }>
}

/**
 * Starts recording, on every DOM mutation, how many distinct pages have a rendered canvas (the
 * definition of `renderedPages()`). `renderedMax` reads the largest number seen.
 */
export async function watchRenderedMax(window: Page): Promise<void> {
  await window.evaluate(`(() => {
    const record = { max: 0 }
    const count = () => {
      const pages = new Set()
      document.querySelectorAll('[data-testid="book-view"] [data-testid="page-canvas"][data-state="rendered"]').forEach((el) => {
        const canvas = el.querySelector('canvas')
        if (canvas && canvas.width > 0) pages.add(el.getAttribute('data-page-number'))
      })
      return pages.size
    }
    const observer = new MutationObserver(() => { record.max = Math.max(record.max, count()) })
    observer.observe(document.body, { subtree: true, childList: true, attributes: true })
    window.__renderedMax = record
    record.max = count()
  })()`)
}

export function renderedMax(window: Page): Promise<number> {
  return window.evaluate(`window.__renderedMax ? window.__renderedMax.max : -1`) as Promise<number>
}

/** The working set of all the app's processes in MB (1 MB = 1024 KB), from `app.getAppMetrics()`. */
export async function workingSetMB(app: ElectronApplication): Promise<number> {
  return (await workingSetByType(app)).total
}

/** F-032 AC-6: the process groups a memory sample is split into (others summed as `Other`). */
export type ProcessGroup = 'Browser' | 'Tab' | 'GPU' | 'Utility' | 'Other'
export type WorkingSetByType = Record<ProcessGroup, number>

/**
 * F-032 AC-6: the working set in MB, in total and per process type (`getAppMetrics()` `type`).
 * Throws when the parts don't add up to the total within 1 MB.
 */
export async function workingSetByType(
  app: ElectronApplication
): Promise<{ total: number; byType: WorkingSetByType }> {
  const rows = await app.evaluate(({ app: electronApp }) =>
    electronApp.getAppMetrics().map((metric) => ({ type: metric.type, kb: metric.memory.workingSetSize }))
  )
  const byType: WorkingSetByType = { Browser: 0, Tab: 0, GPU: 0, Utility: 0, Other: 0 }
  let totalKb = 0
  for (const row of rows) {
    const group: ProcessGroup =
      row.type === 'Browser' || row.type === 'Tab' || row.type === 'GPU' || row.type === 'Utility'
        ? row.type
        : 'Other'
    byType[group] += row.kb / 1024
    totalKb += row.kb
  }
  const total = totalKb / 1024
  const sum = byType.Browser + byType.Tab + byType.GPU + byType.Utility + byType.Other
  if (Math.abs(sum - total) > 1) {
    throw new Error(`the per-type working sets add up to ${sum} MB, not the total ${total} MB`)
  }
  return { total, byType }
}

export interface CoverTiming {
  outcome: OpenOutcome
  /** From the `openPath` call until it resolved. */
  openMs: number | null
  /** Until the first `spread-page` for page 1 appeared. */
  layoutMs: number | null
  /** Until page 1 of the shown spread was `rendered` (null: not within 10 s). */
  coverMs: number | null
}

/**
 * One `evaluate`, timed in the page with performance.now(): installs an observer, takes t0, calls
 * `__bookReaderTest.openPath`, and resolves when the shown page 1 is rendered (or after 10 s).
 */
export function openUntilCoverRendered(window: Page, path: string): Promise<CoverTiming> {
  return window.evaluate(`(async () => {
    const hook = window.__bookReaderTest
    const t0 = performance.now()
    let openMs = null
    let layoutMs = null
    let coverMs = null
    let resolveCover
    const covered = new Promise((resolve) => { resolveCover = resolve })
    const check = () => {
      const wrapper = document.querySelector('[data-testid="spread-page"][data-page="1"]')
      if (wrapper && layoutMs === null) layoutMs = performance.now() - t0
      const done = wrapper && wrapper.querySelector('[data-testid="page-canvas"][data-state="rendered"]')
      if (done && coverMs === null) {
        coverMs = performance.now() - t0
        resolveCover()
      }
    }
    const observer = new MutationObserver(check)
    observer.observe(document.body, { subtree: true, childList: true, attributes: true })
    const opening = hook.openPath(${JSON.stringify(path)}).then((outcome) => {
      openMs = performance.now() - t0
      return outcome
    })
    await Promise.race([covered, new Promise((resolve) => setTimeout(resolve, 10000))])
    const outcome = await opening
    observer.disconnect()
    return { outcome, openMs, layoutMs, coverMs }
  })()`) as Promise<CoverTiming>
}

/**
 * Presses Enter and returns when the page saw the key (`performance.now()` in a capture
 * `keydown` listener), so a later log timestamp can be compared with it.
 */
export async function pressEnterTimed(window: Page): Promise<number> {
  await window.evaluate(`(() => {
    window.__enterAt = null
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') window.__enterAt = performance.now()
    }, { capture: true, once: true })
  })()`)
  await window.keyboard.press('Enter')
  const stamp = (await window.evaluate(`window.__enterAt`)) as number | null
  if (stamp === null) throw new Error('the page never saw the Enter key')
  return stamp
}

/** Writes `test-results/f024/<name>.json` (Playwright clears test-results at the start of a run). */
export async function writeResult(name: string, data: unknown): Promise<void> {
  const folder = join('test-results', 'f024')
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, `${name}.json`), JSON.stringify(data, null, 2))
}
