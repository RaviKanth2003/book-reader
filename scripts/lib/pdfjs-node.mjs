// PDF.js for the Node fixture scripts (generate-fixtures, verify-fixtures).
//
// Same package and version as the app (pdfjs-dist 6.5.438), but the `legacy` build: the modern
// build needs browser APIs that Node 24 lacks (Uint8Array.prototype.toHex). Rendering uses
// @napi-rs/canvas, the canvas PDF.js itself uses in Node.
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { PDFJS_ASSET_DIRS, SAFE_PDFJS_OPTIONS } from '../../src/shared/pdfjs-options.mjs'

export { pdfjs }

const require = createRequire(import.meta.url)
const pdfjsDir = dirname(require.resolve('pdfjs-dist/package.json'))

// PDF.js reads these with fs.readFile in Node; it insists on a trailing slash.
const asDirUrl = (path) => `${path.replaceAll('\\', '/')}/`
export const PDFJS_DIR = pdfjsDir
export const CMAP_URL = asDirUrl(join(pdfjsDir, PDFJS_ASSET_DIRS.cMaps))
export const STANDARD_FONT_DATA_URL = asDirUrl(join(pdfjsDir, PDFJS_ASSET_DIRS.standardFonts))
// The wasm decoders (openjpeg.wasm, jbig2.wasm) are read with fs.readFile too, so a plain path
// is what works here (a file:// string fails). With useWasm: true (F-024) JPEG 2000 and JBIG2
// images decode; with useWasm: false they were silently skipped in Node, because PDF.js then
// import()s the JS fallback, and Node's import() rejects a plain Windows path.
export const WASM_URL = asDirUrl(join(pdfjsDir, PDFJS_ASSET_DIRS.wasm))

// The app's safe options (src/shared/pdfjs-options.mjs, the one copy) with Node asset paths.
export const APP_OPTIONS = {
  ...SAFE_PDFJS_OPTIONS,
  cMapUrl: CMAP_URL,
  standardFontDataUrl: STANDARD_FONT_DATA_URL,
  wasmUrl: WASM_URL,
  verbosity: 0
}

/** Opens a document with the app's options; `extra` overrides or adds options. */
export function openPdf(data, extra = {}) {
  // PDF.js transfers (detaches) the buffer it is given, so always hand it a copy.
  return pdfjs.getDocument({ ...APP_OPTIONS, ...extra, data: new Uint8Array(data) }).promise
}

/**
 * Renders one page (1-based) to a @napi-rs/canvas canvas.
 * `width` sets the output width in pixels (height follows the page ratio after /Rotate);
 * otherwise `scale` is used. Device pixel ratio is 1: one canvas pixel per CSS pixel.
 */
export async function renderPage(pdf, pageNumber, { width, scale = 1, background } = {}) {
  const page = await pdf.getPage(pageNumber)
  const base = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: width ? width / base.width : scale })
  const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height))
  const canvasContext = canvas.getContext('2d')
  await page.render({ canvas, canvasContext, viewport, background }).promise
  return canvas
}
