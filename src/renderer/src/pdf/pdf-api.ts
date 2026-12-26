// Loading documents and rendering pages over a PDF.js-like engine. No pdfjs-dist import here:
// pdfjs.ts plugs in the real engine; unit tests plug in fakes.
import {
  canvasPixelSize,
  normalizeRotation,
  pageSizeFromView,
  regionRenderTransform,
  renderPixelSize,
  renderTransform,
  type Size
} from '../lib/render-size'
import type { PdfDocumentOptions } from './document-options'
import {
  errorName,
  isRenderCancelled,
  type EngineDocument,
  type EngineLoadingTask,
  type EnginePage,
  type EngineRenderTask,
  type EngineTextContent,
  type EngineTextLayer,
  type PdfEngine
} from './engine'
import { PageRenderError, toPdfLoadError } from './errors'
import { normalizeText } from '../lib/search-text'
import { buildOutline } from './outline'
import { resolvePageLinks } from './page-links'
import type {
  BookPagesOptions,
  CoverBox,
  CoverCanvas,
  OcrImage,
  PageGeometry,
  PageKind,
  PageLink,
  OutlineEntry,
  PageRotation,
  PdfDocument,
  RenderCanvas,
  RenderHandle,
  RenderOutcome,
  RenderSize,
  TextLayerContainer
} from './types'

export interface PdfApiDeps {
  engine: PdfEngine
  options: Readonly<PdfDocumentOptions>
  /** The app passes () => window.devicePixelRatio. */
  devicePixelRatio(): number
  /** The app passes app-log's warn (console + log file). Gets the page number and error name only, never page text (D10). */
  warn(message: string): void
  /** F-011: a new detached canvas for one cover (renderCover only). */
  createCanvas(): CoverCanvas
  /** Test mode only: called before each outline read; throwing makes that read fail like a real one. */
  beforeOutlineRead?(): void
}

/** F-011: how renderCover (and F-019's renderForOcr) reject when their signal aborts (never logged as a failure). */
function abortError(message = 'The cover was cancelled.'): Error {
  const error = new Error(message)
  error.name = 'AbortError'
  return error
}

/** F-019: OCR renders the page at 300 dpi … */
export const OCR_SCALE = 300 / 72
/** … lowered so the image holds at most 4 MP (learner decision 2026-11-26, memory; the spec said 6 MP). */
export const OCR_MAX_PIXELS = 4_000_000
/** F-019: how often renderForOcr checks whether the document has become idle. */
const OCR_IDLE_POLL_MS = 50

export interface PdfApi {
  /** Hands `bytes` to PDF.js, which detaches them (the caller gives up ownership). */
  loadDocument(bytes: Uint8Array): Promise<PdfDocument>
  /** Throws RangeError for a page outside 1…pageCount or an invalid size (a caller bug). */
  renderPage(doc: PdfDocument, pageNumber: number, canvas: RenderCanvas, size: RenderSize): RenderHandle
  /**
   * F-024: cancels every unfinished render of the page (on any canvas), then calls cleanup() on the
   * page if this document loaded it (render or kind); a never-loaded page loads nothing. No-op on a
   * destroyed document. TypeError for a document not loaded here (a caller bug, as renderPage).
   */
  releasePage(doc: PdfDocument, pageNumber: number): void
  /**
   * F-008: builds the page's text layer (PDF.js TextLayer) in `container`, sized for `size`, from
   * the page's text content (cached with the page kind while the page is loaded). cancel() cancels
   * the TextLayer and empties the container. Throws RangeError for a page outside 1…pageCount or an
   * invalid size; TypeError for a document not loaded here (as renderPage).
   */
  renderTextLayer(doc: PdfDocument, pageNumber: number, container: TextLayerContainer, size: RenderSize): RenderHandle
  /**
   * F-011: loads `bytes` (taken over), renders page 1 fitted into the box on its own canvas,
   * encodes it as WebP (quality 0.8), then frees the canvas (0 × 0) and destroys the document,
   * also on failure. Rejects with PdfLoadError, PageRenderError (also for a null blob), or an
   * `AbortError` when `box.signal` aborts.
   */
  renderCover(bytes: Uint8Array, box: CoverBox): Promise<{ blob: Blob; title: string | null }>
  /**
   * F-027: loads `bytes` (taken over), reads the book's title (as `getMetadataTitle`) and destroys
   * the document; no page is rendered. Counts in coverStats' maxLoadedAtOnce. Rejects with
   * PdfLoadError, or AbortError when `signal` aborts.
   */
  readCoverTitle(bytes: Uint8Array, signal?: AbortSignal): Promise<string | null>
  /**
   * F-070: loads `bytes` (taken over) once, reports the table of contents, draws the chosen pages
   * one after another on one detached canvas as WebP, then frees the canvas and destroys the
   * document, also on failure. Counts in coverStats' maxLoadedAtOnce, not in `made`. Rejects as
   * renderCover.
   */
  renderBookPages(bytes: Uint8Array, options: BookPagesOptions): Promise<Array<{ page: number; blob: Blob }>>
  /** F-011: covers made, and the most cover documents loaded at the same time. */
  coverStats(): { made: number; maxLoadedAtOnce: number }
  /**
   * F-019: renders the page as shown (with its /Rotate) at 300 dpi, lowered so it holds at most
   * OCR_MAX_PIXELS, on one detached canvas freed (0 × 0) before it settles, and encodes it as PNG
   * (the only image type the engine reads, spike S1). It starts only once no render, page read,
   * cleanup or other OCR render of the document runs. Rejects AbortError when `signal` aborts
   * (the render is cancelled), PageRenderError when drawing fails, RangeError outside 1…pageCount.
   */
  renderForOcr(doc: PdfDocument, pageNumber: number, signal: AbortSignal): Promise<OcrImage>
  /** F-019: true while an OCR render draws (from its start until it has drawn or is aborted). */
  ocrRenderActive(): boolean
}

/** An unfinished render, as tracked per canvas and per document. */
interface ActiveRender {
  cancel(): void
}

interface DocumentState {
  readonly engineDoc: EngineDocument
  readonly task: EngineLoadingTask
  readonly renders: Set<ActiveRender>
  /** F-024: pages loaded by a render or a kind request and not released since. */
  readonly pages: Map<number, EnginePage>
  /** F-024: the unfinished renders of each page. */
  readonly pageRenders: Map<number, Set<ActiveRender>>
  /** F-024: page kinds, computed once per page (a failure is removed again). */
  readonly kinds: Map<number, Promise<PageKind>>
  /** F-025: each page's links, resolved once (a failure is removed again). */
  readonly links: Map<number, Promise<PageLink[]>>
  /** F-008: each page's geometry, read once (a failure is removed again). */
  readonly geometries: Map<number, Promise<PageGeometry>>
  /**
   * F-008 (plan spec problem 6): the text content of loaded pages, shared by the page kind and the
   * text layer; dropped when the page is released, so it never grows with the book.
   */
  readonly textContents: Map<number, EngineTextContent>
  /** F-014: each page's normalized text as a string only (a failure is removed again). */
  readonly texts: Map<number, Promise<string>>
  /** F-024: how often each page was released, so a kind request can tell it was released meanwhile. */
  readonly releases: Map<number, number>
  /** F-024 (plan R2): kind requests and page reads (links, rotation, geometry, text layer) still running. */
  readsRunning: number
  /** F-008: reads something from a page (see loadDocument's readPage). */
  readPage?: PageReader
  /** F-024 (plan R2): pages released since the last document cleanup. */
  releasedSinceCleanup: number
  /** F-024 (plan R2): set while a document cleanup runs; new work waits for it. */
  cleaning?: Promise<void>
  /** F-019: set while an OCR render runs; getPageText waits for it (one PDF.js job at a time). */
  ocrRender?: Promise<void>
  destroyed: boolean
  destroying?: Promise<void>
  sizes?: Promise<Size[]>
  /** F-013: the table of contents, built once (a failure is removed again). */
  outline?: Promise<OutlineEntry[]>
}

/** F-014 / F-049: the search text and the page's own letters, from the cached cased string. */
function pageText(cased: string): { text: string; display: string[] } {
  const { text, display } = normalizeText([{ str: cased, hasEOL: false }])
  return { text, display }
}

const isPositiveNumber = (value: number): boolean => Number.isFinite(value) && value > 0

/** F-032: a render region with a finite position, a size above 0, inside the box (float slack). */
function isRegionInside(
  region: { x: number; y: number; width: number; height: number },
  boxWidth: number,
  boxHeight: number
): boolean {
  const slack = 1e-6
  return (
    Number.isFinite(region.x) &&
    Number.isFinite(region.y) &&
    isPositiveNumber(region.width) &&
    isPositiveNumber(region.height) &&
    region.x >= -slack &&
    region.y >= -slack &&
    region.x + region.width <= boxWidth + slack &&
    region.y + region.height <= boxHeight + slack
  )
}

/**
 * F-024 (plan R2): after this many released pages (about 10 spreads of paging), the document's
 * shared caches are freed as well, the next time nothing renders. page.cleanup() frees a page's
 * own objects, but fonts and shared images stay in PDF.js's document caches until then.
 */
const CLEANUP_AFTER_RELEASES = 20

/**
 * F-024: 'text' when at least one item has a string `str` with a non-whitespace character.
 * Marked-content items have no `str`, so they never count.
 */
function kindFromItems(items: ReadonlyArray<unknown>): PageKind {
  for (const item of items) {
    if (typeof item !== 'object' || item === null || !('str' in item)) continue
    const { str } = item as { str: unknown }
    if (typeof str === 'string' && /\S/.test(str)) return 'text'
  }
  return 'scanned'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** F-008: the page's unrotated view box (no userUnit), its /Rotate and its lower-left corner. */
function geometryFromView(view: readonly number[], rotate: number): PageGeometry {
  const [v0 = 0, v1 = 0, v2 = 0, v3 = 0] = view
  return {
    width: Math.abs(v2 - v0),
    height: Math.abs(v3 - v1),
    rotation: normalizeRotation(rotate),
    originX: Math.min(v0, v2),
    originY: Math.min(v1, v3)
  }
}

/**
 * F-008 (plan R2): the CSS variables pdfjs-dist 6.5.438's TextLayer and its `.textLayer` rules read
 * (web/pdf_viewer.css): the layer is `--total-scale-factor` × the unrotated view box, rounded down
 * to `--scale-round-x/y`. A tiny rounding step keeps it on the page box's fractional size.
 */
function setScaleVariables(container: TextLayerContainer, scale: number, userUnit: number): void {
  const unit = Number.isFinite(userUnit) && userUnit > 0 ? userUnit : 1
  container.style.setProperty('--scale-factor', String(scale))
  container.style.setProperty('--user-unit', String(unit))
  container.style.setProperty('--total-scale-factor', String(scale * unit))
  container.style.setProperty('--scale-round-x', '0.01px')
  container.style.setProperty('--scale-round-y', '0.01px')
}

type PageReader = <T>(pageNumber: number, read: (page: EnginePage) => Promise<T> | T) => Promise<T>

export function createPdfApi(deps: PdfApiDeps): PdfApi {
  const documents = new WeakMap<PdfDocument, DocumentState>()
  const canvasRenders = new WeakMap<RenderCanvas, ActiveRender>()

  async function loadDocument(bytes: Uint8Array): Promise<PdfDocument> {
    const task = deps.engine.getDocument({ ...deps.options, data: bytes })
    let engineDoc: EngineDocument
    try {
      engineDoc = await task.promise
    } catch (error) {
      try {
        await task.destroy()
      } catch {
        // The load already failed; a failing cleanup must not hide why.
      }
      throw toPdfLoadError(error)
    }

    const state: DocumentState = {
      engineDoc,
      task,
      renders: new Set(),
      pages: new Map(),
      pageRenders: new Map(),
      kinds: new Map(),
      links: new Map(),
      geometries: new Map(),
      textContents: new Map(),
      texts: new Map(),
      releases: new Map(),
      readsRunning: 0,
      releasedSinceCleanup: 0,
      destroyed: false
    }
    const inRange = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= engineDoc.numPages
    const outOfRange = (method: string, n: number): Promise<never> =>
      Promise.reject(new RangeError(`${method}: page ${n} is outside 1…${engineDoc.numPages}`))
    /**
     * F-025: reads something from a page; a page no render or kind request holds is freed again
     * afterwards (as getPageSizes does). It counts as running work, so a document cleanup waits
     * for it (backlog F-025).
     */
    const readPage = async <T>(pageNumber: number, read: (page: EnginePage) => Promise<T> | T): Promise<T> => {
      state.readsRunning += 1
      try {
        while (state.cleaning !== undefined) await state.cleaning
        const page = await engineDoc.getPage(pageNumber)
        try {
          return await read(page)
        } finally {
          if (!state.pages.has(pageNumber)) cleanupPage(page)
        }
      } finally {
        state.readsRunning -= 1
        cleanupDocumentWhenIdle(state)
      }
    }
    state.readPage = readPage
    const doc: PdfDocument = {
      pageCount: engineDoc.numPages,
      fingerprint: engineDoc.fingerprints[0] ?? '',
      getPageLabels: () => engineDoc.getPageLabels(),
      async getMetadataTitle() {
        try {
          const meta = await engineDoc.getMetadata?.()
          if (meta === undefined) return null
          const xmp: unknown = meta.metadata?.get('dc:title')
          if (typeof xmp === 'string' && xmp.trim() !== '') return xmp
          const info: unknown = meta.info
          const title = isRecord(info) ? info.Title : undefined
          return typeof title === 'string' ? title : null
        } catch (error) {
          // The error's name only (D10): a title is book content.
          deps.warn(`[pdf] title: the title couldn't be read: ${errorName(error)}`)
          return null
        }
      },
      async getDirectionHint() {
        try {
          const prefs = await engineDoc.getViewerPreferences()
          const value = prefs instanceof Map ? prefs.get('Direction') : isRecord(prefs) ? prefs.Direction : undefined
          return value === 'R2L' ? 'rtl' : value === 'L2R' ? 'ltr' : null
        } catch {
          return null
        }
      },
      getPageSizes() {
        if (state.sizes === undefined) {
          const pageNumbers = Array.from({ length: engineDoc.numPages }, (_, i) => i + 1)
          state.sizes = Promise.all(
            pageNumbers.map(async (n) => {
              const page = await engineDoc.getPage(n)
              const size = pageSizeFromView(page.view, page.rotate, page.userUnit)
              // F-024: only the size was needed; free what reading it loaded.
              if (!state.pages.has(n)) cleanupPage(page)
              return size
            })
          )
          // A failed attempt is not cached, so a later call can try again.
          state.sizes.catch(() => {
            state.sizes = undefined
          })
        }
        return state.sizes
      },
      getPageKind(pageNumber) {
        if (!inRange(pageNumber)) {
          return Promise.reject(
            new RangeError(`getPageKind: page ${pageNumber} is outside 1…${engineDoc.numPages}`)
          )
        }
        const cached = state.kinds.get(pageNumber)
        if (cached !== undefined) return cached
        if (state.destroyed) return Promise.reject(new Error('getPageKind: the document is destroyed'))
        const kind = (async (): Promise<PageKind> => {
          state.readsRunning += 1
          try {
            // Read before waiting for a running cleanup, so a release during that wait counts too
            // (backlog F-024).
            const releasesBefore = state.releases.get(pageNumber) ?? 0
            while (state.cleaning !== undefined) await state.cleaning
            const page = await engineDoc.getPage(pageNumber)
            // A page released while it was loading isn't wanted any more: don't keep it loaded.
            const released = (state.releases.get(pageNumber) ?? 0) !== releasesBefore
            const kept = !state.destroyed && !released
            if (kept) state.pages.set(pageNumber, page)
            try {
              const content = await textContentOf(state, pageNumber, page, releasesBefore)
              return kindFromItems(content.items)
            } finally {
              if (!kept && !state.pages.has(pageNumber)) cleanupPage(page)
            }
          } finally {
            state.readsRunning -= 1
            cleanupDocumentWhenIdle(state)
          }
        })()
        state.kinds.set(pageNumber, kind)
        kind.catch((error: unknown) => {
          // Not cached, so the next request tries again. Never the text itself (D10).
          if (state.kinds.get(pageNumber) === kind) state.kinds.delete(pageNumber)
          deps.warn(`[pdf] page ${pageNumber}: its kind couldn't be read: ${errorName(error)}`)
        })
        return kind
      },
      getLinks(pageNumber) {
        if (!inRange(pageNumber)) return outOfRange('getLinks', pageNumber)
        const cached = state.links.get(pageNumber)
        if (cached !== undefined) return cached
        if (state.destroyed) return Promise.reject(new Error('getLinks: the document is destroyed'))
        const links = readPage(pageNumber, async (page) =>
          resolvePageLinks(
            await page.getAnnotations({ intent: 'display' }),
            { pageNumber, pageCount: engineDoc.numPages },
            engineDoc,
            deps.warn
          )
        )
        state.links.set(pageNumber, links)
        links.catch((error: unknown) => {
          // Not cached, so the next request tries again. The error's name only (D10).
          if (state.links.get(pageNumber) === links) state.links.delete(pageNumber)
          deps.warn(`[pdf] page ${pageNumber}: its links couldn't be read: ${errorName(error)}`)
        })
        return links
      },
      getPageRotation(pageNumber) {
        if (!inRange(pageNumber)) return outOfRange('getPageRotation', pageNumber)
        if (state.destroyed) return Promise.reject(new Error('getPageRotation: the document is destroyed'))
        return readPage(pageNumber, (page): PageRotation => normalizeRotation(page.rotate))
      },
      getPageGeometry(pageNumber) {
        if (!inRange(pageNumber)) return outOfRange('getPageGeometry', pageNumber)
        const cached = state.geometries.get(pageNumber)
        if (cached !== undefined) return cached
        if (state.destroyed) return Promise.reject(new Error('getPageGeometry: the document is destroyed'))
        const geometry = readPage(pageNumber, (page): PageGeometry => geometryFromView(page.view, page.rotate))
        state.geometries.set(pageNumber, geometry)
        geometry.catch((error: unknown) => {
          // Not cached, so the next request tries again. The error's name only (D10).
          if (state.geometries.get(pageNumber) === geometry) state.geometries.delete(pageNumber)
          deps.warn(`[pdf] page ${pageNumber}: its geometry couldn't be read: ${errorName(error)}`)
        })
        return geometry
      },
      readPageKind(pageNumber) {
        if (!inRange(pageNumber)) return outOfRange('readPageKind', pageNumber)
        const cached = state.kinds.get(pageNumber)
        if (cached !== undefined) return cached
        if (state.destroyed) return Promise.reject(new Error('readPageKind: the document is destroyed'))
        // F-019 (plan spec problem 5): getPageKind's cache, but read through readPage, so a page no
        // render holds is freed again at once (the OCR queue asks for every page of the book).
        const kind = readPage(pageNumber, async (page) =>
          kindFromItems((state.textContents.get(pageNumber) ?? (await page.getTextContent())).items)
        )
        state.kinds.set(pageNumber, kind)
        kind.catch((error: unknown) => {
          // Not cached, so the next request tries again. Never the text itself (D10).
          if (state.kinds.get(pageNumber) === kind) state.kinds.delete(pageNumber)
          deps.warn(`[pdf] page ${pageNumber}: its kind couldn't be read: ${errorName(error)}`)
        })
        return kind
      },
      getPageText(pageNumber) {
        if (!inRange(pageNumber)) return outOfRange('getPageText', pageNumber)
        const cached = state.texts.get(pageNumber)
        if (cached !== undefined) return cached.then(pageText)
        if (state.destroyed) return Promise.reject(new Error('getPageText: the document is destroyed'))
        // F-019: a running OCR render goes first (search and OCR never use PDF.js at the same moment).
        const afterOcr = async (): Promise<void> => {
          while (state.ocrRender !== undefined) await state.ocrRender
        }
        const text = afterOcr().then(() => readPage(pageNumber, async (page) => {
          // A page in a render window has its content cached already; reading it here adds none.
          const content = state.textContents.get(pageNumber) ?? (await page.getTextContent())
          const items = content.items.flatMap((item) =>
            typeof item === 'object' && item !== null && typeof (item as { str?: unknown }).str === 'string'
              ? [
                  {
                    str: (item as { str: string }).str,
                    hasEOL: (item as { hasEOL?: unknown }).hasEOL === true
                  }
                ]
              : []
          )
          // F-049: cached with its capitals; normalizing it again gives the search text back.
          const cased = normalizeText(items).display.join('')
          // A page of only whitespace has no text: it is a scan, like an empty one.
          return cased.trim() === '' ? '' : cased
        }))
        const stored = text.then((value) => {
          if (!state.destroyed) {
            state.texts.set(pageNumber, Promise.resolve(value))
            // It fills the page-kind cache (a scan has no text), so a page is never read twice for both.
            if (!state.kinds.has(pageNumber)) {
              state.kinds.set(pageNumber, Promise.resolve<PageKind>(value === '' ? 'scanned' : 'text'))
            }
          }
          return value
        })
        stored.catch((error: unknown) => {
          // Not cached, so the next request tries again. The error's name only (D10).
          deps.warn(`[pdf] page ${pageNumber}: its text couldn't be read: ${errorName(error)}`)
        })
        return stored.then(pageText)
      },
      getOutline() {
        if (state.outline !== undefined) return state.outline
        if (state.destroyed) return Promise.reject(new Error('getOutline: the document is destroyed'))
        const outline = (async () => {
          deps.beforeOutlineRead?.()
          return buildOutline(await engineDoc.getOutline(), engineDoc.numPages, engineDoc, deps.warn)
        })()
        state.outline = outline
        outline.catch((error: unknown) => {
          // Not cached, so the next request tries again. The error's name only (D10).
          if (state.outline === outline) state.outline = undefined
          deps.warn(`[pdf] outline: the table of contents couldn't be read: ${errorName(error)}`)
        })
        return outline
      },
      destroy() {
        if (state.destroying === undefined) {
          state.destroyed = true
          for (const render of [...state.renders]) render.cancel()
          // F-024: free every loaded page before the document itself (edge: a new book opened).
          for (const page of state.pages.values()) cleanupPage(page)
          state.pages.clear()
          state.textContents.clear()
          state.texts.clear()
          state.destroying = task.destroy()
        }
        return state.destroying
      }
    }
    documents.set(doc, state)
    return doc
  }

  function renderPage(
    doc: PdfDocument,
    pageNumber: number,
    canvas: RenderCanvas,
    size: RenderSize
  ): RenderHandle {
    const state = documents.get(doc)
    if (state === undefined) throw new TypeError('renderPage: this document was not loaded here')
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > doc.pageCount) {
      throw new RangeError(`renderPage: page ${pageNumber} is outside 1…${doc.pageCount}`)
    }
    if (!isPositiveNumber(size.cssWidth) || !isPositiveNumber(size.cssHeight)) {
      throw new RangeError(`renderPage: invalid size ${size.cssWidth} × ${size.cssHeight}`)
    }
    if (size.maxPixels !== undefined && !isPositiveNumber(size.maxPixels)) {
      throw new RangeError(`renderPage: invalid pixel cap ${size.maxPixels}`)
    }
    const region = size.region
    if (region !== undefined && !isRegionInside(region, size.cssWidth, size.cssHeight)) {
      throw new RangeError(
        `renderPage: invalid region ${region.x}, ${region.y}, ${region.width} × ${region.height}`
      )
    }
    if (state.destroyed) return { cancel() {}, done: Promise.resolve('cancelled') }

    // Only one render per canvas: the newer one wins.
    canvasRenders.get(canvas)?.cancel()

    let cancelled = false
    let task: EngineRenderTask | undefined
    let resolve!: (outcome: RenderOutcome) => void
    let reject!: (error: unknown) => void
    const done = new Promise<RenderOutcome>((res, rej) => {
      resolve = res
      reject = rej
    })

    const active: ActiveRender = {
      cancel() {
        if (cancelled) return
        cancelled = true
        forget()
        task?.cancel()
        resolve('cancelled')
      }
    }
    const forget = (): void => {
      if (canvasRenders.get(canvas) === active) canvasRenders.delete(canvas)
      state.renders.delete(active)
      const ofPage = state.pageRenders.get(pageNumber)
      ofPage?.delete(active)
      if (ofPage?.size === 0) state.pageRenders.delete(pageNumber)
    }
    canvasRenders.set(canvas, active)
    state.renders.add(active)
    const ofPage = state.pageRenders.get(pageNumber) ?? new Set<ActiveRender>()
    ofPage.add(active)
    state.pageRenders.set(pageNumber, ofPage)

    const run = async (): Promise<void> => {
      try {
        while (state.cleaning !== undefined) await state.cleaning
        if (cancelled) return
        const page = await state.engineDoc.getPage(pageNumber)
        if (cancelled) return
        state.pages.set(pageNumber, page)
        const dpr = deps.devicePixelRatio()
        // F-032: with a region, the canvas holds only that part of the page (the caller places it).
        const drawnWidth = region?.width ?? size.cssWidth
        const drawnHeight = region?.height ?? size.cssHeight
        const pixels =
          size.maxPixels === undefined
            ? canvasPixelSize(drawnWidth, drawnHeight, dpr)
            : renderPixelSize(drawnWidth, drawnHeight, dpr, size.maxPixels)
        canvas.width = pixels.width
        canvas.height = pixels.height
        const viewport = page.getViewport({ scale: 1 })
        let transform: [number, number, number, number, number, number]
        if (region === undefined) {
          canvas.style.width = `${size.cssWidth}px`
          canvas.style.height = `${size.cssHeight}px`
          transform = renderTransform(viewport, pixels)
        } else {
          // The page as shown (rotated, user units), the same size as the real viewport.
          const shown = pageSizeFromView(page.view, page.rotate, page.userUnit)
          const box = { width: size.cssWidth, height: size.cssHeight }
          transform = regionRenderTransform(shown, box, region, pixels)
        }
        task = page.render({ canvas, viewport, transform })
        await task.promise
        if (cancelled) return
        forget()
        resolve('rendered')
        cleanupDocumentWhenIdle(state)
      } catch (error) {
        // After cancel(), any late failure is part of cancelling: never reported.
        if (cancelled) return
        forget()
        if (isRenderCancelled(error)) {
          // PDF.js cancelled it itself (for example, the document went away).
          cancelled = true
          resolve('cancelled')
          return
        }
        deps.warn(`[pdf] page ${pageNumber} couldn't be rendered: ${errorName(error)}`)
        reject(new PageRenderError(pageNumber, { cause: error }))
        cleanupDocumentWhenIdle(state)
      }
    }
    void run()

    return { cancel: () => active.cancel(), done }
  }

  function releasePage(doc: PdfDocument, pageNumber: number): void {
    const state = documents.get(doc)
    if (state === undefined) throw new TypeError('releasePage: this document was not loaded here')
    if (state.destroyed) return
    state.releases.set(pageNumber, (state.releases.get(pageNumber) ?? 0) + 1)
    state.textContents.delete(pageNumber)
    for (const render of [...(state.pageRenders.get(pageNumber) ?? [])]) render.cancel()
    const page = state.pages.get(pageNumber)
    if (page === undefined) return
    state.pages.delete(pageNumber)
    cleanupPage(page)
    state.releasedSinceCleanup += 1
  }

  // F-011: cover counters (the e2e test reads them through the test hook).
  let coversMade = 0
  let coversLoaded = 0
  let maxCoversLoaded = 0

  async function renderCover(bytes: Uint8Array, box: CoverBox): Promise<{ blob: Blob; title: string | null }> {
    const { signal } = box
    const checkAbort = (): void => {
      if (signal?.aborted === true) throw abortError()
    }
    checkAbort()
    const doc = await loadDocument(bytes)
    coversLoaded += 1
    maxCoversLoaded = Math.max(maxCoversLoaded, coversLoaded)
    const canvas = deps.createCanvas()
    let handle: RenderHandle | undefined
    const onAbort = (): void => handle?.cancel()
    signal?.addEventListener('abort', onAbort)
    try {
      checkAbort()
      const state = documents.get(doc)
      if (state === undefined) throw new TypeError('renderCover: the document went away')
      // Page 1's size only: getPageSizes would load every page (1,313 for javabook.pdf).
      const page = await state.engineDoc.getPage(1)
      checkAbort()
      const pageSize = pageSizeFromView(page.view, page.rotate, page.userUnit)
      const scale = Math.min(box.maxWidth / pageSize.width, box.maxHeight / pageSize.height)
      const cssWidth = Math.min(box.maxWidth, pageSize.width * scale)
      const cssHeight = Math.min(box.maxHeight, pageSize.height * scale)
      // The pixel cap is the CSS area, so a high devicePixelRatio can't make the canvas bigger
      // than the box in device pixels.
      handle = renderPage(doc, 1, canvas, { cssWidth, cssHeight, maxPixels: cssWidth * cssHeight })
      const outcome = await handle.done
      checkAbort()
      if (outcome === 'cancelled') throw abortError()
      const blob = await canvas.toBlob('image/webp', 0.8)
      checkAbort()
      if (blob === null) throw new PageRenderError(1)
      coversMade += 1
      return { blob, title: await doc.getMetadataTitle() }
    } finally {
      signal?.removeEventListener('abort', onAbort)
      handle?.cancel()
      canvas.width = 0
      canvas.height = 0
      try {
        await doc.destroy()
      } catch {
        // The cover is done or failed already; a failing cleanup must not hide that.
      }
      coversLoaded -= 1
    }
  }

  async function readCoverTitle(bytes: Uint8Array, signal?: AbortSignal): Promise<string | null> {
    const checkAbort = (): void => {
      if (signal?.aborted === true) throw abortError()
    }
    checkAbort()
    const doc = await loadDocument(bytes)
    coversLoaded += 1
    maxCoversLoaded = Math.max(maxCoversLoaded, coversLoaded)
    try {
      checkAbort()
      const title = await doc.getMetadataTitle()
      checkAbort()
      return title
    } finally {
      try {
        await doc.destroy()
      } catch {
        // The title is read or failed already; a failing cleanup must not hide that.
      }
      coversLoaded -= 1
    }
  }

  async function renderBookPages(
    bytes: Uint8Array,
    options: BookPagesOptions
  ): Promise<Array<{ page: number; blob: Blob }>> {
    const { signal } = options
    const checkAbort = (): void => {
      if (signal.aborted) throw abortError('The page pictures were cancelled.')
    }
    checkAbort()
    const doc = await loadDocument(bytes)
    coversLoaded += 1
    maxCoversLoaded = Math.max(maxCoversLoaded, coversLoaded)
    const canvas = deps.createCanvas()
    let handle: RenderHandle | undefined
    const onAbort = (): void => handle?.cancel()
    signal.addEventListener('abort', onAbort)
    try {
      checkAbort()
      const state = documents.get(doc)
      if (state === undefined) throw new TypeError('renderBookPages: the document went away')
      // One page's size at a time: getPageSizes would load every page.
      const sizeOf = async (n: number): Promise<Size> => {
        const page = await state.engineDoc.getPage(n)
        return pageSizeFromView(page.view, page.rotate, page.userUnit)
      }
      // A failed read is logged by getOutline; the pages are still drawn.
      const outline = await doc.getOutline().catch(() => null)
      checkAbort()
      if (outline !== null) options.onOutline(outline, doc.pageCount)
      const wanted = await options.choose(doc.pageCount, sizeOf)
      const pictures: Array<{ page: number; blob: Blob }> = []
      for (const { page, maxWidth, maxHeight } of wanted) {
        checkAbort()
        const size = await sizeOf(page)
        checkAbort()
        const scale = Math.min(maxWidth / size.width, maxHeight / size.height)
        const cssWidth = Math.min(maxWidth, size.width * scale)
        const cssHeight = Math.min(maxHeight, size.height * scale)
        handle = renderPage(doc, page, canvas, { cssWidth, cssHeight, maxPixels: cssWidth * cssHeight })
        const outcome = await handle.done
        checkAbort()
        if (outcome === 'cancelled') throw abortError('The page pictures were cancelled.')
        const blob = await canvas.toBlob('image/webp', 0.8)
        checkAbort()
        if (blob === null) throw new PageRenderError(page)
        pictures.push({ page, blob })
      }
      return pictures
    } finally {
      signal.removeEventListener('abort', onAbort)
      handle?.cancel()
      canvas.width = 0
      canvas.height = 0
      try {
        await doc.destroy()
      } catch {
        // The pictures are done or failed already; a failing cleanup must not hide that.
      }
      coversLoaded -= 1
    }
  }

  // F-019: OCR renders drawing right now (the test hook reads it).
  let ocrRendersActive = 0

  /** Resolves after `ms`, or rejects AbortError as soon as `signal` aborts. */
  const waitAbortable = (ms: number, signal: AbortSignal): Promise<void> =>
    new Promise((resolve, reject) => {
      const onAbort = (): void => {
        clearTimeout(timer)
        reject(abortError('The OCR render was cancelled.'))
      }
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', onAbort)
        resolve()
      }, ms)
      signal.addEventListener('abort', onAbort, { once: true })
    })

  async function renderForOcr(doc: PdfDocument, pageNumber: number, signal: AbortSignal): Promise<OcrImage> {
    const state = documents.get(doc)
    if (state === undefined) throw new TypeError('renderForOcr: this document was not loaded here')
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > doc.pageCount) {
      throw new RangeError(`renderForOcr: page ${pageNumber} is outside 1…${doc.pageCount}`)
    }
    const checkAbort = (): void => {
      if (signal.aborted) throw abortError('The OCR render was cancelled.')
    }
    // Only when the document is idle: no render, no page read, no cleanup, no other OCR render.
    for (;;) {
      checkAbort()
      if (state.destroyed) throw new Error('renderForOcr: the document is destroyed')
      const busy =
        state.renders.size > 0 || state.readsRunning > 0 || state.cleaning !== undefined || state.ocrRender !== undefined
      if (!busy) break
      await waitAbortable(OCR_IDLE_POLL_MS, signal)
    }

    let finished!: () => void
    state.ocrRender = new Promise<void>((resolve) => {
      finished = resolve
    })
    // Counts as a page read, so a document cleanup waits for it.
    state.readsRunning += 1
    let counted = true
    ocrRendersActive += 1
    const uncount = (): void => {
      if (counted) {
        counted = false
        ocrRendersActive -= 1
      }
    }
    const canvas = deps.createCanvas()
    let task: EngineRenderTask | undefined
    const onAbort = (): void => {
      uncount()
      task?.cancel()
    }
    signal.addEventListener('abort', onAbort)
    try {
      const page = await state.engineDoc.getPage(pageNumber)
      try {
        checkAbort()
        const base = page.getViewport({ scale: 1 })
        const scale = Math.min(OCR_SCALE, Math.sqrt(OCR_MAX_PIXELS / Math.max(1, base.width * base.height)))
        const viewport = page.getViewport({ scale })
        canvas.width = Math.max(1, Math.floor(viewport.width))
        canvas.height = Math.max(1, Math.floor(viewport.height))
        task = page.render({ canvas, viewport, transform: [1, 0, 0, 1, 0, 0] })
        await task.promise
        checkAbort()
        // PDF.js is done with it: the PNG encoding below doesn't count as an OCR render.
        uncount()
        const image = await canvas.toBlob('image/png', 1) // PNG is lossless: the quality is ignored
        checkAbort()
        if (image === null) throw new PageRenderError(pageNumber)
        return { image, scale, shown: { width: canvas.width, height: canvas.height } }
      } finally {
        if (!state.pages.has(pageNumber)) cleanupPage(page)
      }
    } catch (error) {
      if (signal.aborted || isRenderCancelled(error)) throw abortError('The OCR render was cancelled.')
      deps.warn(`[pdf] page ${pageNumber} couldn't be rendered for OCR: ${errorName(error)}`)
      throw error instanceof PageRenderError ? error : new PageRenderError(pageNumber, { cause: error })
    } finally {
      signal.removeEventListener('abort', onAbort)
      uncount()
      canvas.width = 0
      canvas.height = 0
      state.readsRunning -= 1
      state.ocrRender = undefined
      finished()
      cleanupDocumentWhenIdle(state)
    }
  }

  /**
   * F-024 (plan R2): frees the document's shared caches once enough pages were released, only
   * when no render, kind request or page read is running (PDF.js refuses while a page renders, and
   * would free fonts a running render still needs). New renders and kind requests wait for it.
   * Called when a render or kind request ends, so it runs when the render window is idle.
   */
  function cleanupDocumentWhenIdle(state: DocumentState): void {
    const { engineDoc } = state
    if (
      engineDoc.cleanup === undefined ||
      state.destroyed ||
      state.cleaning !== undefined ||
      state.renders.size > 0 ||
      state.readsRunning > 0 ||
      state.releasedSinceCleanup < CLEANUP_AFTER_RELEASES
    ) {
      return
    }
    state.releasedSinceCleanup = 0
    const cleaning = engineDoc.cleanup().then(
      () => undefined,
      (error: unknown) => {
        // Only an optimisation: a page still busy in PDF.js. Tried again when the next render
        // or kind request ends.
        state.releasedSinceCleanup = CLEANUP_AFTER_RELEASES
        deps.warn(`[pdf] the document's caches couldn't be freed: ${errorName(error)}`)
      }
    )
    state.cleaning = cleaning
    void cleaning.then(() => {
      if (state.cleaning === cleaning) state.cleaning = undefined
    })
  }

  /** A failing cleanup only means there was less to free; it must never break paging or closing. */
  function cleanupPage(page: EnginePage): void {
    try {
      page.cleanup()
    } catch (error) {
      deps.warn(`[pdf] a page couldn't be freed: ${errorName(error)}`)
    }
  }

  /**
   * F-008: the page's text content: the cached one, or read now and cached unless the page was
   * released (or the document destroyed) since `releasesBefore`, since nothing would drop it then.
   */
  async function textContentOf(
    state: DocumentState,
    pageNumber: number,
    page: EnginePage,
    releasesBefore: number
  ): Promise<EngineTextContent> {
    const cached = state.textContents.get(pageNumber)
    if (cached !== undefined) return cached
    const content = await page.getTextContent()
    if (!state.destroyed && (state.releases.get(pageNumber) ?? 0) === releasesBefore) {
      state.textContents.set(pageNumber, content)
    }
    return content
  }

  function renderTextLayer(
    doc: PdfDocument,
    pageNumber: number,
    container: TextLayerContainer,
    size: RenderSize
  ): RenderHandle {
    const state = documents.get(doc)
    if (state === undefined) throw new TypeError('renderTextLayer: this document was not loaded here')
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > doc.pageCount) {
      throw new RangeError(`renderTextLayer: page ${pageNumber} is outside 1…${doc.pageCount}`)
    }
    if (!isPositiveNumber(size.cssWidth) || !isPositiveNumber(size.cssHeight)) {
      throw new RangeError(`renderTextLayer: invalid size ${size.cssWidth} × ${size.cssHeight}`)
    }
    const { readPage } = state
    const createTextLayer = deps.engine.createTextLayer?.bind(deps.engine)
    if (state.destroyed || readPage === undefined) return { cancel() {}, done: Promise.resolve('cancelled') }
    if (createTextLayer === undefined) throw new TypeError('renderTextLayer: the engine has no text layer')

    let cancelled = false
    let layer: EngineTextLayer | undefined
    const run = async (): Promise<RenderOutcome> => {
      container.replaceChildren()
      const releasesBefore = state.releases.get(pageNumber) ?? 0
      const read = await readPage(pageNumber, async (page) => {
        const textContent = await textContentOf(state, pageNumber, page, releasesBefore)
        // Laid out at the shown scale: PDF.js measures the glyph widths at it.
        const scale = size.cssWidth / page.getViewport({ scale: 1 }).width
        return { textContent, scale, userUnit: page.userUnit, viewport: page.getViewport({ scale }) }
      })
      if (cancelled) return 'cancelled'
      setScaleVariables(container, read.scale, read.userUnit)
      layer = createTextLayer({ textContent: read.textContent, container, viewport: read.viewport })
      await layer.render()
      return cancelled ? 'cancelled' : 'rendered'
    }
    const done = run().catch((error: unknown): RenderOutcome => {
      // After cancel(), any late failure is part of cancelling: never reported.
      if (cancelled) return 'cancelled'
      cancelled = true
      container.replaceChildren()
      deps.warn(`[pdf] page ${pageNumber}: its text layer couldn't be built: ${errorName(error)}`)
      throw new PageRenderError(pageNumber, { cause: error })
    })
    let cancelledOutcome: ((outcome: RenderOutcome) => void) | undefined
    const outcome = Promise.race([
      done,
      new Promise<RenderOutcome>((resolve) => {
        cancelledOutcome = resolve
      })
    ])
    return {
      cancel() {
        if (cancelled) return
        cancelled = true
        layer?.cancel()
        container.replaceChildren()
        cancelledOutcome?.('cancelled')
      },
      done: outcome
    }
  }

  return {
    loadDocument,
    renderPage,
    releasePage,
    renderTextLayer,
    renderCover,
    readCoverTitle,
    renderBookPages,
    coverStats: () => ({ made: coversMade, maxLoadedAtOnce: maxCoversLoaded }),
    renderForOcr,
    ocrRenderActive: () => ocrRendersActive > 0
  }
}
