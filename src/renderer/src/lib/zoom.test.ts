import { describe, expect, it } from 'vitest'
import type { Size } from './render-size'
import { SPREAD_LAYOUT } from './spread-layout'
import type { Side, Spread } from './spreads'
import {
  CSS_PX_PER_POINT,
  ZOOM_STEPS,
  createWheelAccumulator,
  fitWidthScale,
  layoutSpreadAtScale,
  nextZoomStep,
  overflowOf,
  percentToScale,
  referenceHeight,
  scaleToPercent,
  scrollKeepingCenter,
  scrollStartFor,
  wheelDeltaPx,
  type ScaledLayout
} from './zoom'

const MARGIN = SPREAD_LAYOUT.margin
const GUTTER = SPREAD_LAYOUT.gutter
const AREA: Size = { width: 1440, height: 804 }
/** A 600 x 800 page: ratio .75, so every size at a whole scale is exact. */
const EXACT: Size = { width: 600, height: 800 }
/** US letter, a ratio that doesn't divide evenly. */
const LETTER: Size = { width: 612, height: 792 }

const spreadOf = (...slots: Array<[number, Side]>): Spread => ({
  pages: slots.map(([page]) => page),
  slots: slots.map(([page, side]) => ({ page, side }))
})
const sizesOf = (size: Size, count = 10): Size[] => Array.from({ length: count }, () => size)
const within = (actual: number, expected: number, slack: number, what: string) =>
  expect(Math.abs(actual - expected), `${what}: ${actual} vs ${expected}`).toBeLessThanOrEqual(slack)

const widthOfBlock = (layout: ScaledLayout): number =>
  Math.max(...layout.pages.map((p) => p.x + p.width)) - Math.min(...layout.pages.map((p) => p.x))

const pair = (side0: Side, side1: Side): Spread => spreadOf([2, side0], [3, side1])

describe('zoom steps', () => {
  it('F006_AC2_zoomStepsAndNextStep', () => {
    expect([...ZOOM_STEPS]).toEqual([25, 33, 50, 67, 75, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400])
    expect(nextZoomStep(87, 'in')).toBe(90)
    expect(nextZoomStep(90, 'in')).toBe(100)
    expect(nextZoomStep(90, 'out')).toBe(75)
    expect(nextZoomStep(87, 'out')).toBe(75)
    expect(nextZoomStep(400, 'in')).toBeNull()
    expect(nextZoomStep(25, 'out')).toBeNull()
    expect(nextZoomStep(450, 'out')).toBe(400)
    expect(nextZoomStep(20, 'in')).toBe(25)
    // 100% is 1 PDF point = 96 / 72 CSS px.
    expect(CSS_PX_PER_POINT).toBeCloseTo(96 / 72, 12)
    expect(percentToScale(100)).toBeCloseTo(4 / 3, 12)
    expect(percentToScale(150)).toBeCloseTo(2, 12)
    expect(scaleToPercent(2)).toBeCloseTo(150, 9)
  })
})

describe('fit width and layout at a scale', () => {
  it('F006_AC1_fitWidthScalePairLoneAndCenter', () => {
    const sizes = sizesOf(LETTER)
    for (const area of [AREA, { width: 1000, height: 500 }, { width: 2400, height: 400 }]) {
      const want = area.width - 2 * MARGIN
      // A pair, in both directions: the box is the two pages and the gutter.
      for (const [a, b] of [
        ['left', 'right'],
        ['right', 'left']
      ] as const) {
        const spread = pair(a, b)
        const scale = fitWidthScale(spread, sizes, area, SPREAD_LAYOUT)
        const layout = layoutSpreadAtScale(spread, sizes, scale, area, SPREAD_LAYOUT)
        within(widthOfBlock(layout), want, 1, `pair ${a}/${b} in ${area.width}`)
      }
      // A lone cover is boxed as two copies of itself (F-003): two pages and the gutter.
      for (const side of ['right', 'left'] as const) {
        const lone = spreadOf([1, side])
        const scale = fitWidthScale(lone, sizes, area, SPREAD_LAYOUT)
        const layout = layoutSpreadAtScale(lone, sizes, scale, area, SPREAD_LAYOUT)
        expect(layout.pages).toHaveLength(1)
        within(2 * layout.pages[0].width + GUTTER, want, 1, `lone ${side} in ${area.width}`)
      }
      // A single-mode (centered) page is the box itself.
      const center = spreadOf([2, 'center'])
      const scale = fitWidthScale(center, sizes, area, SPREAD_LAYOUT)
      const layout = layoutSpreadAtScale(center, sizes, scale, area, SPREAD_LAYOUT)
      within(layout.pages[0].width, want, 1, `center in ${area.width}`)
    }

    // No room: no usable scale.
    const spread = pair('left', 'right')
    for (const tight of [
      { width: 2 * MARGIN, height: 800 },
      { width: 40, height: 800 },
      { width: 0, height: 0 }
    ]) {
      expect(fitWidthScale(spread, sizes, tight, SPREAD_LAYOUT), `${tight.width}`).toBe(0)
    }
  })

  it('F006_AC1_referenceHeightIsTheTallestPage', () => {
    const sizes: Size[] = [LETTER, EXACT, { width: 500, height: 600 }, { width: 0, height: 700 }]
    expect(referenceHeight(pair('left', 'right'), sizes)).toBe(800)
    expect(referenceHeight(spreadOf([3, 'center']), sizes)).toBe(600)
    expect(referenceHeight(spreadOf([4, 'left'], [3, 'right']), sizes)).toBeNaN()
    expect(referenceHeight(spreadOf([9, 'center']), sizes)).toBeNaN()
  })

  it('F006_AC1_layoutAtScaleCentersSmallAndScrollsLarge', () => {
    const sizes = sizesOf(EXACT)

    // Small: scale 0.5 → 300 x 400 pages; centered, content = area.
    const small = layoutSpreadAtScale(pair('left', 'right'), sizes, 0.5, AREA, SPREAD_LAYOUT)
    expect(small.content).toEqual(AREA)
    expect(small.pages.map((p) => [p.page, p.width, p.height])).toEqual([
      [2, 300, 400],
      [3, 300, 400]
    ])
    within(small.pages[0].x, (AREA.width - (300 + GUTTER + 300)) / 2, 1, 'small: left margin')
    expect(small.pages[1].x - small.pages[0].x).toBe(300 + GUTTER)
    within(small.pages[0].y, (AREA.height - 400) / 2, 1, 'small: top margin')

    // Large: scale 2 → 1200 x 1600 pages. The content is the box plus the margin on each side.
    for (const direction of ['ltr', 'rtl'] as const) {
      const spread = direction === 'ltr' ? pair('left', 'right') : pair('right', 'left')
      const large = layoutSpreadAtScale(spread, sizes, 2, AREA, SPREAD_LAYOUT)
      expect(large.content, direction).toEqual({
        width: 2 * 1200 + GUTTER + 2 * MARGIN,
        height: 1600 + 2 * MARGIN
      })
      const xs = large.pages.map((p) => p.x).sort((a, b) => a - b)
      expect(xs, `${direction}: start edge and second page`).toEqual([MARGIN, MARGIN + 1200 + GUTTER])
      for (const p of large.pages) expect(p.y, `${direction}: top`).toBe(MARGIN)
      // RTL: page 2 (first in reading order) is on the right.
      expect(large.pages.find((p) => p.page === 2)?.x, direction).toBe(
        direction === 'ltr' ? MARGIN : MARGIN + 1200 + GUTTER
      )
    }

    // Wider than the area but not taller: only that axis grows.
    const landscape = sizesOf({ width: 800, height: 600 })
    const wide = layoutSpreadAtScale(pair('left', 'right'), landscape, 1, AREA, SPREAD_LAYOUT)
    expect(wide.content.width).toBe(2 * 800 + GUTTER + 2 * MARGIN)
    expect(wide.content.height).toBe(AREA.height)

    // A lone page keeps its half: two-copy box centered on the center line.
    const lone = layoutSpreadAtScale(spreadOf([1, 'right']), sizes, 2, AREA, SPREAD_LAYOUT)
    expect(lone.content.width).toBe(2 * 1200 + GUTTER + 2 * MARGIN)
    expect(lone.pages[0].x).toBe(Math.round(lone.content.width / 2 + GUTTER / 2))
    const loneLeft = layoutSpreadAtScale(spreadOf([1, 'left']), sizes, 2, AREA, SPREAD_LAYOUT)
    expect(loneLeft.pages[0].x).toBe(MARGIN)

    // A centered page is centered in the content.
    const center = layoutSpreadAtScale(spreadOf([2, 'center']), sizes, 2, AREA, SPREAD_LAYOUT)
    expect(center.content).toEqual({ width: AREA.width, height: 1600 + 2 * MARGIN })
    expect(center.pages[0].x).toBe((AREA.width - 1200) / 2)
    expect(center.pages[0].y).toBe(MARGIN)

    // Unequal pages share the tallest page's scale: both are 800 high at scale 1.
    const unequal: Size[] = [EXACT, EXACT, EXACT, { width: 500, height: 600 }]
    const mixed = layoutSpreadAtScale(spreadOf([3, 'left'], [4, 'right']), unequal, 1, AREA, SPREAD_LAYOUT)
    expect(mixed.pages.map((p) => [p.page, p.width, p.height])).toEqual([
      [3, 600, 800],
      [4, 666, 800]
    ])

    // An unusable size gives 0 x 0 pages, as layoutSpread does.
    const broken = layoutSpreadAtScale(
      pair('left', 'right'),
      [EXACT, { width: 0, height: 0 }, EXACT, EXACT],
      1,
      AREA,
      SPREAD_LAYOUT
    )
    expect(broken.pages.map((p) => [p.width, p.height])).toEqual([
      [0, 0],
      [0, 0]
    ])
  })

  it('F006_AC4_overflowOf', () => {
    expect(overflowOf({ width: 1440, height: 804 }, AREA)).toEqual({ x: false, y: false })
    expect(overflowOf({ width: 1440.4, height: 804.4 }, AREA)).toEqual({ x: false, y: false })
    expect(overflowOf({ width: 1441, height: 804 }, AREA)).toEqual({ x: true, y: false })
    expect(overflowOf({ width: 1440, height: 2000 }, AREA)).toEqual({ x: false, y: true })
  })
})

describe('scroll positions', () => {
  it('F006_AC4_scrollStartFor', () => {
    const content = { width: 2456, height: 1648 }
    const area = { width: 1440, height: 804 }
    expect(scrollStartFor('ltr', content, area)).toEqual({ left: 0, top: 0 })
    expect(scrollStartFor('rtl', content, area)).toEqual({ left: content.width - area.width, top: 0 })
    // Content that fits: nothing to scroll, in both directions.
    for (const direction of ['ltr', 'rtl'] as const) {
      expect(scrollStartFor(direction, area, area), direction).toEqual({ left: 0, top: 0 })
      expect(scrollStartFor(direction, { width: 1000, height: 500 }, area), direction).toEqual({
        left: 0,
        top: 0
      })
    }
  })

  it('F006_AC2_scrollKeepingCenter', () => {
    const area = { width: 1000, height: 800 }
    // The center (1000, 600) is at 50 % and 40 % of the old content.
    expect(
      scrollKeepingCenter({ left: 500, top: 200 }, { width: 2000, height: 1500 }, { width: 4000, height: 3000 }, area)
    ).toEqual({ left: 1500, top: 800 })
    // Content that now fits: back to 0.
    expect(scrollKeepingCenter({ left: 500, top: 200 }, { width: 2000, height: 1500 }, area, area)).toEqual({
      left: 0,
      top: 0
    })
    // Clamped to the new scroll range.
    const clamped = scrollKeepingCenter(
      { left: 1000, top: 700 },
      { width: 2000, height: 1500 },
      { width: 1200, height: 900 },
      area
    )
    expect(clamped.left).toBeGreaterThanOrEqual(0)
    expect(clamped.left).toBeLessThanOrEqual(200)
    expect(clamped.top).toBeGreaterThanOrEqual(0)
    expect(clamped.top).toBeLessThanOrEqual(100)
  })
})

describe('wheel accumulation', () => {
  const make = () => {
    let t = 1000
    const advance = (ms: number): void => {
      t += ms
    }
    return { advance, acc: createWheelAccumulator({ threshold: 100, resetMs: 300, now: () => t }) }
  }

  it('F006_AC5_accumulator50x2OneStep', () => {
    const { advance, acc } = make()
    const results: number[] = []
    for (let i = 0; i < 50; i++) {
      results.push(acc.push(2))
      advance(10)
    }
    expect(results.filter((r) => r !== 0)).toEqual([1])
    expect(results[49]).toBe(1) // the 50th event reaches 100

    // The other direction.
    const down = make()
    const back: number[] = []
    for (let i = 0; i < 50; i++) {
      back.push(down.acc.push(-2))
      down.advance(10)
    }
    expect(back.filter((r) => r !== 0)).toEqual([-1])
  })

  it('F006_AC5_accumulatorPauseAndSignReset', () => {
    // 3 x 30, a 400 ms pause, 3 x 30: the pause restarts the total, so nothing steps.
    const pause = make()
    const seen: number[] = []
    for (let i = 0; i < 3; i++) seen.push(pause.acc.push(30))
    pause.advance(400)
    for (let i = 0; i < 3; i++) seen.push(pause.acc.push(30))
    expect(seen).toEqual([0, 0, 0, 0, 0, 0])

    // Control: without the pause the same six events do step.
    const nopause = make()
    const quick: number[] = []
    for (let i = 0; i < 6; i++) {
      quick.push(nopause.acc.push(30))
      nopause.advance(10)
    }
    expect(quick.filter((r) => r !== 0)).toEqual([1])

    // A change of sign restarts the total: 80, -30, 80 never reaches 100 in a row.
    const sign = make()
    expect([sign.acc.push(80), sign.acc.push(-30), sign.acc.push(80)]).toEqual([0, 0, 0])

    // After a step the total restarts at 0 (no carry-over): 100 steps; 60 + 30 doesn't; 10 more does.
    const after = make()
    expect(after.acc.push(100)).toBe(1)
    expect(after.acc.push(60)).toBe(0)
    expect(after.acc.push(30)).toBe(0)
    expect(after.acc.push(10)).toBe(1)
  })

  it('F006_AC5_deltaModeLinesAndPages', () => {
    expect(wheelDeltaPx(3, 1)).toBe(120)
    expect(wheelDeltaPx(-3, 1)).toBe(-120)
    expect(wheelDeltaPx(1, 2)).toBe(800)
    expect(wheelDeltaPx(7, 0)).toBe(7)
    const { acc } = make()
    expect(acc.push(wheelDeltaPx(3, 1))).toBe(1) // one event, deltaMode lines, deltaY 3 → one step
    const pages = make()
    expect(pages.acc.push(wheelDeltaPx(-1, 2))).toBe(-1)
  })
})
