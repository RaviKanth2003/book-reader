// The page indicator (F-004): a pill below the spread that always names the pages shown.
// Clicking it opens go-to-page.

import { Button } from '../../components/ui/button'
import { useControls } from '../../stores/fullscreen-store'

export interface PageIndicatorProps {
  /** F-038: the current chapter and what is left of it; null before the first and without chapters. */
  chapter: string | null
  progress: string | null
  /** formatIndicator's text. */
  pages: string
  onOpenGoTo(): void
  /** F-037: the Back button, shown at the reading-start side of the pill. */
  back?: React.ReactNode
  /** F-039: the ribbon button, shown at the reading-end side of the pill. */
  ribbon?: React.ReactNode
  direction?: 'ltr' | 'rtl'
  ref?: React.Ref<HTMLButtonElement>
  /** F-038: the bar along the row's bottom, and the pointer entering or leaving the row. */
  scrubber?: React.ReactNode
  onRowHover?(hovered: boolean): void
}

export function PageIndicator({
  chapter,
  progress,
  pages,
  onOpenGoTo,
  back,
  ribbon,
  direction = 'ltr',
  ref,
  scrubber,
  onRowHover
}: PageIndicatorProps): React.JSX.Element {
  // F-041: while reading fullscreen, the row spans the window on its own surface.
  const reading = useControls((state) => state.reading)
  const shown = useControls((state) => state.shown.indicator)
  return (
    <div
      data-overlay="indicator"
      data-shown={shown}
      className={`${scrubber ? '' : 'pointer-events-none'} ${reading ? 'right-0 left-0 border-t border-border bg-surface px-20' : 'right-20 left-20'} absolute bottom-0 flex h-12 items-center justify-center gap-2 ${direction === 'rtl' ? 'flex-row-reverse' : ''}`}
      onPointerEnter={() => onRowHover?.(true)}
      onPointerLeave={() => onRowHover?.(false)}
    >
      {back}
      <Button
        ref={ref}
        variant="raised"
        size="sm"
        shape="pill"
        data-testid="page-indicator"
        title={chapter === null ? 'Go to page (Ctrl+G)' : `${chapter} — Go to page (Ctrl+G)`}
        aria-keyshortcuts="Control+G"
        onClick={onOpenGoTo}
        // Above the bar; it shrinks (the chapter title first) when the row is narrow.
        className="pointer-events-auto relative z-10 min-w-0 shrink! tabular-nums"
      >
        <span className="flex min-w-0 whitespace-pre">
          {chapter !== null && (
            <>
              <span className="min-w-0 truncate">{chapter}</span>
              <span className="shrink-0" data-numbers="">{` · ${progress} · `}</span>
            </>
          )}
          <span className="shrink-0" data-testid="indicator-page" data-numbers="">
            {pages}
          </span>
        </span>
      </Button>
      {scrubber}
      {/* After the bar in the DOM, so Tab goes from the pill to the bar (F-038 AC-5); the bar is absolute, so
          the ribbon still sits beside the pill. */}
      {ribbon}
    </div>
  )
}
