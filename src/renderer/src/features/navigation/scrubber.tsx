// The page scrubber (F-038): a slider along the bottom of the indicator row showing the whole book,
// the position, chapter ticks and highlight dots. Hover, drag and the arrow keys preview a page; a
// release or Enter jumps once. All of its state is local, so nothing renders a page before the jump.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useStore } from 'zustand'
import {
  decideScrubberKey,
  highlightSources,
  offsetOfPage,
  pageAtOffset,
  scrubberLabel,
  scrubberMarks,
  scrubTarget,
  stepPreview,
  type Chapter,
  type MarkSource
} from '../../lib/scrubber'
import type { ReadingDirection } from '../../lib/spreads'
import type { PdfDocument } from '../../pdf'
import { useBookmarks } from '../bookmarks'
import { useElementSize } from '../book-spread/use-element-size'
import { useHighlights } from '../highlights'
import { rowOrder } from '../highlights-panel'
import { orderedRows } from '../highlights-panel/row-order'
import { modalStore } from '../zoom'
import { jumpToPage } from './jump-app'
import { publishScrubber } from './scrubber-hook'

/** How long the bar stays after the pointer leaves the row. */
const HIDE_AFTER_MS = 1500
const NO_GEOMETRIES: ReadonlyMap<number, never> = new Map<number, never>()

export interface ScrubberProps {
  chapters: readonly Chapter[]
  pageCount: number
  currentPage: number
  shownPages: readonly number[]
  labels: readonly string[] | null
  direction: ReadingDirection
  /** The indicator's text. */
  valueText: string
  rowHovered: boolean
  doc: PdfDocument
  /** F-059: drawn on the Margin bottom bar: always shown, marks in colour, label above the bar. */
  bar?: boolean
}

export function Scrubber({
  chapters,
  pageCount,
  currentPage,
  shownPages,
  labels,
  direction,
  valueText,
  rowHovered,
  doc,
  bar = false
}: ScrubberProps): React.JSX.Element {
  const [trackRef, { width }] = useElementSize<HTMLDivElement>()
  // The pointer's preview lies over the keyboard's, which stays while the bar has focus.
  const [keyPreview, setKeyPreview] = useState<number | null>(null)
  const [pointerPreview, setPointerPreview] = useState<number | null>(null)
  const preview = pointerPreview ?? keyPreview
  const [dragging, setDragging] = useState(false)
  // Read by the handlers: a release right after a cancel must already see it.
  const draggingRef = useRef(false)
  const [focused, setFocused] = useState(false)
  const active = rowHovered || dragging || focused
  const [lingering, setLingering] = useState(false)
  if (active && !lingering) setLingering(true)
  const visible = bar || active || lingering

  useEffect(() => {
    if (active || !lingering) return
    const timer = window.setTimeout(() => setLingering(false), HIDE_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [active, lingering])

  const endDrag = (): void => {
    draggingRef.current = false
    setDragging(false)
    // Setters only: the effects below subscribe with the first render's copy.
    setKeyPreview(null)
    setPointerPreview(null)
  }

  const clearPreview = (): void => {
    setKeyPreview(null)
    setPointerPreview(null)
  }

  // A dialog drops the preview and any drag.
  useEffect(
    () =>
      modalStore.subscribe((state) => {
        if (state.modalOpen) endDrag()
      }),
    []
  )

  // Escape and a window resize cancel a drag. Capture phase: this Escape closes nothing else.
  useEffect(() => {
    if (!dragging) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopImmediatePropagation()
      endDrag()
    }
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('resize', endDrag)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('resize', endDrag)
    }
  }, [dragging])

  const highlights = useHighlights((state) => state.highlights)
  const bookmarkPages = useBookmarks((state) => state.bookmarkPages)
  // F-059: in F-047's page order, so a page's first highlight colours its mark.
  const geometries = useStore(rowOrder.store, (state) => (state.doc === doc ? state.geometries : NO_GEOMETRIES))
  const marks = useMemo(() => {
    const sources: MarkSource[] = [
      ...chapters.map(({ page }) => ({ kind: 'chapter', page })),
      ...highlightSources(orderedRows(doc, highlights, geometries)),
      ...bookmarkPages.map((page) => ({ kind: 'bookmark', page }))
    ]
    return scrubberMarks(sources, width, pageCount, direction)
  }, [chapters, doc, highlights, geometries, bookmarkPages, width, pageCount, direction])

  const position = offsetOfPage(currentPage, width, pageCount, direction)
  const label = preview === null ? null : scrubberLabel(chapters, preview, pageCount, labels)
  // F-059: on the bar, focus alone shows where the track stands.
  const labelPage = preview ?? (bar && focused ? currentPage : null)
  const drawnLabel = labelPage === null ? null : scrubberLabel(chapters, labelPage, pageCount, labels)

  useLayoutEffect(() => {
    publishScrubber(() => {
      const rect = trackRef.current?.getBoundingClientRect()
      return {
        visible,
        trackBox: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null,
        marks: marks.map((mark) => ({ ...mark })),
        position,
        preview:
          preview === null || label === null
            ? null
            : { page: preview, label: label.title === null ? label.pages : `${label.title} · ${label.pages}` }
      }
    })
    return () => publishScrubber(null)
  })

  const pageUnder = (event: React.PointerEvent<HTMLDivElement>): number => {
    const rect = event.currentTarget.getBoundingClientRect()
    return pageAtOffset(event.clientX - rect.left, rect.width, pageCount, direction)
  }

  const jump = (page: number): void => {
    const target = scrubTarget(page, shownPages)
    if (target !== null) jumpToPage(target, 'scrubber')
  }

  const onKeyDown = (event: React.KeyboardEvent): void => {
    const key = decideScrubberKey(event, {
      modalOpen: modalStore.getState().modalOpen,
      hasPreview: preview !== null
    })
    if (key === null) return
    // Kept here: the window's handlers never see it.
    event.preventDefault()
    event.stopPropagation()
    if (key === 'Escape') clearPreview()
    else if (key === 'Enter') {
      if (preview !== null) jump(preview)
      clearPreview()
    } else {
      setKeyPreview(stepPreview(preview ?? currentPage, key, chapters, pageCount, direction))
      setPointerPreview(null)
    }
  }

  const thickness = active ? 'h-2' : 'h-1'
  const share = `${((currentPage - 0.5) / pageCount) * 100}%`
  const labelX = labelPage === null ? 0 : offsetOfPage(labelPage, width, pageCount, direction)

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label="Position in book"
      aria-orientation="horizontal"
      aria-valuemin={1}
      aria-valuemax={pageCount}
      aria-valuenow={currentPage}
      aria-valuetext={valueText}
      title="Position in book — drag or use the arrow keys"
      className={`${bar ? 'relative h-9 min-w-[clamp(64px,calc(64px+(100vw-640px)*0.37),160px)] flex-1' : 'absolute inset-x-0 bottom-0 h-3'} cursor-pointer touch-none select-none focus-visible:-outline-offset-2 motion-safe:transition-opacity motion-safe:duration-150 ${visible ? 'opacity-100' : 'opacity-0'}`}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false)
        clearPreview()
      }}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        if (event.button !== 0 || modalStore.getState().modalOpen) return
        // The bar takes no focus from a press, so the arrow keys keep turning pages.
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        draggingRef.current = true
        setDragging(true)
        setPointerPreview(pageUnder(event))
      }}
      onPointerMove={(event) => {
        // A button still down after a cancelled drag previews nothing.
        if (!draggingRef.current && (event.buttons !== 0 || modalStore.getState().modalOpen)) return
        setPointerPreview(pageUnder(event))
      }}
      onPointerUp={(event) => {
        if (!draggingRef.current) return
        const page = pageUnder(event)
        endDrag()
        jump(page)
      }}
      onPointerCancel={endDrag}
      onPointerLeave={() => {
        if (!draggingRef.current) setPointerPreview(null)
      }}
    >
      <div className={`absolute inset-x-0 top-1/2 -translate-y-1/2 ${bar ? 'bg-muted' : 'bg-border'} ${thickness}`} />
      <div
        className={`absolute top-1/2 -translate-y-1/2 bg-accent ${thickness} ${direction === 'rtl' ? 'right-0' : 'left-0'}`}
        style={{ width: share }}
      />
      {marks.map((mark) =>
        mark.kind === 'bookmark' ? (
          // F-039: a flag standing on the track, drawn over the pill's lower padding.
          <div
            key={`${mark.kind}:${mark.page}`}
            data-testid="scrubber-flag"
            data-page={mark.page}
            className={`pointer-events-none absolute z-20 size-2 -translate-x-1/2 ${bar ? 'bg-(--mark-ink)' : 'bg-accent'} ${active ? 'bottom-[calc(50%+4px)]' : 'bottom-[calc(50%+2px)]'}`}
            style={{ left: mark.x }}
          />
        ) : (
          <div
            key={`${mark.kind}:${mark.page}`}
            data-testid={bar ? 'scrubber-mark' : undefined}
            data-kind={bar ? mark.kind : undefined}
            data-page={bar ? mark.page : undefined}
            className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 ${
              mark.kind === 'chapter'
                ? `h-3 w-0.5 ${bar ? 'bg-(--mark-ink)' : 'bg-muted'}`
                : bar
                  ? 'size-1.5'
                  : 'size-1 rounded-full bg-text ring-1 ring-surface'
            }`}
            style={{
              left: mark.x,
              backgroundColor: bar && mark.color !== undefined ? `var(--mark-${mark.color})` : undefined
            }}
          />
        )
      )}
      <div
        className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-1 ring-surface"
        style={{ left: position }}
      />
      {drawnLabel !== null && width > 0 && (
        <div
          // Shifted by its own share of the track, so it never leaves the row.
          data-ui="float"
          data-testid={bar ? 'scrubber-label' : undefined}
          className={`pointer-events-none absolute z-20 ${bar ? 'bottom-[calc(100%+10px)]' : 'bottom-full mb-1'} flex w-max max-w-full rounded-pill bg-surface-raised px-3 py-1 text-xs whitespace-pre text-text tabular-nums shadow-page`}
          style={{ left: labelX, transform: `translateX(-${(labelX / width) * 100}%)` }}
        >
          {drawnLabel.title !== null && (
            <>
              <span className="min-w-0 truncate">{drawnLabel.title}</span>
              <span className="shrink-0"> · </span>
            </>
          )}
          <span data-numbers="" className="shrink-0">{drawnLabel.pages}</span>
        </div>
      )}
    </div>
  )
}
