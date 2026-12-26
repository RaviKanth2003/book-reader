// Public types of the pdf/ module. No PDF.js type is ever part of them.
export type { Size } from '../lib/render-size'
import type { Size } from '../lib/render-size'

/** The exact displayed size of a page in CSS pixels; the caller keeps the aspect ratio. */
export interface RenderSize {
  cssWidth: number
  cssHeight: number
  /**
   * F-006 AC-8: the most device pixels the canvas may hold (`renderPixelSize`); above it the page
   * renders at the largest scale under it and CSS stretches it. Omitted: only F-002's caps.
   */
  maxPixels?: number
  /**
   * F-032: draw only this part of the page box (CSS px of the box, inside it). The canvas then
   * holds `round(region × dpr)` pixels (then `maxPixels`), the page shifted by −region.x, −region.y,
   * and its CSS size is left to the caller, who places it over the region.
   */
  region?: { x: number; y: number; width: number; height: number }
}

/** F-024: a page with selectable text, or a page without any (an image, most likely a scan). */
export type PageKind = 'text' | 'scanned'

/** F-025: a page's /Rotate, normalised. */
export type PageRotation = 0 | 90 | 180 | 270

/** F-025: where a link leads: a page (1-based), a web address (canonical form), or anything else. */
export type LinkTarget = { kind: 'page'; page: number } | { kind: 'web'; url: string } | { kind: 'other' }

/** F-025: one link annotation of a page. */
export interface PageLink {
  /** F-008: absolute PDF user space, unrotated (no view-box origin subtracted, no userUnit); x1 < x2, y1 < y2. */
  rect: [x1: number, y1: number, x2: number, y2: number]
  target: LinkTarget
}

/** F-008: what drawing a PDF rect on the shown page needs. Highlights and links share this frame. */
export interface PageGeometry {
  /** Unrotated view-box size in PDF user-space units (userUnit not applied). */
  width: number
  height: number
  rotation: PageRotation
  /** The view box's lower-left corner in user space. */
  originX: number
  originY: number
}

/** F-008: what renderTextLayer touches; HTMLElement satisfies it, so unit tests pass a plain object. */
export interface TextLayerContainer {
  replaceChildren(): void
  style: { setProperty(name: string, value: string): void }
}

/** F-013: where a contents entry leads: a page (1-based), a web address (canonical form) or nowhere. */
export type OutlineTarget = { kind: 'page'; page: number } | { kind: 'web'; url: string } | { kind: 'none' }

/** F-013: one entry of the book's table of contents; `id` is its path ("0", "0.1", "0.1.0"). */
export interface OutlineEntry {
  id: string
  title: string
  target: OutlineTarget
  children: OutlineEntry[]
}

export interface PdfDocument {
  readonly pageCount: number
  /** PDF.js's first fingerprint: identifies the file's content. */
  readonly fingerprint: string
  /** One label per page, or null when the book defines none. */
  getPageLabels(): Promise<string[] | null>
  /** F-022: the book's own `/ViewerPreferences /Direction`: R2L → 'rtl', L2R → 'ltr'; missing, None, anything else or a failed read → null. */
  getDirectionHint(): Promise<'ltr' | 'rtl' | null>
  /**
   * F-027: the book's own title as PDF.js gives it (XMP dc:title first, then the Info Title), not
   * yet checked by the sensible-title rule; anything that isn't a string, or a failed read → null.
   * A failure logs the error name only: a title is book content.
   */
  getMetadataTitle(): Promise<string | null>
  /** One size per page after /Rotate, in PDF units; index 0 = page 1. Computed once, then cached. */
  getPageSizes(): Promise<Size[]>
  /**
   * F-024: 'text' when the page's text content has at least one non-whitespace character, else
   * 'scanned'. Computed on first request and cached per document; a failure rejects, is logged
   * (page number and error name only, D10) and is not cached. Rejects with RangeError for a page
   * outside 1…pageCount.
   */
  getPageKind(pageNumber: number): Promise<PageKind>
  /**
   * F-019: the same answer and cache as getPageKind, but the page is read through a page read and
   * freed again unless a render holds it, so asking for every page of a book keeps none loaded.
   */
  readPageKind(pageNumber: number): Promise<PageKind>
  /**
   * F-025: the page's link annotations in PDF order; links whose destination can't be resolved
   * are left out (one warn each). Cached per page; a failure rejects, is logged and isn't cached.
   * Rejects with RangeError for a page outside 1…pageCount.
   */
  getLinks(pageNumber: number): Promise<PageLink[]>
  /** F-025: the page's /Rotate normalised to 0/90/180/270. RangeError outside 1…pageCount. */
  getPageRotation(pageNumber: number): Promise<PageRotation>
  /**
   * F-008: the page's unrotated view box, /Rotate and lower-left corner. Cached per page; a failure
   * rejects, is logged (page number and error name only) and isn't cached. RangeError outside
   * 1…pageCount.
   */
  getPageGeometry(pageNumber: number): Promise<PageGeometry>
  /**
   * F-013: the table of contents (null from PDF.js gives []). At most 5,000 entries and 16 levels;
   * titles cleaned. Computed on the first call and cached per document; a failure rejects, is
   * logged (error name only, D10) and isn't cached.
   */
  getOutline(): Promise<OutlineEntry[]>
  /**
   * F-014: the page's text from getTextContent(), normalized for search ('' for a page without
   * text), with F-049's `display` (the page's own letters, one entry per character of the text);
   * cached per document as one string only; fills the page-kind cache. A failure rejects, is
   * logged (page number and error name only, D10) and isn't cached. RangeError outside 1…pageCount.
   */
  getPageText(pageNumber: number): Promise<{ text: string; display: string[] }>
  /** Cancels unfinished renders, frees every loaded page, then frees the document. Later calls return the same promise. */
  destroy(): Promise<void>
}

export type RenderOutcome = 'rendered' | 'cancelled'

export interface RenderHandle {
  /** Stops the render; `done` resolves 'cancelled'. Safe to call more than once. */
  cancel(): void
  /** 'rendered' or 'cancelled'; rejects with PageRenderError when drawing fails. */
  readonly done: Promise<RenderOutcome>
}

/** What renderPage touches. HTMLCanvasElement satisfies it, so unit tests can pass a plain object. */
export interface RenderCanvas {
  width: number
  height: number
  style: { width: string; height: string }
}

/** F-011: the box a cover is fitted into (CSS pixels); `signal` aborts the work. */
export interface CoverBox {
  maxWidth: number
  maxHeight: number
  signal?: AbortSignal
}

/** F-011: the slice of a canvas renderCover needs; the app passes a detached <canvas>. F-019 adds PNG. */
export interface CoverCanvas extends RenderCanvas {
  toBlob(type: 'image/webp' | 'image/png', quality: number): Promise<Blob | null>
}

/** F-070: what renderBookPages is asked to do with one load of a book. */
export interface BookPagesOptions {
  signal: AbortSignal
  /** The table of contents, before the pages are drawn; not called when it can't be read. */
  onOutline(entries: OutlineEntry[], pageCount: number): void
  /** The pages to draw and the box of each, from the sizes of the pages asked about. */
  choose(
    pageCount: number,
    sizeOf: (page: number) => Promise<Size>
  ): Promise<Array<{ page: number; maxWidth: number; maxHeight: number }>>
}

/** F-019: a page rendered for OCR: a PNG of the page as shown, its scale and its pixel size. */
export interface OcrImage {
  image: Blob
  scale: number
  shown: Size
}
