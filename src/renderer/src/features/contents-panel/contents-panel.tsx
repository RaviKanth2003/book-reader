// The contents panel (F-013): docked on the right in F-010's dock, 320 px, not modal. It lists the
// open book's outline, marks the entry that holds the current page, and jumps on a click.
//
//   ┌ Contents ───────────────── X ┐   header and close button
//   │ v Part One               1    │   rows: chevron, title, page label (36 px, windowed)
//   │     Chapter 1 Lantern    1    │   click / Enter: jump (AC-2)
//   states: loading (6 shimmer rows after 300 ms), empty, error
//
// The outline is asked for when the panel opens for a book. Escape with the focus in the panel
// closes it and gives the toolbar button the focus.
import { ListTree, TriangleAlert, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { warn } from '../../app-log'
import { IconButton } from '../../components/ui/icon-button'
import { currentEntryId, flattenOutline } from '../../lib/outline'
import { OVERSCAN_ROWS, visibleRange } from '../../lib/panel-window'
import { isNarrowWindow } from '../../stores/panel-store'
import type { PdfDocument } from '../../pdf'
import { useOpenBook } from '../../stores/open-book-store'
import { useElementSize } from '../book-spread/use-element-size'
import { panelStore, usePanel } from '../highlights-panel'
import { useRowFocus } from '../highlights-panel/use-row-focus'
import { loadPageLabels } from '../navigation/load-page-labels'
import { CONTENTS_PANEL_ID } from './contents-button'
import { ContentsRows, ROW_HEIGHT, type ContentsRowData } from './contents-rows'
import { contentsButtonRef, jumpTo, publishContentsRows, requestOutline, toggleCollapsed, useContents } from './index'

export const EMPTY_SENTENCE = 'This book has no table of contents.'
/** AC-3: the shimmer shows only once the outline has been loading this long. */
const SHIMMER_AFTER_MS = 300
const SLIDE_MS = 200
/** Docked beside the page; below 900 px it lies over the page's right edge (ADV-07). */
const ASIDE_CLASSES =
  'relative w-80 shrink-0 overflow-hidden border-l border-border bg-surface max-[899px]:absolute max-[899px]:inset-y-0 max-[899px]:right-0 max-[899px]:z-20 max-[899px]:max-w-full max-[899px]:shadow-page'

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function closeAndFocusButton(): void {
  panelStore.getState().setSidePanel('none')
  contentsButtonRef.current?.focus()
}

/** The book's page labels once read: undefined while loading, null when the book has none. */
function useLabels(doc: PdfDocument | null): readonly string[] | null | undefined {
  const [state, setState] = useState<{ doc: PdfDocument; labels: readonly string[] | null } | null>(null)
  useEffect(() => {
    if (doc === null) return
    let active = true
    void loadPageLabels(doc, warn).then((labels) => {
      if (active) setState({ doc, labels })
    })
    return () => {
      active = false
    }
  }, [doc])
  return state !== null && state.doc === doc ? state.labels : undefined
}

/** The row shown for `id`: itself, else its closest visible ancestor (id path prefix). */
function visibleAncestor(id: string | null, visible: ReadonlySet<string>): string | null {
  let at = id
  while (at !== null && !visible.has(at)) {
    const cut = at.lastIndexOf('.')
    at = cut === -1 ? null : at.slice(0, cut)
  }
  return at
}

function PanelContent({ closing }: { closing: boolean }): React.JSX.Element {
  const doc = useOpenBook((state) => state.document)
  const fileName = useOpenBook((state) => state.book?.fileName ?? '')
  const currentPage = useOpenBook((state) => state.book?.currentPage ?? 0)
  const loadedDoc = useContents((state) => state.document)
  const status = useContents((state) => state.status)
  const entries = useContents((state) => state.entries)
  const since = useContents((state) => state.since)
  const collapsed = useContents((state) => state.collapsed)
  const labels = useLabels(doc)

  // The outline is read the first time the panel opens for this book.
  useEffect(() => {
    if (doc !== null) requestOutline(doc)
  }, [doc])
  const mine = doc !== null && loadedDoc === doc

  const rows = useMemo((): ContentsRowData[] => {
    if (!mine || status !== 'ok' || labels === undefined) return []
    const visible = flattenOutline(entries, collapsed)
    const everything = flattenOutline(entries, new Set())
    const current = visibleAncestor(currentEntryId(everything, currentPage), new Set(visible.map((row) => row.id)))
    return visible.map((row) => ({
      ...row,
      label: row.target.kind === 'page' ? (labels?.[row.target.page - 1] ?? String(row.target.page)) : '',
      current: row.id === current
    }))
  }, [mine, status, labels, entries, collapsed, currentPage])

  // The test hook's rows: the open panel's, [] once it closes.
  useEffect(() => {
    if (closing) return
    publishContentsRows(
      rows.map((row) => ({
        title: row.title,
        level: row.level,
        label: row.label,
        current: row.current,
        disabled: row.target.kind === 'none'
      }))
    )
    return () => publishContentsRows([])
  }, [rows, closing])

  // Windowing.
  const [listRef, listSize] = useElementSize<HTMLDivElement>()
  const [scrollTop, setScrollTop] = useState(0)
  const range = visibleRange(scrollTop, listSize.height, rows.length, ROW_HEIGHT, OVERSCAN_ROWS)

  // The current entry is scrolled into view once, when the rows first appear.
  const scrolled = useRef(false)
  useEffect(() => {
    const list = listRef.current
    if (scrolled.current || rows.length === 0 || list === null || list.clientHeight === 0) return
    scrolled.current = true
    const index = rows.findIndex((row) => row.current)
    if (index === -1) return
    list.scrollTop = Math.max(0, index * ROW_HEIGHT - list.clientHeight / 2)
  }, [rows, listSize.height, listRef])

  // Keyboard (ADV-03): the current row (else the first) takes the focus once the rows first appear,
  // Up / Down / Home / End move between rows. Empty and error states focus the close button, so
  // Escape works there too.
  const closeRef = useRef<HTMLButtonElement>(null)
  const { focusRow, onKeyDown: onListKeyDown } = useRowFocus(listRef, {
    rowHeight: ROW_HEIGHT,
    count: rows.length,
    buttonSelector: '[data-testid="contents-row-button"]',
    rangeStart: range.start,
    rangeEnd: range.end
  })
  const initialFocus = useRef(false)
  const settled = mine && (status === 'error' || (status === 'ok' && labels !== undefined))
  useEffect(() => {
    if (closing || initialFocus.current || !settled || listSize.height === 0) return
    initialFocus.current = true
    if (rows.length === 0) {
      closeRef.current?.focus()
      return
    }
    focusRow(Math.max(0, rows.findIndex((row) => row.current)))
  }, [closing, settled, rows, listSize.height, focusRow])

  // Shimmer: 300 ms after the request, not after the panel's opening.
  const [shimmerFor, setShimmerFor] = useState<number | null>(null)
  const waiting = !mine || status === 'loading' || status === 'idle'
  useEffect(() => {
    if (!mine || status !== 'loading') return
    const wait = Math.max(0, SHIMMER_AFTER_MS - (performance.now() - since))
    const timer = window.setTimeout(() => setShimmerFor(since), wait)
    return () => window.clearTimeout(timer)
  }, [mine, status, since])
  const shimmer = waiting && mine && shimmerFor === since

  const failed = mine && status === 'error'
  const empty = mine && status === 'ok' && entries.length === 0

  return (
    <div className={`flex h-full w-80 flex-col ${closing ? 'animate-panel-out' : 'animate-panel-in'}`}>
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border pr-2 pl-4">
        <h2 className="truncate text-base font-extrabold text-text">Contents</h2>
        <IconButton ref={closeRef} label="Close contents" onClick={closeAndFocusButton}>
          <X aria-hidden="true" className="size-5" />
        </IconButton>
      </div>
      {empty && (
        <div data-testid="contents-empty" className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          <ListTree aria-hidden="true" className="size-8 text-accent" />
          <p className="text-sm text-muted">{EMPTY_SENTENCE}</p>
        </div>
      )}
      {failed && (
        <div data-testid="contents-error" className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          <TriangleAlert aria-hidden="true" className="size-8 text-danger" />
          <p className="text-sm text-text">{`Couldn't read the table of contents of "${fileName}".`}</p>
        </div>
      )}
      {shimmer && (
        <div aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              data-testid="contents-shimmer"
              className="flex items-center px-4"
              style={{ height: `${ROW_HEIGHT}px` }}
            >
              <div className="h-4 animate-pulse rounded-sm bg-surface-raised" style={{ width: `${85 - (i % 3) * 20}%` }} />
            </div>
          ))}
        </div>
      )}
      <div
        ref={listRef}
        data-testid="contents-list"
        className="min-h-0 flex-1 overflow-y-auto"
        onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
        onKeyDown={onListKeyDown}
      >
        {rows.length > 0 && (
          <ContentsRows
            rows={rows}
            range={range}
            onJump={(row) => {
              jumpTo(row.target)
              // A narrow window shows the panel over the page: choosing an entry closes it (ADV-07).
              if (row.target.kind === 'page' && isNarrowWindow()) closeAndFocusButton()
            }}
            onToggle={toggleCollapsed}
          />
        )}
      </div>
    </div>
  )
}

export function ContentsPanel(): React.JSX.Element | null {
  const sidePanel = usePanel((state) => state.sidePanel)
  const open = sidePanel === 'contents'
  // Closing keeps the panel for its slide-out ("adjust state when props change"), then unmounts it;
  // another panel taking the dock removes it at once, so two docks are never side by side.
  const [shown, setShown] = useState(open)
  if (open && !shown) setShown(true)
  if (sidePanel === 'highlights' && shown) setShown(false)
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
      id={CONTENTS_PANEL_ID}
      data-testid="contents-panel"
      aria-label="Contents"
      inert={closing}
      className={ASIDE_CLASSES}
      onKeyDown={onKeyDown}
    >
      <PanelContent closing={closing} />
    </aside>
  )
}
