// F-069: the first board of the Margin Library: the book being read lying open, its title, page and
// `Continue reading`, and from 4 columns the other books being read as a pile in the last column.
// F-070: the two saved pages lie on the sheets and the chapter stands under the title; until the
// pictures are there (or when they can't be had) one sheet carries the title.
//
//   DOM (= Tab order): text · open book · pile      drawn: open book · text · pile
import { useEffect } from 'react'
import { useStore } from 'zustand'
import type { LibraryScan } from '../../../../shared/ipc'
import { Button } from '../../components/ui/button'
import { edgeLines } from '../../lib/open-pages'
import { shelfCount, spineColour } from '../../lib/spine'
import { bookTitleOf } from './library-card'
import { closeOpenPages, openFromLibrary, showOpenPages, useLibrary } from './index'
import { openPagesKey, openPagesStore, type OpenPagesState } from './open-pages-store'
import type { ShelfEntry } from './shelf'
import { useShelfKeys } from './shelf-keys'
import { bookKey, BookTip, clothStyle, noNativeDrag, Spine, useShelfBook } from './spine'

/** The open book's pictures and chapter, when the store holds this book and page. */
function useOpenPages(book: ShelfEntry): OpenPagesState | null {
  const key = openPagesKey(book.path, book.page ?? 1)
  return useStore(openPagesStore, (state) => (state.key === key ? state : null))
}

/** A page's picture, filtered for the theme as in the reader. */
function PagePicture({ page, url, wide }: { page: number; url?: string; wide?: boolean }): React.JSX.Element {
  return <img data-open-page={page} data-wide={wide ? '' : undefined} src={url} alt="" aria-hidden="true" />
}

function OpenBook({ book, scan }: { book: ShelfEntry; scan: LibraryScan }): React.JSX.Element {
  const { title, label, selected, ref, click, press } = useShelfBook(book, scan, book.recent, 'recent')
  const page = book.page ?? 1
  const read = book.pageCount !== undefined && book.pageCount > 0 ? page / book.pageCount : 0
  const direction = book.recent?.direction ?? 'ltr'
  const open = useOpenPages(book)
  const layout = open?.state === 'ready' ? open.layout : null
  const lines = edgeLines(read, direction)
  // The two sides in reading order; before the pictures the title lies on the saved page's side
  // (an even page first, an odd one second).
  const sides = [0, 1].map((side) => {
    let content: React.ReactNode = null
    let blank = false
    if (layout === null) {
      if (side === (page % 2 === 0 ? 0 : 1)) content = <span dir="auto">{title}</span>
    } else if (layout.kind === 'sides') {
      const shown = side === 0 ? layout.first : layout.second
      blank = shown === null
      if (shown !== null) content = <PagePicture page={shown} url={open?.urls.get(shown)} />
    }
    return (
      <span key={side} data-sheet="" data-blank={blank ? '' : undefined} aria-hidden="true">
        {content}
      </span>
    )
  })
  return (
    <div data-recent-card="">
      <div data-spine-box="">
        <button
          ref={ref}
          type="button"
          data-key={bookKey(book.path, 'recent')}
          data-book-card=""
          data-spine=""
          data-open-book=""
          data-file-stem={bookTitleOf(book.fileName)}
          aria-label={label}
          aria-pressed={selected}
          onClick={click}
          onPointerDown={press}
          onDragStart={noNativeDrag}
          style={clothStyle(spineColour(title))}
        >
          <span data-edge="" aria-hidden="true" style={{ width: 2 * lines.left }} />
          <span data-spread="">
            {direction === 'rtl' ? [...sides].reverse() : sides}
            {layout?.kind === 'wide' && <PagePicture page={layout.page} url={open?.urls.get(layout.page)} wide />}
          </span>
          <span data-edge="" aria-hidden="true" style={{ width: 2 * lines.right }} />
        </button>
        <BookTip title={title} fileName={book.fileName} />
      </div>
    </div>
  )
}

function ReadingText({ book, scan }: { book: ShelfEntry; scan: LibraryScan }): React.JSX.Element {
  const { title } = useShelfBook(book, scan, book.recent, 'recent')
  const { page = 1, pageCount = 1 } = book
  const chapter = useOpenPages(book)?.chapter ?? null
  return (
    <div data-now-text="">
      <h4 dir="auto" title={title}>
        {title}
      </h4>
      {/* Always there, so nothing below moves when the chapter arrives. */}
      <p data-chapter="" dir="auto" title={chapter ?? undefined}>
        {chapter}
      </p>
      <p data-numbers="">
        Page {page} of {pageCount}
      </p>
      <div data-reading-progress="" aria-hidden="true">
        <span style={{ width: `${(100 * page) / pageCount}%` }} />
      </div>
      <Button variant="primary" size="lg" data-continue="" onClick={() => void openFromLibrary(book.path)}>
        Continue reading
      </Button>
    </div>
  )
}

export function ReadingNow({
  current,
  pile,
  count,
  columns,
  scan
}: {
  current: ShelfEntry
  pile: readonly ShelfEntry[]
  count: number
  columns: number
  scan: LibraryScan
}): React.JSX.Element {
  const { stop, onFocus, onKeyDown } = useShelfKeys(pile.map((book) => bookKey(book.path, 'recent')))
  const shown = useLibrary((state) => state.shown)
  const { path, page = 1 } = current
  const direction = current.recent?.direction ?? 'ltr'
  useEffect(() => showOpenPages(path, page, direction), [path, page, direction, scan, shown])
  useEffect(() => closeOpenPages, [])
  return (
    <section data-shelf-row="" data-reading-now="" aria-labelledby="library-reading-now">
      <div data-board="">
        <div data-now="" data-small={columns <= 2 ? '' : undefined}>
          <ReadingText book={current} scan={scan} />
          <OpenBook book={current} scan={scan} />
          {pile.length > 0 && (
            <div
              data-now-pile=""
              onFocus={onFocus}
              onKeyDown={onKeyDown}
              style={{ width: `calc((100% - ${(columns - 1) * 24}px) / ${columns})` }}
            >
              <div data-pile="">
                {pile.map((book) => (
                  <Spine
                    key={book.path}
                    scan={scan}
                    book={book}
                    recent={book.recent}
                    place="recent"
                    stop={bookKey(book.path, 'recent') === stop}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
        <div data-board-line="" />
      </div>
      <div data-shelf-label="">
        <h3 id="library-reading-now">Reading now</h3>
        <span data-shelf-count="">{shelfCount(count)}</span>
      </div>
    </section>
  )
}
