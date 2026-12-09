import { describe, expect, it } from 'vitest'
import type { HighlightRect } from '../../../shared/ipc'
import type { PageGeometry, PageRotation } from '../pdf/types'
import { boxToPdfRect, highlightAt, MAX_LINE_RECTS, mergeLineRects } from './highlight-geometry'
import { linkBox, type Box } from './link-geometry'

const ROTATIONS: PageRotation[] = [0, 90, 180, 270]
const SCALES = [0.5, 1, 4]
const ORIGINS: Array<[number, number]> = [
  [0, 0],
  [-20, 30]
]

/** A 300 x 400 (unrotated) page, shown at `scale` CSS px per PDF unit. */
function setup(rotation: PageRotation, scale: number, originX = 0, originY = 0) {
  const geometry: PageGeometry = { width: 300, height: 400, rotation, originX, originY }
  const sideways = rotation === 90 || rotation === 270
  const shown = sideways ? { width: 400 * scale, height: 300 * scale } : { width: 300 * scale, height: 400 * scale }
  return { geometry, shown }
}

describe('boxToPdfRect', () => {
  it('F008_AC2_boxToPdfRectRoundTrip', () => {
    for (const rotation of ROTATIONS) {
      for (const scale of SCALES) {
        for (const [ox, oy] of ORIGINS) {
          const { geometry, shown } = setup(rotation, scale, ox, oy)
          const what = `rotation ${rotation}, scale ${scale}, origin (${ox}, ${oy})`

          // PDF rect -> box -> PDF rect (x1 < x2 and y1 < y2, as stored).
          const rect: HighlightRect = [ox + 30, oy + 50, ox + 130, oy + 80]
          const back = boxToPdfRect(linkBox(rect, geometry, shown), geometry, shown)
          for (let i = 0; i < 4; i++) expect(back[i], `${what}: rect[${i}]`).toBeCloseTo(rect[i], 2)

          // Box -> PDF rect -> box.
          const box: Box = { x: 12 * scale, y: 20 * scale, width: 80 * scale, height: 15 * scale }
          const again = linkBox(boxToPdfRect(box, geometry, shown), geometry, shown)
          expect(again.x, `${what}: x`).toBeCloseTo(box.x, 2)
          expect(again.y, `${what}: y`).toBeCloseTo(box.y, 2)
          expect(again.width, `${what}: width`).toBeCloseTo(box.width, 2)
          expect(again.height, `${what}: height`).toBeCloseTo(box.height, 2)
        }
      }
    }
  })

  it('F008_AC2_boxToPdfRectKnownValues', () => {
    // 2 CSS px per PDF unit, unrotated, origin (10, 20): a box 100 x 30 px, 20 px from the left and 40 px
    // from the top, is 50 x 15 units, 10 units right of the origin and 20 units below the top edge.
    const { geometry, shown } = setup(0, 2, 10, 20)
    expect(boxToPdfRect({ x: 20, y: 40, width: 100, height: 30 }, geometry, shown)).toEqual([20, 385, 70, 400])
    // x1 < x2 and y1 < y2 even on a turned page.
    const turned = setup(90, 1)
    const rect = boxToPdfRect({ x: 0, y: 0, width: 50, height: 100 }, turned.geometry, turned.shown)
    expect(rect[0]).toBeLessThan(rect[2])
    expect(rect[1]).toBeLessThan(rect[3])
  })
})

describe('mergeLineRects', () => {
  const box = (x: number, y: number, width: number, height: number): Box => ({ x, y, width, height })

  it('F008_AC3_mergeLineRects', () => {
    // Spans of one line join into their union.
    expect(mergeLineRects([box(10, 100, 30, 12), box(42, 101, 30, 11), box(75, 100, 20, 12)])).toEqual([
      box(10, 100, 85, 12)
    ])

    // Exactly 50 % of the smaller height still joins; less stays separate.
    expect(mergeLineRects([box(10, 100, 30, 12), box(50, 106, 30, 12)])).toHaveLength(1)
    const apart = mergeLineRects([box(10, 100, 30, 12), box(50, 108, 30, 12)])
    expect(apart).toHaveLength(2)

    // Two real lines come back top to bottom, whatever order they came in.
    const lines = mergeLineRects([box(10, 130, 200, 12), box(10, 100, 200, 12), box(10, 115, 150, 12)])
    expect(lines.map((b) => b.y)).toEqual([100, 115, 130])

    // Empty boxes are dropped.
    expect(mergeLineRects([box(10, 100, 0, 12), box(10, 100, 30, 0), box(10, 200, 30, 12)])).toEqual([
      box(10, 200, 30, 12)
    ])
    expect(mergeLineRects([])).toEqual([])

    // At most 100 lines are kept (the first 100, top to bottom).
    expect(MAX_LINE_RECTS).toBe(100)
    const many = Array.from({ length: 150 }, (_, i) => box(10, i * 20, 200, 12))
    const kept = mergeLineRects(many)
    expect(kept).toHaveLength(100)
    expect(kept[0].y).toBe(0)
    expect(kept[99].y).toBe(99 * 20)
  })

  it('F020_mergeLineRects_vertical', () => {
    // Words of one column (text running down the page) join into the column's union.
    expect(mergeLineRects([box(100, 10, 12, 30), box(101, 42, 11, 30), box(100, 75, 12, 20)], true)).toEqual([
      box(100, 10, 12, 85)
    ])

    // Two columns come back left to right, whatever order they came in; empty boxes are dropped.
    const columns = mergeLineRects(
      [box(130, 10, 12, 200), box(100, 10, 12, 200), box(130, 10, 0, 50), box(100, 20, 12, 150)],
      true
    )
    expect(columns).toEqual([box(100, 10, 12, 200), box(130, 10, 12, 200)])

    // Boxes that do not overlap horizontally stay separate; the horizontal mode would join them.
    const sideBySide = [box(100, 10, 12, 30), box(100 + 12 + 8, 10, 12, 30)]
    expect(mergeLineRects(sideBySide, true)).toHaveLength(2)
    expect(mergeLineRects(sideBySide)).toHaveLength(1)
  })
})

describe('highlightAt', () => {
  it('F008_AC4_highlightAtLastWins', () => {
    const { geometry, shown } = setup(0, 1)
    // [10, 10, 110, 60] is drawn at x 10..110, y 340..390 (CSS px from the top).
    const first = { id: 'first', rects: [[10, 10, 110, 60]] as HighlightRect[] }
    const second = { id: 'second', rects: [[60, 30, 160, 80]] as HighlightRect[] }
    const lists = [first, second]

    expect(highlightAt({ x: 30, y: 370 }, lists, geometry, shown)).toBe('first')
    // Both contain (80, 350): the later one in the array wins.
    expect(highlightAt({ x: 80, y: 350 }, lists, geometry, shown)).toBe('second')
    expect(highlightAt({ x: 80, y: 350 }, [second, first], geometry, shown)).toBe('first')
    // Outside every rect.
    expect(highlightAt({ x: 200, y: 100 }, lists, geometry, shown)).toBeNull()
    expect(highlightAt({ x: 30, y: 370 }, [], geometry, shown)).toBeNull()

    // A highlight with two rects (two lines) hits on either.
    const twoLines = { id: 'two', rects: [[10, 200, 110, 212], [10, 185, 110, 197]] as HighlightRect[] }
    expect(highlightAt({ x: 50, y: 400 - 191 }, [twoLines], geometry, shown)).toBe('two')
    expect(highlightAt({ x: 50, y: 400 - 205 }, [twoLines], geometry, shown)).toBe('two')
    // ... but not in the gap between them.
    expect(highlightAt({ x: 50, y: 400 - 198.5 }, [twoLines], geometry, shown)).toBeNull()

    // A page turned by 90 degrees: [0, 0, 100, 50] is drawn at x 0..50, y 0..100.
    const turned = setup(90, 1)
    const corner = { id: 'corner', rects: [[0, 0, 100, 50]] as HighlightRect[] }
    expect(highlightAt({ x: 25, y: 50 }, [corner], turned.geometry, turned.shown)).toBe('corner')
    // (75, 25) is inside the unrotated box shape, but not where the turned page draws it.
    expect(highlightAt({ x: 75, y: 25 }, [corner], turned.geometry, turned.shown)).toBeNull()
  })
})
