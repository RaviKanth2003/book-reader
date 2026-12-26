// F-038 helpers: the scrubber's test hook, its elements and pointer positions, and the chapter rule
// read independently from PDF.js. e2e code has no DOM types: page-side code is a string.
//
// The bar's test contract (the builder must give the elements these):
//   role="slider", aria-label "Position in book"     the focusable bar
//   [data-testid="page-indicator"]                   the bar's page button, its whole textContent
//   [data-testid="indicator-page"]                   its page part (formatIndicator's text)
//   __bookReaderTest.scrubber()                      ScrubberSnapshot below; trackBox in window CSS
//     px; marks[].x and `position` (the knob's centre) in CSS px from the track's left edge
import { expect, type Locator, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

export interface TrackBox {
  x: number
  y: number
  width: number
  height: number
}

export interface ScrubberSnapshot {
  visible: boolean
  trackBox: TrackBox | null
  marks: { kind: string; page: number; x: number }[]
  position: number
  preview: { page: number; label: string } | null
}

export type Direction = 'ltr' | 'rtl'

/** `__bookReaderTest.scrubber()`, or null while the hook has no such function. */
export function scrubber(window: Page): Promise<ScrubberSnapshot | null> {
  return window.evaluate(`(() => {
    const hook = globalThis.__bookReaderTest
    return typeof hook.scrubber === 'function' ? hook.scrubber() : null
  })()`) as Promise<ScrubberSnapshot | null>
}

export const slider = (window: Page): Locator => window.getByRole('slider', { name: 'Position in book', exact: true })

export const pagePart = (window: Page): Locator => window.getByTestId('indicator-page')

/** The snapshot, once the hook exists and reports a track. */
export async function readyScrubber(window: Page): Promise<ScrubberSnapshot & { trackBox: TrackBox }> {
  await expect
    .poll(async () => ((await scrubber(window))?.trackBox?.width ?? 0) > 0, {
      timeout: 15_000,
      message: 'scrubber() reports a track'
    })
    .toBe(true)
  return (await scrubber(window)) as ScrubberSnapshot & { trackBox: TrackBox }
}

export const previewPage = async (window: Page): Promise<number | null> =>
  (await scrubber(window))?.preview?.page ?? null

export async function expectPreview(window: Page, page: number | null, label?: string): Promise<void> {
  await expect
    .poll(async () => (await scrubber(window))?.preview ?? null, { timeout: 5_000, message: 'the preview' })
    .toEqual(page === null ? null : { page, label })
}

/** The x (window px) of the middle of page `page`'s slot on the track. */
export function xOfPage(box: TrackBox, page: number, pageCount: number, direction: Direction = 'ltr'): number {
  const offset = ((page - 0.5) / pageCount) * box.width
  return box.x + (direction === 'ltr' ? offset : box.width - offset)
}

export const trackY = (box: TrackBox): number => box.y + box.height / 2

/** Puts the pointer on the track near its left end and waits until the bar is shown. */
export async function hoverBar(window: Page): Promise<ScrubberSnapshot & { trackBox: TrackBox }> {
  const { trackBox } = await readyScrubber(window)
  await window.mouse.move(trackBox.x + 3, trackY(trackBox))
  await expect.poll(async () => (await scrubber(window))?.visible, { timeout: 5_000, message: 'the bar is shown' }).toBe(true)
  return readyScrubber(window)
}

/** Clicks (press and release, no drag) the slot of `page`. */
export async function clickPage(window: Page, page: number, pageCount: number, direction: Direction = 'ltr') {
  const { trackBox } = await hoverBar(window)
  await window.mouse.click(xOfPage(trackBox, page, pageCount, direction), trackY(trackBox))
}

/** The opacity the reader sees: the product over the slider and its ancestors. */
export function barOpacity(window: Page): Promise<number> {
  return window.evaluate(`(() => {
    let el = document.querySelector('[role="slider"][aria-label="Position in book"]')
    if (!el) return -1
    let opacity = 1
    while (el) { opacity *= Number(getComputedStyle(el).opacity); el = el.parentElement }
    return opacity
  })()`) as Promise<number>
}

/** Starts a clock in the page: from the next pointer move (the one that leaves the row) until the bar is hidden. */
export async function watchHideDelay(window: Page): Promise<void> {
  await window.evaluate(`(() => {
    globalThis.__scrubberHideDelay = null
    document.addEventListener('pointermove', () => {
      const left = performance.now()
      const timer = setInterval(() => {
        if (globalThis.__bookReaderTest.scrubber().visible) return
        clearInterval(timer)
        globalThis.__scrubberHideDelay = performance.now() - left
      }, 20)
    }, { once: true, capture: true })
  })()`)
}

/** What `watchHideDelay` measured, in ms; null while the bar is still shown. */
export const hideDelay = (window: Page): Promise<number | null> =>
  window.evaluate('globalThis.__scrubberHideDelay') as Promise<number | null>

/** The pages of the marks of one kind, ascending. */
export const markPages = (snapshot: ScrubberSnapshot | null, kind: string): number[] | null =>
  snapshot === null ? null : snapshot.marks.filter((m) => m.kind === kind).map((m) => m.page).sort((a, b) => a - b)

export interface BookChapter {
  title: string
  page: number
}

/** The spec's "Chapters" rule, written again here over PDF.js's own outline of the file. */
export async function pdfjsChapters(file: string): Promise<BookChapter[]> {
  const { openPdf } = await import('../../scripts/lib/pdfjs-node.mjs')
  const pdf = await openPdf(new Uint8Array(await readFile(file)))
  try {
    type Raw = { title: string; dest?: unknown; items?: Raw[] }
    const pageOf = async (item: Raw): Promise<number | null> => {
      try {
        let dest = item.dest
        if (typeof dest === 'string') dest = await pdf.getDestination(dest)
        if (!Array.isArray(dest)) return null
        const first: unknown = dest[0]
        const index =
          typeof first === 'number' ? first : await pdf.getPageIndex(first as { num: number; gen: number })
        return index >= 0 && index < pdf.numPages ? index + 1 : null
      } catch {
        return null
      }
    }
    let level = ((await pdf.getOutline()) ?? []) as Raw[]
    while (level.length > 0) {
      const found: BookChapter[] = []
      for (const item of level) {
        const page = await pageOf(item)
        if (page !== null) found.push({ title: item.title.replace(/\s+/g, ' ').trim(), page })
      }
      if (found.length >= 2) {
        found.sort((a, b) => a.page - b.page)
        return found.filter((c, i) => i === 0 || c.page !== found[i - 1]!.page)
      }
      level = level.flatMap((item) => item.items ?? [])
    }
    return []
  } finally {
    await pdf.cleanup?.()
  }
}

// ---- the drawn bar ---------------------------------------------------------------------------
// What is on screen, not what scrubber() computes. The shapes are told apart by the sizes of the
// spec's "UI" section (track and fill 4 or 8 px thick, tick 2 x 12, dot 4 x 4 (6 x 6 on the Margin bar), knob 12 x 12), so no
// test ids are needed.

export interface DrawnShape {
  kind: 'bar' | 'tick' | 'dot' | 'knob'
  left: number
  right: number
  cx: number
  cy: number
  color: string
  shadow: string
  /** Opaque, visible, and not painted under the track or the fill. */
  seen: boolean
}

export interface DrawnBar {
  track: DrawnShape | null
  fill: DrawnShape | null
  ticks: DrawnShape[]
  dots: DrawnShape[]
  knobs: DrawnShape[]
  label: { text: string; color: string; background: string } | null
}

export function drawnBar(window: Page): Promise<DrawnBar> {
  return window.evaluate(`(() => {
    const slider = document.querySelector('[role="slider"][aria-label="Position in book"]')
    const whole = slider.getBoundingClientRect()
    const all = [...slider.querySelectorAll('*')]
    const shapes = []
    for (const el of all) {
      if (el.textContent.trim() !== '') continue
      const r = el.getBoundingClientRect()
      const w = Math.round(r.width)
      const h = Math.round(r.height)
      const kind = w === 2 && h === 12 ? 'tick' : (w === 4 && h === 4) || (w === 6 && h === 6) ? 'dot' : w === 12 && h === 12 ? 'knob'
        : (h === 4 || h === 8) && w > 12 ? 'bar' : null
      if (kind !== null) shapes.push({ el, r, kind })
    }
    const bars = shapes.filter((s) => s.kind === 'bar')
    const track = bars.find((s) => Math.abs(s.r.width - whole.width) <= 1) ?? null
    const fill = bars.find((s) => s !== track) ?? null
    // Hit testing gives the paint order; let every element take part while it is read.
    const before = all.map((el) => el.style.pointerEvents)
    all.forEach((el) => { el.style.pointerEvents = 'auto' })
    const describe = (s) => {
      const style = getComputedStyle(s.el)
      let opacity = 1
      for (let el = s.el; el && el !== slider; el = el.parentElement) opacity *= Number(getComputedStyle(el).opacity)
      const stack = document.elementsFromPoint(s.r.x + s.r.width / 2, s.r.y + s.r.height / 2)
      const own = stack.indexOf(s.el)
      const under = s === track ? [] : s === fill ? [track] : [track, fill]
      const onTop = own >= 0 && under.every((b) => b === null || !stack.includes(b.el) || stack.indexOf(b.el) > own)
      return {
        kind: s.kind,
        left: s.r.left,
        right: s.r.right,
        cx: s.r.x + s.r.width / 2,
        cy: s.r.y + s.r.height / 2,
        color: style.backgroundColor,
        shadow: style.boxShadow,
        seen: opacity === 1 && style.visibility === 'visible' && onTop
      }
    }
    const boxed = [...slider.children].find((el) => el.textContent.trim() !== '')
    const out = {
      track: track && describe(track),
      fill: fill && describe(fill),
      ticks: shapes.filter((s) => s.kind === 'tick').map(describe),
      dots: shapes.filter((s) => s.kind === 'dot').map(describe),
      knobs: shapes.filter((s) => s.kind === 'knob').map(describe),
      label: boxed ? {
        text: boxed.textContent,
        color: getComputedStyle(boxed.lastElementChild ?? boxed).color,
        background: getComputedStyle(boxed).backgroundColor
      } : null
    }
    all.forEach((el, i) => { el.style.pointerEvents = before[i] })
    return out
  })()`) as Promise<DrawnBar>
}
