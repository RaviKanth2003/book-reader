// F-063: the one Search panel, inside results-panel.tsx's dock:
//
//   Search                          X
//   Find in this book
//   [ field                          ]
//   3 of 12                      <  >     the count, "No matches" or the spinner
//   notes about pages not searched
//   ------------------------------------
//   results (F-049's rows)
//
// Enter / Shift+Enter step, Escape ends the search (on the field itself); F3, Ctrl+F and Enter from
// the page are app-events'.
import { ChevronLeft, ChevronRight, Info, LoaderCircle, TriangleAlert, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { IconButton } from '../../components/ui/icon-button'
import { SEARCH_ROW_MARGIN_PX } from '../../lib/panel-window'
import { STOPPED_SENTENCE } from '../../lib/search-labels'
import { MAX_QUERY_CHARS } from '../../lib/search-text'
import { closeSearch, setSearchQuery, stepSearch, useSearch } from './index'
import { ResultsList } from './results-panel'
import { useSearchStatus } from './use-search-status'

const FIELD_ID = 'search-panel-field'

/** Ends the search and leaves the focus on the page. */
function closeToPage(): void {
  closeSearch()
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}

export function SearchPanel({ closing }: { closing: boolean }): React.JSX.Element {
  const query = useSearch((state) => state.query)
  const focusSeq = useSearch((state) => state.focusSeq)
  const { hasQuery, status, scannedOnly, notes, countText, spinner, none } = useSearchStatus()
  const inputRef = useRef<HTMLInputElement>(null)

  // Opening (or Ctrl+F again) gives the field the focus and selects its text. preventScroll: the
  // panel may still be sliding in.
  useEffect(() => {
    if (closing) return
    inputRef.current?.focus({ preventScroll: true })
    inputRef.current?.select()
  }, [focusSeq, closing])

  const hasNotes = status === 'scanned-only' || status === 'stopped' || notes.length > 0

  return (
    <div className={`flex h-full w-80 flex-col ${closing ? 'animate-panel-out' : 'animate-panel-in'}`}>
      <div data-panel-header="" className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border">
        <h2 className="truncate text-base font-extrabold text-text">Search</h2>
        <IconButton label="Close search" onClick={closeToPage}>
          <X aria-hidden="true" className="size-5" />
        </IconButton>
      </div>
      <div data-search-form="" className="flex shrink-0 flex-col border-b border-border">
        <label htmlFor={FIELD_ID} className="text-muted">
          Find in this book
        </label>
        <input
          ref={inputRef}
          id={FIELD_ID}
          type="text"
          dir="auto"
          value={query}
          maxLength={MAX_QUERY_CHARS}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setSearchQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              closeToPage()
            } else if (event.key === 'Enter') {
              event.preventDefault()
              stepSearch(event.shiftKey ? -1 : 1)
            }
          }}
        />
        <div data-search-count-line="" className="flex items-center gap-2 text-muted">
          <span data-testid="search-count" aria-live="polite" data-numbers="" className="tabular-nums">
            {countText}
          </span>
          {status === 'none' && <span>No matches</span>}
          {spinner && <LoaderCircle aria-hidden="true" className="size-4 shrink-0 motion-safe:animate-spin" />}
          <span className="ml-auto flex gap-1">
            <IconButton label="Previous match (Shift+F3)" disabled={none} onClick={() => stepSearch(-1)}>
              <ChevronLeft aria-hidden="true" className="size-5" />
            </IconButton>
            <IconButton label="Next match (F3)" disabled={none} onClick={() => stepSearch(1)}>
              <ChevronRight aria-hidden="true" className="size-5" />
            </IconButton>
          </span>
        </div>
        {hasNotes && (
          <div data-testid="search-note" className="flex items-start gap-2 text-muted">
            {status === 'stopped' ? (
              <TriangleAlert aria-hidden="true" className="size-4 shrink-0 text-danger" />
            ) : (
              <Info aria-hidden="true" className="size-4 shrink-0" />
            )}
            <span>
              {status === 'stopped' && `${STOPPED_SENTENCE} `}
              {status === 'scanned-only' ? scannedOnly : notes.join(' ')}
            </span>
          </div>
        )}
      </div>
      <ResultsList rowHeight={SEARCH_ROW_MARGIN_PX}>
        {!hasQuery && <p data-search-empty="" className="text-muted">Type in the search box to see results here.</p>}
      </ResultsList>
    </div>
  )
}
