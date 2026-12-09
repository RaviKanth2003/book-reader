// The highlights panel (F-010): docked on the right of the reading area, 320 px, not modal (it
// never sets modalOpen, so page keys, the wheel, zoom and Ctrl+G keep working). It lists the open
// book's highlights in page order and follows the highlights store live.
//
//   ┌ Highlights (3) ─────────── X ┐   header: the count once loaded; the close button
//   │ xii · page 13                 │   rows: page text over the snippet (2 lines) or the area line
//   │ A short sentence…       Trash │         click / Enter: jump (AC-2); Trash: delete (AC-3)
//   ├───────────────────────────────┤
//   states: loading (3 shimmer rows after 300 ms), empty, changed file (AC-4), load failed
//
// The wrapper takes its 320 px at once, so the spread refits once; only the inner content slides
// (200 ms, none with reduced motion). Escape with the focus in the panel: F-008 deselects first
// (its window listener); with nothing selected the panel closes and the toolbar button gets the
// focus (AC-2, AC-6).
import { Download, Highlighter, TriangleAlert, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { IconButton } from '../../components/ui/icon-button'
import { EXPORT_DISABLED_TOOLTIP, EXPORT_LABEL } from '../../lib/export-messages'
import { focusAfterDelete } from '../../lib/highlight-order'
import { panelChangedMessage, panelLoadFailedMessage } from '../../lib/highlight-messages'
import { ROW_HEIGHT_PX, visibleRange } from '../../lib/panel-window'
import { useOpenBook } from '../../stores/open-book-store'
import { useElementSize } from '../book-spread/use-element-size'
import { highlightDeleter, highlightsStore, useHighlights } from '../highlights'
import { exportHighlightsFlow, useExporting } from '../highlights/export'
import { PANEL_ID } from './highlights-button'
import { highlightJumper, highlightsButtonRef, highlightsLoadingSince, panelStore, publishRows, usePanel } from './index'
import { PanelRows } from './panel-rows'
import { useRowFocus } from './use-row-focus'
import { usePanelRows } from './use-panel-rows'

export const EMPTY_SENTENCE = 'No highlights yet. Select text or drag a box on a page, then press Highlight.'
/** AC-4: the shimmer shows only once the highlights have been loading this long. */
const SHIMMER_AFTER_MS = 300
const SLIDE_MS = 200
/** Docked beside the page; below 900 px it lies over the page's right edge (ADV-07). */
const ASIDE_CLASSES =
  'relative w-80 shrink-0 overflow-hidden border-l border-border bg-surface max-[899px]:absolute max-[899px]:inset-y-0 max-[899px]:right-0 max-[899px]:z-20 max-[899px]:max-w-full max-[899px]:shadow-page'
const NO_HIGHLIGHTS: never[] = []

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** After a delete from a row: where the focus goes once the row is gone (AC-3). */
interface PendingFocus {
  deletedId: string
  target: string | 'close'
}

function closePanelAndFocusButton(): void {
  panelStore.getState().setSidePanel('none')
  highlightsButtonRef.current?.focus()
}

function PanelContent({ closing }: { closing: boolean }): React.JSX.Element {
  const doc = useOpenBook((state) => state.document)
  const fileName = useOpenBook((state) => state.book?.fileName ?? null)
  const status = useHighlights((state) => state.status)
  const highlights = useHighlights((state) => state.highlights)
  const hiddenCount = useHighlights((state) => state.hiddenCount)
  const readOnly = useHighlights((state) => state.readOnly)
  const selectedId = useHighlights((state) => state.selectedId)
  const loaded = status === 'ok' || status === 'changed'
  const rows = usePanelRows(doc, loaded ? highlights : NO_HIGHLIGHTS)

  // The test hook's rows: the open panel's, [] once it closes.
  useEffect(() => {
    if (closing) return
    publishRows(rows)
    return () => publishRows([])
  }, [rows, closing])

  // Windowing (AC-6).
  const [listRef, listSize] = useElementSize<HTMLDivElement>()
  const [scrollTop, setScrollTop] = useState(0)
  const range = visibleRange(scrollTop, listSize.height, rows.length)

  // AC-4: the shimmer once the highlights have been loading for 300 ms (counted from the load's
  // start, not from the panel's opening).
  const [shimmerFor, setShimmerFor] = useState<number | null>(null)
  const loadingSince = status === 'loading' ? highlightsLoadingSince() : null
  useEffect(() => {
    if (loadingSince === null) return
    const wait = Math.max(0, SHIMMER_AFTER_MS - (performance.now() - loadingSince))
    const timer = window.setTimeout(() => setShimmerFor(loadingSince), wait)
    return () => window.clearTimeout(timer)
  }, [loadingSince])
  const shimmer = loadingSince !== null && shimmerFor === loadingSince

  // AC-3: the focus after a delete, once the deleted row has left the list.
  const closeRef = useRef<HTMLButtonElement>(null)
  const pendingFocus = useRef<PendingFocus | null>(null)
  useEffect(() => {
    const pending = pendingFocus.current
    if (pending === null || rows.some((row) => row.id === pending.deletedId)) return
    if (pending.target === 'close') {
      pendingFocus.current = null
      closeRef.current?.focus()
      return
    }
    const index = rows.findIndex((row) => row.id === pending.target)
    const list = listRef.current
    if (index === -1 || list === null) {
      pendingFocus.current = null
      return
    }
    const button = list.querySelector<HTMLButtonElement>(
      `[data-testid="panel-row"][data-highlight-id="${pending.target}"] [data-testid="panel-row-button"]`
    )
    if (button !== null) {
      pendingFocus.current = null
      button.focus()
      return
    }
    // Not mounted: scroll it into the window; the render after the scroll focuses it.
    list.scrollTop = Math.max(0, index * ROW_HEIGHT_PX - list.clientHeight / 2)
  }, [rows, range.start, range.end, listRef])

  const onDelete = (id: string): void => {
    pendingFocus.current = { deletedId: id, target: focusAfterDelete(rows.map((row) => row.id), id) }
    highlightDeleter.deleteHighlight(id).catch(() => {
      // The store's toast explains; the row stays and the focus doesn't move.
      if (pendingFocus.current?.deletedId === id) pendingFocus.current = null
    })
  }

  // Keyboard (ADV-03): the selected row (else the first) takes the focus once the rows first appear;
  // Up / Down / Home / End move between rows.
  const { focusRow, onKeyDown: onListKeyDown } = useRowFocus(listRef, {
    rowHeight: ROW_HEIGHT_PX,
    count: rows.length,
    buttonSelector: '[data-testid="panel-row-button"]',
    rangeStart: range.start,
    rangeEnd: range.end
  })
  const initialFocus = useRef(false)
  useEffect(() => {
    if (closing || initialFocus.current || status !== 'ok' || listSize.height === 0) return
    initialFocus.current = true
    if (rows.length === 0) {
      closeRef.current?.focus()
      return
    }
    focusRow(Math.max(0, rows.findIndex((row) => selectedId !== null && row.ids.includes(selectedId))))
  }, [closing, status, rows, selectedId, listSize.height, focusRow])

  const exporting = useExporting()
  const canExport = status === 'ok' && rows.length > 0
  const title = loaded ? `Highlights (${rows.length})` : 'Highlights'

  return (
    <div className={`flex h-full w-80 flex-col ${closing ? 'animate-panel-out' : 'animate-panel-in'}`}>
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border pr-2 pl-4">
        <h2 className="truncate text-base font-extrabold text-text tabular-nums">{title}</h2>
        <div className="flex shrink-0 items-center gap-2">
        <IconButton
          label={EXPORT_LABEL}
          className="disabled:opacity-50"
          tooltip={canExport ? undefined : EXPORT_DISABLED_TOOLTIP}
          disabled={!canExport || exporting}
          onClick={() => void exportHighlightsFlow()}
        >
          <Download aria-hidden="true" className="size-5" />
        </IconButton>
        <IconButton ref={closeRef} label="Close highlights" onClick={closePanelAndFocusButton}>
          <X aria-hidden="true" className="size-5" />
        </IconButton>
        </div>
      </div>
      {status === 'changed' && (
        <div data-testid="panel-changed" className="flex shrink-0 items-start gap-3 border-b border-border p-4">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning" />
          <p className="text-sm text-text">{panelChangedMessage(hiddenCount)}</p>
        </div>
      )}
      {status === 'ok' && rows.length === 0 && (
        <div data-testid="panel-empty" className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          <Highlighter aria-hidden="true" className="size-8 text-accent" />
          <p className="text-sm text-muted">{EMPTY_SENTENCE}</p>
        </div>
      )}
      {status === 'none' && fileName !== null && (
        <div data-testid="panel-error" className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          <TriangleAlert aria-hidden="true" className="size-8 text-danger" />
          <p className="text-sm text-text">{panelLoadFailedMessage(fileName)}</p>
        </div>
      )}
      {shimmer && (
        <div aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              data-testid="panel-shimmer"
              className="flex flex-col justify-center gap-2 border-b border-border px-4"
              style={{ height: `${ROW_HEIGHT_PX}px` }}
            >
              <div className="h-3 w-1/3 animate-pulse rounded-sm bg-surface-raised" />
              <div className="h-4 w-5/6 animate-pulse rounded-sm bg-surface-raised" />
            </div>
          ))}
        </div>
      )}
      <div
        ref={listRef}
        data-testid="panel-list"
        className="min-h-0 flex-1 overflow-y-auto"
        onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
        onKeyDown={onListKeyDown}
      >
        {rows.length > 0 && (
          <PanelRows
            rows={rows}
            range={range}
            selectedId={selectedId}
            readOnly={readOnly}
            onJump={(id) => highlightJumper.jump(id)}
            onDelete={onDelete}
          />
        )}
      </div>
    </div>
  )
}

export function HighlightsPanel(): React.JSX.Element | null {
  const sidePanel = usePanel((state) => state.sidePanel)
  const open = sidePanel === 'highlights'
  // Closing keeps the panel for its slide-out ("adjust state when props change"), then unmounts it;
  // the contents panel (F-013) taking the dock removes it at once, so two docks are never side by side.
  const [shown, setShown] = useState(open)
  if (open && !shown) setShown(true)
  if (sidePanel === 'contents' && shown) setShown(false)
  const closing = shown && !open
  useEffect(() => {
    if (!closing) return
    const timer = window.setTimeout(() => setShown(false), reducedMotion() ? 0 : SLIDE_MS)
    return () => window.clearTimeout(timer)
  }, [closing])

  // The wheel over the panel scrolls its list, never the book (F-004's window listener would turn
  // the page); Ctrl + wheel still reaches the app's zoom (and never Chromium's).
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
    // A selection or a selected highlight: F-008's own Escape clears it first.
    const { selection, selectedId } = highlightsStore.getState()
    if (selection !== null || selectedId !== null) return
    event.preventDefault()
    closePanelAndFocusButton()
  }

  return (
    <aside
      ref={asideRef}
      id={PANEL_ID}
      data-testid="highlights-panel"
      aria-label="Highlights"
      inert={closing}
      className={ASIDE_CLASSES}
      onKeyDown={onKeyDown}
    >
      <PanelContent closing={closing} />
    </aside>
  )
}
