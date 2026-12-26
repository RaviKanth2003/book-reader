// The pdf/ module's public entry: the only way the app uses PDF.js.
import { warn } from '../app-log'
import { documentOptions, pdfjsAssetUrls } from './document-options'
import { createPdfApi } from './pdf-api'
import { pdfjsEngine } from './pdfjs'
import type { BookPagesOptions, CoverBox, CoverCanvas, OcrImage, PdfDocument, RenderHandle, RenderSize } from './types'

/** The options every document is opened with: safe settings and the bundled asset folders. */
export const pdfDocumentOptions = documentOptions(pdfjsAssetUrls(document.baseURI))

/**
 * F-011: a detached <canvas> (never in the page) for one cover. PDF.js draws on the element
 * itself, so the promise-based `toBlob` is put on the element, over the callback one.
 */
function createCoverCanvas(): CoverCanvas {
  const element = document.createElement('canvas')
  const encode = HTMLCanvasElement.prototype.toBlob.bind(element)
  const toBlob = (type: 'image/webp' | 'image/png', quality: number): Promise<Blob | null> =>
    new Promise((resolve) => {
      encode(resolve, type, quality)
    })
  return Object.assign(element, { toBlob }) as unknown as CoverCanvas
}

let failNextOutlineRead = false

/** Test mode only: the NEXT outline read fails with an error named FormatError, logged as a real one. */
export function failNextOutlineReadForTest(): void {
  failNextOutlineRead = true
}

const api = createPdfApi({
  engine: pdfjsEngine,
  options: pdfDocumentOptions,
  devicePixelRatio: () => window.devicePixelRatio,
  warn,
  createCanvas: createCoverCanvas,
  beforeOutlineRead: () => {
    if (!failNextOutlineRead) return
    failNextOutlineRead = false
    throw Object.assign(new Error('The table of contents could not be read.'), { name: 'FormatError' })
  }
})

/** Opens a document from its bytes (which PDF.js takes over). Rejects with PdfLoadError. */
export const loadDocument: (bytes: Uint8Array) => Promise<PdfDocument> = api.loadDocument

/** Draws a page on `canvas`, cancelling any unfinished render on the same canvas first. */
export const renderPage: (
  doc: PdfDocument,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  size: RenderSize
) => RenderHandle = api.renderPage

/**
 * F-024: cancels the page's unfinished renders, then frees its PDF.js resources. Safe for a page
 * that was never rendered and on a destroyed document.
 */
export const releasePage: (doc: PdfDocument, pageNumber: number) => void = api.releasePage

/**
 * F-008: builds the page's transparent text layer in `container` (a `.textLayer` element) for
 * the shown size. cancel() cancels it and empties the container.
 */
export const renderTextLayer: (
  doc: PdfDocument,
  pageNumber: number,
  container: HTMLElement,
  size: RenderSize
) => RenderHandle = api.renderTextLayer

/**
 * F-011: page 1 of `bytes` (taken over) as a WebP image fitted into the box (F-027: and the book's title); the document and the
 * canvas are freed before it resolves or rejects (PdfLoadError, PageRenderError, AbortError).
 */
export const renderCover: (bytes: Uint8Array, box: CoverBox) => Promise<{ blob: Blob; title: string | null }> =
  api.renderCover

/** F-027: the book's title read from `bytes` (taken over) without a cover; AbortError when `signal` aborts. */
export const readCoverTitle: (bytes: Uint8Array, signal?: AbortSignal) => Promise<string | null> = api.readCoverTitle

/** F-070: chosen pages of `bytes` (taken over) as WebP images, and the outline, from one load. */
export const renderBookPages: (
  bytes: Uint8Array,
  options: BookPagesOptions
) => Promise<Array<{ page: number; blob: Blob }>> = api.renderBookPages

export { readTitle } from './read-title'

/** F-011: covers made and the most cover documents loaded at once (the test hook reads it). */
export const coverStats: () => { made: number; maxLoadedAtOnce: number } = api.coverStats

/**
 * F-019: the page as shown, at 300 dpi capped at 4 MP, as a PNG for the OCR engine; waits until the
 * document is idle; AbortError when `signal` aborts.
 */
export const renderForOcr: (doc: PdfDocument, pageNumber: number, signal: AbortSignal) => Promise<OcrImage> =
  api.renderForOcr

/** F-019: true while an OCR render draws (the test hook's `ocrRenderActive`). */
export const ocrRenderActive: () => boolean = api.ocrRenderActive

export { PageRenderError, PdfLoadError, type PdfLoadErrorReason } from './errors'
export type * from './types'
