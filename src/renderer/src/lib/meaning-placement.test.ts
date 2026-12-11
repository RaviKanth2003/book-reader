// F-036 AC-2: where the popup goes. Pure geometry: window coordinates in CSS px.
import { describe, expect, it } from 'vitest'
import { placeMeaningPopup, type Rect } from './meaning-placement'

const rect = (left: number, top: number, width: number, height: number): Rect => ({
  left,
  top,
  right: left + width,
  bottom: top + height
})
const WIN = { width: 1200, height: 800 }
const POPUP = { width: 360, height: 240 }

/** The popup's box as drawn (its height is cut to maxHeight). */
const boxOf = (p: { left: number; top: number; maxHeight: number }, popup = POPUP) => ({
  left: p.left,
  top: p.top,
  right: p.left + popup.width,
  bottom: p.top + Math.min(popup.height, p.maxHeight)
})
const intersects = (a: Rect, b: Rect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

describe('placeMeaningPopup (F-036)', () => {
  // Catches: a popup above the selection when there is room below, one that covers the last line, one that
  // flips when below still fits, one that covers the first line when it flips, one that leaves the window
  // (8 px margin) on any side, one over a middle line of a three-line selection, a maxHeight that cuts a
  // popup that fits, no cut when neither side fits (the card would run off the window).
  it('F036_AC2_placementRules', () => {
    // room below: below the last line, not cut
    const one = [rect(300, 200, 120, 18)]
    const below = placeMeaningPopup({ rects: one }, POPUP, WIN)
    expect(below.side).toBe('below')
    expect(below.top).toBeGreaterThanOrEqual(218)
    expect(below.maxHeight).toBeGreaterThanOrEqual(POPUP.height)
    expect(below.left).toBeGreaterThanOrEqual(8)

    // the popup is under the LAST line of a selection over several lines
    const three = [rect(100, 100, 600, 18), rect(100, 120, 600, 18), rect(100, 140, 200, 18)]
    const multi = placeMeaningPopup({ rects: three }, POPUP, WIN)
    expect(multi.side).toBe('below')
    expect(multi.top).toBeGreaterThanOrEqual(158)
    for (const r of three) expect(intersects(boxOf(multi), r)).toBe(false)

    // no room below (the selection is near the bottom): above the FIRST line
    const bottom = [rect(300, 400, 300, 18), rect(300, 700, 120, 18)]
    const flipped = placeMeaningPopup({ rects: bottom }, POPUP, WIN)
    expect(flipped.side).toBe('above')
    expect(boxOf(flipped).bottom).toBeLessThanOrEqual(400)
    expect(flipped.maxHeight).toBeGreaterThanOrEqual(POPUP.height)
    for (const r of bottom) expect(intersects(boxOf(flipped), r)).toBe(false)

    // room below the popup, its 8 px margin and a gap: below; 20 px less than that: above
    // (12 px of slack is left for the gap between the line and the card)
    const lastBottom = 800 - 8 - POPUP.height - 12
    const fits = placeMeaningPopup({ rects: [rect(300, lastBottom - 18, 100, 18)] }, POPUP, WIN)
    const tooLow = placeMeaningPopup({ rects: [rect(300, lastBottom - 18 + 32, 100, 18)] }, POPUP, WIN)
    expect(fits.side).toBe('below')
    expect(tooLow.side).toBe('above')

    // 8 px inside the window on every side, over a grid of selections (also at the window's edges)
    for (const [width, height] of [
      [1200, 800],
      [500, 500],
      [420, 360]
    ] as const) {
      const win = { width, height }
      for (let x = 0; x <= width - 40; x += 70) {
        for (let y = 0; y <= height - 20; y += 45) {
          const sel = [rect(x, y, 40, 18)]
          const placed = placeMeaningPopup({ rects: sel }, POPUP, win)
          const box = boxOf(placed)
          const where = `${width}x${height} selection at ${x},${y}`
          expect(box.left, `${where}: left`).toBeGreaterThanOrEqual(8)
          expect(box.top, `${where}: top`).toBeGreaterThanOrEqual(8)
          expect(box.right, `${where}: right`).toBeLessThanOrEqual(width - 8)
          expect(box.bottom, `${where}: bottom`).toBeLessThanOrEqual(height - 8)
          expect(intersects(box, sel[0]), `${where}: covers the selection`).toBe(false)
          if (placed.side === 'below') expect(box.top, where).toBeGreaterThanOrEqual(sel[0].bottom)
          else expect(box.bottom, where).toBeLessThanOrEqual(sel[0].top)
        }
      }
    }

    // neither side fits the whole popup: the larger side, cut to its room (the card scrolls inside)
    const tinyWin = { width: 600, height: 300 }
    const lower = placeMeaningPopup({ rects: [rect(100, 200, 100, 18)] }, POPUP, tinyWin) // room above 192, below 74
    expect(lower.side).toBe('above')
    expect(lower.maxHeight).toBeLessThan(POPUP.height)
    expect(lower.maxHeight).toBeGreaterThan(100)
    const lowerBox = boxOf(lower)
    expect(lowerBox.top).toBeGreaterThanOrEqual(8)
    expect(lowerBox.bottom).toBeLessThanOrEqual(200)
    const upper = placeMeaningPopup({ rects: [rect(100, 40, 100, 18)] }, POPUP, tinyWin) // room below 234, above 32
    expect(upper.side).toBe('below')
    expect(upper.maxHeight).toBeLessThan(POPUP.height)
    expect(boxOf(upper).bottom).toBeLessThanOrEqual(300 - 8)
    expect(boxOf(upper).top).toBeGreaterThanOrEqual(58)
  })
})
