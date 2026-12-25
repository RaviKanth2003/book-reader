// The page scrubber (F-038): a slider along the bottom of the indicator row showing the whole book,
// the position, chapter ticks and highlight dots. Hover, drag and the arrow keys preview a page; a
// release or Enter jumps once. All of its state is local, so nothing renders a page before the jump.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  decideScrubberKey,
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
import { useElementSize } from '../book-spread/use-element-size'
import { useHighlights } from '../highlights'
import { modalStore } from '../zoom'
import { jumpToPage } from './jump-app'
import { publishScrubber } from './scrubber-hook'

/** How long the bar stays after the pointer leaves the row. */
const HIDE_AFTER_MS = 1500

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
}

export function Scrubber({
  chapters,
  pageCount,
  currentPage,
  shownPages,
  labels,
  direction,
  valueText,
  rowHovered
}: ScrubberProps): React.JSX.Element {
  const [trackRef, { width }] = useElementSize<HTMLDivElement>()
  const [preview, setPreview] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  // Read by the handlers: a release right after a cancel must already see it.
  const draggingRef = useRef(false)
  const [focused, setFocused] = useState(false)
  const active = rowHovered || dragging || focused
  const [lingering, setLingering] = useState(false)
  if (active && !lingering) setLingering(true)
  const visible = active || lingering

  useEffect(() => {
    if (active || !lingering) return
    const timer = window.setTimeout(() => setLingering(false), HIDE_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [active, lingering])

  const endDrag = (): void => {
    draggingRef.current = false
    setDragging(false)
    setPreview(null)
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
  const marks = useMemo(() => {
    const sources: MarkSource[] = [
      ...chapters.map(({ page }) => ({ kind: 'chapter', page })),
      ...highlights.map(({ page }) => ({ kind: 'highlight', page }))
    ]
    return scrubberMarks(sources, width, pageCount, direction)
  }, [chapters, highlights, width, pageCount, direction])

  const position = offsetOfPage(currentPage, width, pageCount, direction)
  const label = preview === null ? null : scrubberLabel(chapters, preview, pageCount, labels)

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
    if (key === 'Escape') setPreview(null)
    else if (key === 'Enter') {
      if (preview !== null) jump(preview)
      setPreview(null)
    } else setPreview(stepPreview(preview ?? currentPage, key, chapters, pageCount, direction))
  }

  const thickness = active ? 'h-2' : 'h-1'
  const share = `${((currentPage - 0.5) / pageCount) * 100}%`
  const previewX = preview === null ? 0 : offsetOfPage(preview, width, pageCount, direction)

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
      className={`absolute inset-x-0 bottom-0 h-3 cursor-pointer touch-none select-none focus-visible:-outline-offset-2 motion-safe:transition-opacity motion-safe:duration-150 ${visible ? 'opacity-100' : 'opacity-0'}`}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false)
        setPreview(null)
      }}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        if (event.button !== 0 || modalStore.getState().modalOpen) return
        // The bar takes no focus from a press, so the arrow keys keep turning pages.
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        draggingRef.current = true
        setDragging(true)
        setPreview(pageUnder(event))
      }}
      onPointerMove={(event) => {
        // A button still down after a cancelled drag previews nothing.
        if (!draggingRef.current && (event.buttons !== 0 || modalStore.getState().modalOpen)) return
        setPreview(pageUnder(event))
      }}
      onPointerUp={(event) => {
        if (!draggingRef.current) return
        const page = pageUnder(event)
        endDrag()
        jump(page)
      }}
      onPointerCancel={endDrag}
      onPointerLeave={() => {
        if (!draggingRef.current) setPreview(null)
      }}
    >
      <div className={`absolute inset-x-0 top-1/2 -translate-y-1/2 bg-border ${thickness}`} />
      <div
        className={`absolute top-1/2 -translate-y-1/2 bg-accent ${thickness} ${direction === 'rtl' ? 'right-0' : 'left-0'}`}
        style={{ width: share }}
      />
      {marks.map((mark) => (
        <div
          key={`${mark.kind}:${mark.page}`}
          className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 ${
            mark.kind === 'chapter' ? 'h-3 w-0.5 bg-muted' : 'size-1 rounded-full bg-text ring-1 ring-surface'
          }`}
          style={{ left: mark.x }}
        />
      ))}
      <div
        className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-1 ring-surface"
        style={{ left: position }}
      />
      {label !== null && width > 0 && (
        <div
          // Shifted by its own share of the track, so it never leaves the row.
          className="pointer-events-none absolute bottom-full z-20 mb-1 flex w-max max-w-full rounded-pill bg-surface-raised px-3 py-1 text-xs whitespace-pre text-text tabular-nums shadow-page"
          style={{ left: previewX, transform: `translateX(-${(previewX / width) * 100}%)` }}
        >
          {label.title !== null && (
            <>
              <span className="min-w-0 truncate">{label.title}</span>
              <span className="shrink-0"> · </span>
            </>
          )}
          <span className="shrink-0">{label.pages}</span>
        </div>
      )}
    </div>
  )
}
