// F-060: one book on the Margin look's shelf: a button shaped as the book's spine. Its colour comes
// from the shown title, its width from the page count, its band from the saved page. A missing or
// unreadable file is white with a dashed edge and an icon. No cover is made; a spine near the view
// only asks for the book's title.
//
//   click: select (the book record opens, book-record.tsx); Enter again or a double-click: open
//
//   wrapper (Recent only, data-recent-card)
//     └─ box (data-spine-box): spine button · tip
import { FileWarning, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { BookTitle, LibraryScan, RecentBook } from '../../../../shared/ipc'
import { isSameBookPath } from '../../lib/book-file'
import { spineClick } from '../../lib/book-record'
import { cardTitle } from '../../lib/book-title'
import { COVER_FAILURE_LABEL } from '../../lib/cover-failure'
import { bandHeight, SPINE_HEIGHT, spineColour, spineLabel, spineWidth, titleLines } from '../../lib/spine'
import type { CoverState } from '../../stores/library-store'
import { setPendingOpen } from './book-record'
import { enqueueTitle, libraryStore, openFromLibrary, useLibrary } from './index'
import { bookTitleOf } from './library-card'
import { useNearView } from './use-near-view'

export interface SpineBook {
  path: string
  fileName: string
  title: BookTitle
  page?: number
  pageCount?: number
}

/** The title starts under the stamped double line at the head. */
const TITLE_TOP = 18
const LINE = 16

/** A white spine shows its reason as a second line, so it is never narrower than two lines. */
export function spineSize(pageCount: number | undefined, cover: CoverState | undefined): number {
  return typeof cover === 'object' ? Math.max(32, spineWidth(pageCount)) : spineWidth(pageCount)
}

export function Spine({
  book,
  scan,
  recent
}: {
  book: SpineBook
  /** A newer scan asks for an unread title again. */
  scan: LibraryScan
  /** A spine of the Recent row. */
  recent?: RecentBook
}): React.JSX.Element {
  const [element, setElement] = useState<HTMLButtonElement | null>(null)
  const near = useNearView(element)
  const readNow = useLibrary((state) => state.titles[book.path])
  const cover = useLibrary((state) => state.covers[book.path])
  const selected = useLibrary(
    (state) =>
      state.selected !== null &&
      state.selected.fromRecent === (recent !== undefined) &&
      isSameBookPath(state.selected.path, book.path)
  )
  const titleState = readNow ?? book.title
  const title = cardTitle(titleState, book.fileName)
  const missing = recent !== undefined && !recent.exists
  const error = !missing && typeof cover === 'object' ? cover.error : null
  const white = missing || error !== null

  const titleUnread = titleState.state === 'unread'
  useEffect(() => {
    if (near && titleUnread && !missing && error === null) enqueueTitle(book.path)
  }, [near, titleUnread, missing, error, book.path, scan])

  const { page, pageCount } = book
  const width = spineSize(pageCount, missing ? undefined : cover)
  const band = !white && page !== undefined && pageCount !== undefined ? bandHeight(page, pageCount) : 0
  const lines = error === null ? titleLines(width) : 1
  const colour = spineColour(title)
  const label =
    error !== null ? `${title}, ${COVER_FAILURE_LABEL[error]}` : `${spineLabel(title, page, pageCount)}${missing ? ', missing' : ''}`
  const Icon = missing ? TriangleAlert : FileWarning
  const textWidth = (error === null ? lines : 2) * LINE
  const textHeight = SPINE_HEIGHT - TITLE_TOP - (white ? 26 : 4)

  const click = (event: React.MouseEvent): void => {
    const action = spineClick(event.detail, selected)
    if (action === 'open') void openFromLibrary(book.path)
    if (action !== 'select') return
    libraryStore.getState().select({ path: book.path, fromRecent: recent !== undefined })
    // The second click of a double-click opens this book, wherever it lands.
    if (event.detail === 1) setPendingOpen(book.path)
  }

  const box = (
    <div data-spine-box="" className="relative w-fit">
      <button
        ref={setElement}
        type="button"
        data-book-card=""
        data-spine=""
        data-white={missing ? 'missing' : error !== null ? 'error' : undefined}
        data-file-stem={bookTitleOf(book.fileName)}
        aria-label={label}
        aria-pressed={selected}
        onClick={click}
        className="relative block cursor-pointer overflow-hidden rounded-sm"
        style={{ width, height: SPINE_HEIGHT, backgroundColor: white ? undefined : colour.spine }}
      >
        {band > 0 && (
          <span
            data-spine-band=""
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0"
            style={{ height: band, backgroundColor: colour.band }}
          />
        )}
        <span
          className="absolute z-1 flex flex-row-reverse"
          style={{ top: TITLE_TOP, left: `calc(50% - ${textWidth / 2}px)`, width: textWidth, height: textHeight }}
        >
          <span data-spine-title="" data-lines={lines} dir="auto" style={{ width: lines * LINE, maxHeight: textHeight }}>
            {title}
          </span>
          {error !== null && (
            <span data-spine-reason="" style={{ width: LINE, maxHeight: textHeight }}>
              {COVER_FAILURE_LABEL[error]}
            </span>
          )}
        </span>
        {white && (
          <Icon
            aria-hidden="true"
            data-spine-icon={missing ? 'warning' : 'danger'}
            className="absolute bottom-1.5 left-1/2 size-4 -translate-x-1/2"
          />
        )}
      </button>
      <span data-spine-tip="" aria-hidden="true">
        <span dir="auto" className="block font-semibold">
          {title}
        </span>
        <span dir="auto" className="block text-muted">
          {book.fileName}
        </span>
      </span>
    </div>
  )

  if (recent === undefined) return box
  return <div data-recent-card="">{box}</div>
}
