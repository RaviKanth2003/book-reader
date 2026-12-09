import { describe, expect, it } from 'vitest'
import { countDistinctColors, differingShare, inkShare } from './pixel-stats'

// The helpers take RGBA bytes; `image(...)` builds an ImageData-like value
// ({ width, height, data }). Names and shapes are the tester's reading of the plan: it only
// says "pure: distinct colors, ink share, pixel difference".
type Pixel = [number, number, number, number?]
const rgba = (...pixels: Pixel[]): Uint8ClampedArray =>
  new Uint8ClampedArray(pixels.flatMap(([r, g, b, a = 255]) => [r, g, b, a]))
const image = (width: number, height: number, data: Uint8ClampedArray) => ({ width, height, data })

describe('pixel-stats', () => {
  it('pixelStats_countsDistinctColors', () => {
    const data = rgba([255, 255, 255], [255, 255, 255], [0, 0, 0], [10, 20, 30])
    expect(countDistinctColors(data, 256)).toBe(3)
    const four = rgba([1, 1, 1], [2, 2, 2], [3, 3, 3], [4, 4, 4])
    expect(countDistinctColors(four, 2)).toBe(2)
  })

  it('pixelStats_inkShareUsesTolerance', () => {
    const data = rgba([255, 255, 255], [230, 230, 230], [200, 255, 255], [0, 0, 0])
    expect(inkShare(data, 32)).toBe(0.5)
  })

  it('pixelStats_differingShare', () => {
    const white = [255, 255, 255] as Pixel
    const a = image(2, 2, rgba(white, white, white, white))
    const same = image(2, 2, rgba(white, white, white, white))
    const one = image(2, 2, rgba(white, white, white, [0, 0, 0]))
    expect(differingShare(a, same, 32)).toBe(0)
    expect(differingShare(a, one, 32)).toBe(0.25)
    expect(() => differingShare(a, image(1, 2, rgba([0, 0, 0], [0, 0, 0])), 32)).toThrow()
  })
})
