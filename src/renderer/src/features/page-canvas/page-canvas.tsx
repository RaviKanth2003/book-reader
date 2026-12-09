import { TriangleAlert } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BACKDROP_MAX_PIXELS, backdropScale, type DrawnDetail, type Rect } from '../../lib/detail-region'
import { MAX_RENDER_PIXELS, type Size } from '../../lib/render-size'
import { pageRequestKey, type PageReport, type PageState } from '../../lib/render-window'
import { renderPage, type PageKind, type PdfDocument } from '../../pdf'
import type { SettledView } from '../book-spread/use-settled-view'
import { createDetailDrawer, type DetailDrawer } from './detail-drawer'
import { createFirstDrawReporter } from './first-draw'
import { useDevicePixelRatio } from './use-device-pixel-ratio'

/**
 * F-018 AC-1: one `[render] first page drawn` log line per opened document, the packaged smoke
 * test's signal that PDF.js works from inside app.asar. The API is read at call time.
 */
const reportFirstDraw = createFirstDrawReporter((message) => {
  try {
    globalThis.window?.bookReader?.log('info', message)
  } catch {
    // The log line is a diagnostic aid; drawing never depends on it.
  }
})

export interface PageCanvasProps {
  doc: PdfDocument
  /** 1-based. */
  pageNumber: number
  /** The exact displayed size in CSS pixels; the caller keeps the page's aspect ratio. */
  cssWidth: number
  cssHeight: number
  /**
   * F-024: false → no render or kind request starts (the slot stays 'loading'). Once a request
   * has started it is latched: turning false never cancels it or redraws a rendered canvas.
   * Default true.
   */
  active?: boolean
  /**
   * F-024: called with { state, key: pageRequestKey(cssWidth, cssHeight, dpr) } whenever either
   * changes. Read through a ref, so a new callback identity doesn't re-run anything.
   */
  onReport?(pageNumber: number, report: PageReport): void
  /**
   * F-006 ("never blank"): when a drawn page gets a new valid size, its previous drawing stays on
   * screen, stretched by CSS to the new box, until the new render ends. BookView turns it on for
   * the shown pages only (a hidden neighbour needs no copy). Default false.
   */
  keepDrawingWhileLoading?: boolean
  /**
   * F-006 AC-8 ("never blank" on a turn): a page mounted with no drawing of its own, while
   * `keepDrawingWhileLoading`, shows a copy of the canvas this returns (the drawing that was on
   * screen in its place, stretched by CSS) until its own render ends. Called once, in the commit
   * that mounts the page, while the returned canvas still holds its pixels. Null or a 0 × 0 canvas:
   * the placeholder shows, as before.
   */
  takeOverDrawing?: () => HTMLCanvasElement | null
  /**
   * F-006 AC-8: called with the canvas that shows this page's finished drawing (the main one once
   * rendered, or the stale copy while a new size renders), or null when it shows none (error, no
   * valid size). BookView keeps the latest per page for `takeOverDrawing`.
   */
  onDrawing?(pageNumber: number, drawing: HTMLCanvasElement | null): void
  /**
   * F-032: detail drawing above fit (BookView passes it to the shown pages when the render radius
   * is 0). The main canvas becomes the backdrop: the whole page at 100% × dpr (at most 2 MP),
   * CSS-stretched to the box, never drawn again by a zoom step. A detail canvas over it draws the
   * visible part at full device resolution from `settled`. Absent: one canvas per page, as before.
   */
  detail?: PageDetail
}

export interface PageDetail {
  /** The page's size at 100% in CSS px. */
  pageAt100: Size
  /** The page box in content (scroll) px. */
  pageBox: Rect
  /** The visible area 100 ms after the last scroll, zoom or resize; null until then. */
  settled: SettledView | null
  /** Every shown page's backdrop has finished: the details may draw. */
  active: boolean
}

const isPositiveSize = (value: number): boolean => Number.isFinite(value) && value > 0

/**
 * F-006: a copy of `source`'s pixels in a canvas over the page (after the placeholder), stretched
 * to the page's box and shown with `filter` (the theme filter the drawing had).
 */
function makeStaleCopy(source: HTMLCanvasElement, filter: string): HTMLCanvasElement {
  const stale = document.createElement('canvas')
  stale.dataset.testid = 'stale-canvas'
  stale.setAttribute('aria-hidden', 'true')
  stale.className = 'pointer-events-none absolute top-0 left-0 block size-full'
  stale.width = source.width
  stale.height = source.height
  stale.getContext('2d')?.drawImage(source, 0, 0)
  stale.style.filter = filter
  return stale
}

/** F-006: frees the stale copy's pixels and takes it out of the page. */
function removeStale(ref: { current: HTMLCanvasElement | null }): void {
  const stale = ref.current
  if (stale === null) return
  ref.current = null
  stale.width = 0
  stale.height = 0
  stale.remove()
}

/**
 * F-032: places the detail canvas over the part of the box it holds, in % of the box (so a zoom
 * stretches it with the box until the next redraw), or hides it while it holds nothing usable
 * (a redraw is about to clear it, or it was released). Imperative, so it happens before the
 * render clears the canvas; React only owns the canvas's `filter`.
 */
function placeDetail(canvas: HTMLCanvasElement, drawn: DrawnDetail | null): void {
  if (drawn === null) {
    canvas.style.visibility = 'hidden'
    delete canvas.dataset.region
    delete canvas.dataset.box
    return
  }
  const { region, box } = drawn
  const percent = (value: number, of: number): string => `${(value / of) * 100}%`
  canvas.style.left = percent(region.x, box.width)
  canvas.style.top = percent(region.y, box.height)
  canvas.style.width = percent(region.width, box.width)
  canvas.style.height = percent(region.height, box.height)
  canvas.dataset.region = `${region.x},${region.y},${region.width},${region.height}`
  canvas.dataset.box = `${box.width},${box.height}`
  canvas.style.visibility = ''
}

/**
 * One render request: the inputs it was made for and a number that changes whenever they do.
 * Coming back to earlier inputs (valid → 0 × 0 → the same valid size, or size A → B → A) makes a
 * new request, because the effect renders again.
 */
interface Request {
  id: number
  doc: PdfDocument
  key: string
  canRender: boolean
}

/** How a render ended, and which request it belongs to. It counts only for that request. */
interface Outcome {
  requestId: number
  state: Exclude<PageState, 'loading'>
  /** F-024: known whenever the state is 'rendered'. */
  kind?: PageKind
}

/**
 * One page on one canvas (F-002; F-003 reuses it). Shows a soft placeholder in the page's shape
 * while the page renders, and an error placeholder when it can't be drawn. Re-renders when the
 * page, its size or the device pixel ratio changes.
 *
 * It never calls `renderPage` with inputs it would throw a RangeError for (that throw would
 * unmount the whole app): a size that isn't a positive finite number (such as a first 0 × 0
 * layout measurement) starts no render and keeps the loading placeholder until the size is
 * valid; a page outside 1…pageCount shows the error placeholder.
 */
export function PageCanvas({
  doc,
  pageNumber,
  cssWidth,
  cssHeight,
  active = true,
  onReport,
  keepDrawingWhileLoading = false,
  takeOverDrawing,
  onDrawing,
  detail
}: PageCanvasProps): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)
  /** F-006: the copy of the previous drawing, in the DOM only while it is shown. */
  const staleRef = useRef<HTMLCanvasElement | null>(null)
  /** The main canvas holds a finished drawing (of some earlier request). */
  const drawnRef = useRef(false)
  /** The theme filter (F-005) the finished drawing was shown with. */
  const drawnFilterRef = useRef('')
  const dpr = useDevicePixelRatio()
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  // The same checks renderPage makes. A bad page number is a lasting error; a bad size usually
  // means "not laid out yet", so it waits as "loading".
  const pageInRange = Number.isInteger(pageNumber) && pageNumber >= 1 && pageNumber <= doc.pageCount
  const detailMode = detail !== undefined
  const sizeValid =
    isPositiveSize(cssWidth) &&
    isPositiveSize(cssHeight) &&
    (detail === undefined || (isPositiveSize(detail.pageAt100.width) && isPositiveSize(detail.pageAt100.height)))
  const canRender = pageInRange && sizeValid

  // What the main canvas draws: the page at its box size or, above fit (F-032), the backdrop, whose
  // size comes from the page at 100% and the dpr only, so a zoom step makes no new request.
  let renderWidth = cssWidth
  let renderHeight = cssHeight
  let renderCap = MAX_RENDER_PIXELS
  if (detail !== undefined && sizeValid) {
    const scale = backdropScale(detail.pageAt100, dpr)
    renderWidth = (detail.pageAt100.width * scale) / dpr
    renderHeight = (detail.pageAt100.height * scale) / dpr
    renderCap = BACKDROP_MAX_PIXELS
  }

  // The state belongs to the current request: any change in the inputs makes a new request
  // (React's "adjust state when props change" pattern, during render), so the slot shows
  // "loading" until that request's render ends. An outcome stored for an older request never
  // counts again, even if the inputs come back to the same values.
  const key =
    detail === undefined
      ? `${pageNumber}:${cssWidth}:${cssHeight}:${dpr}`
      : `${pageNumber}:backdrop:${detail.pageAt100.width}:${detail.pageAt100.height}:${dpr}`
  const [request, setRequest] = useState<Request>(() => ({ id: 0, doc, key, canRender }))
  let current = request
  if (request.doc !== doc || request.key !== key || request.canRender !== canRender) {
    current = { id: request.id + 1, doc, key, canRender }
    setRequest(current)
  }
  const requestId = current.id

  // F-024 latch: a request starts once it is allowed to (active) and then keeps running even if
  // `active` turns false, so a page that is already drawn is never redrawn or blanked by the
  // book view holding its neighbours back (plan R4). Same during-render pattern as above.
  const [startedId, setStartedId] = useState(-1)
  let startedFor = startedId
  if (active && canRender && startedId !== requestId) {
    startedFor = requestId
    setStartedId(requestId)
  }
  const started = startedFor === requestId

  let state: PageState
  if (!pageInRange) state = 'error'
  else if (!sizeValid) state = 'loading'
  else state = outcome?.requestId === requestId ? outcome.state : 'loading'

  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas === null || !canRender || !started) return
    let live = true
    // F-006 AC-8: never more than 16 MP; above it CSS stretches the canvas to the box. F-032: the
    // backdrop holds at most 2 MP.
    const handle = renderPage(doc, pageNumber, canvas, {
      cssWidth: renderWidth,
      cssHeight: renderHeight,
      maxPixels: renderCap
    })
    // F-024: the kind is asked for alongside the render (cached per document), so it is known in
    // the same commit as 'rendered' and F-005's filter never shows the wrong look first. A kind
    // that can't be read counts as 'text' (pdf/ has logged it); drawing is never blocked.
    const kind = doc.getPageKind(pageNumber).catch((): PageKind => 'text')
    handle.done.then(
      async (result) => {
        if (!live || result !== 'rendered') return
        const pageKind = await kind
        if (!live) return
        setOutcome({ requestId, state: 'rendered', kind: pageKind })
        reportFirstDraw(doc)
      },
      () => {
        // A PageRenderError: pdf/ has already logged the page number and error name.
        if (live) setOutcome({ requestId, state: 'error' })
      }
    )
    // Cancelling makes StrictMode's double effect and fast changes safe.
    return () => {
      live = false
      handle.cancel()
    }
    // requestId changes exactly when doc, the key (page, size, dpr) or canRender change.
  }, [doc, pageNumber, renderWidth, renderHeight, renderCap, canRender, requestId, started])

  // F-024: free the canvas's pixel memory when the page leaves (after the render's cleanup above
  // has cancelled it: React runs cleanups in this order). F-006: a stale copy too.
  useEffect(() => {
    const canvas = canvasRef.current
    return () => {
      removeStale(staleRef)
      if (canvas === null) return
      canvas.width = 0
      canvas.height = 0
    }
  }, [])

  // F-006 ("never blank"): a layout effect, so the copy is made and shown in the same commit that
  // hides the main canvas ('loading'), before the browser paints and before the render effect
  // above clears the main canvas for the new size. The copy is CSS-stretched to the new box and
  // keeps the old drawing's theme filter; it goes (and frees its pixels) when the new render ends.
  // A size that isn't valid shows the placeholder, with no copy. The copy is a canvas this effect
  // adds after the main one and removes again, so the page holds one canvas except during a
  // redraw (existing `[data-page-number] canvas` selectors keep finding exactly one).
  //
  // AC-8: a page mounted on a turn has no drawing of its own yet (above fit spread the next
  // spread isn't drawn ahead); it shows a copy of the drawing that was on screen in its place.
  const takeOverRef = useRef(takeOverDrawing)
  const onDrawingRef = useRef(onDrawing)
  useLayoutEffect(() => {
    takeOverRef.current = takeOverDrawing
    onDrawingRef.current = onDrawing
  })
  /** Whether this page has looked for a drawing to take over (only ever on its first commit). */
  const tookOverRef = useRef(false)
  useLayoutEffect(() => {
    const main = canvasRef.current
    const wrapper = wrapperRef.current
    if (main === null || wrapper === null) return
    const firstCommit = !tookOverRef.current
    tookOverRef.current = true
    if (state === 'rendered') {
      drawnRef.current = true
      // React removes the filter in the commit that turns 'loading', before this effect runs.
      drawnFilterRef.current = main.style.filter
      removeStale(staleRef)
      onDrawingRef.current?.(pageNumber, main)
      return
    }
    if (state === 'error' || !canRender) drawnRef.current = false
    // F-032 AC-9: a page that failed above fit holds no backdrop pixels (only the placeholder).
    if (state === 'error' && detailMode) {
      main.width = 0
      main.height = 0
    }
    if (state === 'error' || !canRender || !keepDrawingWhileLoading) {
      removeStale(staleRef)
      onDrawingRef.current?.(pageNumber, null)
      return
    }
    // Loading a new request. Copy only a finished drawing: during a second quick change the main
    // canvas holds a half-drawn render, and the copy already showing stays.
    let source: HTMLCanvasElement | null = null
    let filter = drawnFilterRef.current
    if (drawnRef.current && main.width > 0 && main.height > 0) {
      source = main
    } else if (firstCommit && staleRef.current === null) {
      const other = takeOverRef.current?.() ?? null
      if (other !== null && other.width > 0 && other.height > 0) {
        source = other
        filter = other.style.filter
      }
    }
    if (source === null) return
    drawnRef.current = false
    removeStale(staleRef)
    const stale = makeStaleCopy(source, filter)
    // Last child: over the placeholder, which this same commit has just inserted.
    wrapper.appendChild(stale)
    staleRef.current = stale
    onDrawingRef.current?.(pageNumber, stale)
  }, [requestId, state, canRender, keepDrawingWhileLoading, pageNumber, detailMode])

  // F-032: the detail canvas above fit. Its drawer lives as long as the canvas; releasing it
  // cancels its render and frees it (0 × 0) when the page leaves, the zoom returns to fit or the
  // page fails (React runs this cleanup before the document is destroyed, plan R4).
  const detailRef = useRef<HTMLCanvasElement>(null)
  const drawerRef = useRef<DetailDrawer | null>(null)
  const hasDetailCanvas = detailMode && pageInRange && state !== 'error'
  useEffect(() => {
    const canvas = detailRef.current
    if (!hasDetailCanvas || canvas === null) return
    const drawer = createDetailDrawer({
      canvas,
      render: renderPage,
      onDrawn: (drawn) => placeDetail(canvas, drawn)
    })
    drawerRef.current = drawer
    return () => {
      drawer.release()
      if (drawerRef.current === drawer) drawerRef.current = null
    }
  }, [hasDetailCanvas, doc])

  // F-032: the detail draws once the backdrop is drawn, every shown page has finished and the view
  // has settled; the drawer itself skips a redraw the drawn region doesn't need.
  const settled = detail?.settled ?? null
  const detailActive = detail?.active ?? false
  const boxX = detail?.pageBox.x ?? 0
  const boxY = detail?.pageBox.y ?? 0
  useEffect(() => {
    const drawer = drawerRef.current
    if (drawer === null || !detailActive || state !== 'rendered' || settled === null) return
    drawer.update({
      doc,
      pageNumber,
      box: { width: cssWidth, height: cssHeight },
      pageBox: { x: boxX, y: boxY, width: cssWidth, height: cssHeight },
      visibleArea: settled.visibleArea,
      dpr
    })
  }, [doc, pageNumber, cssWidth, cssHeight, boxX, boxY, settled, detailActive, state, dpr, hasDetailCanvas])

  // F-032 AC-8: a zoom step, a resize or a dpr change makes the settled view null (its trigger
  // changed) until the next settle. A detail render running then is for the old box: cancel it at
  // once rather than let it run to the end (up to 16 MP) and redraw 100 ms later. A finished
  // detail stays, stretched by CSS, until the next settle draws again. A scroll alone keeps the
  // settled view, so it never cancels here.
  const viewSettled = settled !== null
  useEffect(() => {
    if (!viewSettled) drawerRef.current?.cancel()
  }, [viewSettled, cssWidth, cssHeight, dpr])

  // F-024: tell the book view the state of the current request.
  const reportKey = pageRequestKey(cssWidth, cssHeight, dpr)
  const onReportRef = useRef(onReport)
  useEffect(() => {
    onReportRef.current = onReport
  })
  useEffect(() => {
    onReportRef.current?.(pageNumber, { state, key: reportKey })
  }, [pageNumber, state, reportKey])

  const kind = state === 'rendered' ? outcome?.kind : undefined
  // F-005: the theme's page filter for this page's kind, set in the same commit as 'rendered'. A
  // theme change only changes the CSS variable, so nothing re-renders.
  const filter =
    state === 'rendered' ? (kind === 'scanned' ? 'var(--page-filter-scanned)' : 'var(--page-filter)') : undefined

  return (
    <div
      ref={wrapperRef}
      data-testid="page-canvas"
      data-page-number={pageNumber}
      data-state={state}
      data-page-kind={kind}
      className="relative shrink-0"
      style={{
        width: `${isPositiveSize(cssWidth) ? cssWidth : 0}px`,
        height: `${isPositiveSize(cssHeight) ? cssHeight : 0}px`
      }}
    >
      {/* Named only once it shows the page; until then the placeholder speaks for it. Hidden
          while there's no valid size, so its default 300 × 150 box can't spill out. F-005:
          invisible until rendered, because PDF.js draws into it before its kind (and so its
          filter) is known, and the pulsing placeholder would let unfiltered pixels show. */}
      <canvas
        ref={canvasRef}
        data-testid={detailMode ? 'page-backdrop' : undefined}
        role={state === 'rendered' ? 'img' : undefined}
        aria-label={state === 'rendered' ? `Page ${pageNumber}` : undefined}
        className={
          canRender && state !== 'error'
            ? `absolute top-0 left-0 block${state === 'rendered' ? '' : ' invisible'}${
                detailMode ? ' pointer-events-none size-full!' : ''
              }`
            : 'hidden'
        }
        style={filter === undefined ? undefined : { filter }}
      />
      {/* F-032: the sharp part above fit, placed and shown by placeDetail once drawn. */}
      {hasDetailCanvas && (
        <canvas
          ref={detailRef}
          data-testid="page-detail"
          aria-hidden="true"
          width={0}
          height={0}
          className="pointer-events-none absolute block"
          style={filter === undefined ? undefined : { filter }}
        />
      )}
      {state === 'loading' && (
        <div
          data-testid="page-placeholder"
          role="status"
          aria-label={`Loading page ${pageNumber}`}
          className="absolute inset-0 animate-pulse rounded-sm bg-surface-raised"
        />
      )}
      {state === 'error' && (
        <div
          data-testid="page-error"
          role="alert"
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-sm bg-surface p-4 text-center"
        >
          <TriangleAlert aria-hidden="true" className="size-8 shrink-0 text-danger" />
          <p className="text-sm text-text">Page {pageNumber} couldn&apos;t be displayed</p>
        </div>
      )}
    </div>
  )
}
