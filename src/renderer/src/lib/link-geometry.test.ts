import { describe, expect, it } from 'vitest'
import type { PageGeometry, PageRotation } from '../pdf/types'
import { linkBox } from './link-geometry'

// rotated.pdf's pages are 300 x 400 unrotated (F002_AC5: shown as 400 x 300 after a quarter turn).
// F-008 (plan spec problem 1): the rect is absolute user space; linkBox takes a PageGeometry and
// subtracts the origin itself.
const RECT: [number, number, number, number] = [0, 0, 100, 50]
const UPRIGHT = { width: 300, height: 400 }
const SIDEWAYS = { width: 400, height: 300 }
const geometry = (rotation: PageRotation, originX = 0, originY = 0): PageGeometry => ({
  width: 300,
  height: 400,
  rotation,
  originX,
  originY
})

describe('linkBox', () => {
  it('F025_AC2_linkBoxAllRotations', () => {
    expect(linkBox(RECT, geometry(0), UPRIGHT)).toEqual({ x: 0, y: 350, width: 100, height: 50 })
    expect(linkBox(RECT, geometry(90), SIDEWAYS)).toEqual({ x: 0, y: 0, width: 50, height: 100 })
    expect(linkBox(RECT, geometry(180), UPRIGHT)).toEqual({ x: 200, y: 0, width: 100, height: 50 })
    expect(linkBox(RECT, geometry(270), SIDEWAYS)).toEqual({ x: 350, y: 200, width: 50, height: 100 })
  })

  it('F025_AC2_linkBoxScalesToShownSize', () => {
    const twice = (size: { width: number; height: number }) => ({ width: size.width * 2, height: size.height * 2 })
    expect(linkBox(RECT, geometry(0), twice(UPRIGHT))).toEqual({ x: 0, y: 700, width: 200, height: 100 })
    expect(linkBox(RECT, geometry(90), twice(SIDEWAYS))).toEqual({ x: 0, y: 0, width: 100, height: 200 })
    expect(linkBox(RECT, geometry(180), twice(UPRIGHT))).toEqual({ x: 400, y: 0, width: 200, height: 100 })
    expect(linkBox(RECT, geometry(270), twice(SIDEWAYS))).toEqual({ x: 700, y: 400, width: 100, height: 200 })
  })

  it('F025_AC2_linkBoxPageSizedRectFillsThePage', () => {
    const full: [number, number, number, number] = [0, 0, 300, 400]
    expect(linkBox(full, geometry(0), UPRIGHT)).toEqual({ x: 0, y: 0, width: 300, height: 400 })
    expect(linkBox(full, geometry(90), SIDEWAYS)).toEqual({ x: 0, y: 0, width: 400, height: 300 })
  })

  it('F008_AC2_linkBoxSubtractsOrigin', () => {
    // [30, 50, 80, 70] on a page whose lower-left corner is (-20, 30) lies where
    // [50, 20, 100, 40] lies on a page that starts at (0, 0): it is drawn the same.
    const shifted: [number, number, number, number] = [30, 50, 80, 70]
    const plain: [number, number, number, number] = [50, 20, 100, 40]
    const same = [
      [geometry(0, -20, 30), geometry(0), UPRIGHT],
      [geometry(90, -20, 30), geometry(90), SIDEWAYS],
      [geometry(180, -20, 30), geometry(180), UPRIGHT],
      [geometry(270, -20, 30), geometry(270), SIDEWAYS]
    ] as const
    for (const [withOrigin, withoutOrigin, shown] of same) {
      const a = linkBox(shifted, withOrigin, shown)
      const b = linkBox(plain, withoutOrigin, shown)
      expect(a.x, `rotation ${withOrigin.rotation}: x`).toBeCloseTo(b.x, 6)
      expect(a.y, `rotation ${withOrigin.rotation}: y`).toBeCloseTo(b.y, 6)
      expect(a.width, `rotation ${withOrigin.rotation}: width`).toBeCloseTo(b.width, 6)
      expect(a.height, `rotation ${withOrigin.rotation}: height`).toBeCloseTo(b.height, 6)
    }
    // Not just equal to each other: the upright box is where the numbers say.
    expect(linkBox(shifted, geometry(0, -20, 30), UPRIGHT)).toEqual({ x: 50, y: 360, width: 50, height: 20 })
  })
})
