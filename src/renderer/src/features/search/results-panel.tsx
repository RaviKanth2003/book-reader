// F-049: the search result list, in F-010's dock: one row per F-014 match, in page order. A click or
// Enter makes a row the current match; the store's jumpSeq does the jump (no second jump here).
//
//   ┌ Search results (12) ─────── X ┐   header: the box's count; close (the list stays closed)
//   │ 3 · page 6                    │   rows: page text over the snippet (2 lines), match marked
//   │ …the words around [match]…    │   the current match's row has the accent bar, kept in view
//   ├───────────────────────────────┤
//   states: no query, no matches; after the last row: the capped line and the box's note
//
// Opening takes no focus (the reader is typing in the box). Escape in the list hides it and gives
// the box's input the focus; the list comes back with the next box (only the buttons change that).
import { X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import { IconButton } from '../../components/ui/icon-button'
import { rowLabel } from '../../lib/highlight-order'
import { revealScrollTop, ROW_HEIGHT_PX, visibleRange } from '../../lib/panel-window'
import type { SearchMatch } from '../../lib/search-runner'
import { searchNote, statusFor, STOPPED_SENTENCE } from '../../lib/search-labels'
import { MAX_MATCHES, normalizeQuery } from '../../lib/search-text'
import { useOpenBook } from '../../stores/open-book-store'
import { ocrSettingOf } from '../../stores/settings-store'
import { useElementSize } from '../book-spread/use-element-size'
import { panelStore, usePanel } from '../highlights-panel'
import { useRowFocus } from '../highlights-panel/use-row-focus'
import { libraryStore } from '../library'
import { usePageLabels } from '../navigation/use-page-labels'
import { useSettings } from '../themes'
import { closeResultsList, openSearch, publishListLabels, searchStore, useSearch } from './index'

const SLIDE_MS = 200
const ROW_BUTTON = '[data-testid="search-result-button"]'
/** Docked beside the page; below 900 px it lies over the page's right edge (ADV-07). */
const ASIDE_CLASSES =
  'relative w-80 shrink-0 overflow-hidden border-l border-border bg-surface max-[899px]:absolute max-[899px]:inset-y-0 max-[899px]:right-0 max-[899px]:z-20 max-[899px]:max-w-full max-[899px]:shadow-page'

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

interface ResultRowProps {
  match: SearchMatch
  index: number
  count: number
  label: string
  current: boolean
}

/** Page text is drawn as React text only: never as HTML. */
function ResultRow({ match, index, count, label, current }: ResultRowProps): React.JSX.Element {
  const { before, match: found, after } = match.snippet
  return (
    <div
      role="listitem"
      aria-setsize={count}
      aria-posinset={index + 1}
      data-row-index={index}
      className={[
        'absolute inset-x-0 border-b border-border hover:bg-accent-soft focus-within:bg-accent-soft',
        current ? 'bg-accent-soft shadow-[inset_3px_0_0_var(--accent)]' : ''
      ].join(' ')}
      style={{ top: `${index * ROW_HEIGHT_PX}px`, height: `${ROW_HEIGHT_PX}px` }}
    >
      <button
        type="button"
        data-testid="search-result-button"
        aria-current={current ? 'true' : undefined}
        className="flex h-full w-full cursor-pointer flex-col justify-start overflow-hidden px-4 pt-2 pb-1 text-left focus-visible:outline-offset-[-2px]"
        onClick={() => searchStore.getState().setCurrent(index)}
      >
        <span data-numbers="" className="w-full truncate text-xs text-muted tabular-nums">{label}</span>
        <span dir="auto" className="line-clamp-2 w-full text-sm text-text">
          {before}
          <mark className="rounded-[2px] bg-(--search-hit) text-inherit">{found}</mark>
          {after}
        </span>
      </button>
    </div>
  )
}

function PanelContent({ closing }: { closing: boolean }): React.JSX.Element {
  const doc = useOpenBook((state) => state.document)
  const pageCount = useOpenBook((state) => state.book?.pageCount ?? 0)
  const query = useSearch((state) => state.query)
  const matches = useSearch((state) => state.matches)
  const current = useSearch((state) => state.current)
  const running = useSearch((state) => state.running)
  const scannedSkipped = useSearch((state) => state.scannedSkipped)
  const unread = useSearch((state) => state.unreadSkipped)
  const off = useSearch((state) => state.offSkipped)
  const failed = useSearch((state) => state.failedPages)
  const capped = useSearch((state) => state.capped)
  const stopped = useSearch((state) => state.stopped)
  const ocrMode = useSettings((state) => ocrSettingOf(state.settings))
  const labels = usePageLabels(doc) ?? null

  useLayoutEffect(() => publishListLabels(labels), [labels])

  const hasQuery = normalizeQuery(query) !== null
  const status = statusFor({
    query: hasQuery ? query : '',
    running,
    count: matches.length,
    scannedSkipped,
    pageCount,
    stopped
  })
  const { scannedOnly, notes } = searchNote({ unread, off, failed, pageCount }, ocrMode)
  const count = matches.length

  // Windowing, as F-010's list.
  const [listRef, listSize] = useElementSize<HTMLDivElement>()
  const [scrollTop, setScrollTop] = useState(0)
  const range = visibleRange(scrollTop, listSize.height, count)

  // The current row comes into view when it changes and at the first layout, not when rows arrive.
  const revealed = useRef<number | null>(null)
  useLayoutEffect(() => {
    const list = listRef.current
    if (list === null || listSize.height === 0) return
    if (count === 0) {
      revealed.current = null
      list.scrollTop = 0
    } else {
      if (current === revealed.current) return
      revealed.current = current
      if (current < 0) return
      list.scrollTop = revealScrollTop(list.scrollTop, list.clientHeight, current)
    }
    setScrollTop(list.scrollTop)
  }, [current, count, listSize.height, listRef])

  const { onKeyDown: onListKeyDown } = useRowFocus(listRef, {
    rowHeight: ROW_HEIGHT_PX,
    count,
    buttonSelector: ROW_BUTTON,
    rangeStart: range.start,
    rangeEnd: range.end
  })

  return (
    <div className={`flex h-full w-80 flex-col ${closing ? 'animate-panel-out' : 'animate-panel-in'}`}>
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border pr-2 pl-4">
        <h2 data-numbers="" className="truncate text-base font-extrabold text-text tabular-nums">
          {hasQuery ? `Search results (${count.toLocaleString('en-US')})` : 'Search results'}
        </h2>
        <IconButton
          label="Close search results"
          onClick={() => {
            closeResultsList()
            // Back to the box's input, where the reader came from.
            openSearch()
          }}
        >
          <X aria-hidden="true" className="size-5" />
        </IconButton>
      </div>
      <div
        ref={listRef}
        className="min-h-0 flex-1 overflow-y-auto"
        onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
        onKeyDown={onListKeyDown}
      >
        {!hasQuery && <p className="px-4 py-3 text-sm text-muted">Type in the search box to see results here.</p>}
        {status === 'none' && <p className="px-4 py-3 text-sm text-muted">No matches</p>}
        {status === 'scanned-only' && <p className="px-4 py-3 text-sm text-muted">{scannedOnly}</p>}
        {status === 'stopped' && <p className="px-4 py-3 text-sm text-text">{STOPPED_SENTENCE}</p>}
        {count > 0 && (
          <div role="list" aria-label="Search results" className="relative" style={{ height: `${count * ROW_HEIGHT_PX}px` }}>
            {matches.slice(range.start, range.end).map((match, i) => {
              const index = range.start + i
              return (
                <ResultRow
                  key={index}
                  match={match}
                  index={index}
                  count={count}
                  label={rowLabel(match.page, labels)}
                  current={index === current}
                />
              )
            })}
          </div>
        )}
        {capped && (
          <p className="px-4 py-3 text-sm text-muted">{`Showing the first ${MAX_MATCHES.toLocaleString('en-US')} matches.`}</p>
        )}
        {notes.length > 0 && <p className="px-4 py-3 text-xs text-muted">{notes.join(' ')}</p>}
      </div>
    </div>
  )
}

export function ResultsPanel(): React.JSX.Element | null {
  const sidePanel = usePanel((state) => state.sidePanel)
  const libraryShown = useStore(libraryStore, (state) => state.shown)
  const open = sidePanel === 'search'
  // As the other docks: kept for its slide-out; another panel taking the dock removes it at once.
  const [shown, setShown] = useState(open)
  if (open && !shown) setShown(true)
  if (sidePanel !== 'none' && sidePanel !== 'search' && shown) setShown(false)
  const closing = shown && !open
  useEffect(() => {
    if (!closing) return
    const timer = window.setTimeout(() => setShown(false), reducedMotion() ? 0 : SLIDE_MS)
    return () => window.clearTimeout(timer)
  }, [closing])

  // The wheel over the panel scrolls its list, never the book; Ctrl + wheel still reaches the zoom.
  const asideRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const element = asideRef.current
    if (element === null) return
    const onWheel = (event: WheelEvent): void => {
      if (!event.ctrlKey) event.stopPropagation()
    }
    element.addEventListener('wheel', onWheel)
    return () => element.removeEventListener('wheel', onWheel)
  }, [shown, libraryShown])

  // The library covers the book, and the search box with it.
  if (!shown || libraryShown) return null

  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>): void => {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    // Also keeps F-041 in fullscreen and leaves a page selection for the next Escape.
    event.preventDefault()
    panelStore.getState().setSidePanel('none')
    openSearch()
  }

  return (
    <aside
      ref={asideRef}
      data-testid="search-results"
      aria-label="Search results"
      inert={closing}
      className={ASIDE_CLASSES}
      onKeyDown={onKeyDown}
    >
      <PanelContent closing={closing} />
    </aside>
  )
}
