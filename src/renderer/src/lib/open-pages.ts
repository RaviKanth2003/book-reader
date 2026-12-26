// F-070: which pages lie on the open book of the Margin Library, and how many thin page-edge lines
// stand at each side. Pure.
import type { Size } from './render-size'

export type OpenPages =
  /** A wide page lies across both sheets. */
  | { kind: 'wide'; page: number }
  /** `first` is where reading starts (the left sheet left to right), `second` the other one. */
  | { kind: 'sides'; first: number | null; second: number | null }

/** The page that lies beside `page`: even with the next, odd with the one before; `shift` turns it round. */
export function openPartner(page: number, pageCount: number, shift: boolean): number | null {
  if (page === 1) return null
  const partner = (page % 2 === 0) !== shift ? page + 1 : page - 1
  return partner > 1 && partner <= pageCount ? partner : null
}

const isWide = (size: Size): boolean => size.width > size.height

export function openPages(
  page: number,
  pageCount: number,
  sizes: ReadonlyMap<number, Size>,
  shift: boolean
): OpenPages {
  const own = sizes.get(page)
  if (own !== undefined && isWide(own)) return { kind: 'wide', page }
  const partner = openPartner(page, pageCount, shift)
  const size = partner === null ? undefined : sizes.get(partner)
  if (partner !== null && size !== undefined && !isWide(size)) {
    return { kind: 'sides', first: Math.min(page, partner), second: Math.max(page, partner) }
  }
  // Alone, on its own side: even first, odd second (with a shift the other way round).
  return (page % 2 === 0) !== shift
    ? { kind: 'sides', first: page, second: null }
    : { kind: 'sides', first: null, second: page }
}

/** The lines at the left and right edge for `read` (0…1) of the book: 1 to 5 each. */
export function edgeLines(read: number, direction: 'ltr' | 'rtl'): { left: number; right: number } {
  const behind = 1 + Math.round(4 * read)
  const ahead = 1 + Math.round(4 * (1 - read))
  return direction === 'ltr' ? { left: behind, right: ahead } : { left: ahead, right: behind }
}
