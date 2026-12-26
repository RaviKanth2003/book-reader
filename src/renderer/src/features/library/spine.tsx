// F-060 and F-069: one book lying in a pile on the Margin look's shelves: a button in the book's
// cloth. Cloth, length, indent and binding come from the shown title, thickness from the page count,
// the line along its foot from the saved page. A missing or unreadable file is a thin sheet with a
// dashed edge and an icon. No cover is made; a book near the view only asks for its title.
//
//   click: select (the book record opens, book-record.tsx); Enter again or a double-click: open
//
//   wrapper (Recent only, data-recent-card)
//     └─ box (data-spine-box): book button · tip
import { FileWarning, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { BookTitle, CoverFailure, LibraryScan, RecentBook } from '../../../../shared/ipc'
import { isSameBookPath } from '../../lib/book-file'
import { spineClick } from '../../lib/book-record'
import { cardTitle } from '../../lib/book-title'
import { COVER_FAILURE_LABEL } from '../../lib/cover-failure'
import type { BookPlace } from '../../lib/shelf-rows'
import { bookLook, type BookLook, type Cloth, spineColour, spineLabel } from '../../lib/spine'
import { setPendingOpen } from './book-record'
import { enqueueTitle, libraryStore, openFromLibrary, useLibrary } from './index'
import { bookTitleOf } from './library-card'
import { armDrag } from './shelf-drag'
import { useNearView } from './use-near-view'

export interface SpineBook {
  path: string
  fileName: string
  title: BookTitle
  page?: number
  pageCount?: number
}

/** A missing or unreadable book's sheet. */
const SHEET_HEIGHT = 34

/** What the roving Tab stop and the focus keeping know a book by. */
export const bookKey = (path: string, place: BookPlace): string => `${place}|${path}`

/** How long the book is in its pile and where it begins (also of the gap a drag opens for it). */
export const boxStyle = (look: BookLook): React.CSSProperties => ({
  width: `calc(100% - ${look.lengthStep}px)`,
  marginLeft: Math.min(look.lengthStep, Math.max(0, look.lengthStep / 2 + look.indent))
})

/** The cloth as CSS variables: the stylesheet picks by theme. */
export const clothStyle = (cloth: Cloth): React.CSSProperties =>
  ({ '--cloth': cloth.cloth, '--cloth-title': cloth.title, '--cloth-dark': cloth.darkCloth }) as React.CSSProperties

export interface ShelfBookState {
  title: string
  label: string
  selected: boolean
  missing: boolean
  error: CoverFailure | null
  /** The element watched for "near the view". */
  ref(element: HTMLButtonElement | null): void
  click(event: React.MouseEvent): void
  /** F-057: a press that may become a drag. */
  press(event: React.PointerEvent<HTMLElement>): void
}

/** The browser's own drag of a picture would end ours. */
export const noNativeDrag = (event: React.DragEvent): void => event.preventDefault()

/** What a lying book and the open book share: today's title and name, the selection and the click. */
export function useShelfBook(
  book: SpineBook,
  scan: LibraryScan,
  recent: RecentBook | undefined,
  place: BookPlace
): ShelfBookState {
  const [element, setElement] = useState<HTMLButtonElement | null>(null)
  const near = useNearView(element)
  const readNow = useLibrary((state) => state.titles[book.path])
  const cover = useLibrary((state) => state.covers[book.path])
  const selected = useLibrary(
    (state) =>
      state.selected !== null &&
      state.selected.place === place &&
      isSameBookPath(state.selected.path, book.path)
  )
  const titleState = readNow ?? book.title
  const title = cardTitle(titleState, book.fileName)
  const missing = recent !== undefined && !recent.exists
  const error = !missing && typeof cover === 'object' ? cover.error : null

  const titleUnread = titleState.state === 'unread'
  useEffect(() => {
    if (near && titleUnread && !missing && error === null) enqueueTitle(book.path)
  }, [near, titleUnread, missing, error, book.path, scan])

  const label =
    error !== null
      ? `${title}, ${COVER_FAILURE_LABEL[error]}`
      : `${spineLabel(title, book.page, book.pageCount)}${missing ? ', missing' : ''}`

  const click = (event: React.MouseEvent): void => {
    const action = spineClick(event.detail, selected)
    if (action === 'open') void openFromLibrary(book.path)
    if (action !== 'select') return
    libraryStore.getState().select({ path: book.path, place })
    // The second click of a double-click opens this book, wherever it lands.
    if (event.detail === 1) setPendingOpen(book.path)
  }

  const press = (event: React.PointerEvent<HTMLElement>): void => {
    if (missing || error !== null) return
    armDrag(event, { path: book.path, title, pageCount: book.pageCount }, place)
  }

  return { title, label, selected, missing, error, ref: setElement, click, press }
}

export function BookTip({ title, fileName }: { title: string; fileName: string }): React.JSX.Element {
  return (
    <span data-spine-tip="" aria-hidden="true">
      <span dir="auto" className="block font-semibold">
        {title}
      </span>
      <span dir="auto" className="block text-muted">
        {fileName}
      </span>
    </span>
  )
}

export function Spine({
  book,
  scan,
  recent,
  place,
  stop,
  lifted = false
}: {
  book: SpineBook
  /** A newer scan asks for an unread title again. */
  scan: LibraryScan
  /** A book that stands there because it is in Recent. */
  recent?: RecentBook
  place: BookPlace
  /** The one Tab stop of its shelf. */
  stop: boolean
  /** A drag's gap opens below it (F-057). */
  lifted?: boolean
}): React.JSX.Element {
  const { title, label, selected, missing, error, ref, click, press } = useShelfBook(book, scan, recent, place)
  const sheet = missing || error !== null
  const { page, pageCount } = book
  const look = bookLook(title, pageCount)
  const cloth = spineColour(title)
  const midBook = !sheet && page !== undefined && pageCount !== undefined && page > 1 && page < pageCount - 1
  const Icon = missing ? TriangleAlert : FileWarning

  const box = (
    <div data-spine-box="" data-lifted={lifted ? '' : undefined} style={boxStyle(look)}>
      <button
        ref={ref}
        type="button"
        tabIndex={stop ? 0 : -1}
        data-key={bookKey(book.path, place)}
        data-book-card=""
        data-spine=""
        data-binding={look.binding}
        data-light={!sheet && cloth.light ? '' : undefined}
        data-white={missing ? 'missing' : error !== null ? 'error' : undefined}
        data-file-stem={bookTitleOf(book.fileName)}
        aria-label={label}
        aria-pressed={selected}
        onClick={click}
        onPointerDown={press}
        onDragStart={noNativeDrag}
        style={{ height: sheet ? SHEET_HEIGHT : look.thickness, ...(sheet ? {} : clothStyle(cloth)) }}
      >
        <span data-spine-title="" dir="auto">
          {title}
        </span>
        {sheet && (
          <>
            <Icon aria-hidden="true" data-spine-icon={missing ? 'warning' : 'danger'} className="size-4 shrink-0" />
            <span data-spine-reason="">{error !== null ? COVER_FAILURE_LABEL[error] : 'Missing'}</span>
          </>
        )}
        {midBook && (
          <span data-spine-progress="" aria-hidden="true">
            <span data-spine-fill="" style={{ width: `${(100 * page) / pageCount}%` }} />
          </span>
        )}
      </button>
      <BookTip title={title} fileName={book.fileName} />
    </div>
  )

  if (recent === undefined) return box
  return <div data-recent-card="">{box}</div>
}
