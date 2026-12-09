// The slice of PDF.js the pdf/ module uses. Real pdfjs-dist objects and the test fakes both
// satisfy it. Method syntax on purpose: it lets the real PDF.js types be assigned to these.
import type { PdfDocumentOptions } from './document-options'
import type { RenderCanvas, TextLayerContainer } from './types'

export interface EngineViewport {
  readonly width: number
  readonly height: number
}

export interface EngineRenderTask {
  readonly promise: Promise<void>
  cancel(): void
}

/**
 * F-024: what the page kind needs from PDF.js's getTextContent(). F-008 hands the same object, as
 * PDF.js gave it, to the text layer.
 */
export interface EngineTextContent {
  readonly items: ReadonlyArray<unknown>
}

/** F-008: PDF.js's TextLayer: builds the page's transparent text spans in its container. */
export interface EngineTextLayer {
  render(): Promise<void>
  cancel(): void
}

export interface EnginePage {
  readonly view: number[]
  readonly rotate: number
  readonly userUnit: number
  getViewport(params: { scale: number }): EngineViewport
  render(params: {
    canvas: RenderCanvas
    viewport: EngineViewport
    transform: number[]
  }): EngineRenderTask
  /** F-024: the page's text items (only used to tell text pages from scanned ones). */
  getTextContent(): Promise<EngineTextContent>
  /** F-024: PDF.js PDFPageProxy.cleanup(): frees the page's objects (PDF.js waits if a render is running). */
  cleanup(): void
  /** F-025: the page's annotations as PDF.js gives them (read field by field as `unknown`). */
  getAnnotations(params?: { intent?: string }): Promise<ReadonlyArray<unknown>>
}

export interface EngineDocument {
  readonly numPages: number
  readonly fingerprints: ReadonlyArray<string | null>
  getPageLabels(): Promise<string[] | null>
  /** F-027: PDF.js getMetadata(): `info` (the Info dictionary) and `metadata` (XMP, or null). Optional so fakes still fit. */
  getMetadata?(): Promise<{ info: unknown; metadata: { get(name: string): unknown } | null }>
  /** F-022: PDF.js getViewerPreferences(): a Map (pdfjs-dist 6.5), a plain object (older) or null. */
  getViewerPreferences(): Promise<unknown>
  getPage(pageNumber: number): Promise<EnginePage>
  /** F-025: a named destination's explicit destination array, or null when there is none. */
  getDestination(id: string): Promise<ReadonlyArray<unknown> | null>
  /** F-013: PDF.js getOutline(): the raw outline items (read field by field as `unknown`), or null. */
  getOutline(): Promise<ReadonlyArray<unknown> | null>
  /** F-025: the 0-based index of the page a page reference points to. */
  getPageIndex(ref: { num: number; gen: number }): Promise<number>
  /**
   * F-024 (plan R2): PDF.js PDFDocumentProxy.cleanup(): frees the document's shared caches
   * (fonts, images) in the worker and on the page. Rejects if a page is still rendering. Optional,
   * so the test fakes don't need it.
   */
  cleanup?(): Promise<void>
}

export interface EngineLoadingTask {
  readonly promise: Promise<EngineDocument>
  destroy(): Promise<void>
}

export type DocumentParams = Readonly<PdfDocumentOptions> & { data: Uint8Array }

export interface PdfEngine {
  getDocument(params: DocumentParams): EngineLoadingTask
  /**
   * F-008: a TextLayer over `container` for this text content, laid out for `viewport`. Optional
   * only because the Node test engine (test-support/node-engine.ts) has no DOM to build one in;
   * the app's engine always has it, and renderTextLayer rejects without it.
   */
  createTextLayer?(params: {
    textContent: EngineTextContent
    container: TextLayerContainer
    viewport: EngineViewport
  }): EngineTextLayer
}

/** True for PDF.js's RenderingCancelledException (recognised by its `name`). */
export function isRenderCancelled(error: unknown): boolean {
  return errorName(error) === 'RenderingCancelledException'
}

/** The `name` of an error-like value, or its type: safe to log (never page text, D10). */
export function errorName(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'name' in error) {
    const { name } = error as { name: unknown }
    if (typeof name === 'string' && name !== '') return name
  }
  return typeof error
}
