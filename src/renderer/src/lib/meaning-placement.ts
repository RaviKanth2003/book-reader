// F-036: where the popup goes. Pure geometry in window coordinates (CSS px).
export interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

/** At least this far inside every window edge. */
export const EDGE_PX = 8
/** The gap between the selection and the card. */
export const GAP_PX = 8

export interface MeaningPlacement {
  left: number
  top: number
  /** The card's height is cut to this (it scrolls inside). */
  maxHeight: number
  side: 'below' | 'above'
}

/**
 * Below the last line; above the first line only when there is no room below for the whole card;
 * when neither side fits, the larger side with the height cut to its room.
 */
export function placeMeaningPopup(
  sel: { rects: readonly Rect[] },
  popup: { width: number; height: number },
  win: { width: number; height: number }
): MeaningPlacement {
  const rects = sel.rects.length > 0 ? sel.rects : [{ left: 0, top: 0, right: 0, bottom: 0 }]
  const firstTop = Math.min(...rects.map((r) => r.top))
  const lastBottom = Math.max(...rects.map((r) => r.bottom))
  const left = Math.max(EDGE_PX, Math.min(rects[0].left, win.width - EDGE_PX - popup.width))

  const belowTop = lastBottom + GAP_PX
  const roomBelow = win.height - EDGE_PX - belowTop
  const roomAbove = firstTop - GAP_PX - EDGE_PX
  if (popup.height <= roomBelow) return { left, top: belowTop, maxHeight: roomBelow, side: 'below' }
  if (popup.height <= roomAbove) return { left, top: firstTop - GAP_PX - popup.height, maxHeight: roomAbove, side: 'above' }
  // Neither side fits the whole card: the larger side, cut to its room.
  if (roomBelow >= roomAbove) return { left, top: belowTop, maxHeight: Math.max(0, roomBelow), side: 'below' }
  return { left, top: EDGE_PX, maxHeight: Math.max(0, roomAbove), side: 'above' }
}
