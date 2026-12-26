// F-039: the bookmarks panel, in F-010's dock: rows in page order, a click jumps, a row's button
// removes. Escape with the focus in the panel closes it and gives the toolbar button the focus.
//
//   ┌ Bookmarks (2) ──────────── X ┐
//   │ i · page 2              [bin] │
//   │ 3 · page 6              [bin] │
//   states: loading (shimmer after 300 ms), empty
import { Bookmark, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { DOCK_CLASSES } from '../../components/ui/dock'
import { IconButton } from '../../components/ui/icon-button'
import { PanelCount } from '../../components/ui/panel-count'
import { rowLabel } from '../../lib/highlight-order'
import { useOpenBook } from '../../stores/open-book-store'
import { isNarrowWindow } from '../../stores/panel-store'
import { panelStore, usePanel } from '../highlights-panel'
import { useRowFocus } from '../highlights-panel/use-row-focus'
import { libraryStore } from '../library'
import { jumpToPage, useShownPages } from '../navigation/jump-app'
import { usePageLabels } from '../navigation/use-page-labels'
import { BOOKMARKS_PANEL_ID, bookmarksButtonRef } from './bookmarks-button'
import { bookmarksLoadingSince, bookmarksStore, publishBookmarkRows, useBookmarks } from './index'
import { READ_ONLY_TITLE } from './ribbon-button'

export const EMPTY_SENTENCE = "No bookmarks yet. Press B to mark the page you're on."
const ROW_HEIGHT = 40
/** F-063: a Margin row (44 px) and the 4 px gap under it; styles.css sizes it. */
const MARGIN_ROW_PITCH = 48
const SHIMMER_AFTER_MS = 300
const SLIDE_MS = 200

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function closeAndFocusButton(): void {
  panelStore.getState().setSidePanel('none')
  bookmarksButtonRef.current?.focus()
}

function jumpTo(page: number): void {
  // Over the library the jump would be out of sight: the library closes first.
  if (libraryStore.getState().shown) libraryStore.getState().hide()
  jumpToPage(page, 'bookmark')
  // A narrow window shows the panel over the page: choosing a row closes it (ADV-07).
  if (isNarrowWindow()) closeAndFocusButton()
}

function PanelContent({ closing }: { closing: boolean }): React.JSX.Element {
  const doc = useOpenBook((state) => state.document)
  const status = useBookmarks((state) => state.status)
  const readOnly = useBookmarks((state) => state.readOnly)
  const bookmarkPages = useBookmarks((state) => state.bookmarkPages)
  const shownPages = useShownPages()
  const labels = usePageLabels(doc)
  const waiting = status === 'loading' || labels === undefined

  const rows = useMemo(
    () =>
      status === 'loading' || labels === undefined
        ? []
        : bookmarkPages.map((page) => ({
            page,
            label: rowLabel(page, labels),
            current: shownPages.includes(page)
          })),
    [status, labels, bookmarkPages, shownPages]
  )

  // The test hook's rows: the open panel's, [] once it closes.
  useEffect(() => {
    if (closing) return
    publishBookmarkRows(rows)
    return () => publishBookmarkRows([])
  }, [rows, closing])

  const listRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const { focusRow, onKeyDown: onListKeyDown } = useRowFocus(listRef, {
    rowHeight: MARGIN_ROW_PITCH,
    count: rows.length,
    buttonSelector: '[data-testid="bookmarks-row-button"]',
    rangeStart: 0,
    rangeEnd: rows.length
  })
  // The first current row (else the first row, else the close button) takes the focus on open.
  const initialFocus = useRef(false)
  useEffect(() => {
    if (closing || initialFocus.current || waiting) return
    initialFocus.current = true
    if (rows.length === 0) closeRef.current?.focus()
    else focusRow(Math.max(0, rows.findIndex((row) => row.current)))
  }, [closing, waiting, rows, focusRow])

  /** After the save: the same place in the list, else the row before, else the close button. */
  const removeRow = async (page: number, index: number): Promise<void> => {
    await bookmarksStore.getState().remove(page)
    const left = bookmarksStore.getState().bookmarkPages.length
    if (left === 0) closeRef.current?.focus()
    else focusRow(Math.min(index, left - 1))
  }

  // Shimmer: 300 ms after the load started, not after the panel's opening.
  const [shimmerFor, setShimmerFor] = useState<number | null>(null)
  const since = bookmarksLoadingSince()
  useEffect(() => {
    if (!waiting) return
    const wait = Math.max(0, SHIMMER_AFTER_MS - (performance.now() - since))
    const timer = window.setTimeout(() => setShimmerFor(since), wait)
    return () => window.clearTimeout(timer)
  }, [waiting, since])
  const shimmer = waiting && shimmerFor === since

  return (
    <div className={`flex h-full w-80 flex-col ${closing ? 'animate-panel-out' : 'animate-panel-in'}`}>
      <div data-panel-header="" className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border pr-2 pl-4">
        <h2 className="truncate text-base font-extrabold text-text">
          Bookmarks{!waiting && <> <PanelCount count={`${rows.length}`} /></>}
        </h2>
        <IconButton ref={closeRef} label="Close bookmarks" onClick={closeAndFocusButton}>
          <X aria-hidden="true" className="size-5" />
        </IconButton>
      </div>
      {!waiting && rows.length === 0 && (
        <div data-testid="bookmarks-empty" className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          <Bookmark aria-hidden="true" className="size-8 text-accent" />
          <p className="text-sm text-muted">{EMPTY_SENTENCE}</p>
        </div>
      )}
      {shimmer && (
        <div aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              data-testid="bookmarks-shimmer"
              className="flex items-center px-4"
              style={{ height: `${ROW_HEIGHT}px` }}
            >
              <div className="h-4 animate-pulse rounded-sm bg-surface-raised" style={{ width: `${70 - i * 15}%` }} />
            </div>
          ))}
        </div>
      )}
      <div ref={listRef} data-bookmark-list="" className="min-h-0 flex-1 overflow-y-auto" onKeyDown={onListKeyDown}>
        {rows.map((row, index) => (
          <div
            key={row.page}
            data-testid="bookmarks-row"
            data-page={row.page}
            data-row-index={index}
            className={`group flex items-center gap-1 pr-2 hover:bg-accent-soft ${row.current ? 'bg-accent-soft' : ''}`}
          >
            <Bookmark aria-hidden="true" className="size-5 shrink-0 text-text" />
            <button
              type="button"
              data-testid="bookmarks-row-button"
              title={row.label}
              aria-current={row.current ? 'true' : undefined}
              className="h-full min-w-0 flex-1 cursor-pointer truncate px-4 text-left text-sm text-text tabular-nums focus-visible:bg-accent-soft focus-visible:-outline-offset-2"
              onClick={() => jumpTo(row.page)}
            >
              {row.label}
            </button>
            <IconButton
              data-testid="bookmarks-delete"
              label="Remove bookmark"
              tooltip={readOnly ? READ_ONLY_TITLE : undefined}
              size="sm"
              disabled={readOnly}
              className="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 disabled:group-focus-within:opacity-50 disabled:group-hover:opacity-50"
              onClick={() => void removeRow(row.page, index)}
            >
              <X aria-hidden="true" className="size-5" />
            </IconButton>
          </div>
        ))}
      </div>
    </div>
  )
}

export function BookmarksPanel(): React.JSX.Element | null {
  const sidePanel = usePanel((state) => state.sidePanel)
  const open = sidePanel === 'bookmarks'
  // As F-013's panel: kept for its slide-out; another panel taking the dock removes it at once.
  const [shown, setShown] = useState(open)
  if (open && !shown) setShown(true)
  if (sidePanel !== 'none' && sidePanel !== 'bookmarks' && shown) setShown(false)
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
  }, [shown])

  if (!shown) return null

  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>): void => {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    event.preventDefault()
    closeAndFocusButton()
  }

  return (
    <aside
      ref={asideRef}
      id={BOOKMARKS_PANEL_ID}
      data-testid="bookmarks-panel"
      aria-label="Bookmarks"
      inert={closing}
      data-dock=""
      className={DOCK_CLASSES}
      onKeyDown={onKeyDown}
    >
      <PanelContent closing={closing} />
    </aside>
  )
}
