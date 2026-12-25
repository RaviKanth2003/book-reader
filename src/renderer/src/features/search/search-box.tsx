// The floating search box (F-014), top-right of the reading area, 8 px under the toolbar:
//
//   +------------------------------------------+
//   | (o) Search in book   3 of 12  =  ^  v  X |   input, count, result list, previous, next, close
//   | 3 scanned pages haven't been read yet, … |   note line (and the states below; F-020's sentences)
//   +------------------------------------------+
//
// States: running (spinner after 300 ms), no matches, scanned-only (Info icon), stopped (danger
// icon). Enter / Shift+Enter step, Escape closes (handled on the input itself); F3 and Ctrl+F are
// app-events'. At 640 px the box shrinks to the reading area's width minus 16 px.
// F-049: below 900 px the result list lies over the page, so the box moves to its left.
import { ChevronDown, ChevronUp, Info, List, LoaderCircle, Search, TriangleAlert, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import { IconButton } from '../../components/ui/icon-button'
import { Input } from '../../components/ui/input'
import {
  countLabel,
  listButtonLabel,
  searchNote,
  showsCount,
  STOPPED_SENTENCE,
  statusFor
} from '../../lib/search-labels'
import { MAX_QUERY_CHARS, normalizeQuery } from '../../lib/search-text'
import { useOpenBook } from '../../stores/open-book-store'
import { ocrSettingOf } from '../../stores/settings-store'
import { useSettings } from '../themes'
import { libraryStore } from '../library'
import { panelStore, usePanel } from '../highlights-panel'
import { isNarrowWindow } from '../../stores/panel-store'
import {
  closeSearch,
  searchButtonRef,
  setSearchQuery,
  stepSearch,
  toggleResultsList,
  useSearch
} from './index'
import { SEARCH_BOX_ID } from './search-button'

/** The spinner shows only once the search has been running this long. */
const SPINNER_AFTER_MS = 300

/** True once `running` has been true for 300 ms without a break. */
function useSpinner(running: boolean): boolean {
  const [elapsed, setElapsed] = useState(false)
  useEffect(() => {
    if (!running) return
    const timer = window.setTimeout(() => setElapsed(true), SPINNER_AFTER_MS)
    return () => {
      window.clearTimeout(timer)
      setElapsed(false)
    }
  }, [running])
  return running && elapsed
}

/** Closing by the box's own controls hands the focus to the toolbar's Search button, not to `body`. */
function closeAndRefocus(): void {
  closeSearch()
  searchButtonRef.current?.focus()
}

export function SearchBox(): React.JSX.Element | null {
  const open = useSearch((state) => state.open)
  const query = useSearch((state) => state.query)
  const matches = useSearch((state) => state.matches)
  const current = useSearch((state) => state.current)
  const running = useSearch((state) => state.running)
  const scannedSkipped = useSearch((state) => state.scannedSkipped)
  const unreadSkipped = useSearch((state) => state.unreadSkipped)
  const offSkipped = useSearch((state) => state.offSkipped)
  const ocrMode = useSettings((state) => ocrSettingOf(state.settings))
  const failedPages = useSearch((state) => state.failedPages)
  const capped = useSearch((state) => state.capped)
  const stopped = useSearch((state) => state.stopped)
  const focusSeq = useSearch((state) => state.focusSeq)
  const pageCount = useOpenBook((state) => state.book?.pageCount ?? 0)
  const libraryShown = useStore(libraryStore, (state) => state.shown)
  const inputRef = useRef<HTMLInputElement>(null)
  const spinner = useSpinner(open && running)
  const listShown = usePanel((state) => state.sidePanel === 'search')

  // One side tool at a time in a narrow window (ADV-07): the search box takes the panel's place.
  // Its own result list (F-049) stays.
  useEffect(() => {
    if (open && isNarrowWindow() && panelStore.getState().sidePanel !== 'search') {
      panelStore.getState().setSidePanel('none')
    }
  }, [open, focusSeq])

  // Opening (or Ctrl+F again) gives the input the focus and selects its text.
  useEffect(() => {
    if (!open || libraryShown) return
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [open, focusSeq, libraryShown])

  // The library covers the book: no box over it.
  if (!open || libraryShown) return null

  const hasQuery = normalizeQuery(query) !== null
  const status = statusFor({
    query: hasQuery ? query : '',
    running,
    count: matches.length,
    scannedSkipped,
    pageCount,
    stopped
  })
  const { scannedOnly, notes } = searchNote(
    { unread: unreadSkipped, off: offSkipped, failed: failedPages, pageCount },
    ocrMode
  )
  const showCount = showsCount(status, matches.length)
  const none = matches.length === 0

  return (
    <div
      id={SEARCH_BOX_ID}
      data-testid="search-box"
      role="search"
      className={`absolute top-2 right-2 z-10 flex w-[min(28rem,calc(100%-1rem))] ${
        listShown ? 'max-[899px]:right-[calc(20rem+8px)] max-[899px]:w-[min(28rem,calc(100%-21rem))]' : ''
      } flex-col gap-1 rounded-md border border-border bg-surface-raised p-2 shadow-page motion-safe:animate-fade-in`}
    >
      <div className={`flex items-center gap-1 ${listShown ? 'max-[899px]:flex-wrap max-[899px]:justify-end' : ''}`}>
        <div className={`relative min-w-0 flex-1 ${listShown ? 'max-[899px]:min-w-32' : ''}`}>
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted" />
          <Input
            ref={inputRef}
            dir="auto"
            value={query}
            maxLength={MAX_QUERY_CHARS}
            placeholder="Search in book"
            aria-label="Search in book"
            autoComplete="off"
            spellCheck={false}
            className="h-8! w-full pr-2 pl-8 text-sm!"
            onChange={(event) => setSearchQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                closeAndRefocus()
              } else if (event.key === 'Enter') {
                event.preventDefault()
                stepSearch(event.shiftKey ? -1 : 1)
              }
            }}
          />
        </div>
        {spinner && <LoaderCircle aria-hidden="true" className="size-4 shrink-0 text-muted motion-safe:animate-spin" />}
        <span
          data-testid="search-count"
          aria-live="polite"
          data-numbers=""
          className="mr-1 ml-1 min-w-[4.5rem] shrink-0 text-right text-sm text-muted [font-variant-numeric:tabular-nums]"
        >
          {showCount ? countLabel(current + 1, matches.length, capped) : ''}
        </span>
        <IconButton size="sm" label={listButtonLabel(listShown, matches.length)} aria-pressed={listShown} onClick={toggleResultsList}>
          <List aria-hidden="true" className="size-4" />
        </IconButton>
        <IconButton
          size="sm"
          label="Previous match (Shift+F3)"
          disabled={none}
          className="disabled:opacity-50"
          onClick={() => stepSearch(-1)}
        >
          <ChevronUp aria-hidden="true" className="size-4" />
        </IconButton>
        <IconButton
          size="sm"
          label="Next match (F3)"
          disabled={none}
          className="disabled:opacity-50"
          onClick={() => stepSearch(1)}
        >
          <ChevronDown aria-hidden="true" className="size-4" />
        </IconButton>
        <IconButton size="sm" label="Close search" onClick={closeAndRefocus}>
          <X aria-hidden="true" className="size-4" />
        </IconButton>
      </div>
      {status === 'none' && <p className="px-1 text-sm text-muted">No matches</p>}
      {status === 'scanned-only' && (
        <p className="flex items-start gap-1.5 px-1 text-sm text-muted">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{scannedOnly}</span>
        </p>
      )}
      {status === 'stopped' && (
        <p className="flex items-start gap-1.5 px-1 text-sm text-text">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-danger" />
          <span>{STOPPED_SENTENCE}</span>
        </p>
      )}
      {notes.length > 0 && status !== 'scanned-only' && (
        <p data-testid="search-note" className="px-1 text-xs text-muted">
          {notes.join(' ')}
        </p>
      )}
    </div>
  )
}
