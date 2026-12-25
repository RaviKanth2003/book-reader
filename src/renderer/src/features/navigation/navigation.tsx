// Navigation (F-004): the arrows, the page indicator and go-to-page for the open book, plus the
// keyboard and wheel input. The only state it changes is the open-book store's `currentPage`
// (F-001); the spread shown is derived from it (F-003, D16). BookView keys it on the document,
// so every book gets fresh labels and a closed go-to-page.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { warn } from '../../app-log'
import { displayTitle } from '../../lib/book-title'
import { nextPage, pageFor, previousPage, type MoveAction } from '../../lib/navigation'
import { chapterList, chapterProgressParts, chapterProgressText } from '../../lib/scrubber'
import { spreadIndexForPage, type Spread } from '../../lib/spreads'
import type { Overflow } from '../../lib/zoom'
import type { OutlineEntry, PdfDocument } from '../../pdf'
import { controlsStore, useControls } from '../../stores/fullscreen-store'
import { openBookStore, useOpenBook } from '../../stores/open-book-store'
import { useReadingDirection } from '../../stores/reading-direction-store'
import { RibbonButton } from '../bookmarks/ribbon-button'
import { contentsStore, requestOutline, useContents } from '../contents-panel'
import { useLibrary } from '../library'
import { useSettings } from '../themes'
import { BackButton } from './back-button'
import { goBack, jumpToPage, setShownSpreads, useBackTarget } from './jump-app'
import { GoToPage } from './go-to-page'
import { MarginBar } from './margin-bar'
import { PageArrows } from './page-arrows'
import { PageIndicator } from './page-indicator'
import { Scrubber } from './scrubber'
import { setPageOffsetFlow } from './set-page-offset'
import { useOffsetLabels, usePdfLabels } from './use-page-labels'
import { useNavigationInput } from './use-navigation-input'

/** Moves to the page an action leads to, read from the store at event time. */
function go(action: MoveAction, spreads: readonly Spread[]): void {
  const { book, setCurrentPage } = openBookStore.getState()
  if (book === null) return
  const page = pageFor(action, spreads, book.currentPage)
  if (page !== book.currentPage) setCurrentPage(page)
}

/** F-038: no outline (yet, or unreadable): no chapters. */
const NO_ENTRIES: OutlineEntry[] = []

export interface NavigationProps {
  doc: PdfDocument
  spreads: readonly Spread[]
  currentPage: number
  /** F-006: whether the shown spread overflows the reading area (BookView). */
  overflow: Overflow
  /** F-006: the reading area's client size. */
  area: { width: number; height: number }
  /** F-006: scrolls the reading area. */
  scrollBy(dx: number, dy: number): void
}

export function Navigation({
  doc,
  spreads,
  currentPage,
  overflow,
  area,
  scrollBy
}: NavigationProps): React.JSX.Element | null {
  const loading = useOpenBook((state) => state.loading !== null)
  const direction = useReadingDirection((state) => state.direction)
  const margin = useSettings((state) => state.settings.look) === 'margin'
  // F-040: the PDF's own labels, then the saved offset applied. undefined = still loading.
  const pdfLabels = usePdfLabels(doc)
  const shownLabels = useOffsetLabels(doc, pdfLabels)
  const pageOffset = useOpenBook((state) => state.pageOffset)
  // F-027's title, on the Margin bar (F-061).
  const bookTitle = useOpenBook((state) =>
    state.book === null ? '' : displayTitle(state.metaTitle, state.book.fileName)
  )
  /** 'pending' until known; null when the book has none. */
  const labels = shownLabels === undefined ? 'pending' : shownLabels
  const [goToOpen, setGoToOpen] = useState(false)
  const [focusRequest, setFocusRequest] = useState(0)
  const indicatorRef = useRef<HTMLButtonElement>(null)

  const index = spreadIndexForPage(spreads, currentPage)
  // F-037: the jump function needs the spreads (the shown spread decides what is a jump).
  useLayoutEffect(() => setShownSpreads(spreads), [spreads])
  const libraryShown = useLibrary((state) => state.shown)
  const backTarget = useBackTarget(index === -1 ? [currentPage] : spreads[index].pages)
  // Hidden with no current spread and while another book loads (F-001's loading state).
  const shown = !loading && index !== -1
  if (!shown && goToOpen) setGoToOpen(false)

  // F-038: the chapters come from F-013's outline, asked for once when the book opens (a failed
  // read is retried by Contents only).
  useEffect(() => {
    if (contentsStore.getState().document !== doc) requestOutline(doc)
  }, [doc])
  const entries = useContents((state) =>
    state.document === doc && state.status === 'ok' ? state.entries : NO_ENTRIES
  )
  const chapters = useMemo(() => chapterList(entries, doc.pageCount), [entries, doc])
  const [rowHovered, setRowHovered] = useState(false)
  if (!shown && rowHovered) setRowHovered(false)
  // F-041: the hidden row takes no pointer, so the bottom edge stands in for hovering it.
  const bottomEdge = useControls((state) => state.reading && state.bottomZone)
  useLayoutEffect(() => controlsStore.setState({ goToOpen }), [goToOpen])
  useLayoutEffect(() => () => controlsStore.setState({ goToOpen: false }), [])

  // Until the labels arrive the indicator is hidden and Ctrl+G does nothing, so "1" can't go to
  // page 1 in a book whose page labelled 1 is later.
  const openGoTo = (): void => {
    if (labels === 'pending') return
    setGoToOpen(true)
    setFocusRequest((n) => n + 1)
  }
  const closeGoTo = (): void => {
    setGoToOpen(false)
    indicatorRef.current?.focus()
  }

  useNavigationInput({
    enabled: shown,
    overflow,
    area,
    onGoTo: openGoTo,
    go: (action) => go(action, spreads),
    scrollBy
  })

  /** F-040: saves the offset; a late answer for a book that has since changed leaves the store alone. */
  const setOffset = (input: string | null): ReturnType<typeof setPageOffsetFlow> => {
    const { bookKey } = openBookStore.getState()
    return setPageOffsetFlow(input, Math.min(...spreads[index].pages), {
      bookKey,
      setBookPageOffset: (key, offset) => window.bookReader.setBookPageOffset(key, offset),
      setStoreOffset: (offset) => {
        if (openBookStore.getState().bookKey === bookKey) openBookStore.getState().setPageOffset(offset)
      },
      warn
    })
  }

  if (!shown) return null
  const parts = chapterProgressParts(chapters, spreads[index], doc.pageCount, labels === 'pending' ? null : labels)
  const arrows = {
    previousDisabled: previousPage(spreads, currentPage) === currentPage,
    nextDisabled: nextPage(spreads, currentPage) === currentPage,
    onPrevious: () => go('previous', spreads),
    onNext: () => go('next', spreads)
  }
  const scrubber = spreads.length > 1 && !libraryShown && labels !== 'pending' && (
    <Scrubber
      doc={doc}
      bar={margin}
      chapters={chapters}
      pageCount={doc.pageCount}
      currentPage={currentPage}
      shownPages={spreads[index].pages}
      labels={labels}
      direction={direction}
      valueText={chapterProgressText(chapters, spreads[index], doc.pageCount, labels)}
      rowHovered={rowHovered || bottomEdge}
    />
  )
  const ribbon = !libraryShown && <RibbonButton bar={margin} shownPages={spreads[index].pages} />
  const back = backTarget !== null && !libraryShown && (
    <BackButton
      variant={margin ? 'secondary' : 'ghost'}
      label={labels === 'pending' ? String(backTarget) : (labels?.[backTarget - 1] ?? String(backTarget))}
      onBack={() => goBack()}
    />
  )
  return (
    <>
      {margin ? (
        <MarginBar
          ref={indicatorRef}
          direction={direction}
          arrows={arrows}
          back={back}
          title={bookTitle}
          hidden={libraryShown}
          chapter={parts.title}
          progress={parts.progress}
          pages={labels === 'pending' ? null : parts.pages}
          track={scrubber}
          ribbon={ribbon}
          onOpenGoTo={openGoTo}
        />
      ) : (
        <>
          <PageArrows direction={direction} {...arrows} />
          {labels !== 'pending' && (
            <PageIndicator
              ref={indicatorRef}
              chapter={parts.title}
              progress={parts.progress}
              pages={parts.pages}
              onRowHover={setRowHovered}
              scrubber={scrubber}
              onOpenGoTo={openGoTo}
              direction={direction}
              ribbon={ribbon}
              back={back}
            />
          )}
        </>
      )}
      {goToOpen && labels !== 'pending' && (
        <GoToPage
          pageCount={doc.pageCount}
          labels={labels}
          pdfPage={Math.min(...spreads[index].pages)}
          hasPdfLabels={pdfLabels !== null && pdfLabels !== undefined}
          pageOffset={pageOffset}
          onSetOffset={setOffset}
          focusRequest={focusRequest}
          onGo={(page) => {
            jumpToPage(page, 'goto')
            closeGoTo()
          }}
          onClose={closeGoTo}
          // F-059: its edge lines up with the page numbers' (8 padding + 44 arrow + 12 gap).
          className={margin ? `bottom-[54px] ${direction === 'rtl' ? 'left-16' : 'right-16'}` : undefined}
        />
      )}
    </>
  )
}
