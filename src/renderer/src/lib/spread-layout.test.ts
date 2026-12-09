import { describe, expect, it } from 'vitest'
import { layoutSpread, SPREAD_LAYOUT, type PlacedPage } from './spread-layout'
import type { Size } from './render-size'
import type { Side, Spread } from './spreads'

const AREA: Size = { width: 1440, height: 804 }
const PORTRAIT: Size = { width: 600, height: 800 }
const OTHER: Size = { width: 500, height: 700 }
const LANDSCAPE: Size = { width: 800, height: 600 }
const MARGIN = SPREAD_LAYOUT.margin
const GUTTER = SPREAD_LAYOUT.gutter

const spreadOf = (...slots: Array<[number, Side]>): Spread => ({
  pages: slots.map(([page]) => page),
  slots: slots.map(([page, side]) => ({ page, side }))
})

const within = (actual: number, expected: number, slack: number) =>
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(slack)

function expectInside(placed: PlacedPage, area: Size) {
  expect(placed.x).toBeGreaterThanOrEqual(MARGIN)
  expect(placed.y).toBeGreaterThanOrEqual(MARGIN)
  expect(placed.x + placed.width).toBeLessThanOrEqual(area.width - MARGIN)
  expect(placed.y + placed.height).toBeLessThanOrEqual(area.height - MARGIN)
}

describe('layoutSpread', () => {
  it('F003_AC5_pairSameHeightCentered', () => {
    // index = page - 1; page 1 is unused here. Pages 2 and 3 are the mixed-sizes.pdf pair.
    const sizes = [PORTRAIT, PORTRAIT, OTHER]
    for (const [first, second] of [
      ['left', 'right'],
      ['right', 'left']
    ] as const) {
      for (const area of [AREA, { width: 600, height: 1200 }]) {
        const placed = layoutSpread(spreadOf([2, first], [3, second]), sizes, area, SPREAD_LAYOUT)
        expect(placed.map((p) => p.page)).toEqual([2, 3])
        const [a, b] = placed
        within(a.height, b.height, 1)
        placed.forEach((p) => expectInside(p, area))
        placed.forEach((p) => {
          const size = sizes[p.page - 1]
          expect(Math.abs(p.width / p.height / (size.width / size.height) - 1)).toBeLessThan(0.01)
        })
        const leftmost = Math.min(a.x, b.x)
        const rightmost = Math.max(a.x + a.width, b.x + b.width)
        within(leftmost, area.width - rightmost, 1)
        const top = Math.min(a.y, b.y)
        const bottom = Math.max(a.y + a.height, b.y + b.height)
        within(top, area.height - bottom, 1)
        const [l, r] = a.x < b.x ? [a, b] : [b, a]
        within(r.x - (l.x + l.width), GUTTER, 1)
        // the side decides where a page goes
        const leftPage = first === 'left' ? 2 : 3
        expect(l.page).toBe(leftPage)
      }
    }
    // no space: every page is 0 x 0
    for (const area of [
      { width: 0, height: 0 },
      { width: 40, height: 40 },
      { width: Number.NaN, height: 804 }
    ]) {
      const placed = layoutSpread(spreadOf([2, 'left'], [3, 'right']), sizes, area, SPREAD_LAYOUT)
      expect(placed).toHaveLength(2)
      for (const p of placed) {
        expect(p.width).toBe(0)
        expect(p.height).toBe(0)
      }
    }
  })

  it('F003_AC5_lonePageLikeAPair', () => {
    const sizes = [PORTRAIT, PORTRAIT]
    // 900 x 1000 is width-limited (F-024 backlog item 2): the width, not the height, sets the size.
    for (const area of [AREA, { width: 900, height: 1000 }]) {
      const [pairA] = layoutSpread(spreadOf([1, 'left'], [2, 'right']), sizes, area, SPREAD_LAYOUT)

      const [cover] = layoutSpread(spreadOf([1, 'right']), sizes, area, SPREAD_LAYOUT)
      within(cover.width, pairA.width, 1)
      within(cover.height, pairA.height, 1)
      within(cover.x, area.width / 2 + GUTTER / 2, 1)
      within(cover.y, (area.height - cover.height) / 2, 1)
      expectInside(cover, area)

      const [leftLone] = layoutSpread(spreadOf([1, 'left']), sizes, area, SPREAD_LAYOUT)
      within(leftLone.width, pairA.width, 1)
      within(leftLone.height, pairA.height, 1)
      within(leftLone.x + leftLone.width, area.width / 2 - GUTTER / 2, 1)
      expectInside(leftLone, area)
    }
  })

  it('F003_AC6_widePageCenteredFits', () => {
    const [page] = layoutSpread(spreadOf([1, 'center']), [LANDSCAPE], AREA, SPREAD_LAYOUT)
    expectInside(page, AREA)
    expect(Math.abs(page.width / page.height / (4 / 3) - 1)).toBeLessThan(0.01)
    // The height limits here (4:3 in 1392 x 756): the page fills it, and is wider than half.
    const availW = AREA.width - 2 * MARGIN
    const availH = AREA.height - 2 * MARGIN
    expect(Math.min(availW - page.width, availH - page.height)).toBeLessThanOrEqual(1)
    expect(page.width).toBeGreaterThan(AREA.width / 2)
    within(page.x, AREA.width - (page.x + page.width), 1)
    within(page.y, AREA.height - (page.y + page.height), 1)

    // A tall, narrow area: the width limits, and the page uses the whole width.
    const narrow = { width: 600, height: 1200 }
    const [tall] = layoutSpread(spreadOf([1, 'center']), [LANDSCAPE], narrow, SPREAD_LAYOUT)
    expectInside(tall, narrow)
    within(tall.width, narrow.width - 2 * MARGIN, 1)
  })
})
