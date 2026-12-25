// F-045: one preview at a time: its timers, its one render and its release. Everything it touches is
// injected, so it runs in Node. close() is synchronous: releasePage cancels every render of a page,
// so a late release would kill the book view's own render after a jump.
import { createStore, type StoreApi } from 'zustand/vanilla'
import {
  PEEK_LEAVE_MS,
  PEEK_REST_MS,
  PEEK_SHIMMER_MS,
  PEEK_SWITCH_MS,
  peekFilter,
  peekPixels,
  peekPlacement,
  peekSize,
  type PeekPlacement
} from '../../lib/link-peek'
import type { Rect } from '../../lib/meaning-placement'
import type { PdfApi } from '../../pdf/pdf-api'
import type { PageKind, PdfDocument, RenderHandle } from '../../pdf/types'

export interface PeekRequest {
  doc: PdfDocument
  /** The page the link is on. */
  anchorPage: number
  /** Names the link area. */
  key: string
  target: number
  linkRect(): Rect
}

export interface PeekState {
  target: number | null
  state: 'loading' | 'shown' | 'error'
  doc: PdfDocument | null
  anchorPage: number | null
  /** The drawing takes longer than the shimmer's delay. */
  slow: boolean
  kind: PageKind | null
  place: PeekPlacement | null
  canvas: HTMLCanvasElement | null
}

export interface PeekDeps {
  renderPage: PdfApi['renderPage']
  releasePage: PdfApi['releasePage']
  createCanvas(): HTMLCanvasElement
  /** The pages the book view holds; [] for another document. */
  windowPages(doc: PdfDocument): readonly number[]
  view(): { width: number; height: number; dpr: number; direction: 'ltr' | 'rtl' }
  /** A dialog or Settings is open: no preview. */
  blocked(): boolean
  /** Attaches what closes a preview, while one is pending or open; returns the detach. */
  watch?(): () => void
  warn?(message: string): void
}

const IDLE: PeekState = {
  target: null,
  state: 'loading',
  doc: null,
  anchorPage: null,
  slow: false,
  kind: null,
  place: null,
  canvas: null
}

/** The page shape used for the card of a page whose size can't be read. */
const FALLBACK_PAGE = { width: 612, height: 792 }

/** The preview on screen (or being drawn). */
interface Current {
  doc: PdfDocument
  target: number
  key: string
  slowTimer: ReturnType<typeof setTimeout>
  canvas: HTMLCanvasElement | null
  handle: RenderHandle | null
  /** Not yet drawn or failed. */
  unfinished: boolean
}

export function createPeekController(deps: PeekDeps) {
  const store: StoreApi<PeekState> = createStore<PeekState>()(() => IDLE)
  let current: Current | null = null
  let restTimer: ReturnType<typeof setTimeout> | undefined
  let leaveTimer: ReturnType<typeof setTimeout> | undefined
  let unwatch: (() => void) | null = null
  let delay = 0
  const counts = { canvases: 0, released: 0, cancelled: 0, running: 0 }

  function cancelRest(): void {
    clearTimeout(restTimer)
    restTimer = undefined
  }

  function cancelLeave(): void {
    clearTimeout(leaveTimer)
    leaveTimer = undefined
  }

  function watch(): void {
    unwatch ??= deps.watch?.() ?? null
  }

  function unwatchWhenIdle(): void {
    if (current !== null || restTimer !== undefined) return
    unwatch?.()
    unwatch = null
  }

  /** Cancels the drawing, empties the canvas and gives the page back. */
  function drop(): void {
    const dropped = current
    if (dropped === null) return
    current = null
    clearTimeout(dropped.slowTimer)
    if (dropped.unfinished) counts.cancelled += 1
    dropped.handle?.cancel()
    if (dropped.canvas !== null) {
      dropped.canvas.width = 0
      dropped.canvas.height = 0
      dropped.canvas.remove()
      counts.canvases -= 1
    }
    // Only a page this preview asked to draw, and never one the book view holds (F-024).
    if (dropped.handle !== null && !deps.windowPages(dropped.doc).includes(dropped.target)) {
      deps.releasePage(dropped.doc, dropped.target)
      counts.released += 1
    }
  }

  function fail(entry: Current, error: unknown): void {
    if (current !== entry) return
    entry.unfinished = false
    clearTimeout(entry.slowTimer)
    // The page number and the error's name only (D10).
    deps.warn?.(`[link-peek] page ${entry.target} can't be shown: ${error instanceof Error ? error.name : 'Error'}`)
    store.setState({ state: 'error' })
  }

  /** After every await the preview may have been closed or replaced: then nothing more happens. */
  async function draw(entry: Current, linkRect: () => Rect): Promise<void> {
    const { doc, target } = entry
    const place = (page: { width: number; height: number }) => {
      const view = deps.view()
      const size = peekSize(page, view.width, view.dpr)
      return peekPlacement(linkRect(), { width: size.cssWidth, height: size.cssHeight }, view, view.direction)
    }
    try {
      const geometry = await doc.getPageGeometry(target)
      if (current !== entry) return
      const turned = geometry.rotation === 90 || geometry.rotation === 270
      const placed = place(
        turned ? { width: geometry.height, height: geometry.width } : { width: geometry.width, height: geometry.height }
      )
      store.setState({ place: placed })
      if (delay > 0) {
        await new Promise<void>((resolve) => setTimeout(resolve, delay))
        if (current !== entry) return
      }
      const canvas = deps.createCanvas()
      entry.canvas = canvas
      counts.canvases += 1
      store.setState({ canvas })
      const handle = deps.renderPage(doc, target, canvas, {
        cssWidth: placed.picture.width,
        cssHeight: placed.picture.height,
        maxPixels: peekPixels(placed.picture, deps.view().dpr)
      })
      entry.handle = handle
      counts.running += 1
      const ended = (): void => {
        counts.running -= 1
      }
      void handle.done.then(ended, ended)
      const outcome = await handle.done
      if (current !== entry) return
      // Cancelled by someone else (the page was released under the preview).
      if (outcome === 'cancelled') return fail(entry, null)
      entry.unfinished = false
      const kind = await doc.getPageKind(target).catch((): PageKind => 'text')
      if (current !== entry) return
      clearTimeout(entry.slowTimer)
      // F-005's page filter, by the target page's kind.
      canvas.style.filter = peekFilter(kind)
      store.setState({ state: 'shown', kind })
    } catch (error) {
      if (current !== entry) return
      if (store.getState().place === null) store.setState({ place: place(FALLBACK_PAGE) })
      fail(entry, error)
    }
  }

  function openNow(req: PeekRequest): void {
    cancelRest()
    cancelLeave()
    if (deps.blocked()) return unwatchWhenIdle()
    if (current !== null && current.doc === req.doc && current.key === req.key) return
    drop()
    watch()
    const entry: Current = {
      doc: req.doc,
      target: req.target,
      key: req.key,
      slowTimer: setTimeout(() => store.setState({ slow: true }), PEEK_SHIMMER_MS),
      canvas: null,
      handle: null,
      unfinished: true
    }
    current = entry
    store.setState({ ...IDLE, target: req.target, doc: req.doc, anchorPage: req.anchorPage })
    void draw(entry, () => req.linkRect())
  }

  function close(): void {
    cancelRest()
    cancelLeave()
    drop()
    if (store.getState().target !== null) store.setState(IDLE)
    unwatchWhenIdle()
  }

  function startLeave(): void {
    cancelLeave()
    if (current !== null) leaveTimer = setTimeout(close, PEEK_LEAVE_MS)
  }

  return {
    store,
    /** The pointer is over a peekable link with no button down. */
    arm(req: PeekRequest): void {
      cancelRest()
      cancelLeave()
      if (deps.blocked() || (current !== null && current.doc === req.doc && current.key === req.key)) {
        return unwatchWhenIdle()
      }
      watch()
      restTimer = setTimeout(() => openNow(req), current === null ? PEEK_REST_MS : PEEK_SWITCH_MS)
    },
    /** Alt + click. */
    openNow,
    leaveLink(): void {
      cancelRest()
      startLeave()
      unwatchWhenIdle()
    },
    enterPreview: cancelLeave,
    leavePreview: startLeave,
    /** A mouse button cancels a pending rest. */
    pointerDown(): void {
      cancelRest()
      unwatchWhenIdle()
    },
    close,
    /** Test only: holds every drawing back this long. */
    setDelay(ms: number): void {
      delay = ms
    },
    stats: (): { canvases: number; released: number; cancelled: number; running: number } => ({ ...counts })
  }
}

export type PeekController = ReturnType<typeof createPeekController>
