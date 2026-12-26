// The open book (F-003): the spread that contains the current page, laid out in the reading
// area, one PageCanvas per page. Below 900 px of reading-area width it shows one page at a time.
// It only reads `currentPage` (the open-book store owns it); resizing and changing the direction
// change what is derived from it, never the page itself. Navigation (F-004), which changes it,
// sits beside the reading area once the page sizes are known.
//
// F-024: the render window. The shown spread and 1 spread on each side are mounted; the
// neighbours are hidden (visibility: hidden, aria-hidden) and start rendering only once the shown
// spread has rendered or failed, so a page turn inside the window shows canvases already drawn.
// Pages that leave the window are unmounted (their canvas freed) and released in pdf/.
//
// F-006: zoom. Fit spread is F-003's layout (nothing scrolls). Fit width and a percent lay the
// spread out at a fixed scale (lib/zoom.ts); when it is larger than the reading area, the area
// becomes a scroll container:
//
//   book-view (scroll container; its client box is `area`)
//   +- content box: exactly `content` big, overflow: clip, so a larger hidden neighbour never
//      stretches the scroll range
//      +- the window's pages, each laid out for its own spread at the same zoom
//
// A new spread starts at its top and reading-start edge; a zoom or resize keeps the view's center.
//
// AC-8 (learner decision 2026-11-21, memory): above fit spread the render window is the shown
// spread only (lib/render-window renderRadiusForZoom) and PageCanvas caps each canvas at 16 MP.
// A turn then mounts pages with nothing drawn; each shows a copy of the drawing that was on screen
// in its slot (PageCanvas takeOverDrawing) until it renders, so the view never goes blank.
//
// F-032: above fit spread each shown page draws a backdrop (the whole page at 100% × dpr, at most
// 2 MP, never drawn again by a zoom step) and one detail canvas for the visible part at full device
// resolution, drawn from the view settled 100 ms after the last scroll, zoom, resize or turn.
import { TriangleAlert } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { warn } from '../../app-log'
import {
  neighboursMayRender,
  pageRequestKey,
  renderRadiusForZoom,
  RENDER_RADIUS,
  windowSpreadIndexes,
  type PageReport
} from '../../lib/render-window'
import { layoutBesideNotes, noteBounds, noteMarginsState } from '../../lib/note-margins'
import { layoutSpread, SPREAD_LAYOUT, type PlacedPage } from '../../lib/spread-layout'
import { computeSpreads, spreadIndexForPage, spreadModeFor, type Spread } from '../../lib/spreads'
import {
  CSS_PX_PER_POINT,
  fitWidthScale,
  layoutSpreadAtScale,
  overflowOf,
  percentToScale,
  referenceHeight,
  scaleToPercent,
  scrollKeepingCenter,
  scrollStartFor,
  type Overflow,
  type ScrollPosition,
  type Zoom
} from '../../lib/zoom'
import { releasePage, type PdfDocument, type Size } from '../../pdf'
import { useControls } from '../../stores/fullscreen-store'
import { useSettings } from '../themes'
import { marginNotesStore } from '../../stores/margin-notes-store'
import { marginNotesOf } from '../../stores/settings-store'
import { useReadingDirection } from '../../stores/reading-direction-store'
import { renderWindowStore } from '../../stores/render-window-store'
import { AreaTool, FloatingButtons, HighlightLayer, MarginSlips, TextLayer, useNoteForm } from '../highlights'
import { LinkLayer } from '../links'
import { OcrChip } from '../ocr/ocr-chip'
import { OcrTextLayer } from '../ocr/ocr-text-layer'
import { SearchLayer } from '../search/search-layer'
import { usePageLabels } from '../navigation/use-page-labels'
import { Navigation } from '../navigation/navigation'
import { PageCanvas } from '../page-canvas/page-canvas'
import { useDevicePixelRatio } from '../page-canvas/use-device-pixel-ratio'
import { loadPageSizes } from './load-page-sizes'
import { createPageReleaser, type PageReleaser } from './page-releaser'
import { useElementSize } from './use-element-size'
import { useSettledView } from './use-settled-view'
import { useZoom, zoomStore } from '../zoom'

/**
 * The page sizes of one document. `view` changes with the document, so the canvases (keyed on
 * it) are new elements for every book, never the previous book's.
 */
interface SizesState {
  doc: PdfDocument
  view: number
  /** 'pending' until known; null when they can't be read. */
  sizes: Size[] | null | 'pending'
}

const NO_SIZES: Size[] = []
const NO_PAGES: readonly number[] = []

const samePages = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every((page, i) => page === b[i])

/** F-024: the page canvases' latest reports, for one document (`view`). */
interface ReportsState {
  view: number
  reports: ReadonlyMap<number, PageReport>
}
const NO_REPORTS: ReadonlyMap<number, PageReport> = new Map()

const FITS: Overflow = { x: false, y: false }
const FIT_SPREAD: Zoom = { mode: 'fit-spread' }

/**
 * AC-8: the shown spread and the one shown before it (same document), so a page mounted on a turn
 * knows whose drawing was in its slot.
 */
interface ShownState {
  view: number
  index: number
  pages: readonly number[]
  previous: readonly number[]
}

interface ZoomedLayout {
  pages: PlacedPage[]
  /** The scroll content size: the area itself in fit spread. */
  content: Size
  /** The effective percent, rounded; null when nothing could be laid out. */
  percent: number | null
}

/**
 * One spread at the current zoom (F-006): F-003's layout in fit spread, else at a fixed scale.
 * `noteMargins` (F-065, only in fit spread): the pages leave 180 px of the area free on each side.
 */
function layoutAtZoom(
  spread: Spread,
  sizes: readonly Size[],
  area: Size,
  zoom: Zoom,
  noteMargins = false
): ZoomedLayout {
  const reference = referenceHeight(spread, sizes)
  if (zoom.mode === 'fit-spread') {
    const pages = (noteMargins ? layoutBesideNotes : layoutSpread)(spread, sizes, area, SPREAD_LAYOUT)
    const height = pages[0]?.height ?? 0
    const percent = height > 0 && reference > 0 ? Math.round(scaleToPercent(height / reference)) : null
    return { pages, content: area, percent }
  }
  const scale =
    zoom.mode === 'percent' ? percentToScale(zoom.percent) : fitWidthScale(spread, sizes, area, SPREAD_LAYOUT)
  const { pages, content } = layoutSpreadAtScale(spread, sizes, scale, area, SPREAD_LAYOUT)
  const percent = (pages[0]?.height ?? 0) > 0 ? Math.round(scaleToPercent(scale)) : null
  return { pages, content, percent }
}

export function BookView({ doc, currentPage }: { doc: PdfDocument; currentPage: number }): React.JSX.Element {
  const [areaRef, area] = useElementSize<HTMLDivElement>()
  const direction = useReadingDirection((state) => state.direction)
  const zoom = useZoom((state) => state.zoom)
  // F-041: fullscreen reading gives the spread the whole window.
  const reading = useControls((state) => state.reading)
  const look = useSettings((state) => state.settings.look)
  const notesOn = useSettings((state) => marginNotesOf(state.settings))
  const [state, setState] = useState<SizesState>(() => ({ doc, view: 0, sizes: 'pending' }))

  // A new document: forget the old sizes during render ("adjust state when props change"), so a
  // late answer for the previous book is never used for this one.
  let current = state
  if (state.doc !== doc) {
    current = { doc, view: state.view + 1, sizes: 'pending' }
    setState(current)
  }

  useEffect(() => {
    let active = true
    void loadPageSizes(doc, warn).then((sizes) => {
      if (active) setState((previous) => (previous.doc === doc ? { ...previous, sizes } : previous))
    })
    return () => {
      active = false
    }
  }, [doc])

  // F-025: the page labels for link tooltips (F-040: with the page number offset).
  const labels = usePageLabels(doc) ?? null

  const mode = spreadModeFor(area.width)
  // F-065: slips beside the pages. The rail's hint and an open list follow this state.
  const notesState = noteMarginsState({ look, on: notesOn, zoom: zoom.mode, mode, areaWidth: area.width })
  const noteMargins = notesState === 'shown'
  // F-066: the note editor is the slip while the margins show.
  const { changing } = useNoteForm(notesState)
  useLayoutEffect(() => () => marginNotesStore.getState().setState('off'), [])
  const sizes = Array.isArray(current.sizes) ? current.sizes : NO_SIZES
  const spreads = useMemo(() => computeSpreads(sizes, direction, mode), [sizes, direction, mode])
  // The sizes have exactly one entry per page (loadPageSizes), so every page drawn is in range.
  const index = spreadIndexForPage(spreads, currentPage)
  const dpr = useDevicePixelRatio()
  const view = current.view

  // AC-8: the render radius. Above fit spread (the shown spread larger than at fit spread) only
  // the shown spread is drawn; at or below it F-024's ±1 window.
  const shownSpread: Spread | undefined = spreads[index]
  let radius = RENDER_RADIUS
  if (shownSpread !== undefined && zoom.mode !== 'fit-spread') {
    const atZoom = layoutAtZoom(shownSpread, sizes, area, zoom).percent
    const atFit = layoutAtZoom(shownSpread, sizes, area, FIT_SPREAD).percent
    if (atZoom !== null && atFit !== null) radius = renderRadiusForZoom(atZoom, atFit)
  }

  // AC-8: which pages were shown before this spread ("adjust state when props change").
  const shownPages = shownSpread?.pages ?? NO_PAGES
  const [shownState, setShownState] = useState<ShownState>(() => ({
    view,
    index,
    pages: shownPages,
    previous: NO_PAGES
  }))
  let shownNow = shownState
  if (shownState.view !== view || shownState.index !== index || !samePages(shownState.pages, shownPages)) {
    shownNow = {
      view,
      index,
      pages: shownPages,
      previous: shownState.view === view ? shownState.pages : NO_PAGES
    }
    setShownState(shownNow)
  }
  const previousShown = shownNow.previous

  // AC-8: the latest drawing on screen for each page (PageCanvas onDrawing), for takeOverDrawing.
  const drawings = useRef(new Map<number, HTMLCanvasElement>())
  const onDrawing = useCallback((page: number, drawing: HTMLCanvasElement | null) => {
    if (drawing === null) drawings.current.delete(page)
    else drawings.current.set(page, drawing)
  }, [])
  const takeOverFor = (slot: number): (() => HTMLCanvasElement | null) | undefined => {
    if (radius !== 0 || previousShown.length === 0) return undefined
    const from = previousShown[Math.min(slot, previousShown.length - 1)]
    return () => drawings.current.get(from) ?? null
  }

  // F-024: every page of the window in render order (shown spread first), each laid out for its
  // own spread at the current area size and zoom, so a neighbour that becomes shown keeps its size.
  const windowLayouts = windowSpreadIndexes(spreads.length, index, radius).map((spreadIndex) => ({
    spreadIndex,
    layout: layoutAtZoom(spreads[spreadIndex], sizes, area, zoom, noteMargins)
  }))
  const windowPages = windowLayouts.flatMap(({ spreadIndex, layout }) =>
    layout.pages.map((placed, i) => ({
      ...placed,
      side: spreads[spreadIndex].slots[i].side,
      shown: spreadIndex === index,
      slot: i
    }))
  )
  const shownLayout = windowLayouts.find((w) => w.spreadIndex === index)?.layout
  const zoomMode = zoom.mode
  const fitSpread = zoomMode === 'fit-spread'
  const contentWidth = shownLayout?.content.width ?? area.width
  const contentHeight = shownLayout?.content.height ?? area.height
  const overflow: Overflow =
    fitSpread || shownLayout === undefined ? FITS : overflowOf(shownLayout.content, area)
  const effectivePercent = current.sizes === null ? null : (shownLayout?.percent ?? null)

  // F-006: the toolbar shows the shown spread's effective percent, and a zoom step starts from it.
  useLayoutEffect(() => {
    zoomStore.getState().setEffectivePercent(effectivePercent)
  }, [effectivePercent])
  useLayoutEffect(() => () => zoomStore.getState().setEffectivePercent(null), [])

  // F-006: scrolling. The last scroll position the reader saw (the browser clamps scrollLeft and
  // scrollTop as soon as the content shrinks, so they can't be read after a zoom).
  const lastScroll = useRef<ScrollPosition>({ left: 0, top: 0 })
  const previousLayout = useRef<{ view: number; index: number; mode: Zoom['mode']; content: Size } | null>(null)
  // A layout effect, so the view never paints at the old position first.
  useLayoutEffect(() => {
    const element = areaRef.current
    if (element === null) return
    const content = { width: contentWidth, height: contentHeight }
    const previous = previousLayout.current
    previousLayout.current = { view, index, mode: zoomMode, content }
    const client = { width: element.clientWidth, height: element.clientHeight }
    let position: ScrollPosition
    const fitChosen = previous !== null && previous.mode !== zoomMode && zoomMode !== 'percent'
    if (previous === null || previous.view !== view || previous.index !== index || fitChosen) {
      // A new spread, or a fit mode just chosen (AC-1): its top, at the reading-start edge.
      position = scrollStartFor(direction, { width: element.scrollWidth, height: element.scrollHeight }, client)
    } else if (previous.content.width !== content.width || previous.content.height !== content.height) {
      // A zoom or a resize: the same point stays in the middle of the view.
      position = scrollKeepingCenter(lastScroll.current, previous.content, content, client)
    } else {
      // A direction change alone mirrors the spread around the same center: nothing moves.
      return
    }
    element.scrollLeft = position.left
    element.scrollTop = position.top
    lastScroll.current = { left: element.scrollLeft, top: element.scrollTop }
  }, [areaRef, view, index, zoomMode, contentWidth, contentHeight, direction])
  const onScroll = (event: React.UIEvent<HTMLDivElement>): void => {
    lastScroll.current = { left: event.currentTarget.scrollLeft, top: event.currentTarget.scrollTop }
  }
  const scrollBy = useCallback(
    (dx: number, dy: number) => {
      const element = areaRef.current
      if (element === null) return
      element.scrollBy({ left: dx, top: dy, behavior: 'instant' })
      lastScroll.current = { left: element.scrollLeft, top: element.scrollTop }
    },
    [areaRef]
  )

  // The canvases' reports, forgotten with the document. They gate the neighbours: these start
  // only once every shown page has finished its current request (a resize starts that again).
  const [reportsState, setReportsState] = useState<ReportsState>(() => ({ view, reports: NO_REPORTS }))
  const reports = reportsState.view === view ? reportsState.reports : NO_REPORTS
  const onReport = useCallback(
    (page: number, report: PageReport) => {
      setReportsState((previous) => {
        const known = previous.view === view ? previous.reports : NO_REPORTS
        const old = known.get(page)
        if (old !== undefined && old.state === report.state && old.key === report.key) return previous
        const next = new Map(known)
        next.set(page, report)
        return { view, reports: next }
      })
    },
    [view]
  )
  // A page that leaves the window loses its report (its canvas is gone). Otherwise, when it comes
  // back as the shown page (Home after End, go-to a visited spread), its old 'rendered' report
  // would let the neighbours start in the same commit as the shown page (code review F-024 #1).
  const dropReport = useCallback(
    (page: number) => {
      setReportsState((previous) => {
        if (previous.view !== view || !previous.reports.has(page)) return previous
        const next = new Map(previous.reports)
        next.delete(page)
        return { view, reports: next }
      })
    },
    [view]
  )
  // F-029: a note badge sits on a highlight's first shown part.
  const shownPageNumbers = windowPages.filter((p) => p.shown).map((p) => p.page)
  const shownWithKeys = windowPages
    .filter((p) => p.shown)
    .map((p) => ({ page: p.page, key: pageRequestKey(p.width, p.height, dpr) }))
  const neighboursActive = neighboursMayRender(shownWithKeys, reports)

  // F-019: the window is busy until every page of it has finished its current request; the OCR
  // queue renders only after 1 s without that.
  const windowBusy = !neighboursMayRender(
    windowPages.map((p) => ({ page: p.page, key: pageRequestKey(p.width, p.height, dpr) })),
    reports
  )
  const shownList = shownPages.join(',')
  const windowList = windowPages.map((p) => p.page).join(',')
  useEffect(() => {
    const list = (text: string): number[] => (text === '' ? [] : text.split(',').map(Number))
    renderWindowStore.getState().publish(doc, windowBusy, list(shownList), list(windowList))
  }, [doc, windowBusy, shownList, windowList])
  useEffect(() => () => renderWindowStore.getState().clear(doc), [doc])

  // F-032: above fit spread (radius 0) the shown pages draw a backdrop and a detail; the detail
  // follows the view settled 100 ms after the last scroll, zoom, resize, dpr change or turn.
  const detailDrawing = radius === 0
  const settled = useSettledView(areaRef, {
    enabled: detailDrawing,
    trigger: `${view}:${index}:${direction}:${contentWidth}:${contentHeight}:${area.width}:${area.height}:${dpr}`
  })

  // Release, in pdf/, each page that leaves the window, and forget its report. React runs the
  // removed canvases' cleanups (cancel, then 0 × 0) before this effect. One releaser per document.
  const releaser = useRef<{ view: number; releaser: PageReleaser } | null>(null)
  const pageList = windowPages.map((p) => p.page).join(',')
  useEffect(() => {
    if (releaser.current === null || releaser.current.view !== view) {
      const release = (n: number): void => {
        releasePage(doc, n)
        dropReport(n)
        drawings.current.delete(n)
      }
      drawings.current.clear()
      releaser.current = { view, releaser: createPageReleaser(release) }
    }
    releaser.current.releaser.update(pageList === '' ? [] : pageList.split(',').map(Number))
  }, [doc, view, pageList, dropReport])

  return (
    <>
      <div
        ref={areaRef}
        data-testid="book-view"
        data-mode={mode}
        data-note-margins={noteMargins ? '' : undefined}
        // F-059: the bottom bar takes the 48 px under the pages.
        className={reading ? 'absolute inset-0' : 'absolute top-0 bottom-12 right-0 left-0'}
        onScroll={onScroll}
        style={
          fitSpread
            ? { overflow: 'hidden' }
            : {
                overflowX: overflow.x ? 'auto' : 'hidden',
                overflowY: overflow.y ? 'auto' : 'hidden',
                // The vertical scrollbar's room is always kept outside fit spread, so fit width
                // can't flip between two widths as the scrollbar comes and goes.
                scrollbarGutter: 'stable'
              }
        }
      >
        {current.sizes === null ? (
          <div className="flex h-full items-center justify-center">
            <div
              role="alert"
              className="flex flex-col items-center gap-2 rounded-md bg-surface p-6 text-center shadow-page"
            >
              <TriangleAlert aria-hidden="true" className="size-8 shrink-0 text-danger" />
              <p className="text-sm text-text">Page {currentPage} couldn&apos;t be displayed</p>
            </div>
          </div>
        ) : (
          <div
            data-testid="book-content"
            className="relative"
            style={{ width: `${contentWidth}px`, height: `${contentHeight}px`, overflow: 'clip' }}
          >
            {/* F-066: the first page's margin before the pages and the second's after, for Tab. */}
            {noteMargins && (
              <MarginSlips
                key={`first:${view}:${index}`}
                which="first"
                editor={!changing}
                doc={doc}
                pages={windowPages.filter((p) => p.shown)}
                direction={direction}
                labels={labels}
              />
            )}
            {windowPages.map((p) => (
              <div
                key={`${view}:${p.page}`}
                data-testid={p.shown ? 'spread-page' : 'window-page'}
                data-page={p.page}
                data-side={p.side}
                aria-hidden={p.shown ? undefined : true}
                className="absolute shadow-page"
                style={{
                  left: `${p.x}px`,
                  top: `${p.y}px`,
                  width: `${p.width}px`,
                  height: `${p.height}px`,
                  visibility: p.shown ? undefined : 'hidden'
                }}
              >
                <PageCanvas
                  doc={doc}
                  pageNumber={p.page}
                  cssWidth={p.width}
                  cssHeight={p.height}
                  active={p.shown || neighboursActive}
                  onReport={onReport}
                  keepDrawingWhileLoading={p.shown}
                  takeOverDrawing={p.shown ? takeOverFor(p.slot) : undefined}
                  onDrawing={onDrawing}
                  detail={
                    detailDrawing && p.shown
                      ? {
                          pageAt100: {
                            width: sizes[p.page - 1].width * CSS_PX_PER_POINT,
                            height: sizes[p.page - 1].height * CSS_PX_PER_POINT
                          },
                          pageBox: { x: p.x, y: p.y, width: p.width, height: p.height },
                          settled,
                          active: neighboursActive
                        }
                      : undefined
                  }
                />
                {/* F-008: highlights on every page of the window; the text layer on the shown text pages. */}
                <HighlightLayer
                  doc={doc}
                  page={p.page}
                  shown={{ width: p.width, height: p.height }}
                  shownPages={shownPageNumbers}
                  slips={noteMargins}
                />
                {/* F-014: the search marks of the shown pages, between the highlights and the text. */}
                {p.shown && <SearchLayer page={p.page} width={p.width} height={p.height} />}
                {p.shown && <TextLayer doc={doc} page={p.page} width={p.width} height={p.height} />}
                {/* F-009: the area tool on the shown scanned pages that rendered. */}
                {p.shown && (
                  <AreaTool
                    doc={doc}
                    page={p.page}
                    width={p.width}
                    height={p.height}
                    failed={reports.get(p.page)?.state === 'error'}
                  />
                )}
                {/* F-020: the OCR text layer on the shown recognized scanned pages, above the area tool. */}
                {p.shown && (
                  <OcrTextLayer
                    doc={doc}
                    page={p.page}
                    width={p.width}
                    height={p.height}
                    failed={reports.get(p.page)?.state === 'error'}
                  />
                )}
                {/* F-025: link areas on the shown spread only (the hidden neighbours have none). */}
                {p.shown && (
                  <LinkLayer doc={doc} page={p.page} shown={{ width: p.width, height: p.height }} labels={labels} />
                )}
              </div>
            ))}
            {/* F-008: the floating "Highlight" / "Delete highlight" pills and the highlight input. */}
            <FloatingButtons
              doc={doc}
              pages={windowPages.filter((p) => p.shown)}
              content={{ width: contentWidth, height: contentHeight }}
              bounds={noteMargins && shownLayout !== undefined ? noteBounds(shownLayout.pages, area.width) : undefined}
              popover={!noteMargins && !changing}
            />
            {noteMargins && (
              <MarginSlips
                key={`second:${view}:${index}`}
                which="second"
                editor={!changing}
                doc={doc}
                pages={windowPages.filter((p) => p.shown)}
                direction={direction}
                labels={labels}
              />
            )}
          </div>
        )}
      </div>
      {/* F-019: "Reading scanned pages · 2 of 4" while the OCR queue works. */}
      <OcrChip />
      {Array.isArray(current.sizes) && (
        <Navigation
          key={current.view}
          doc={doc}
          spreads={spreads}
          currentPage={currentPage}
          overflow={overflow}
          area={area}
          scrollBy={scrollBy}
        />
      )}
    </>
  )
}
