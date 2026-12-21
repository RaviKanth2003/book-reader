// The page indicator (F-004): a pill below the spread that always names the pages shown.
// Clicking it opens go-to-page.

import { Button } from '../../components/ui/button'

export interface PageIndicatorProps {
  /** formatIndicator's text. */
  text: string
  onOpenGoTo(): void
  /** F-037: the Back button, shown at the reading-start side of the pill. */
  back?: React.ReactNode
  direction?: 'ltr' | 'rtl'
  ref?: React.Ref<HTMLButtonElement>
}

export function PageIndicator({ text, onOpenGoTo, back, direction = 'ltr', ref }: PageIndicatorProps): React.JSX.Element {
  return (
    <div
      className={`pointer-events-none absolute right-20 bottom-0 left-20 flex h-12 items-center justify-center gap-2 ${direction === 'rtl' ? 'flex-row-reverse' : ''}`}
    >
      {back}
      <Button
        ref={ref}
        variant="raised"
        size="sm"
        shape="pill"
        data-testid="page-indicator"
        title="Go to page (Ctrl+G)"
        aria-keyshortcuts="Control+G"
        onClick={onOpenGoTo}
        className="pointer-events-auto tabular-nums"
      >
        {text}
      </Button>
    </div>
  )
}
