// The one copy of the safe PDF.js options and the bundled asset folder names (F-002).
// Plain JavaScript so the app (renderer), the Vite plugin and the Node fixture scripts can all
// import it. Types are in pdfjs-options.d.mts next to this file.

/**
 * Options every document is opened with.
 * - enableScripting / isEvalSupported: no longer read by pdfjs-dist 6, passed anyway so the rule
 *   in CLAUDE.md holds if a later version reads them again (plan R2).
 * - useSystemFonts: false, so non-embedded fonts always use the bundled standard fonts: the same
 *   output on every PC.
 * - useWasm: true (learner decision 2026-11-21, F-024): JPEG 2000 and JBIG2 images decode with
 *   PDF.js's bundled WebAssembly decoders, about 4-6x faster than its JS fallbacks (a JPX cover
 *   took 1.8-5.6 s to draw without them). Needs 'wasm-unsafe-eval' in the CSP's script-src
 *   (never 'unsafe-eval'). The .wasm files are bundled locally (vite-plugins/pdfjs-assets.ts).
 */
export const SAFE_PDFJS_OPTIONS = Object.freeze({
  enableScripting: false,
  isEvalSupported: false,
  enableXfa: false,
  cMapPacked: true,
  useSystemFonts: false,
  useWasm: true
})

/** Folder in out/renderer and URL prefix on the dev server for the bundled PDF.js assets. */
export const PDFJS_ASSET_ROOT = 'pdfjs'

/** Sub-folders of PDFJS_ASSET_ROOT; the same names as in node_modules/pdfjs-dist. */
export const PDFJS_ASSET_DIRS = Object.freeze({
  cMaps: 'cmaps',
  standardFonts: 'standard_fonts',
  wasm: 'wasm'
})
