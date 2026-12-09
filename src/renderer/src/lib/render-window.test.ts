import { describe, expect, it } from 'vitest'
import {
  neighboursMayRender,
  pageRequestKey,
  renderRadiusForZoom,
  renderWindow,
  windowSpreadIndexes,
  type PageReport
} from './render-window'
import type { Size } from './render-size'
import { computeSpreads, type ReadingDirection, type SpreadMode } from './spreads'

const PORTRAIT: Size = { width: 600, height: 800 }
const LANDSCAPE: Size = { width: 800, height: 600 }
const sizesOf = (count: number, size: Size = PORTRAIT): Size[] =>
  Array.from({ length: count }, () => size)
const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i)
const sorted = (values: number[]): number[] => [...values].sort((a, b) => a - b)

/** DeepWork-like: 190 portrait pages. Spread 0 is [1]; spread i >= 1 is [2i, 2i + 1]; the last is [190]. */
const deepWork = (direction: ReadingDirection = 'ltr', mode: SpreadMode = 'spread') =>
  computeSpreads(sizesOf(190), direction, mode)

describe('render window', () => {
  it('F024_AC2_renderWindowTable', () => {
    const spreads = deepWork()
    expect(spreads).toHaveLength(96)

    // The middle: 3 spreads, 6 pages.
    const middle = renderWindow(spreads, 50)
    expect(middle).toHaveLength(6)
    expect(sorted(middle)).toEqual(range(98, 103))

    // The ends: 2 spreads.
    expect(sorted(renderWindow(spreads, 0))).toEqual(range(1, 3))
    expect(sorted(renderWindow(spreads, 95))).toEqual(range(188, 190))

    // Books with 1 or 2 pages: just what exists.
    const one = computeSpreads(sizesOf(1), 'ltr', 'spread')
    expect(renderWindow(one, 0)).toEqual([1])
    const two = computeSpreads(sizesOf(2), 'ltr', 'spread')
    expect(sorted(renderWindow(two, 0))).toEqual([1, 2])
    expect(sorted(renderWindow(two, 1))).toEqual([1, 2])

    // Single-page mode: 3 pages.
    const single = computeSpreads(sizesOf(30), 'ltr', 'single')
    expect(sorted(renderWindow(single, 10))).toEqual(range(10, 12))
    expect(sorted(renderWindow(single, 0))).toEqual(range(1, 2))

    // Wide pages alone in a spread: one page per spread.
    const wide = computeSpreads(sizesOf(10, LANDSCAPE), 'ltr', 'spread')
    expect(wide).toHaveLength(10)
    expect(sorted(renderWindow(wide, 5))).toEqual(range(5, 7))

    // The direction doesn't change the list (nor its order).
    const mixed = [...sizesOf(6), LANDSCAPE, ...sizesOf(8), LANDSCAPE, ...sizesOf(5)]
    const ltr = computeSpreads(mixed, 'ltr', 'spread')
    const rtl = computeSpreads(mixed, 'rtl', 'spread')
    expect(rtl).toHaveLength(ltr.length)
    for (let i = 0; i < ltr.length; i++) {
      expect(renderWindow(rtl, i), `spread ${i}`).toEqual(renderWindow(ltr, i))
    }
    expect(renderWindow(deepWork('rtl'), 50)).toEqual(middle)

    // A shown index outside the book: nothing.
    expect(renderWindow(spreads, -1)).toEqual([])
    expect(renderWindow(spreads, spreads.length)).toEqual([])
    expect(windowSpreadIndexes(96, -1)).toEqual([])
    expect(windowSpreadIndexes(96, 96)).toEqual([])
    expect(windowSpreadIndexes(0, 0)).toEqual([])

    // The radius.
    expect(windowSpreadIndexes(96, 50, 0)).toEqual([50])
    expect(sorted(windowSpreadIndexes(96, 50, 1))).toEqual([49, 50, 51])
    expect(sorted(windowSpreadIndexes(96, 50))).toEqual([49, 50, 51])
    expect(sorted(windowSpreadIndexes(96, 50, 2))).toEqual(range(48, 52))
  })

  it('F024_AC2_renderOrderShownFirst', () => {
    const spreads = deepWork()
    // Spreads 5, 6, 4 (shown, next, previous), each in reading order.
    expect(windowSpreadIndexes(96, 5)).toEqual([5, 6, 4])
    expect(renderWindow(spreads, 5)).toEqual([10, 11, 12, 13, 8, 9])
    // Right to left: "next" is still the next in reading order, so the list is the same.
    expect(renderWindow(deepWork('rtl'), 5)).toEqual([10, 11, 12, 13, 8, 9])
    // A wider radius, when asked for: shown, next 1, previous 1, next 2, previous 2.
    expect(windowSpreadIndexes(96, 5, 2)).toEqual([5, 6, 4, 7, 3])

    // Fewer near the ends, in the same order.
    expect(windowSpreadIndexes(10, 0)).toEqual([0, 1])
    expect(windowSpreadIndexes(10, 1)).toEqual([1, 2, 0])
    expect(windowSpreadIndexes(10, 9)).toEqual([9, 8])
    expect(windowSpreadIndexes(10, 8)).toEqual([8, 9, 7])
    // Single-page mode.
    expect(renderWindow(computeSpreads(sizesOf(30), 'ltr', 'single'), 10)).toEqual([
      11, 12, 10
    ])
  })

  it('F024_AC2_neighboursWaitForShownSpread', () => {
    const key = pageRequestKey(600, 800, 1)
    const shown = [
      { page: 4, key },
      { page: 5, key }
    ]
    const report = (state: PageReport['state'], reportKey = key): PageReport => ({
      state,
      key: reportKey
    })
    const reports = (
      four: PageReport | undefined,
      five: PageReport | undefined
    ): Map<number, PageReport> => {
      const map = new Map<number, PageReport>()
      if (four) map.set(4, four)
      if (five) map.set(5, five)
      return map
    }

    // The same inputs make the same key; any change of size or pixel ratio makes another.
    expect(pageRequestKey(600, 800, 1)).toBe(key)
    expect(pageRequestKey(601, 800, 1)).not.toBe(key)
    expect(pageRequestKey(600, 801, 1)).not.toBe(key)
    expect(pageRequestKey(600, 800, 2)).not.toBe(key)

    // True: every shown page has finished (rendered, or failed).
    expect(neighboursMayRender(shown, reports(report('rendered'), report('rendered')))).toBe(true)
    expect(neighboursMayRender(shown, reports(report('rendered'), report('error')))).toBe(true)
    expect(neighboursMayRender(shown, reports(report('error'), report('error')))).toBe(true)
    expect(neighboursMayRender([shown[0]], reports(report('rendered'), undefined))).toBe(true)

    // False: a shown page is still loading, has no report, or has an old key (a resize).
    expect(neighboursMayRender(shown, reports(report('rendered'), report('loading')))).toBe(false)
    expect(neighboursMayRender(shown, reports(report('loading'), report('loading')))).toBe(false)
    expect(neighboursMayRender(shown, reports(report('rendered'), undefined))).toBe(false)
    expect(neighboursMayRender(shown, reports(undefined, undefined))).toBe(false)
    const old = pageRequestKey(500, 700, 1)
    expect(neighboursMayRender(shown, reports(report('rendered'), report('rendered', old)))).toBe(
      false
    )
    expect(neighboursMayRender(shown, reports(report('rendered', old), report('rendered', old)))).toBe(
      false
    )

    // Nothing shown: false.
    expect(neighboursMayRender([], new Map())).toBe(false)
  })
})

describe('render window from zoom (F-006 AC-8)', () => {
  it('F006_AC8_radiusIsOneAtOrBelowFitSpread', () => {
    expect(renderRadiusForZoom(87, 87)).toBe(1)
    expect(renderRadiusForZoom(50, 87)).toBe(1)
    expect(renderRadiusForZoom(25, 87)).toBe(1)
  })

  it('F006_AC8_radiusIsZeroAboveFitSpread', () => {
    expect(renderRadiusForZoom(88, 87)).toBe(0)
    expect(renderRadiusForZoom(100, 87)).toBe(0)
    expect(renderRadiusForZoom(400, 87)).toBe(0)
    // Fit width, wider than fit spread, is above it too.
    expect(renderRadiusForZoom(140, 87)).toBe(0)
  })

  it('F006_AC8_radiusZeroDrawsOnlyTheShownSpread', () => {
    const spreads = deepWork()
    expect(sorted(renderWindow(spreads, 50, renderRadiusForZoom(400, 87)))).toEqual([100, 101])
    expect(sorted(renderWindow(spreads, 50, renderRadiusForZoom(87, 87)))).toEqual(range(98, 103))
  })
})
