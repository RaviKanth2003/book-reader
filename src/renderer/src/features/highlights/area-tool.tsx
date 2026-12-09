// F-009: the area tool. A transparent crosshair layer over one shown scanned page (F-024 kind
// 'scanned'), in the text layer's place: above the highlight layer, below F-025's link layer.
// Text pages keep F-008's text layer; a page that failed to render gets neither.
//
//   pointerdown (main button) ─► capture the pointer, remember the start (page-box CSS px)
//   pointermove               ─► dashed box = clampBox(start, pointer, page box)
//   pointerup                 ─► classifyDrag: 'area'  → the store's selection { kind: 'area' }
//                                              'click' → nothing here: F-008's window-level hit
//                                                        test (use-highlight-input) selects
//                                              'none'  → nothing
//   Escape during a drag, pointercancel, lost capture ─► the drag is cancelled (box gone)
//
// The dashed box is drawn from the live drag while it runs, then from the store's pending area
// selection on this page: it stays after the release until the selection is committed, cleared
// (Escape, a click, zoom, resize, page change) or replaced by a new drag.
//
// The selection box is in CSS px of the current layout, so a zoom (the page box's size changes), a
// window resize (at a fixed percent the page box keeps its size but the layout moves), or the tool
// leaving the page clears an area selection on this page; it isn't converted.
// `user-select: none` and the cancelled mousedown keep a drag from selecting text on the other page.
import { useEffect, useRef, useState } from 'react'
import { classifyDrag, clampBox, type Point } from '../../lib/area-drag'
import type { Box } from '../../lib/link-geometry'
import type { PdfDocument } from '../../pdf'
import { clearDomSelection, highlightsStore, useHighlights } from './app-highlights'
import { usePageKind } from './use-page-kind'

export interface AreaToolProps {
  doc: PdfDocument
  /** 1-based. */
  page: number
  /** The page box's size in CSS px. */
  width: number
  height: number
  /** The page failed to render (error placeholder): no tool. */
  failed: boolean
}

interface Drag {
  pointerId: number
  element: HTMLElement
  /** The press, in page-box CSS px (unclamped). */
  start: Point
  /** The press in window coordinates, for the travel. */
  startClient: Point
  box: Box
  /** Removes the Escape listener. */
  stopEscape: () => void
}

/** Where a pointer event is, in CSS px relative to the element's box. */
function pointIn(element: HTMLElement, event: { clientX: number; clientY: number }): Point {
  const rect = element.getBoundingClientRect()
  return { x: event.clientX - rect.left, y: event.clientY - rect.top }
}

/** Clears the store's area selection, on whichever page it is. */
function clearAnyAreaSelection(): void {
  const { selection, setSelection } = highlightsStore.getState()
  if (selection?.kind === 'area') setSelection(null)
}

/** Clears the store's area selection when it belongs to `page`. */
function clearAreaSelectionOn(page: number): void {
  const { selection, setSelection } = highlightsStore.getState()
  if (selection?.kind === 'area' && selection.page === page) setSelection(null)
}

export function AreaTool({ doc, page, width, height, failed }: AreaToolProps): React.JSX.Element | null {
  const kind = usePageKind(doc, page)
  const active = kind === 'scanned' && !failed
  const drag = useRef<Drag | null>(null)
  /** The dashed box while a drag runs (after the first move). */
  const [box, setBox] = useState<Box | null>(null)
  /** The pending area selection on this page (after a release), drawn until it is committed or cleared. */
  const pendingBox = useHighlights((state) =>
    state.selection?.kind === 'area' && state.selection.page === page ? state.selection.box : null
  )

  /** Ends the drag, whatever happens to its box; returns it. */
  const endDrag = (): Drag | null => {
    const current = drag.current
    if (current === null) return null
    drag.current = null
    current.stopEscape()
    if (current.element.hasPointerCapture(current.pointerId)) current.element.releasePointerCapture(current.pointerId)
    setBox(null)
    return current
  }
  const endDragRef = useRef(endDrag)
  useEffect(() => {
    endDragRef.current = endDrag
  })

  // A zoom or resize (new page box size), the tool going away, or a new document or page: the
  // drag and this page's area selection are gone.
  useEffect(
    () => () => {
      endDragRef.current()
      clearAreaSelectionOn(page)
    },
    [doc, page, width, height, active]
  )
  useEffect(() => {
    if (!active) return
    const onResize = (): void => {
      endDragRef.current()
      clearAreaSelectionOn(page)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [page, active])

  if (!active) return null

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0 || !event.isPrimary) return
    endDrag()
    event.preventDefault()
    const element = event.currentTarget
    element.setPointerCapture(event.pointerId)
    const start = pointIn(element, event)
    // A new drag replaces any pending area selection (this page's or the facing page's: F-010
    // backlog), and a text selection on the other page.
    clearAnyAreaSelection()
    const dom = window.getSelection()
    if (dom !== null && !dom.isCollapsed) clearDomSelection()
    // Escape cancels the drag and goes no further (F-008's Escape would deselect a highlight).
    const onKeyDown = (keyEvent: KeyboardEvent): void => {
      if (keyEvent.key !== 'Escape') return
      keyEvent.preventDefault()
      keyEvent.stopImmediatePropagation()
      endDrag()
    }
    window.addEventListener('keydown', onKeyDown, true)
    drag.current = {
      pointerId: event.pointerId,
      element,
      start,
      startClient: { x: event.clientX, y: event.clientY },
      box: clampBox(start, start, { width, height }),
      stopEscape: () => window.removeEventListener('keydown', onKeyDown, true)
    }
  }

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>): void => {
    const current = drag.current
    if (current === null || event.pointerId !== current.pointerId) return
    current.box = clampBox(current.start, pointIn(current.element, event), { width, height })
    setBox(current.box)
  }

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>): void => {
    const current = drag.current
    if (current === null || event.pointerId !== current.pointerId) return
    const box = clampBox(current.start, pointIn(current.element, event), { width, height })
    const moved = Math.hypot(event.clientX - current.startClient.x, event.clientY - current.startClient.y)
    endDrag()
    if (classifyDrag(moved, box) === 'area') highlightsStore.getState().setSelection({ kind: 'area', page, box })
  }

  const onCancel = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (drag.current !== null && event.pointerId === drag.current.pointerId) endDrag()
  }

  const shownBox = box ?? pendingBox

  return (
    <div
      data-testid="area-tool"
      data-page={page}
      className="area-tool absolute inset-0"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onCancel}
      onLostPointerCapture={onCancel}
      onMouseDown={(event) => {
        if (event.button === 0) event.preventDefault()
      }}
    >
      {shownBox !== null && (
        <div
          data-testid="area-drag-box"
          className="area-box pointer-events-none absolute"
          style={{
            left: `${shownBox.x}px`,
            top: `${shownBox.y}px`,
            width: `${shownBox.width}px`,
            height: `${shownBox.height}px`
          }}
        />
      )}
    </div>
  )
}
