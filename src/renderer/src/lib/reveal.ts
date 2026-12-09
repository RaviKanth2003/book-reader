// F-010: how far to scroll a zoomed spread so a highlight's first rect is fully visible (AC-2).
// Pure: the box and the scroll state come in, the move goes out.
import type { Box } from './link-geometry'

/** One axis: the smallest move that shows [start, start + size) in [scroll, scroll + client). */
function axisDelta(start: number, size: number, scroll: number, client: number, margin: number): number {
  const end = start + size
  if (start >= scroll && end <= scroll + client) return 0
  // Larger than the view (with its margins): its start edge, so the beginning of the text shows.
  if (size >= client) return start - margin - scroll
  if (size + 2 * margin > client) return start - (client - size) / 2 - scroll
  if (start < scroll) return start - margin - scroll
  return end + margin - (scroll + client)
}

/**
 * The scroll move that shows `box` (px relative to the scroll content's top-left): 0 on an axis
 * where it is fully visible; else the smallest move that shows it with `margin` px to spare; a box
 * larger than the view is aligned to its top-left.
 */
export function scrollDeltaToReveal(
  box: Box,
  scroll: { left: number; top: number },
  client: { width: number; height: number },
  margin = 16
): { dx: number; dy: number } {
  return {
    dx: axisDelta(box.x, box.width, scroll.left, client.width, margin),
    dy: axisDelta(box.y, box.height, scroll.top, client.height, margin)
  }
}
