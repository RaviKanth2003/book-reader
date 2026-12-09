// Laying a spread out in the reading area (F-003). Pure: no DOM, no PDF.js.
import type { Size } from './render-size'
import type { Spread } from './spreads'

/** Where one page of a spread is drawn, in CSS px from the reading area's top-left corner. */
export interface PlacedPage {
  page: number
  x: number
  y: number
  width: number
  height: number
}

export interface SpreadLayoutOptions {
  /** Space between the two pages of a pair. */
  gutter: number
  /** Space kept free on every side of the reading area. */
  margin: number
}

export const SPREAD_LAYOUT: SpreadLayoutOptions = { gutter: 8, margin: 24 }

const isPositive = (value: number): boolean => Number.isFinite(value) && value > 0

/** width / height of the page, or NaN when the page or its size is unusable. */
function ratioOf(pageSizes: readonly Size[], page: number): number {
  const size = Number.isInteger(page) ? pageSizes[page - 1] : undefined
  if (size === undefined || !isPositive(size.width) || !isPositive(size.height)) return Number.NaN
  return size.width / size.height
}

/**
 * One entry per slot, in slot order. Every page gets the same height, the largest that fits
 * `area` minus `margin` on every side; widths keep each page's ratio. Sizes are floored and
 * positions rounded to whole pixels.
 * - A pair: the two pages a gutter apart, centered as one block on both axes.
 * - A lone `left` or `right` page: sized as a pair of two copies of itself, touching the center
 *   line (gutter / 2 away from it); the other half stays empty.
 * - A `center` page: fits the whole available box, centered on both axes.
 * When nothing fits (area not finite or no space inside the margins, or an unusable page size),
 * every page is 0 × 0, which makes PageCanvas show its loading placeholder.
 */
export function layoutSpread(
  spread: Spread,
  pageSizes: readonly Size[],
  area: Size,
  options: SpreadLayoutOptions
): PlacedPage[] {
  const { gutter, margin } = options
  const nothing = spread.slots.map(({ page }) => ({ page, x: 0, y: 0, width: 0, height: 0 }))
  const availW = area.width - 2 * margin
  const availH = area.height - 2 * margin
  if (!isPositive(availW) || !isPositive(availH)) return nothing

  const ratios = spread.slots.map(({ page }) => ratioOf(pageSizes, page))
  if (!ratios.every(isPositive)) return nothing

  const centerY = (height: number): number => Math.round((area.height - height) / 2)
  const widthAt = (height: number, ratio: number): number => Math.floor(height * ratio)

  let placed: PlacedPage[]
  if (spread.slots.length === 2) {
    const height = Math.floor(Math.min(availH, (availW - gutter) / (ratios[0] + ratios[1])))
    const widths = ratios.map((r) => widthAt(height, r))
    // The slot on the left side comes first on screen, whatever its reading order.
    const leftIndex = spread.slots[0].side === 'left' ? 0 : 1
    const rightIndex = 1 - leftIndex
    const x0 = Math.round((area.width - (widths[0] + gutter + widths[1])) / 2)
    const xs = [0, 0]
    xs[leftIndex] = x0
    xs[rightIndex] = x0 + widths[leftIndex] + gutter
    placed = spread.slots.map(({ page }, i) => ({
      page,
      x: xs[i],
      y: centerY(height),
      width: widths[i],
      height
    }))
  } else if (spread.slots.length === 1) {
    const { page, side } = spread.slots[0]
    const ratio = ratios[0]
    if (side === 'center') {
      const height = Math.floor(Math.min(availH, availW / ratio))
      const width = widthAt(height, ratio)
      placed = [{ page, x: Math.round((area.width - width) / 2), y: centerY(height), width, height }]
    } else {
      const height = Math.floor(Math.min(availH, (availW - gutter) / (2 * ratio)))
      const width = widthAt(height, ratio)
      const middle = area.width / 2
      const x = side === 'right' ? Math.round(middle + gutter / 2) : Math.round(middle - gutter / 2 - width)
      placed = [{ page, x, y: centerY(height), width, height }]
    }
  } else {
    return nothing
  }

  return placed.every((p) => p.width > 0 && p.height > 0) ? placed : nothing
}
