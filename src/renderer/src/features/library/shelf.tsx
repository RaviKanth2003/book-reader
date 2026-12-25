// F-069: one shelf of the Margin Library: its boards of piles, and under each the name line. It
// takes one pile a grid column; one with more piles than columns takes whole boards, two of them
// until `Show all` (F-062's rule; the choice isn't kept, and the selected book is always shown).
//
//   section ─ board (piles, line) · label ─ board (piles, line) · last label [Show all <n>]
import { RefreshCw, TriangleAlert, X } from 'lucide-react'
import { Fragment, useId, useState } from 'react'
import type { LibraryScan, RecentBook } from '../../../../shared/ipc'
import { Button } from '../../components/ui/button'
import { IconButton } from '../../components/ui/icon-button'
import { isSameBookPath } from '../../lib/book-file'
import type { FlowShelf } from '../../lib/piles'
import { shelfCount } from '../../lib/spine'
import { UNREACHABLE_MESSAGE } from './folder-pills'
import { refreshLibrary, removeLibraryFolder, useLibrary } from './index'
import { useShelfKeys } from './shelf-keys'
import { bookKey, Spine, type SpineBook } from './spine'

export interface ShelfEntry extends SpineBook {
  /** A book that stands there because it is in Recent. */
  recent?: RecentBook
}

export function Shelf({
  name,
  folder,
  unreachable = false,
  piles,
  place,
  scan
}: {
  name: string
  /** The folder's path; none for Recent. */
  folder?: string
  unreachable?: boolean
  piles: readonly (readonly ShelfEntry[])[]
  place: FlowShelf
  scan: LibraryScan
}): React.JSX.Element {
  const headingId = useId()
  const [all, setAll] = useState(false)
  const selected = useLibrary((state) => state.selected)
  const fromRecent = folder === undefined

  const books = piles.flat()
  const long = place.boards.length > 2
  const chosen =
    selected !== null && selected.fromRecent === fromRecent
      ? place.boards.findIndex((board) =>
          board.some((pile) => piles[pile]?.some((book) => isSameBookPath(book.path, selected.path)))
        )
      : -1
  const boards = all || !long ? place.boards : place.boards.slice(0, Math.max(2, chosen + 1))
  const keys = boards.flatMap((board) => board.flatMap((pile) => (piles[pile] ?? []).map((book) => bookKey(book.path, fromRecent))))
  const { stop, onFocus, onKeyDown } = useShelfKeys(keys)
  const missing = books.filter((book) => book.recent !== undefined && !book.recent.exists).length
  const narrow = place.span < 2

  const label = (board: number, last: boolean): React.JSX.Element => (
    <div data-shelf-label="">
      <h3 id={board === 0 ? headingId : undefined} tabIndex={folder !== undefined && narrow && board === 0 ? 0 : -1}>
        {board === 0 ? name : `${name}, continued`}
      </h3>
      {board === 0 && folder !== undefined && narrow && <span data-path-tip="">{folder}</span>}
      {board === 0 && (
        <span data-shelf-count="">
          {shelfCount(books.length, missing)}
          {folder !== undefined && !narrow ? ` · ${folder}` : ''}
        </span>
      )}
      {board === 0 && folder !== undefined && (
        <span data-shelf-remove="">
          <IconButton label="Remove folder" onClick={() => void removeLibraryFolder(folder)}>
            <X aria-hidden="true" className="size-4" />
          </IconButton>
        </span>
      )}
      {last && long && (
        <Button variant="secondary" size="sm" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${books.length}`}
        </Button>
      )}
    </div>
  )

  return (
    <section
      data-shelf-row=""
      data-recent-books={folder === undefined ? '' : undefined}
      data-folder-shelf={folder === undefined ? undefined : ''}
      aria-labelledby={headingId}
      style={{ gridRow: place.row + 1, gridColumn: `${place.column} / span ${place.span}` }}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
    >
      {boards.map((board, index) => (
        <Fragment key={index}>
          <div data-board="">
            <div data-board-piles="" style={{ gridTemplateColumns: `repeat(${place.span}, minmax(0, 1fr))` }}>
              {board.map((pile) => (
                <div data-pile="" key={pile}>
                  {(piles[pile] ?? []).map((book) => (
                    <Spine
                      key={book.path}
                      scan={scan}
                      book={book}
                      recent={book.recent}
                      stop={bookKey(book.path, fromRecent) === stop}
                    />
                  ))}
                </div>
              ))}
              {unreachable && (
                <p data-board-message="">
                  <TriangleAlert aria-hidden="true" className="size-4 shrink-0 text-warning" />
                  {UNREACHABLE_MESSAGE}
                </p>
              )}
              {!unreachable && books.length === 0 && (
                <div data-board-message="">
                  <p>No PDF files here yet.</p>
                  <Button variant="secondary" size="sm" onClick={() => void refreshLibrary()}>
                    <RefreshCw aria-hidden="true" className="size-4" />
                    Rescan
                  </Button>
                </div>
              )}
            </div>
            <div data-board-line="" />
          </div>
          {index < boards.length - 1 && label(index, false)}
        </Fragment>
      ))}
      {label(boards.length - 1, true)}
    </section>
  )
}
