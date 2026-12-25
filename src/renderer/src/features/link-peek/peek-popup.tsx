// F-045: the preview card. A picture only: aria-hidden (the link's aria-label already names the
// target) and nothing in it takes the focus or drops a text selection.
import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from 'zustand'
import { Button } from '../../components/ui/button'
import { peekCardWidth } from '../../lib/link-peek'
import type { PdfDocument, Size } from '../../pdf/types'
import { useReadingDirection } from '../../stores/reading-direction-store'
import { usePageLabels } from '../navigation/use-page-labels'
import type { PeekController, PeekState } from './peek-controller'

export interface PeekCardViewProps {
  state: PeekState['state']
  slow: boolean
  /** The target page's name. */
  label: string
  onGoTo(): void
  /** The picture's size in CSS px. */
  picture?: Size
  /** Right to left books: the button sits on the left. */
  rtl?: boolean
  /** Where the drawn canvas goes. */
  canvasRef?: React.Ref<HTMLDivElement>
  style?: React.CSSProperties
  onPointerEnter?(): void
  onPointerLeave?(): void
}

export function PeekCardView({
  state,
  slow,
  label,
  onGoTo,
  picture,
  rtl = false,
  canvasRef,
  style,
  onPointerEnter,
  onPointerLeave
}: PeekCardViewProps): React.JSX.Element {
  const boxShown = state !== 'loading' || slow
  return (
    <div
      data-testid="link-peek"
      aria-hidden="true"
      className="fixed z-30 flex flex-col items-center gap-1 rounded-md border border-border bg-surface-raised p-2 text-text shadow-page motion-safe:animate-fade-in"
      style={style}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      <div
        className={`relative ${boxShown ? 'bg-surface outline outline-1 outline-border' : ''}`}
        style={picture === undefined ? undefined : { width: `${picture.width}px`, height: `${picture.height}px` }}
      >
        {state === 'loading' && slow ? (
          <div className="absolute inset-0 animate-pulse bg-surface-raised motion-reduce:animate-none" />
        ) : null}
        <div ref={canvasRef} className={state === 'shown' ? 'flex' : 'hidden'} />
        {state === 'error' ? (
          <p className="flex h-full items-center justify-center p-2 text-center text-sm">
            This page can&apos;t be shown.
          </p>
        ) : null}
      </div>
      <div className={`flex w-full items-center justify-between gap-2 ${rtl ? 'flex-row-reverse' : ''}`}>
        <span data-numbers="" className="min-w-0 truncate text-sm tabular-nums">{`Page ${label}`}</span>
        <Button
          variant="ghost"
          size="sm"
          tabIndex={-1}
          onMouseDown={(event) => event.preventDefault()}
          onClick={onGoTo}
        >
          {`Go to page ${label}`}
        </Button>
      </div>
    </div>
  )
}

export interface PeekPopupProps {
  controller: PeekController
  doc: PdfDocument
  /** The page whose links this popup belongs to. */
  anchorPage: number
  onGoTo(target: number): void
}

/** The open preview of a link on `anchorPage`, over the whole window. */
export function PeekPopup({ controller, doc, anchorPage, onGoTo }: PeekPopupProps): React.JSX.Element | null {
  const peek = useStore(controller.store)
  const labels = usePageLabels(doc)
  const direction = useReadingDirection((state) => state.direction)
  const host = useRef<HTMLDivElement>(null)
  const { target, place, canvas } = peek
  const open = peek.doc === doc && peek.anchorPage === anchorPage && target !== null && place !== null

  useLayoutEffect(() => {
    if (!open || canvas === null) return
    host.current?.appendChild(canvas)
  }, [open, canvas])

  if (!open) return null
  return createPortal(
    <PeekCardView
      state={peek.state}
      slow={peek.slow}
      label={labels?.[target - 1] ?? String(target)}
      picture={place.picture}
      rtl={direction === 'rtl'}
      canvasRef={host}
      style={{ left: `${place.left}px`, top: `${place.top}px`, width: `${peekCardWidth(place.picture)}px` }}
      onPointerEnter={controller.enterPreview}
      onPointerLeave={controller.leavePreview}
      onGoTo={() => onGoTo(target)}
    />,
    document.body
  )
}
