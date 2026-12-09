import { describe, expect, it } from 'vitest'
import { CLICK_SLOP_PX, MIN_AREA_PX, classifyDrag, clampBox } from './area-drag'

const PAGE = { width: 400, height: 600 }

describe('area drag helpers', () => {
  it('F009_AC4_classifyDrag', () => {
    expect(CLICK_SLOP_PX).toBe(4)
    expect(MIN_AREA_PX).toBe(8)
    // Under 4 px of travel is a click, whatever the box.
    expect(classifyDrag(0, { x: 10, y: 10, width: 0, height: 0 })).toBe('click')
    expect(classifyDrag(3, { x: 10, y: 10, width: 3, height: 0 })).toBe('click')
    expect(classifyDrag(3.99, { x: 10, y: 10, width: 50, height: 50 })).toBe('click')
    // 4 px exactly is not a click: a box under 8 x 8 is nothing, 8 x 8 is an area.
    expect(classifyDrag(4, { x: 10, y: 10, width: 4, height: 0 })).toBe('none')
    expect(classifyDrag(5, { x: 10, y: 10, width: 7, height: 20 })).toBe('none')
    expect(classifyDrag(5, { x: 10, y: 10, width: 20, height: 7 })).toBe('none')
    expect(classifyDrag(5, { x: 10, y: 10, width: 8, height: 8 })).toBe('area')
    expect(classifyDrag(120, { x: 10, y: 10, width: 100, height: 80 })).toBe('area')
    // A long drag clamped to a thin box (a drag along the page edge) is nothing.
    expect(classifyDrag(300, { x: 0, y: 10, width: 0, height: 300 })).toBe('none')
  })

  it('F009_AC5_clampBox', () => {
    // Inside the page: the box between the points.
    expect(clampBox({ x: 80, y: 120 }, { x: 240, y: 240 }, PAGE)).toEqual({ x: 80, y: 120, width: 160, height: 120 })
    // Either order gives the same normalised box (x, y are the top-left corner).
    expect(clampBox({ x: 240, y: 240 }, { x: 80, y: 120 }, PAGE)).toEqual({ x: 80, y: 120, width: 160, height: 120 })
    expect(clampBox({ x: 240, y: 120 }, { x: 80, y: 240 }, PAGE)).toEqual({ x: 80, y: 120, width: 160, height: 120 })
    // Beyond any edge, the current point stops at the page edge.
    expect(clampBox({ x: 100, y: 100 }, { x: 900, y: 300 }, PAGE)).toEqual({ x: 100, y: 100, width: 300, height: 200 })
    expect(clampBox({ x: 100, y: 100 }, { x: -50, y: 300 }, PAGE)).toEqual({ x: 0, y: 100, width: 100, height: 200 })
    expect(clampBox({ x: 100, y: 100 }, { x: 200, y: -70 }, PAGE)).toEqual({ x: 100, y: 0, width: 100, height: 100 })
    expect(clampBox({ x: 100, y: 100 }, { x: 200, y: 5000 }, PAGE)).toEqual({ x: 100, y: 100, width: 100, height: 500 })
    // Both points are clamped (a start outside the page too), in every direction.
    expect(clampBox({ x: -10, y: -10 }, { x: 999, y: 999 }, PAGE)).toEqual({ x: 0, y: 0, width: 400, height: 600 })
    expect(clampBox({ x: 999, y: 999 }, { x: -10, y: -10 }, PAGE)).toEqual({ x: 0, y: 0, width: 400, height: 600 })
    // A start on an edge and a current point past that edge: a zero-size box on the edge.
    expect(clampBox({ x: 400, y: 50 }, { x: 700, y: 50 }, PAGE)).toEqual({ x: 400, y: 50, width: 0, height: 0 })
    expect(clampBox({ x: 0, y: 0 }, { x: -20, y: -20 }, PAGE)).toEqual({ x: 0, y: 0, width: 0, height: 0 })
  })
})
