import type { Page } from '@playwright/test'
import type { BookReaderTestHook, HookBox } from '../../src/shared/e2e'

// F-032's e2e helpers: the detail canvas above fit. e2e code has no DOM types: page-side code is a
// string, or reads the hook through globalThis.

/** The shape of `__bookReaderTest.pageDrawing(n)` (F-032 Data and interfaces). */
export interface PageDrawing {
  placeholder: boolean
  backdrop: { pixels: number; covers: HookBox } | null
  detail: { region: HookBox; pixelWidth: number; pixelHeight: number } | null
}

type DetailHook = BookReaderTestHook & { pageDrawing(n: number): PageDrawing }
type HookHost = { __bookReaderTest: DetailHook }

/** `window.__bookReaderTest.pageDrawing(n)`. */
export function pageDrawing(window: Page, n: number): Promise<PageDrawing> {
  return window.evaluate((page) => (globalThis as unknown as HookHost).__bookReaderTest.pageDrawing(page), n)
}

/** How a page's drawing sits on screen, in CSS px of the window. */
export interface VisiblePart {
  /** The page box (`page-canvas` wrapper). */
  box: HookBox
  /** The part of the box inside the reading area's client box, in px of the box; null: off screen. */
  visible: HookBox | null
}

/** The part of page `n` the reader can see (the page box cut with the reading area's client box). */
export function visiblePart(window: Page, n: number): Promise<VisiblePart> {
  return window.evaluate(`(() => {
    const wrapper = document.querySelector('[data-testid="page-canvas"][data-page-number="${n}"]')
    if (!wrapper) throw new Error('page ${n} is not shown')
    const view = document.querySelector('[data-testid="book-view"]')
    const b = wrapper.getBoundingClientRect()
    const v = view.getBoundingClientRect()
    const left = Math.max(b.left, v.left + view.clientLeft)
    const top = Math.max(b.top, v.top + view.clientTop)
    const right = Math.min(b.right, v.left + view.clientLeft + view.clientWidth)
    const bottom = Math.min(b.bottom, v.top + view.clientTop + view.clientHeight)
    return {
      box: { x: b.x, y: b.y, width: b.width, height: b.height },
      visible: right > left && bottom > top
        ? { x: left - b.left, y: top - b.top, width: right - left, height: bottom - top }
        : null
    }
  })()`) as Promise<VisiblePart>
}

export function devicePixelRatio(window: Page): Promise<number> {
  return window.evaluate(`window.devicePixelRatio`) as Promise<number>
}

const SLACK = 1

/**
 * AC-4: within `withinMs` (default 500) of `since` (default now) the detail canvas of page `n`
 * covers the whole visible part and holds `round(region x dpr)` pixels (within 1 px). Retries
 * until then (a page not shown yet counts as "not covered yet"); fails with what it saw.
 */
export async function expectDetailSharp(
  window: Page,
  n: number,
  what: string,
  withinMs = 500,
  since = Date.now()
): Promise<void> {
  const dpr = await devicePixelRatio(window)
  let seen: string
  for (;;) {
    try {
      const drawing = await pageDrawing(window, n)
      const part = await visiblePart(window, n)
      const d = drawing.detail
      const v = part.visible
      if (v === null) {
        if (d === null) return
        seen = 'page is off screen but has a detail canvas'
      } else if (d === null) {
        seen = 'no detail canvas'
      } else {
        const r = d.region
        const covers =
          r.x <= v.x + 0.01 &&
          r.y <= v.y + 0.01 &&
          r.x + r.width >= v.x + v.width - 0.01 &&
          r.y + r.height >= v.y + v.height - 0.01
        const wantW = Math.round(r.width * dpr)
        const wantH = Math.round(r.height * dpr)
        const sized = Math.abs(d.pixelWidth - wantW) <= SLACK && Math.abs(d.pixelHeight - wantH) <= SLACK
        seen = `region ${JSON.stringify(r)}, visible ${JSON.stringify(v)}, pixels ${d.pixelWidth}x${d.pixelHeight}, want ${wantW}x${wantH}`
        if (covers && sized) return
      }
    } catch (error) {
      seen = String(error).split('\n')[0]
    }
    if (Date.now() - since > withinMs) break
    await window.waitForTimeout(20)
  }
  throw new Error(`${what}: page ${n}'s detail did not cover the visible part within ${withinMs} ms (${seen})`)
}

/**
 * Starts recording on every animation frame: once every shown page has been covered (a drawn
 * backdrop or a visible stale drawing), a frame where a shown page is not covered is a violation
 * (a loading placeholder or an empty page).
 */
export async function watchCoverage(window: Page): Promise<void> {
  await window.evaluate(`(() => {
    const log = { frames: 0, painted: false, violations: [], stopped: false }
    window.__coverage = log
    const covered = (page) => {
      const wrapper = page.querySelector('[data-testid="page-canvas"]')
      if (!wrapper) return false
      const backdrop = wrapper.querySelector('[data-testid="page-backdrop"]')
      if (backdrop && backdrop.width > 0 && wrapper.getAttribute('data-state') === 'rendered') return true
      const stale = page.querySelector('[data-testid="stale-canvas"]')
      if (!stale) return false
      const r = stale.getBoundingClientRect()
      const cs = getComputedStyle(stale)
      return r.width > 0 && r.height > 0 && stale.width > 0 && stale.height > 0 &&
        cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0'
    }
    const tick = () => {
      if (log.stopped) return
      log.frames++
      const pages = Array.from(document.querySelectorAll('[data-testid="spread-page"]'))
      if (pages.length > 0) {
        const bad = pages.filter((p) => !covered(p))
        if (bad.length === 0) log.painted = true
        else if (log.painted && log.violations.length < 20) {
          log.violations.push('frame ' + log.frames + ': page ' + bad.map((p) => p.getAttribute('data-page') + ' (' +
            ((p.querySelector('[data-testid="page-canvas"]') || p).getAttribute('data-state')) + ')').join(', ') +
            ' not covered')
        }
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })()`)
}

export interface CoverageReport {
  frames: number
  painted: boolean
  violations: string[]
}

/** Stops the coverage watcher and returns what it saw. */
export function coverageReport(window: Page): Promise<CoverageReport> {
  return window.evaluate(`(() => {
    const log = window.__coverage
    if (!log) throw new Error('watchCoverage was not called')
    log.stopped = true
    return { frames: log.frames, painted: log.painted, violations: log.violations }
  })()`) as Promise<CoverageReport>
}

/** Starts counting renders: a backdrop or detail canvas of a shown page that gets pixels (`width` set above 0). */
export async function watchDrawCounts(window: Page): Promise<void> {
  await window.evaluate(`(() => {
    if (window.__drawCounts) { window.__drawCounts.backdrop = 0; window.__drawCounts.detail = 0; return }
    const counts = { backdrop: 0, detail: 0 }
    window.__drawCounts = counts
    new MutationObserver((records) => {
      for (const record of records) {
        const c = record.target
        if (!(c.width > 0)) continue
        const id = c.getAttribute('data-testid')
        if (id === 'page-backdrop') counts.backdrop++
        else if (id === 'page-detail') counts.detail++
      }
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['width'] })
  })()`)
}

/** Sets the render counts back to 0. */
export async function resetDrawCounts(window: Page): Promise<void> {
  await window.evaluate(`(() => { window.__drawCounts.backdrop = 0; window.__drawCounts.detail = 0 })()`)
}

export function drawCounts(window: Page): Promise<{ backdrop: number; detail: number }> {
  return window.evaluate(`(() => {
    if (!window.__drawCounts) throw new Error('watchDrawCounts was not called')
    return { backdrop: window.__drawCounts.backdrop, detail: window.__drawCounts.detail }
  })()`) as Promise<{ backdrop: number; detail: number }>
}

/** The computed `filter` of page `n`'s backdrop and detail canvas (null: no such canvas). */
export function canvasFilters(window: Page, n: number): Promise<{ backdrop: string | null; detail: string | null }> {
  return window.evaluate(`(() => {
    const wrapper = document.querySelector('[data-testid="page-canvas"][data-page-number="${n}"]')
    const of = (id) => {
      const c = wrapper && wrapper.querySelector('[data-testid="' + id + '"]')
      return c ? getComputedStyle(c).filter : null
    }
    return { backdrop: of('page-backdrop'), detail: of('page-detail') }
  })()`) as Promise<{ backdrop: string | null; detail: string | null }>
}

/**
 * AC-4 (T from spike S1): the mean absolute difference (0-255, RGB) between page `n`'s detail
 * canvas scaled down to the backdrop's resolution and the backdrop's same region. `shift`: the
 * backdrop region moves by that fraction of the page width (left instead of right at the page's
 * right edge), to prove that a wrong region does not pass.
 */
export function detailMatchesBackdrop(window: Page, n: number, shift = 0): Promise<number> {
  return window.evaluate(`(() => {
    const wrapper = document.querySelector('[data-testid="page-canvas"][data-page-number="${n}"]')
    if (!wrapper) throw new Error('page ${n} is not shown')
    const backdrop = wrapper.querySelector('[data-testid="page-backdrop"]')
    const detail = wrapper.querySelector('[data-testid="page-detail"]')
    if (!backdrop || !detail || !(detail.width > 0)) throw new Error('page ${n} has no backdrop or detail')
    const raw = detail.getAttribute('data-region')
    if (!raw) throw new Error('the detail of page ${n} has no data-region')
    const [rx, ry, rw, rh] = raw.split(',').map(Number)
    const box = wrapper.getBoundingClientRect()
    const kx = backdrop.width / box.width
    const ky = backdrop.height / box.height
    const sw = Math.max(1, Math.round(rw * kx))
    const sh = Math.max(1, Math.round(rh * ky))
    let sx = rx * kx
    const sy = ry * ky
    if (${shift} !== 0) {
      const dx = ${shift} * box.width * kx
      sx = sx + dx + sw <= backdrop.width ? sx + dx : sx - dx
    }
    const make = () => { const c = document.createElement('canvas'); c.width = sw; c.height = sh; return c }
    const a = make()
    const actx = a.getContext('2d')
    actx.imageSmoothingEnabled = true
    actx.imageSmoothingQuality = 'high'
    actx.drawImage(detail, 0, 0, detail.width, detail.height, 0, 0, sw, sh)
    const b = make()
    b.getContext('2d').drawImage(backdrop, sx, sy, sw, sh, 0, 0, sw, sh)
    const da = actx.getImageData(0, 0, sw, sh).data
    const db = b.getContext('2d').getImageData(0, 0, sw, sh).data
    let sum = 0
    let count = 0
    for (let i = 0; i < da.length; i += 4) {
      sum += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])
      count += 3
    }
    return sum / count
  })()`) as Promise<number>
}

/** Starts tracking every backdrop and detail canvas that is ever added to the document. */
export async function watchMountedCanvases(window: Page): Promise<void> {
  await window.evaluate(`(() => {
    if (window.__mounted) return
    const list = []
    window.__mounted = list
    const add = (node) => {
      if (!(node instanceof Element)) return
      const canvases = node.matches('canvas') ? [node] : Array.from(node.querySelectorAll('canvas'))
      for (const c of canvases) {
        const id = c.getAttribute('data-testid')
        if ((id === 'page-backdrop' || id === 'page-detail') && !list.some((e) => e.canvas === c)) {
          list.push({ canvas: c, id, mountedAt: performance.now() })
        }
      }
    }
    document.querySelectorAll('canvas').forEach(add)
    new MutationObserver((records) => {
      for (const record of records) record.addedNodes.forEach(add)
    }).observe(document.body, { subtree: true, childList: true })
  })()`)
}

/** `performance.now()` in the page: mark it just before an action, to tell old canvases from new ones. */
export function pageNow(window: Page): Promise<number> {
  return window.evaluate(`performance.now()`) as Promise<number>
}

export interface MountedCanvas {
  id: string
  mountedAt: number
  width: number
  height: number
  connected: boolean
}

/** Every tracked canvas with its pixel size now. */
export function mountedCanvases(window: Page): Promise<MountedCanvas[]> {
  return window.evaluate(`(() => {
    if (!window.__mounted) throw new Error('watchMountedCanvases was not called')
    return window.__mounted.map((e) => ({
      id: e.id, mountedAt: e.mountedAt, width: e.canvas.width, height: e.canvas.height, connected: e.canvas.isConnected
    }))
  })()`) as Promise<MountedCanvas[]>
}
