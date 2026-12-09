import { describe, expect, it } from 'vitest'
import {
  MAX_CANVAS_AREA,
  MAX_RENDER_PIXELS,
  canvasPixelSize,
  fitToHeight,
  pageSizeFromView,
  renderPixelSize,
  renderTransform
} from './render-size'

describe('canvasPixelSize', () => {
  it('F002_AC2_canvasSizeForDpr125', () => {
    expect(canvasPixelSize(600, 800, 1.25)).toEqual({ width: 750, height: 1000, capped: false })
  })

  it('F002_AC2_canvasSizeForDpr15', () => {
    expect(canvasPixelSize(600, 800, 1.5)).toEqual({ width: 900, height: 1200, capped: false })
  })

  it('F002_AC2_canvasSizeForDpr2', () => {
    expect(canvasPixelSize(600, 800, 2)).toEqual({ width: 1200, height: 1600, capped: false })
  })

  it('F002_AC2_fractionalSizesRounded', () => {
    expect(canvasPixelSize(333, 444, 1.25)).toMatchObject({ width: 416, height: 555 })
    expect(canvasPixelSize(0.3, 0.3, 1)).toMatchObject({ width: 1, height: 1 })
  })

  it('F002_AC2_sizeOverSideCapScaledDown', () => {
    const size = canvasPixelSize(12000, 9000, 2)
    expect(size).toEqual({ width: 16384, height: 12288, capped: true })
    expect(Math.abs(size.width / size.height / (4 / 3) - 1)).toBeLessThan(0.001)
    expect(size.width * size.height).toBeLessThanOrEqual(MAX_CANVAS_AREA)
  })

  it('F002_AC2_sizeAtCapNotScaled', () => {
    const size = canvasPixelSize(8192, 8192, 2)
    expect(size).toEqual({ width: 16384, height: 16384, capped: false })
    expect(size.width * size.height).toBe(268_435_456)
  })

  it('F002_AC2_invalidSizeThrows', () => {
    const bad = [0, -1, Number.NaN, Number.POSITIVE_INFINITY]
    for (const value of bad) {
      expect(() => canvasPixelSize(value, 800, 1)).toThrow(RangeError)
      expect(() => canvasPixelSize(600, value, 1)).toThrow(RangeError)
      expect(() => canvasPixelSize(600, 800, value)).toThrow(RangeError)
    }
  })

  it('F002_AC2_renderTransformMatchesPixelSize', () => {
    expect(renderTransform({ width: 300, height: 400 }, { width: 450, height: 600 })).toEqual([
      1.5, 0, 0, 1.5, 0, 0
    ])
  })
})

describe('pageSizeFromView', () => {
  it('F002_AC5_rotationSwapsSize', () => {
    const view = [0, 0, 300, 400]
    for (const rotate of [0, 180, 45]) {
      expect(pageSizeFromView(view, rotate)).toEqual({ width: 300, height: 400 })
    }
    for (const rotate of [90, 270, -90, 450]) {
      expect(pageSizeFromView(view, rotate)).toEqual({ width: 400, height: 300 })
    }
  })

  it('F002_AC5_viewOffsetAndUserUnit', () => {
    expect(pageSizeFromView([10, 20, 310, 420], 0, 2)).toEqual({ width: 600, height: 800 })
  })
})

describe('fitToHeight', () => {
  it('F002_AC1_fitToHeight', () => {
    expect(fitToHeight({ width: 432, height: 648 }, 1000)).toEqual({ cssWidth: 667, cssHeight: 1000 })
  })
})

describe('renderPixelSize (F-006 AC-8: 16 MP cap)', () => {
  it('F006_AC8_capIs16777216', () => {
    expect(MAX_RENDER_PIXELS).toBe(16_777_216)
  })

  it('F006_AC8_underCapIsPlainRoundedSize', () => {
    // 600 x 800 CSS at dpr 1.5 = 900 x 1200 = 1.08 MP; 2048 x 2048 CSS at dpr 2 = exactly 4096 x 4096 = the cap.
    expect(renderPixelSize(600, 800, 1.5)).toEqual({ width: 900, height: 1200, capped: false })
    expect(renderPixelSize(2048, 2048, 2)).toEqual({ width: 4096, height: 4096, capped: false })
  })

  it('F006_AC8_overCapRendersAtLargestScaleUnderCap', () => {
    // 400 % of a 612 x 792 pt page at dpr 1.5: 3264 x 4224 CSS -> 4896 x 6336 = 31 MP, over the cap.
    const css = { width: 3264, height: 4224 }
    const size = renderPixelSize(css.width, css.height, 1.5)
    expect(size.capped).toBe(true)
    expect(size.width * size.height).toBeLessThanOrEqual(MAX_RENDER_PIXELS)
    // Largest scale: within 0.1 % of the cap (a floor to whole pixels loses at most a pixel a side).
    expect(size.width * size.height).toBeGreaterThan(MAX_RENDER_PIXELS * 0.999)
    // Aspect ratio kept within a pixel.
    expect(Math.abs(size.width / size.height - css.width / css.height)).toBeLessThan(0.001)
    // Never bigger than the uncapped size.
    expect(size.width).toBeLessThan(4896)
    expect(size.height).toBeLessThan(6336)
  })

  it('F006_AC8_justOverCapIsScaledDown', () => {
    const size = renderPixelSize(4097, 4096, 1)
    expect(size.capped).toBe(true)
    expect(size.width * size.height).toBeLessThanOrEqual(MAX_RENDER_PIXELS)
    expect(size.width).toBeGreaterThan(4090)
  })

  it('F006_AC8_invalidSizeThrows', () => {
    expect(() => renderPixelSize(0, 100, 1)).toThrow(RangeError)
    expect(() => renderPixelSize(100, 100, Number.NaN)).toThrow(RangeError)
  })
})
