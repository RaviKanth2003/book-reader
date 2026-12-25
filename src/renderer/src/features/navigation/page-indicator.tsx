// The page indicator (F-004): a pill below the spread that always names the pages shown.
// Clicking it opens go-to-page.

import { Button } from '../../components/ui/button'

export interface PageIndicatorProps {
  /** F-038: the current chapter and what is left of it; null before the first and without chapters. */
  chapter: string | null
  progress: string | null
  /** formatIndicator's text. */
  pages: string
  onOpenGoTo(): void
  /** F-037: the Back button, shown at the reading-start side of the pill. */
  back?: React.ReactNode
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
  direction = 'ltr',
  ref,
  scrubber,
  onRowHover
}: PageIndicatorProps): React.JSX.Element {
  return (
    <div
      className={`${scrubber ? '' : 'pointer-events-none'} absolute right-20 bottom-0 left-20 flex h-12 items-center justify-center gap-2 ${direction === 'rtl' ? 'flex-row-reverse' : ''}`}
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
              <span className="shrink-0">{` · ${progress} · `}</span>
            </>
          )}
          <span className="shrink-0" data-testid="indicator-page">
            {pages}
          </span>
        </span>
      </Button>
      {scrubber}
    </div>
  )
}
