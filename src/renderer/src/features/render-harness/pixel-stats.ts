// Pixel statistics for the render harness (F-002 tests). Pure: they take RGBA bytes.

/** An ImageData-like value: `data` holds width × height RGBA pixels. */
export interface PixelImage {
  width: number
  height: number
  data: Uint8ClampedArray
}

/** Distinct RGBA values in `data`; counting stops at `limit`. */
export function countDistinctColors(data: Uint8ClampedArray, limit: number): number {
  const seen = new Set<number>()
  for (let i = 0; i + 3 < data.length && seen.size < limit; i += 4) {
    // `>>> 0` keeps the packed value positive (alpha in the top byte).
    seen.add(((data[i + 3] << 24) | (data[i] << 16) | (data[i + 1] << 8) | data[i + 2]) >>> 0)
  }
  return seen.size
}

/** Share (0…1) of pixels with any color channel more than `tolerance` away from white. */
export function inkShare(data: Uint8ClampedArray, tolerance: number): number {
  const pixels = Math.floor(data.length / 4)
  if (pixels === 0) return 0
  const threshold = 255 - tolerance
  let ink = 0
  for (let i = 0; i < pixels * 4; i += 4) {
    if (data[i] < threshold || data[i + 1] < threshold || data[i + 2] < threshold) ink++
  }
  return ink / pixels
}

/**
 * Share (0…1) of pixels where any RGBA channel differs by more than `tolerance`.
 * Throws when the two images are not the same size.
 */
export function differingShare(a: PixelImage, b: PixelImage, tolerance: number): number {
  if (a.width !== b.width || a.height !== b.height) {
    throw new RangeError(`Images differ in size: ${a.width}×${a.height} vs ${b.width}×${b.height}`)
  }
  const pixels = a.width * a.height
  if (pixels === 0) return 0
  let differing = 0
  for (let i = 0; i < pixels * 4; i += 4) {
    for (let c = 0; c < 4; c++) {
      if (Math.abs(a.data[i + c] - b.data[i + c]) > tolerance) {
        differing++
        break
      }
    }
  }
  return differing / pixels
}
