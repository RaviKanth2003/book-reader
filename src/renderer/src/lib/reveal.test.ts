import { describe, expect, it } from 'vitest'
import { scrollDeltaToReveal } from './reveal'

const CLIENT = { width: 800, height: 600 }
const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height })
/** Adding 0 turns -0 into 0. */
const delta = (d: { dx: number; dy: number }) => ({ dx: d.dx + 0, dy: d.dy + 0 })

describe('scrollDeltaToReveal', () => {
  it('F010_AC2_revealDeltaZeroWhenVisible', () => {
    // Well inside the view (scrolled to 100, 200).
    expect(delta(scrollDeltaToReveal(box(300, 400, 200, 20), { left: 100, top: 200 }, CLIENT))).toEqual({ dx: 0, dy: 0 })
    // Touching the edges exactly counts as visible with no margin.
    expect(delta(scrollDeltaToReveal(box(0, 0, 800, 600), { left: 0, top: 0 }, CLIENT, 0))).toEqual({ dx: 0, dy: 0 })
  })

  it('F010_AC2_revealDeltaScrollsToFitBox', () => {
    const at = { left: 0, top: 0 }
    // To the right of the view: move right until the box's right edge is in (plus the margin).
    expect(delta(scrollDeltaToReveal(box(1000, 100, 100, 20), at, CLIENT, 0))).toEqual({ dx: 300, dy: 0 })
    expect(delta(scrollDeltaToReveal(box(1000, 100, 100, 20), at, CLIENT, 16))).toEqual({ dx: 316, dy: 0 })
    // Below the view.
    expect(delta(scrollDeltaToReveal(box(100, 1500, 100, 20), at, CLIENT, 0))).toEqual({ dx: 0, dy: 920 })
    expect(delta(scrollDeltaToReveal(box(100, 1500, 100, 20), at, CLIENT, 16))).toEqual({ dx: 0, dy: 936 })
    // To the left of and above a scrolled view: move back (negative).
    expect(delta(scrollDeltaToReveal(box(50, 500, 100, 20), { left: 400, top: 300 }, CLIENT, 16))).toEqual({
      dx: -366,
      dy: 0
    })
    expect(delta(scrollDeltaToReveal(box(500, 100, 100, 20), { left: 400, top: 300 }, CLIENT, 16))).toEqual({
      dx: 0,
      dy: -216
    })
    // Cut by an edge counts as not visible.
    expect(scrollDeltaToReveal(box(750, 100, 100, 20), at, CLIENT, 0).dx).toBe(50)
  })

  it('F010_AC2_revealDeltaBoxLargerThanViewAlignsTopLeft', () => {
    const big = box(500, 700, 900, 900)
    expect(delta(scrollDeltaToReveal(big, { left: 0, top: 0 }, CLIENT, 0))).toEqual({ dx: 500, dy: 700 })
    expect(delta(scrollDeltaToReveal(big, { left: 0, top: 0 }, CLIENT, 16))).toEqual({ dx: 484, dy: 684 })
  })

  it('F010_AC2_revealDeltaDefaultMarginIs16', () => {
    expect(delta(scrollDeltaToReveal(box(1000, 100, 100, 20), { left: 0, top: 0 }, CLIENT))).toEqual({ dx: 316, dy: 0 })
  })
})
