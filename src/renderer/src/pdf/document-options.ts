// The options every getDocument call uses: the shared safe options plus local asset URLs.
import { PDFJS_ASSET_DIRS, PDFJS_ASSET_ROOT, SAFE_PDFJS_OPTIONS } from '../../../shared/pdfjs-options.mjs'

export interface PdfAssetUrls {
  cMapUrl: string
  standardFontDataUrl: string
  wasmUrl: string
}

/** The bundled asset folders next to the page (same origin), each with a trailing slash. */
export function pdfjsAssetUrls(baseUri: string): PdfAssetUrls {
  const folder = (dir: string): string => new URL(`${PDFJS_ASSET_ROOT}/${dir}/`, baseUri).href
  return {
    cMapUrl: folder(PDFJS_ASSET_DIRS.cMaps),
    standardFontDataUrl: folder(PDFJS_ASSET_DIRS.standardFonts),
    wasmUrl: folder(PDFJS_ASSET_DIRS.wasm)
  }
}

export type PdfDocumentOptions = typeof SAFE_PDFJS_OPTIONS &
  PdfAssetUrls & {
    /** Warnings stay visible, so a missing cMap or font shows up in the console. */
    verbosity: 1
    /** The page fetches cMaps and fonts itself, the same way in dev and production. */
    useWorkerFetch: false
    /** Draw on the page's own canvas: readable pixels, and re-rendering on the same canvas works. */
    disableWorkerRendering: true
  }

export function documentOptions(urls: PdfAssetUrls): Readonly<PdfDocumentOptions> {
  return Object.freeze({
    ...SAFE_PDFJS_OPTIONS,
    cMapUrl: urls.cMapUrl,
    standardFontDataUrl: urls.standardFontDataUrl,
    wasmUrl: urls.wasmUrl,
    verbosity: 1,
    useWorkerFetch: false,
    disableWorkerRendering: true
  } as const)
}
