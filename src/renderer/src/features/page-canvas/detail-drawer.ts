// F-032: one page's detail canvas above fit, without React (unit-tested with the fake engine).
// It draws the visible part of the page (plus margins) at full device resolution, only when the
// drawn region no longer holds what is visible or the zoom (box size) or dpr changed. One render
// at a time: a new one cancels the running one first (F-002 AC-7).

import {
  DETAIL_MAX_PIXELS,
  detailRegionWithinCap,
  needsDetailRedraw,
  visiblePartOf,
  type DrawnDetail,
  type Rect
} from '../../lib/detail-region'
import type { Size } from '../../lib/render-size'
import type { PdfDocument, RenderCanvas, RenderHandle, RenderSize } from '../../pdf/types'

export interface DetailInput {
  doc: PdfDocument
  /** 1-based. */
  pageNumber: number
  /** The page box's size in CSS px (the zoom). */
  box: Size
  /** The page box in content (scroll) px. */
  pageBox: Rect
  /** The reading area's visible part in content px. */
  visibleArea: Rect
  dpr: number
}

export interface DetailDrawer {
  /** Draws again only if needed (`needsDetailRedraw`); cancels the running render first. */
  update(input: DetailInput): void
  /**
   * Cancels a running render (AC-8: the zoom, window size or dpr changed) and keeps a finished
   * drawing, which CSS stretches to the new box until the next settle draws again.
   */
  cancel(): void
  /** Cancels any render, frees the canvas (0 × 0) and forgets what was drawn. */
  release(): void
  /** The finished drawing (null until a render ends, and while a new one runs). */
  drawn(): DrawnDetail | null
}

export interface DetailDrawerDeps<C extends RenderCanvas = RenderCanvas> {
  canvas: C
  render: (doc: PdfDocument, pageNumber: number, canvas: C, size: RenderSize) => RenderHandle
  /**
   * The canvas shows `drawn`, or (null) nothing usable: called with null when a render starts (the
   * canvas is about to be cleared) and on release, with the drawing when a render ends.
   */
  onDrawn(drawn: DrawnDetail | null): void
}

export function createDetailDrawer<C extends RenderCanvas>(deps: DetailDrawerDeps<C>): DetailDrawer {
  const { canvas, render, onDrawn } = deps
  let drawn: DrawnDetail | null = null
  let pending: { target: DrawnDetail; handle: RenderHandle } | null = null

  const cancelPending = (): void => {
    const running = pending
    pending = null
    running?.handle.cancel()
  }

  const release = (): void => {
    cancelPending()
    canvas.width = 0
    canvas.height = 0
    if (drawn !== null) {
      drawn = null
      onDrawn(null)
    }
  }

  return {
    update(input) {
      const { doc, pageNumber, box, pageBox, visibleArea, dpr } = input
      const visible = { area: visiblePartOf(pageBox, visibleArea), box, dpr }
      // A page scrolled off screen keeps no detail (its pixels are freed; the backdrop remains).
      if (visible.area === null) {
        if (pending !== null || drawn !== null || canvas.width > 0) release()
        return
      }
      // What the canvas holds or is about to hold: a render on its way counts as drawn.
      if (!needsDetailRedraw(pending?.target ?? drawn, visible)) return
      const region = detailRegionWithinCap(pageBox, visibleArea, dpr)
      if (region === null) return
      cancelPending()
      drawn = null
      onDrawn(null)
      const target: DrawnDetail = { region, box: { width: box.width, height: box.height }, dpr }
      const handle = render(doc, pageNumber, canvas, {
        cssWidth: box.width,
        cssHeight: box.height,
        maxPixels: DETAIL_MAX_PIXELS,
        region
      })
      const mine = { target, handle }
      pending = mine
      handle.done.then(
        (outcome) => {
          if (pending !== mine) return
          pending = null
          if (outcome !== 'rendered') return
          drawn = target
          onDrawn(target)
        },
        () => {
          // A PageRenderError: pdf/ has logged it. The backdrop stays; nothing sharp is shown.
          if (pending === mine) pending = null
        }
      )
    },
    cancel: cancelPending,
    release,
    drawn: () => drawn
  }
}
