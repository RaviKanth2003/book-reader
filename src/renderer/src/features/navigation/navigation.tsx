// Navigation (F-004): the arrows, the page indicator and go-to-page for the open book, plus the
// keyboard and wheel input. The only state it changes is the open-book store's `currentPage`
// (F-001); the spread shown is derived from it (F-003, D16). BookView keys it on the document,
// so every book gets fresh labels and a closed go-to-page.
import { useEffect, useRef, useState } from 'react'
import { warn } from '../../app-log'
import { nextPage, pageFor, previousPage, type MoveAction } from '../../lib/navigation'
import { formatIndicator } from '../../lib/page-labels'
import { spreadIndexForPage, type Spread } from '../../lib/spreads'
import type { Overflow } from '../../lib/zoom'
import type { PdfDocument } from '../../pdf'
import { openBookStore, useOpenBook } from '../../stores/open-book-store'
import { useReadingDirection } from '../../stores/reading-direction-store'
import { GoToPage } from './go-to-page'
import { loadPageLabels } from './load-page-labels'
import { PageArrows } from './page-arrows'
import { PageIndicator } from './page-indicator'
import { useNavigationInput } from './use-navigation-input'

/** Moves to the page an action leads to, read from the store at event time. */
function go(action: MoveAction, spreads: readonly Spread[]): void {
  const { book, setCurrentPage } = openBookStore.getState()
  if (book === null) return
  const page = pageFor(action, spreads, book.currentPage)
  if (page !== book.currentPage) setCurrentPage(page)
}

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
  /** 'pending' until known; null when the book has none. */
  const [labels, setLabels] = useState<string[] | null | 'pending'>('pending')
  const [goToOpen, setGoToOpen] = useState(false)
  const [focusRequest, setFocusRequest] = useState(0)
  const indicatorRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let active = true
    void loadPageLabels(doc, warn).then((loaded) => {
      if (active) setLabels(loaded)
    })
    return () => {
      active = false
    }
  }, [doc])

  const index = spreadIndexForPage(spreads, currentPage)
  // Hidden with no current spread and while another book loads (F-001's loading state).
  const shown = !loading && index !== -1
  if (!shown && goToOpen) setGoToOpen(false)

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

  if (!shown) return null
  return (
    <>
      <PageArrows
        direction={direction}
        previousDisabled={previousPage(spreads, currentPage) === currentPage}
        nextDisabled={nextPage(spreads, currentPage) === currentPage}
        onPrevious={() => go('previous', spreads)}
        onNext={() => go('next', spreads)}
      />
      {labels !== 'pending' && (
        <PageIndicator
          ref={indicatorRef}
          text={formatIndicator(spreads[index], doc.pageCount, labels)}
          onOpenGoTo={openGoTo}
        />
      )}
      {goToOpen && labels !== 'pending' && (
        <GoToPage
          pageCount={doc.pageCount}
          labels={labels}
          focusRequest={focusRequest}
          onGo={(page) => {
            openBookStore.getState().setCurrentPage(page)
            closeGoTo()
          }}
          onClose={closeGoTo}
        />
      )}
    </>
  )
}
