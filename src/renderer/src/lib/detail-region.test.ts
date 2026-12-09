import { describe, expect, it } from 'vitest'
import {
  backdropScale,
  detailRegion,
  detailRegionWithinCap,
  needsDetailRedraw,
  type DrawnDetail,
  type Rect,
  type VisibleDetail
} from './detail-region'

const EPS = 1e-6
const right = (r: Rect): number => r.x + r.width
const bottom = (r: Rect): number => r.y + r.height

/** The visible area grown by 25% of its width and height on each side, cut to the page box, in box px. */
function exactRegion(pageBox: Rect, area: Rect): Rect {
  const x0 = Math.max(pageBox.x, area.x - 0.25 * area.width)
  const y0 = Math.max(pageBox.y, area.y - 0.25 * area.height)
  const x1 = Math.min(pageBox.x + pageBox.width, area.x + area.width * 1.25)
  const y1 = Math.min(pageBox.y + pageBox.height, area.y + area.height * 1.25)
  return { x: x0 - pageBox.x, y: y0 - pageBox.y, width: x1 - x0, height: y1 - y0 }
}

const isMultiple = (value: number, dpr: number): boolean => {
  const n = value * dpr
  return Math.abs(n - Math.round(n)) < EPS
}

/**
 * Checks the AC-4 promise for one page: the region holds the exact grown area, sticks out of it by
 * less than one device pixel per edge, stays inside the box, and every edge that is not the box's
 * own edge is a whole device pixel in content px (the page offset included, R5).
 */
function expectSnappedCover(pageBox: Rect, area: Rect, dpr: number): Rect {
  const region = detailRegion(pageBox, area, dpr)
  expect(region).not.toBeNull()
  const r = region as Rect
  const exact = exactRegion(pageBox, area)
  const pixel = 1 / dpr
  // Inside the page box.
  expect(r.x).toBeGreaterThanOrEqual(-EPS)
  expect(r.y).toBeGreaterThanOrEqual(-EPS)
  expect(right(r)).toBeLessThanOrEqual(pageBox.width + EPS)
  expect(bottom(r)).toBeLessThanOrEqual(pageBox.height + EPS)
  // Outward: holds the exact area, and by less than a device pixel on each edge.
  expect(r.x).toBeLessThanOrEqual(exact.x + EPS)
  expect(r.y).toBeLessThanOrEqual(exact.y + EPS)
  expect(right(r)).toBeGreaterThanOrEqual(right(exact) - EPS)
  expect(bottom(r)).toBeGreaterThanOrEqual(bottom(exact) - EPS)
  expect(exact.x - r.x).toBeLessThan(pixel + EPS)
  expect(exact.y - r.y).toBeLessThan(pixel + EPS)
  expect(right(r) - right(exact)).toBeLessThan(pixel + EPS)
  expect(bottom(r) - bottom(exact)).toBeLessThan(pixel + EPS)
  // Whole device pixels in content px, except where the page box itself ends.
  if (r.x > EPS) expect(isMultiple(pageBox.x + r.x, dpr)).toBe(true)
  if (r.y > EPS) expect(isMultiple(pageBox.y + r.y, dpr)).toBe(true)
  if (right(r) < pageBox.width - EPS) expect(isMultiple(pageBox.x + right(r), dpr)).toBe(true)
  if (bottom(r) < pageBox.height - EPS) expect(isMultiple(pageBox.y + bottom(r), dpr)).toBe(true)
  return r
}

describe('detailRegion', () => {
  it('F032_AC4_detailRegionSnapsClipsAndCoversShapes', () => {
    const box: Rect = { x: 100, y: 50, width: 600, height: 800 }

    // A page fully on screen: the region is the whole page box, whatever the margin.
    expect(detailRegion(box, { x: 0, y: 0, width: 1600, height: 900 }, 1)).toEqual({
      x: 0,
      y: 0,
      width: 600,
      height: 800
    })
    // ... also at a fractional offset and dpr (the box's own edges are not snapped).
    const odd: Rect = { x: 10.3, y: 20.1, width: 900.4, height: 1200.7 }
    expect(detailRegion(odd, { x: 0, y: 0, width: 2000, height: 2000 }, 1.5)).toEqual({
      x: 0,
      y: 0,
      width: 900.4,
      height: 1200.7
    })

    // A page partly on screen: the box cut with the area grown by 25% of its width and height.
    // Area 0..400 x 0..300 grows to -100..500 x -75..375; the box is 100..700 x 50..850.
    expect(detailRegion(box, { x: 0, y: 0, width: 400, height: 300 }, 1)).toEqual({
      x: 0,
      y: 0,
      width: 400,
      height: 325
    })
    // The margin is real: an area in the middle of the box grows on all four sides.
    expect(detailRegion(box, { x: 300, y: 300, width: 200, height: 200 }, 1)).toEqual({
      x: 150,
      y: 200,
      width: 300,
      height: 300
    })

    // Off screen: nothing to draw.
    expect(detailRegion(box, { x: 2000, y: 0, width: 400, height: 300 }, 1)).toBeNull()
    expect(detailRegion(box, { x: 0, y: 3000, width: 400, height: 300 }, 1.5)).toBeNull()

    // Snapping: edges are whole device pixels in content px, outward, inside the box.
    for (const dpr of [1, 1.25, 1.5]) {
      const area: Rect = { x: 300.37, y: 400.11, width: 333.3, height: 211.7 }
      const r = expectSnappedCover(odd, area, dpr)
      // A real snap happened: this input is not already on the grid.
      if (dpr !== 1) expect(isMultiple(area.x - 0.25 * area.width, dpr)).toBe(false)
      expect(r.width).toBeGreaterThan(0)
    }

    // Rotated page (a landscape box) and a wide page alone in the spread.
    for (const dpr of [1, 1.25, 1.5]) {
      expectSnappedCover(
        { x: 33.3, y: 17.7, width: 1200.9, height: 900.2 },
        { x: 400.2, y: 100.9, width: 800.4, height: 500.3 },
        dpr
      )
      const wide: Rect = { x: 0, y: 0, width: 3000, height: 1000 }
      const r = expectSnappedCover(wide, { x: 700.6, y: 0, width: 1600, height: 900 }, dpr)
      // The wide page is cut on the left and right, not drawn whole.
      expect(r.width).toBeLessThan(3000)
      expect(r.height).toBeCloseTo(1000, 6)
    }

    // Mixed sizes: two boxes side by side get their own regions from the same area.
    const left: Rect = { x: 20.4, y: 30, width: 500.5, height: 700 }
    const rightBox: Rect = { x: 540.3, y: 30, width: 800.2, height: 1000.9 }
    const area: Rect = { x: 300.3, y: 100.6, width: 800, height: 600 }
    const a = expectSnappedCover(left, area, 1.5)
    const b = expectSnappedCover(rightBox, area, 1.5)
    expect(a.width).toBeLessThanOrEqual(500.5 + EPS)
    expect(b.width).toBeLessThanOrEqual(800.2 + EPS)
    // The area starts inside the left page (its left side is cut) and ends inside the right page.
    expect(a.x).toBeGreaterThan(0)
    expect(b.x).toBeCloseTo(0, 6)
    expect(right(b)).toBeLessThan(800.2)
    expect(a.height).not.toBeCloseTo(b.height, 3)
  })

  it('F032_AC4_detailRegionWithinCapDropsMarginOver16MP', () => {
    const box: Rect = { x: 0, y: 0, width: 4000, height: 4000 }
    const area: Rect = { x: 1000, y: 1000, width: 2000, height: 2000 }
    const dpr = 1.5
    const CAP = 16_777_216
    // With the 25% margin the region is 3000 x 3000 CSS px = 20.25 MP: over the cap.
    const grown = detailRegion(box, area, dpr) as Rect
    expect(grown.width * grown.height * dpr * dpr).toBeGreaterThan(CAP)
    // So the margin is dropped: the region is the visible area itself (4 MP x 2.25 = 9 MP).
    const capped = detailRegionWithinCap(box, area, dpr) as Rect
    expect(capped).toEqual(detailRegion(box, area, dpr, 0))
    expect(capped.width * capped.height * dpr * dpr).toBeLessThanOrEqual(CAP)
    expect(capped.width).toBeLessThan(grown.width)

    // Under the cap the margin stays.
    const small: Rect = { x: 1000, y: 1000, width: 800, height: 600 }
    expect(detailRegionWithinCap(box, small, dpr)).toEqual(detailRegion(box, small, dpr))
    // Off screen stays null.
    expect(detailRegionWithinCap(box, { x: 9000, y: 0, width: 10, height: 10 }, dpr)).toBeNull()
  })
})

describe('needsDetailRedraw', () => {
  const drawn: DrawnDetail = {
    region: { x: 0, y: 0, width: 400, height: 300 },
    box: { width: 600, height: 800 },
    dpr: 1.5
  }
  const visible = (over: Partial<VisibleDetail> = {}): VisibleDetail => ({
    area: { x: 10, y: 10, width: 300, height: 200 },
    box: { width: 600, height: 800 },
    dpr: 1.5,
    ...over
  })

  it('F032_AC4_needsDetailRedrawOnlyWhenNeeded', () => {
    // Area inside the drawn region: nothing to do (also when it is the region exactly).
    expect(needsDetailRedraw(drawn, visible())).toBe(false)
    expect(needsDetailRedraw(drawn, visible({ area: { x: 0, y: 0, width: 400, height: 300 } }))).toBe(false)
    // Float noise inside the slack is not a redraw; a real gap is.
    expect(needsDetailRedraw(drawn, visible({ area: { x: 0, y: 0, width: 400 + 5e-7, height: 300 } }))).toBe(false)
    expect(needsDetailRedraw(drawn, visible({ area: { x: 0, y: 0, width: 400.01, height: 300 } }))).toBe(true)
    // Leaves the region on any side.
    expect(needsDetailRedraw(drawn, visible({ area: { x: 150, y: 10, width: 300, height: 200 } }))).toBe(true)
    expect(needsDetailRedraw(drawn, visible({ area: { x: 10, y: 200, width: 300, height: 200 } }))).toBe(true)
    expect(needsDetailRedraw(drawn, visible({ area: { x: -5, y: 10, width: 300, height: 200 } }))).toBe(true)
    expect(needsDetailRedraw(drawn, visible({ area: { x: 10, y: -5, width: 300, height: 200 } }))).toBe(true)
    // The zoom (page box size) changed, even if the area is still inside.
    expect(needsDetailRedraw(drawn, visible({ box: { width: 800, height: 1067 } }))).toBe(true)
    expect(needsDetailRedraw(drawn, visible({ box: { width: 600, height: 801 } }))).toBe(true)
    // Nothing drawn yet, something to show.
    expect(needsDetailRedraw(null, visible())).toBe(true)
    // Off screen: no redraw, drawn or not.
    expect(needsDetailRedraw(drawn, visible({ area: null }))).toBe(false)
    expect(needsDetailRedraw(null, visible({ area: null }))).toBe(false)
  })

  it('F032_AC8_dprChangeNeedsRedraw', () => {
    expect(needsDetailRedraw(drawn, visible())).toBe(false)
    expect(needsDetailRedraw({ ...drawn, dpr: 1 }, visible())).toBe(true)
    expect(needsDetailRedraw(drawn, visible({ dpr: 1 }))).toBe(true)
    expect(needsDetailRedraw(drawn, visible({ dpr: 2 }))).toBe(true)
  })
})

describe('backdropScale', () => {
  it('F032_AC4_backdropScaleIgnoresZoomAndCaps2MP', () => {
    // A page at 100% (816 x 1056 CSS px, 0.86 MP): the dpr itself while it stays under 2 MP.
    const letter = { width: 816, height: 1056 }
    expect(backdropScale(letter, 1)).toBe(1)
    expect(backdropScale(letter, 1.5)).toBe(1.5)
    expect(letter.width * letter.height * 1.5 * 1.5).toBeLessThanOrEqual(2_000_000)
    // A tiny page keeps the dpr.
    expect(backdropScale({ width: 100, height: 100 }, 2)).toBe(2)

    // At dpr 2 the same page would be 3.4 MP: scaled down to the 2 MP cap, which then binds.
    const s2 = backdropScale(letter, 2)
    expect(s2).toBeLessThan(2)
    const px2 = letter.width * letter.height * s2 * s2
    expect(px2).toBeLessThanOrEqual(2_000_000 + 1)
    expect(px2).toBeGreaterThan(1_990_000)

    // A big scan (3000 x 4000 CSS px = 12 MP at 100%).
    const scan = { width: 3000, height: 4000 }
    const s = backdropScale(scan, 1.5)
    expect(scan.width * scan.height * s * s).toBeLessThanOrEqual(2_000_000 + 1)
    expect(scan.width * scan.height * s * s).toBeGreaterThan(1_990_000)

    // A custom cap, and the result depends on the page and dpr only: the same call, the same number.
    expect(backdropScale(scan, 1.5, 500_000)).toBeLessThan(s)
    expect(backdropScale(scan, 1.5)).toBe(s)
  })
})
