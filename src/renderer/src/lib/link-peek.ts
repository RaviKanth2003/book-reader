// F-045: the pure rules of link peek: when a link can peek, how big the picture is, where the card
// goes, what a click does and which page filter the picture gets.
import type { LinkTarget, PageKind, Size } from '../pdf/types'
import { EDGE_PX, GAP_PX, type Rect } from './meaning-placement'

/** The pointer rests this long on a link before the preview opens. */
export const PEEK_REST_MS = 500
/** With a preview open, another link takes over after this long. */
export const PEEK_SWITCH_MS = 150
/** The pointer is outside the link and the preview this long before it closes. */
export const PEEK_LEAVE_MS = 200
/** A drawing that takes longer shows the shimmer. */
export const PEEK_SHIMMER_MS = 300

/** The picture box at most, in CSS px. */
export const PEEK_MAX = { width: 360, height: 480 }
/** What the card adds around the picture (padding, borders, caption line), and its least width. */
export const PEEK_CARD = { extraWidth: 18, extraHeight: 56, minWidth: 220 }
const MAX_WINDOW_SHARE = 0.4
const MAX_DPR = 2

/** A link peeks when it leads to a page of the book that is not on screen. */
export function canPeek(target: LinkTarget, shownPages: readonly number[], pageCount: number): boolean {
  return target.kind === 'page' && target.page >= 1 && target.page <= pageCount && !shownPages.includes(target.page)
}

/** The most device pixels for a picture of this CSS size (device pixel ratio capped at 2). */
export function peekPixels(picture: Size, devicePixelRatio: number): number {
  const d = Math.min(devicePixelRatio, MAX_DPR)
  return Math.round(picture.width * d) * Math.round(picture.height * d)
}

/** The picture's size for a page of `pageSize` (after /Rotate); it never depends on the zoom. */
export function peekSize(
  pageSize: Size,
  windowWidth: number,
  devicePixelRatio: number
): { cssWidth: number; cssHeight: number; maxPixels: number } {
  const maxWidth = Math.min(PEEK_MAX.width, MAX_WINDOW_SHARE * windowWidth)
  const scale = Math.min(maxWidth / pageSize.width, PEEK_MAX.height / pageSize.height)
  const cssWidth = pageSize.width * scale
  const cssHeight = pageSize.height * scale
  return { cssWidth, cssHeight, maxPixels: peekPixels({ width: cssWidth, height: cssHeight }, devicePixelRatio) }
}

/** The card's width around a picture. */
export function peekCardWidth(picture: Size): number {
  return Math.max(PEEK_CARD.minWidth, picture.width + PEEK_CARD.extraWidth)
}

export interface PeekPlacement {
  left: number
  top: number
  /** The picture's size here: shrunk only when no side of the link holds it. */
  picture: Size
  side: 'below' | 'above' | 'left' | 'right'
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(value, max))

/**
 * Below the link, else above it, else beside it (the reading-end side first); when no side holds the
 * card, the picture is shrunk into the larger of the rooms above and below. Never over the link.
 */
export function peekPlacement(
  linkRect: Rect,
  picture: Size,
  windowSize: Size,
  direction: 'ltr' | 'rtl'
): PeekPlacement {
  const width = peekCardWidth(picture)
  const height = picture.height + PEEK_CARD.extraHeight
  const roomBelow = windowSize.height - EDGE_PX - (linkRect.bottom + GAP_PX)
  const roomAbove = linkRect.top - GAP_PX - EDGE_PX
  const alignedLeft = (cardWidth: number): number =>
    clamp(direction === 'ltr' ? linkRect.left : linkRect.right - cardWidth, EDGE_PX, windowSize.width - EDGE_PX - cardWidth)

  if (width <= windowSize.width - 2 * EDGE_PX) {
    if (height <= roomBelow) return { left: alignedLeft(width), top: linkRect.bottom + GAP_PX, picture, side: 'below' }
    if (height <= roomAbove) return { left: alignedLeft(width), top: linkRect.top - GAP_PX - height, picture, side: 'above' }
  }
  if (height <= windowSize.height - 2 * EDGE_PX) {
    const top = clamp(linkRect.top, EDGE_PX, windowSize.height - EDGE_PX - height)
    const right = linkRect.right + GAP_PX
    const left = linkRect.left - GAP_PX - width
    for (const side of direction === 'ltr' ? (['right', 'left'] as const) : (['left', 'right'] as const)) {
      if (side === 'right' && right + width <= windowSize.width - EDGE_PX) return { left: right, top, picture, side }
      if (side === 'left' && left >= EDGE_PX) return { left, top, picture, side }
    }
  }

  const below = roomBelow >= roomAbove
  const room = below ? roomBelow : roomAbove
  const scale = Math.max(
    0,
    Math.min(
      1,
      (room - PEEK_CARD.extraHeight) / picture.height,
      (windowSize.width - 2 * EDGE_PX - PEEK_CARD.extraWidth) / picture.width
    )
  )
  const shrunk = { width: picture.width * scale, height: picture.height * scale }
  return {
    left: alignedLeft(peekCardWidth(shrunk)),
    top: below ? linkRect.bottom + GAP_PX : linkRect.top - GAP_PX - (shrunk.height + PEEK_CARD.extraHeight),
    picture: shrunk,
    side: below ? 'below' : 'above'
  }
}

/** What a click on a link does: Alt asks for the preview; Alt with another modifier does nothing. */
export function peekClick(
  e: { altKey: boolean; ctrlKey: boolean; shiftKey: boolean; metaKey: boolean },
  peekable: boolean
): 'follow' | 'peek' | 'nothing' {
  if (!e.altKey) return 'follow'
  if (e.ctrlKey || e.shiftKey || e.metaKey) return 'nothing'
  return peekable ? 'peek' : 'follow'
}

/** F-005's page filter for the picture of a page of this kind. */
export function peekFilter(kind: PageKind): 'var(--page-filter)' | 'var(--page-filter-scanned)' {
  return kind === 'scanned' ? 'var(--page-filter-scanned)' : 'var(--page-filter)'
}
