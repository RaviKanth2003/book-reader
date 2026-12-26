// The Margin look's bottom bar (F-059): everything about "where am I and where can I go" on one
// 48 px line under the pages. The only place that lays it out. Its DOM order is its Tab order, and
// a right-to-left book mirrors it.
import { Button } from '../../components/ui/button'
import type { ReadingDirection } from '../../lib/spreads'
import { useControls } from '../../stores/fullscreen-store'
import { PageArrows, type PageArrowsProps } from './page-arrows'

export interface MarginBarProps {
  direction: ReadingDirection
  arrows: Omit<PageArrowsProps, 'direction' | 'children'>
  back: React.ReactNode
  /** F-061: the book's title, the page's heading. */
  title: string
  /** F-061: the Library covers the book. */
  hidden: boolean
  chapter: string | null
  progress: string | null
  /** null while the labels are pending: the arrows only. */
  pages: string | null
  /** false (one spread): an empty space takes its place. */
  track: React.ReactNode
  ribbon: React.ReactNode
  onOpenGoTo(): void
  ref?: React.Ref<HTMLButtonElement>
}

export function MarginBar({
  direction,
  arrows,
  back,
  title,
  hidden,
  chapter,
  progress,
  pages,
  track,
  ribbon,
  onOpenGoTo,
  ref
}: MarginBarProps): React.JSX.Element {
  // F-041: in fullscreen the whole bar, arrows included, is the indicator row.
  const shown = useControls((state) => state.shown.indicator)
  return (
    <div
      data-overlay="indicator"
      data-shown={shown}
      data-margin-bar=""
      data-testid="margin-bar"
      className={`absolute inset-x-0 bottom-0 flex h-12 items-center gap-2 min-[900px]:gap-3 border-t border-border bg-surface px-2 ${direction === 'rtl' ? 'flex-row-reverse' : ''} ${hidden ? 'invisible' : ''}`}
    >
      <PageArrows direction={direction} {...arrows}>
        {pages !== null && back}
        {/* F-061 AC-4: the first to shorten, so it gives up width long before the chapter line. */}
        <h1 data-testid="bar-title" title={title} className="min-w-8 shrink-[9999] truncate text-[15px] font-semibold text-text">
          {title}
        </h1>
        {pages === null ? (
          <div className="flex-1" />
        ) : (
          <>
            {chapter !== null && (
              <div data-testid="bar-chapter" className="flex min-w-0 overflow-hidden text-sm text-text">
                <span className="min-w-0 truncate">{chapter}</span>
                <span className="shrink-0 whitespace-pre" data-numbers="">{` · ${progress}`}</span>
              </div>
            )}
            {track || <div className="flex-1" />}
            {ribbon}
            <Button
              ref={ref}
              size="sm"
              data-testid="page-indicator"
              title={chapter === null ? 'Go to page (Ctrl+G)' : `${chapter} — Go to page (Ctrl+G)`}
              aria-keyshortcuts="Control+G"
              onClick={onOpenGoTo}
              className="tabular-nums"
            >
              <span data-testid="indicator-page" data-numbers="">
                {pages}
              </span>
            </Button>
          </>
        )}
      </PageArrows>
    </div>
  )
}
