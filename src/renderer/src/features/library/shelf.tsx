// F-069: one shelf of the Margin Library: its boards of piles, and under each the name line. It
// takes one pile a grid column; one with more piles than columns takes whole boards, two of them
// until `Show all` (F-062's rule; the choice isn't kept, and the selected book is always shown).
//
//   section ─ board (piles, line) · label ─ board (piles, line) · last label [Show all <n>]
//
// F-057: a shelf of the reader's own is the same shelf with other buttons. While a book is dragged
// over it, it has a frame, and where the book will lie the books above lift and a gap opens.
import { Pencil, RefreshCw, Trash2, TriangleAlert, X } from 'lucide-react'
import { Fragment, useId, useLayoutEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import type { LibraryScan, RecentBook, Shelf as OwnShelf } from '../../../../shared/ipc'
import { Button } from '../../components/ui/button'
import { IconButton } from '../../components/ui/icon-button'
import { isSameBookPath } from '../../lib/book-file'
import type { FlowShelf } from '../../lib/piles'
import { type BookPlace, dropPlace, shelfKey, shelfRows } from '../../lib/shelf-rows'
import { bookLook, shelfCount } from '../../lib/spine'
import { UNREACHABLE_MESSAGE } from './folder-pills'
import { libraryStore, refreshLibrary, removeLibraryFolder, useLibrary } from './index'
import { deleteShelf, landedStore, openNameBox } from './shelf-actions'
import { type Drag, dropChange, useDrag } from './shelf-drag'
import { useShelfKeys } from './shelf-keys'
import { bookKey, boxStyle, Spine, type SpineBook } from './spine'

export interface ShelfEntry extends SpineBook {
  /** A book that stands there because it is in Recent. */
  recent?: RecentBook
}

export interface ShelfProps {
  /** Where its books stand: `recent`, `shelf <id>` or `folder`. */
  place: BookPlace
  name: string
  /** A folder's shelf: its path, and how many books it holds with those on shelves of mine. */
  folder?: string
  total?: number
  /** A shelf of the reader's own. */
  own?: OwnShelf
  unreachable?: boolean
  piles: readonly (readonly ShelfEntry[])[]
  flow: FlowShelf
  scan: LibraryScan
}

/** The px the books above a drag's gap lift by, and the gap's height. */
const GAP_PX = 34

/** What this shelf draws for a drag over it: a frame, and the gap's place when the book will lie here. */
function dropOn(
  drag: Drag | null,
  over: string | undefined,
  piles: ShelfProps['piles'],
  folder: string | undefined,
  scan: LibraryScan
): { framed: boolean; gap: { pile: number; at: number } | null } {
  if (drag === null || over === undefined) return { framed: false, gap: null }
  const change = dropChange(drag, over)
  const nothing = change.on === undefined && change.off === undefined
  if (nothing) return { framed: folder === undefined, gap: null }
  const { recent, shelves, bookShelves } = libraryStore.getState()
  const { path } = drag.book
  const key = shelfKey(path)
  const ids = (bookShelves[key] ?? []).filter((id) => id !== change.off)
  if (change.on !== undefined) ids.push(change.on)
  const rows = shelfRows(scan, recent, shelves, { ...bookShelves, [key]: ids })
  const then =
    folder === undefined
      ? rows.mine.find((row) => row.shelf.id === change.on)?.books
      : rows.folders.find((row) => row.path === folder)?.books
  return { framed: true, gap: dropPlace(piles, then ?? [], path) }
}

/** No height of its own: the dashed place stands in the room the lifted books leave. */
function DropGap({ drag }: { drag: Drag }): React.JSX.Element {
  return (
    <div data-gap="" aria-hidden="true" style={boxStyle(bookLook(drag.book.title, drag.book.pageCount))}>
      <div data-drop-gap="" style={{ height: GAP_PX }} />
    </div>
  )
}

export function Shelf({
  place,
  name,
  folder,
  total = 0,
  own,
  unreachable = false,
  piles,
  flow,
  scan
}: ShelfProps): React.JSX.Element {
  const headingId = useId()
  const [all, setAll] = useState(false)
  const selected = useLibrary((state) => state.selected)
  const sorting = useLibrary((state) => state.shelves.length > 0)
  const landed = useStore(landedStore, (state) => state.key)
  const over = own !== undefined ? place : folder === undefined ? undefined : `folder ${folder}`
  const drag = useDrag((current) => (current !== null && current.over === over ? current : null))
  const { framed, gap } = dropOn(drag, over, piles, folder, scan)
  const section = useRef<HTMLElement>(null)

  const books = piles.flat()
  const long = flow.boards.length > 2
  const boardOf = (has: (path: string) => boolean): number =>
    flow.boards.findIndex((board) => board.some((pile) => piles[pile]?.some((book) => has(book.path))))
  // Only a long shelf hides boards: the selected book and the one dropped last are always shown.
  const chosen =
    long && selected !== null && selected.place === place ? boardOf((path) => isSameBookPath(path, selected.path)) : -1
  const dropped = long && landed !== null ? boardOf((path) => bookKey(path, place) === landed) : -1
  const boards = all || !long ? flow.boards : flow.boards.slice(0, Math.max(2, chosen + 1, dropped + 1))
  const keys = boards.flatMap((board) => board.flatMap((pile) => (piles[pile] ?? []).map((book) => bookKey(book.path, place))))
  const { stop, onFocus, onKeyDown } = useShelfKeys(keys)
  const missing = books.filter((book) => book.recent !== undefined && !book.recent.exists).length
  const narrow = flow.span < 2

  // The frame also holds the lifted books: when the pile is the highest one, the shelf reaches up
  // that much further, into the free room above it (nothing else moves).
  const [gapPile, gapAt] = [gap?.pile ?? -1, gap?.at ?? 0]
  useLayoutEffect(() => {
    const shelf = section.current
    const row = shelf?.querySelector<HTMLElement>('[data-board-piles]')
    const pile = row?.querySelector<HTMLElement>('[data-gap]')?.parentElement
    if (shelf === null || row === null || row === undefined || pile === null || pile === undefined) return
    const raise = Math.max(0, GAP_PX - (row.offsetHeight - pile.offsetHeight))
    if (piles.length > 0) shelf.style.setProperty('--raise', `${raise}px`)
    return () => void shelf.style.removeProperty('--raise')
  }, [gapPile, gapAt, piles.length])

  const count = shelfCount(books.length, missing)
  const label = (board: number, last: boolean): React.JSX.Element => (
    <div data-shelf-label="">
      <h3
        id={board === 0 ? headingId : undefined}
        dir={own === undefined ? undefined : 'auto'}
        title={own === undefined ? undefined : name}
        tabIndex={folder !== undefined && narrow && board === 0 ? 0 : -1}
      >
        {board === 0 ? name : `${name}, continued`}
      </h3>
      {board === 0 && folder !== undefined && narrow && <span data-path-tip="">{folder}</span>}
      {board === 0 && (
        <span data-shelf-count="">
          {folder !== undefined && sorting ? `${count} not on a shelf` : count}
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
      {board === 0 && own !== undefined && (
        <span data-shelf-remove="">
          <IconButton label="Rename shelf" onClick={() => openNameBox({ kind: 'rename', shelf: own })}>
            <Pencil aria-hidden="true" className="size-4" />
          </IconButton>
          <IconButton label="Delete shelf" onClick={() => void deleteShelf(own)}>
            <Trash2 aria-hidden="true" className="size-4" />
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

  let message: React.ReactNode = null
  if (unreachable) {
    message = (
      <p data-board-message="">
        <TriangleAlert aria-hidden="true" className="size-4 shrink-0 text-warning" />
        {UNREACHABLE_MESSAGE}
      </p>
    )
  } else if (books.length === 0 && drag !== null && gap !== null) {
    message = (
      <div data-pile="" data-waiting-pile="">
        <DropGap drag={drag} />
      </div>
    )
  } else if (books.length === 0 && (own !== undefined || total > 0)) {
    message = <p data-board-message="">{own === undefined ? 'Every book here is on a shelf.' : 'Drag a book here.'}</p>
  } else if (books.length === 0) {
    message = (
      <div data-board-message="">
        <p>No PDF files here yet.</p>
        <Button variant="secondary" size="sm" onClick={() => void refreshLibrary()}>
          <RefreshCw aria-hidden="true" className="size-4" />
          Rescan
        </Button>
      </div>
    )
  }

  return (
    <section
      ref={section}
      data-shelf-row=""
      data-recent-books={place === 'recent' ? '' : undefined}
      data-own-shelf={own === undefined ? undefined : ''}
      data-drop={over}
      data-drop-target={framed ? '' : undefined}
      data-folder-shelf={folder === undefined ? undefined : ''}
      aria-labelledby={headingId}
      style={{ gridRow: flow.row + 1, gridColumn: `${flow.column} / span ${flow.span}` }}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
    >
      {boards.map((board, index) => (
        <Fragment key={index}>
          <div data-board="">
            <div data-board-piles="" style={{ gridTemplateColumns: `repeat(${flow.span}, minmax(0, 1fr))` }}>
              {board.map((pile) => (
                <div data-pile="" key={pile}>
                  {(piles[pile] ?? []).map((book, index) => (
                    <Fragment key={book.path}>
                      {drag !== null && gapPile === pile && gapAt === index && <DropGap drag={drag} />}
                      <Spine
                        scan={scan}
                        book={book}
                        recent={book.recent}
                        place={place}
                        stop={bookKey(book.path, place) === stop}
                        lifted={gapPile === pile && index < gapAt}
                      />
                    </Fragment>
                  ))}
                  {drag !== null && gapPile === pile && gapAt === piles[pile]?.length && <DropGap drag={drag} />}
                </div>
              ))}
              {message}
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
