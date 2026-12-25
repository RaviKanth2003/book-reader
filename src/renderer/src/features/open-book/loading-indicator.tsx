// Shown centered in the reading area once an open takes longer than 300 ms (F-001 AC-2): over
// the open book's page, or in place of the empty state when no book is open (see app.tsx).
import { LoaderCircle } from 'lucide-react'

export function LoadingIndicator({ fileName }: { fileName: string }): React.JSX.Element {
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
      <div
        data-testid="loading-indicator"
        data-ui="float"
        role="status"
        className="flex max-w-full items-center gap-3 rounded-md bg-surface-raised px-4 py-3 shadow-page"
      >
        <LoaderCircle aria-hidden="true" className="size-5 shrink-0 animate-spin text-accent" />
        <p className="min-w-0 truncate text-sm text-text">Opening {fileName}…</p>
      </div>
    </div>
  )
}
