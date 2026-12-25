// F-060 and F-069: the Margin look's Library body: Reading now, then the Recent shelf and one shelf
// for each library folder, flowing on a grid of columns. A book stands on the shelf of the longest
// folder that holds it; a Recent book also lies in Reading now or on Recent.
import { useContext, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { LibraryBook, LibraryScan, RecentBook } from '../../../../shared/ipc'
import { flowShelves, gridColumns, piles, readingNow } from '../../lib/piles'
import { folderName, rowOfBook } from '../../lib/spine'
import { useLibrary } from './index'
import { ReadingNow } from './reading-now'
import { useFocusFirstRecent } from './recent-section'
import { Shelf, type ShelfEntry } from './shelf'
import { NearViewRootContext } from './use-near-view'

const BLANKS = 3
const SELECTED = '[data-spine][aria-pressed="true"]'

/**
 * The columns that fit, measured on a ruler of the body's width. When they change (the record opens,
 * the window is resized) piles move: the selected book keeps its height in the window, and the
 * focused book keeps the focus even when it is drawn anew on another board.
 */
function useColumns(): [number | null, React.RefObject<HTMLDivElement | null>] {
  const ruler = useRef<HTMLDivElement>(null)
  const known = useRef<number | null>(null)
  const [columns, setColumns] = useState<number | null>(null)
  const root = useContext(NearViewRootContext)

  useLayoutEffect(() => {
    const element = ruler.current
    if (element === null) return
    const fit = (): number | null => (element.clientWidth > 0 ? gridColumns(element.clientWidth) : null)
    const first = fit()
    if (first !== null) {
      known.current = first
      setColumns(first)
    }
    const observer = new ResizeObserver(() => {
      const next = fit()
      if (next === null || next === known.current) return
      known.current = next
      const top = document.querySelector(SELECTED)?.getBoundingClientRect().top
      const focused = document.activeElement
      const key = focused instanceof HTMLElement ? focused.dataset.key : undefined
      flushSync(() => setColumns(next))
      const selected = document.querySelector(SELECTED)
      if (top !== undefined && selected !== null && root !== null) {
        root.scrollTop += selected.getBoundingClientRect().top - top
      }
      if (key !== undefined && focused !== null && !focused.isConnected) {
        document.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true })
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [root])

  return [columns, ruler]
}

export function Shelves({
  scan,
  recent,
  focusRecent
}: {
  /** null: the first scan's answer isn't back. */
  scan: LibraryScan | null
  recent: RecentBook[]
  focusRecent: boolean
}): React.JSX.Element {
  const [columns, ruler] = useColumns()
  const covers = useLibrary((state) => state.covers)
  useFocusFirstRecent(focusRecent, scan !== null && columns !== null && (recent.length > 0 || scan.books.length > 0))
  const { byFolder, byPath } = useMemo(() => {
    const byFolder = new Map<string, LibraryBook[]>()
    const byPath = new Map<string, LibraryBook>()
    const folders = scan?.folders.map((folder) => folder.path) ?? []
    for (const book of scan?.books ?? []) {
      byPath.set(book.path, book)
      const folder = rowOfBook(book.path, folders)
      if (folder === null) continue
      const row = byFolder.get(folder)
      if (row === undefined) byFolder.set(folder, [book])
      else row.push(book)
    }
    return { byFolder, byPath }
  }, [scan])

  let body: React.ReactNode = null
  if (columns !== null && scan === null) {
    body = (
      <div data-waiting="" aria-hidden="true">
        <div data-board-piles="" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {Array.from({ length: columns }, (_, column) => (
            <div data-pile="" key={column}>
              {Array.from({ length: BLANKS }, (_, i) => (
                <div key={i} data-testid="spine-blank" className="animate-pulse motion-reduce:animate-none" />
              ))}
            </div>
          ))}
        </div>
        <div data-board-line="" />
      </div>
    )
  } else if (columns !== null && scan !== null) {
    const entry = (book: RecentBook): ShelfEntry => ({
      path: book.path,
      fileName: book.fileName,
      title: book.title ?? byPath.get(book.path)?.title ?? { state: 'unread' },
      page: book.page,
      pageCount: book.pageCount,
      recent: book
    })
    const unreadable = new Set(recent.filter((book) => typeof covers[book.path] === 'object').map((book) => book.path))
    const now = readingNow(recent, columns, unreadable)
    const shelves = [
      ...(now.rest.length > 0 ? [{ key: 'recent', name: 'Recent', piles: piles(now.rest.map(entry)) }] : []),
      ...scan.folders.map((folder) => ({
        key: `folder ${folder.path}`,
        name: folderName(folder.path),
        folder: folder.path,
        unreachable: folder.status === 'unreachable',
        piles: piles<ShelfEntry>(byFolder.get(folder.path) ?? [])
      }))
    ]
    const places = flowShelves(
      shelves.map((shelf) => shelf.piles.length),
      columns
    )
    body = (
      <>
        {scan.folders.length === 0 && recent.length === 0 && (
          <div>
            <p className="text-muted">Your shelf is empty.</p>
            <div data-board-line="" />
          </div>
        )}
        {now.current !== null && (
          <ReadingNow
            current={entry(now.current)}
            pile={now.pile.map(entry)}
            count={now.count}
            columns={columns}
            scan={scan}
          />
        )}
        <div data-shelf-grid="" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {shelves.map(({ key, ...shelf }, index) => (
            <Shelf key={key} {...shelf} place={places[index]!} scan={scan} />
          ))}
        </div>
        {scan.truncated && <p className="text-sm text-muted">Showing the first 5,000 books.</p>}
      </>
    )
  }

  return (
    <div data-piles="">
      <div ref={ruler} aria-hidden="true" />
      {body}
    </div>
  )
}
