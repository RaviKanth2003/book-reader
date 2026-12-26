// F-049: the search result list, in F-010's dock: one row per F-014 match, in page order. A click or
// Enter makes a row the current match; the store's jumpSeq does the jump (no second jump here).
//
// The dock holds search-panel.tsx, the one Search panel (F-063), and the rows are `ResultsList`'s.
// Escape in the panel gives the field the focus.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import { DOCK_CLASSES } from '../../components/ui/dock'
import { rowLabel } from '../../lib/highlight-order'
import { revealScrollTop, visibleRange } from '../../lib/panel-window'
import type { SearchMatch } from '../../lib/search-runner'
import { MAX_MATCHES } from '../../lib/search-text'
import { useOpenBook } from '../../stores/open-book-store'
import { useElementSize } from '../book-spread/use-element-size'
import { usePanel } from '../highlights-panel'
import { useRowFocus } from '../highlights-panel/use-row-focus'
import { libraryStore } from '../library'
import { usePageLabels } from '../navigation/use-page-labels'
import { publishListLabels, searchStore, useSearch } from './index'
import { SEARCH_BOX_ID } from './search-button'
import { SearchPanel } from './search-panel'

const SLIDE_MS = 200
const ROW_BUTTON = '[data-testid="search-result-button"]'

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

interface ResultRowProps {
  match: SearchMatch
  index: number
  count: number
  label: string
  /** The page's own label alone, which the row shows. */
  shortLabel: string
  current: boolean
  rowHeight: number
}

/** Page text is drawn as React text only: never as HTML. */
function ResultRow({ match, index, count, label, shortLabel, current, rowHeight }: ResultRowProps): React.JSX.Element {
  const { before, match: found, after } = match.snippet
  return (
    <div
      role="listitem"
      aria-setsize={count}
      aria-posinset={index + 1}
      data-row-index={index}
      data-search-row=""
      className="absolute"
      style={{ top: `${index * rowHeight}px` }}
    >
      <button
        type="button"
        data-testid="search-result-button"
        aria-current={current ? 'true' : undefined}
        title={label}
        onClick={() => searchStore.getState().setCurrent(index)}
      >
        <span aria-hidden="true" data-numbers="" data-search-page="">{shortLabel}</span>
        <span className="sr-only">{label}</span>
        <span dir="auto" data-search-snippet="" className="line-clamp-2">
          {before}
          <mark>{found}</mark>
          {after}
        </span>
      </button>
    </div>
  )
}

interface ResultsListProps {
  rowHeight: number
  /** Sentences above the rows. */
  children?: React.ReactNode
  /** Sentences under the rows and the capped line. */
  after?: React.ReactNode
}

/** The windowed result rows in their scroll view, with F-014's capped line. */
export function ResultsList({ rowHeight, children, after }: ResultsListProps): React.JSX.Element {
  const doc = useOpenBook((state) => state.document)
  const matches = useSearch((state) => state.matches)
  const current = useSearch((state) => state.current)
  const capped = useSearch((state) => state.capped)
  const labels = usePageLabels(doc) ?? null
  const count = matches.length

  useLayoutEffect(() => publishListLabels(labels), [labels])

  // Windowing, as F-010's list.
  const [listRef, listSize] = useElementSize<HTMLDivElement>()
  const [scrollTop, setScrollTop] = useState(0)
  const range = visibleRange(scrollTop, listSize.height, count, rowHeight)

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
      list.scrollTop = revealScrollTop(list.scrollTop, list.clientHeight, current, rowHeight)
    }
    setScrollTop(list.scrollTop)
  }, [current, count, listSize.height, listRef, rowHeight])

  const { onKeyDown: onListKeyDown } = useRowFocus(listRef, {
    rowHeight,
    count,
    buttonSelector: ROW_BUTTON,
    rangeStart: range.start,
    rangeEnd: range.end
  })

  return (
    <div
      ref={listRef}
      data-search-list=""
      className="min-h-0 flex-1 overflow-y-auto"
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
      onKeyDown={onListKeyDown}
    >
      {children}
      {count > 0 && (
        <div role="list" aria-label="Search results" className="relative" style={{ height: `${count * rowHeight}px` }}>
          {matches.slice(range.start, range.end).map((match, i) => {
            const index = range.start + i
            return (
              <ResultRow
                key={index}
                match={match}
                index={index}
                count={count}
                label={rowLabel(match.page, labels)}
                shortLabel={labels?.[match.page - 1] ?? String(match.page)}
                current={index === current}
                rowHeight={rowHeight}
              />
            )
          })}
        </div>
      )}
      {capped && (
        <p className="px-4 py-3 text-sm text-muted">{`Showing the first ${MAX_MATCHES.toLocaleString('en-US')} matches.`}</p>
      )}
      {after}
    </div>
  )
}

export function ResultsPanel(): React.JSX.Element | null {
  const sidePanel = usePanel((state) => state.sidePanel)
  const libraryShown = useStore(libraryStore, (state) => state.shown)
  // F-063: this panel is the whole search: field, count, notes and results.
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
    event.currentTarget.querySelector('input')?.focus()
  }

  return (
    <aside
      ref={asideRef}
      data-testid="search-results"
      id={SEARCH_BOX_ID}
      aria-label="Search"
      inert={closing}
      data-dock=""
      className={DOCK_CLASSES}
      onKeyDown={onKeyDown}
    >
      <SearchPanel closing={closing} />
    </aside>
  )
}
