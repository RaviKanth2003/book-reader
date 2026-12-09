// Zoom math (F-006): the zoom steps, fit width, a spread laid out at a fixed scale, where a new
// spread starts scrolling, keeping the view's center through a zoom, and the wheel accumulator.
// Pure: no DOM, no PDF.js.
//
// A "scale" is CSS px per PDF point of the spread's tallest page (plan, spec problem 1).
// 100 % = 1 point shown as 96 / 72 CSS px (the printed size).
import type { Size } from './render-size'
import type { PlacedPage, SpreadLayoutOptions } from './spread-layout'
import type { ReadingDirection, Spread } from './spreads'

export type Zoom = { mode: 'fit-spread' | 'fit-width' } | { mode: 'percent'; percent: number }
export type ZoomMode = Zoom['mode']

export const ZOOM_STEPS: readonly number[] = [25, 33, 50, 67, 75, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400]

export const CSS_PX_PER_POINT = 96 / 72
export const percentToScale = (percent: number): number => (percent / 100) * CSS_PX_PER_POINT
export const scaleToPercent = (scale: number): number => (scale / CSS_PX_PER_POINT) * 100

/**
 * The smallest step above `percent` ('in') or the largest step below it ('out'); null at an end.
 * Callers pass the rounded effective percent (what the toolbar shows), so 87 → 90 and 90 → 100.
 */
export function nextZoomStep(percent: number, direction: 'in' | 'out'): number | null {
  if (direction === 'in') return ZOOM_STEPS.find((step) => step > percent) ?? null
  for (let i = ZOOM_STEPS.length - 1; i >= 0; i--) {
    if (ZOOM_STEPS[i] < percent) return ZOOM_STEPS[i]
  }
  return null
}

const isPositive = (value: number): boolean => Number.isFinite(value) && value > 0

/** The page's size, or null when the page or its size is unusable. */
function sizeOf(pageSizes: readonly Size[], page: number): Size | null {
  const size = Number.isInteger(page) ? pageSizes[page - 1] : undefined
  if (size === undefined || !isPositive(size.width) || !isPositive(size.height)) return null
  return size
}

/** Height in points of the spread's tallest page; NaN if any size is unusable. */
export function referenceHeight(spread: Spread, pageSizes: readonly Size[]): number {
  if (spread.slots.length === 0) return Number.NaN
  let height = 0
  for (const { page } of spread.slots) {
    const size = sizeOf(pageSizes, page)
    if (size === null) return Number.NaN
    height = Math.max(height, size.height)
  }
  return height
}

/**
 * Each slot's width at the reference height, in points (the page's own ratio kept); null when a
 * size is unusable.
 */
function widthsAtReference(spread: Spread, pageSizes: readonly Size[], reference: number): number[] | null {
  const widths: number[] = []
  for (const { page } of spread.slots) {
    const size = sizeOf(pageSizes, page)
    if (size === null) return null
    widths.push((reference * size.width) / size.height)
  }
  return widths
}

/**
 * Floors a product that should land on an integer, so 299.99999999 counts as 300 (the same idea
 * as canvasPixelSize's epsilon).
 */
const floorPx = (value: number): number => Math.floor(value + 1e-9)

/** Just under one pixel: aiming a floored width at `target + ALMOST_ONE` lands on target or target − 1. */
const ALMOST_ONE = 1 - 1e-6

/**
 * The scale at which the spread's box is the area's width minus 2 × margin, within 1 px and never
 * wider: a pair is its two pages and the gutter; a lone side page is boxed as two copies of itself
 * (F-003); a centered page is the box itself. Widths are floored in layoutSpreadAtScale, so the
 * scale aims each floored width at its target rather than the unfloored sum. 0 when nothing fits
 * (no room inside the margins, or an unusable page size).
 */
export function fitWidthScale(
  spread: Spread,
  pageSizes: readonly Size[],
  area: Size,
  layout: SpreadLayoutOptions
): number {
  const { gutter, margin } = layout
  const reference = referenceHeight(spread, pageSizes)
  if (!isPositive(reference) || !Number.isFinite(area.width)) return 0
  const widths = widthsAtReference(spread, pageSizes, reference)
  if (widths === null) return 0
  // Rounded rather than floored: a fractional area (a ResizeObserver size) never makes the box
  // more than half a pixel narrower or wider than the area's whole-pixel client width.
  const available = Math.round(area.width - 2 * margin)

  let scale: number
  if (spread.slots.length === 2) {
    const target = available - gutter
    if (target < 2) return 0
    scale = (target + ALMOST_ONE) / (widths[0] + widths[1])
  } else if (spread.slots.length === 1 && spread.slots[0].side !== 'center') {
    const perPage = Math.floor((available - gutter) / 2)
    if (perPage < 1) return 0
    scale = (perPage + ALMOST_ONE) / widths[0]
  } else if (spread.slots.length === 1) {
    if (available < 1) return 0
    scale = (available + ALMOST_ONE) / widths[0]
  } else {
    return 0
  }
  return floorPx(scale * reference) >= 1 && widths.every((w) => floorPx(scale * w) >= 1) ? scale : 0
}

export interface ScaledLayout {
  pages: PlacedPage[]
  /** max(area, box + 2 · margin) on each axis: the scroll content size. */
  content: Size
}

/**
 * F-003's rules at a fixed scale: every page is floor(scale × reference height) tall (the
 * tallest page sets the scale), each width floor(scale × its width at that height); the same
 * gutter and sides. The box is centered in `content`, which is the area or the box plus the
 * margin on each side, whichever is larger: a small spread stays centered in the area, a large
 * one starts `margin` from the content's edges. Unusable sizes or a bad scale give 0 × 0 pages
 * (PageCanvas's loading placeholder), as layoutSpread does.
 */
export function layoutSpreadAtScale(
  spread: Spread,
  pageSizes: readonly Size[],
  scale: number,
  area: Size,
  layout: SpreadLayoutOptions
): ScaledLayout {
  const { gutter, margin } = layout
  const areaSize: Size = {
    width: Number.isFinite(area.width) ? Math.max(0, area.width) : 0,
    height: Number.isFinite(area.height) ? Math.max(0, area.height) : 0
  }
  const nothing: ScaledLayout = {
    pages: spread.slots.map(({ page }) => ({ page, x: 0, y: 0, width: 0, height: 0 })),
    content: areaSize
  }
  const reference = referenceHeight(spread, pageSizes)
  if (!isPositive(scale) || !isPositive(reference)) return nothing
  const atReference = widthsAtReference(spread, pageSizes, reference)
  if (atReference === null) return nothing

  const height = floorPx(scale * reference)
  const widths = atReference.map((w) => floorPx(scale * w))
  if (height <= 0 || widths.some((w) => w <= 0)) return nothing

  let boxWidth: number
  if (spread.slots.length === 2) boxWidth = widths[0] + gutter + widths[1]
  else if (spread.slots.length === 1) boxWidth = spread.slots[0].side === 'center' ? widths[0] : 2 * widths[0] + gutter
  else return nothing

  const content: Size = {
    width: Math.max(areaSize.width, boxWidth + 2 * margin),
    height: Math.max(areaSize.height, height + 2 * margin)
  }
  const y = Math.round((content.height - height) / 2)

  let pages: PlacedPage[]
  if (spread.slots.length === 2) {
    // The slot on the left side comes first on screen, whatever its reading order.
    const leftIndex = spread.slots[0].side === 'left' ? 0 : 1
    const rightIndex = 1 - leftIndex
    const x0 = Math.round((content.width - boxWidth) / 2)
    const xs = [0, 0]
    xs[leftIndex] = x0
    xs[rightIndex] = x0 + widths[leftIndex] + gutter
    pages = spread.slots.map(({ page }, i) => ({ page, x: xs[i], y, width: widths[i], height }))
  } else {
    const { page, side } = spread.slots[0]
    const width = widths[0]
    const middle = content.width / 2
    const x =
      side === 'center'
        ? Math.round((content.width - width) / 2)
        : side === 'right'
          ? Math.round(middle + gutter / 2)
          : Math.round(middle - gutter / 2 - width)
    pages = [{ page, x, y, width, height }]
  }
  return { pages, content }
}

export interface Overflow {
  x: boolean
  y: boolean
}

/** The content is larger than the area on an axis (more than half a pixel: rounding isn't overflow). */
export function overflowOf(content: Size, area: Size): Overflow {
  return { x: content.width > area.width + 0.5, y: content.height > area.height + 0.5 }
}

export interface ScrollPosition {
  left: number
  top: number
}

const maxScroll = (content: number, area: number): number => Math.max(0, content - area)
const clamp = (value: number, max: number): number => Math.min(Math.max(0, value), max)

/** Where a new spread starts: its top, at the reading-start edge (left in LTR, right in RTL). */
export function scrollStartFor(direction: ReadingDirection, content: Size, area: Size): ScrollPosition {
  return { left: direction === 'rtl' ? maxScroll(content.width, area.width) : 0, top: 0 }
}

/**
 * After a zoom or a resize: the scroll position that puts the same point of the content (as a
 * share of its size) at the area's center, clamped to the new scroll range.
 */
export function scrollKeepingCenter(
  scroll: ScrollPosition,
  oldContent: Size,
  newContent: Size,
  area: Size
): ScrollPosition {
  const axis = (position: number, oldSize: number, newSize: number, areaSize: number): number => {
    const max = maxScroll(newSize, areaSize)
    if (max === 0 || !isPositive(oldSize)) return 0
    const center = position + areaSize / 2
    return clamp((center * newSize) / oldSize - areaSize / 2, max)
  }
  return {
    left: axis(scroll.left, oldContent.width, newContent.width, area.width),
    top: axis(scroll.top, oldContent.height, newContent.height, area.height)
  }
}

/** A wheel delta in pixels: deltaMode 0 is pixels, 1 lines (40 px each), 2 pages (800 px each). */
export function wheelDeltaPx(delta: number, deltaMode: number): number {
  if (deltaMode === 1) return delta * 40
  if (deltaMode === 2) return delta * 800
  return delta
}

export interface WheelAccumulator {
  /**
   * Adds a delta in px. Returns +1 / −1 when the total reaches the threshold (the total then
   * restarts at 0), else 0. The total restarts first when `resetMs` passed since the last push
   * or the sign changed. A delta of 0 changes nothing.
   */
  push(deltaPx: number): -1 | 0 | 1
}

/**
 * Wheel paging by accumulated delta (F-006): touchpads and high-resolution wheels send many small
 * deltas; one step happens per `threshold` of them in one direction without a pause.
 */
export function createWheelAccumulator(options: {
  threshold: number
  resetMs: number
  now?: () => number
}): WheelAccumulator {
  const { threshold, resetMs } = options
  const now = options.now ?? (() => performance.now())
  let total = 0
  let last: number | null = null
  return {
    push(deltaPx) {
      if (!Number.isFinite(deltaPx) || deltaPx === 0) return 0
      const t = now()
      if (last !== null && t - last >= resetMs) total = 0
      if (total !== 0 && Math.sign(total) !== Math.sign(deltaPx)) total = 0
      last = t
      total += deltaPx
      if (Math.abs(total) < threshold) return 0
      const step = total > 0 ? 1 : -1
      total = 0
      return step
    }
  }
}
