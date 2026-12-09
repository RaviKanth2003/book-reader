// Grouping pages into spreads (F-003, D17) and placing each page on a side. Pure: no DOM, no
// PDF.js. Page numbers are 1-based (D16); the reading position is a page, never a spread index.
import type { Size } from './render-size'

export type ReadingDirection = 'ltr' | 'rtl'
export type SpreadMode = 'spread' | 'single'
export type Side = 'left' | 'right' | 'center'

export interface SpreadSlot {
  page: number
  side: Side
}

export interface Spread {
  /** Reading order, 1-based. */
  pages: number[]
  /** Same order as `pages`; the side alone decides where a page is drawn. */
  slots: SpreadSlot[]
}

/** Below this reading-area width (CSS px), one page is shown at a time. */
export const SINGLE_PAGE_BELOW = 900

/** width > height (sizes are already after /Rotate). A square page isn't wide. */
export function isWide(size: Size): boolean {
  return size.width > size.height
}

/**
 * The book's spreads. `single`: one centered page per spread. `spread` (D17): the cover is
 * alone; then pages pair up two by two; a wide page is alone and pairing starts again after it;
 * a page whose partner would be wide, or the last page without a partner, is alone too.
 *
 * Sides in left-to-right: a pair's first page is on the left; a lone cover on the right; any
 * other lone page that isn't wide on the left (the side it would have in a pair); wide pages are
 * centered. Right-to-left mirrors left and right. `pages` are the same in both directions.
 */
export function computeSpreads(
  pageSizes: readonly Size[],
  direction: ReadingDirection,
  mode: SpreadMode
): Spread[] {
  const count = pageSizes.length
  const first: Side = direction === 'ltr' ? 'left' : 'right'
  const second: Side = direction === 'ltr' ? 'right' : 'left'
  const alone = (page: number, side: Side): Spread => ({ pages: [page], slots: [{ page, side }] })
  const wide = (page: number): boolean => isWide(pageSizes[page - 1])

  if (mode === 'single') {
    return Array.from({ length: count }, (_, i) => alone(i + 1, 'center'))
  }

  const spreads: Spread[] = []
  if (count === 0) return spreads
  // The cover sits where the second page of a pair would.
  spreads.push(alone(1, wide(1) ? 'center' : second))

  let page = 2
  while (page <= count) {
    if (wide(page)) {
      spreads.push(alone(page, 'center'))
      page += 1
    } else if (page + 1 <= count && !wide(page + 1)) {
      spreads.push({
        pages: [page, page + 1],
        slots: [
          { page, side: first },
          { page: page + 1, side: second }
        ]
      })
      page += 2
    } else {
      // No partner: the next page is wide, or this is the last page.
      spreads.push(alone(page, first))
      page += 1
    }
  }
  return spreads
}

/** Index of the spread whose `pages` contain `page`; -1 when none does. */
export function spreadIndexForPage(spreads: readonly Spread[], page: number): number {
  return spreads.findIndex((spread) => spread.pages.includes(page))
}

/** 'single' when the reading area is narrower than 900 CSS px, else 'spread'. */
export function spreadModeFor(areaWidth: number): SpreadMode {
  return areaWidth < SINGLE_PAGE_BELOW ? 'single' : 'spread'
}
