// Size math for drawing pages (F-002). Pure: no DOM, no PDF.js.

/** A width and height in PDF units (1/72 inch) or CSS pixels, depending on the caller. */
export interface Size {
  width: number
  height: number
}

/** Largest canvas side Chromium draws reliably. */
export const MAX_CANVAS_SIDE = 16384
/** Largest canvas area (pixels). Equal to MAX_CANVAS_SIDE², so the side cap always binds first. */
export const MAX_CANVAS_AREA = 268_435_456

export interface CanvasPixelSize {
  width: number
  height: number
  /** True when the size was scaled down to fit the caps; CSS then scales the canvas up. */
  capped: boolean
}

function assertPositive(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a finite number above 0, got ${value}`)
  }
}

/**
 * The canvas size in device pixels for a page shown at `cssWidth` × `cssHeight` CSS pixels:
 * each side times the device pixel ratio, rounded, at least 1. Beyond MAX_CANVAS_SIDE or
 * MAX_CANVAS_AREA it is scaled down, keeping the aspect ratio, to the largest size that fits.
 * Throws RangeError unless all three inputs are finite and above 0.
 */
export function canvasPixelSize(cssWidth: number, cssHeight: number, dpr: number): CanvasPixelSize {
  assertPositive('cssWidth', cssWidth)
  assertPositive('cssHeight', cssHeight)
  assertPositive('dpr', dpr)

  const width = Math.max(1, Math.round(cssWidth * dpr))
  const height = Math.max(1, Math.round(cssHeight * dpr))
  if (width <= MAX_CANVAS_SIDE && height <= MAX_CANVAS_SIDE && width * height <= MAX_CANVAS_AREA) {
    return { width, height, capped: false }
  }

  const k = Math.min(
    MAX_CANVAS_SIDE / width,
    MAX_CANVAS_SIDE / height,
    Math.sqrt(MAX_CANVAS_AREA / (width * height))
  )
  // The tiny epsilon keeps an exact product (16384.0000000001 or 12287.9999999) on its integer.
  const scaled = (side: number): number =>
    Math.max(1, Math.min(MAX_CANVAS_SIDE, Math.floor(side * k + 1e-6)))
  return { width: scaled(width), height: scaled(height), capped: true }
}

/**
 * F-006 AC-8 (learner decision 2026-11-21): the most device pixels one page canvas of the book
 * view may hold, 16 MP (64 MB at 4 bytes a pixel). At 400 % and dpr 1.5 a page would otherwise
 * be ~32 MP (128 MB). Up to ~200 % no page reaches it.
 */
export const MAX_RENDER_PIXELS = 16_777_216

/**
 * `canvasPixelSize`, then capped at `maxPixels` in area: above it, the largest size under the
 * cap with the aspect ratio kept (each side floored), and CSS stretches the canvas to the shown
 * size. Throws RangeError like `canvasPixelSize`, or for a `maxPixels` that isn't above 0.
 */
export function renderPixelSize(
  cssWidth: number,
  cssHeight: number,
  dpr: number,
  maxPixels: number = MAX_RENDER_PIXELS
): CanvasPixelSize {
  assertPositive('maxPixels', maxPixels)
  const size = canvasPixelSize(cssWidth, cssHeight, dpr)
  if (size.width * size.height <= maxPixels) return size
  const k = Math.sqrt(maxPixels / (size.width * size.height))
  let width = Math.max(1, Math.floor(size.width * k))
  let height = Math.max(1, Math.floor(size.height * k))
  // Rounding in k could leave the product a hair over the cap: take a pixel off the longer side.
  while (width * height > maxPixels) {
    if (width >= height) width--
    else height--
  }
  return { width, height, capped: true }
}

/** 0, 90, 180 or 270 for any multiple of 90 (negative or above 360); anything else is 0. */
export function normalizeRotation(rotate: number): 0 | 90 | 180 | 270 {
  const r = ((rotate % 360) + 360) % 360
  return r === 90 || r === 180 || r === 270 ? r : 0
}

/**
 * The page's size as shown: the view box `[x1, y1, x2, y2]` times `userUnit`, with width and
 * height swapped for /Rotate 90 and 270.
 */
export function pageSizeFromView(view: readonly number[], rotate: number, userUnit = 1): Size {
  const width = Math.abs(view[2] - view[0]) * userUnit
  const height = Math.abs(view[3] - view[1]) * userUnit
  const rotation = normalizeRotation(rotate)
  return rotation === 90 || rotation === 270 ? { width: height, height: width } : { width, height }
}

/**
 * The transform PDF.js applies before the page's own (scale 1) viewport transform, so the page
 * fills a canvas of `pixels` exactly.
 */
export function renderTransform(
  page: Size,
  pixels: { width: number; height: number }
): [number, number, number, number, number, number] {
  return [pixels.width / page.width, 0, 0, pixels.height / page.height, 0, 0]
}

/** The CSS size that fits `page`'s aspect ratio into a box `height` pixels tall. */
export function fitToHeight(page: Size, height: number): { cssWidth: number; cssHeight: number } {
  return { cssWidth: Math.round((height * page.width) / page.height), cssHeight: height }
}

/**
 * F-032: the transform PDF.js applies before the page's own (scale 1) viewport transform to draw
 * only `region` (CSS px of the page shown at `box`) onto a canvas of `pixels`: the page scaled to
 * the box at the canvas's scale, then shifted so the region's top left lands at 0, 0.
 */
export function regionRenderTransform(
  page: Size,
  box: Size,
  region: { x: number; y: number; width: number; height: number },
  pixels: Size
): [number, number, number, number, number, number] {
  const sx = pixels.width / region.width
  const sy = pixels.height / region.height
  return [(sx * box.width) / page.width, 0, 0, (sy * box.height) / page.height, 0 - region.x * sx, 0 - region.y * sy]
}
