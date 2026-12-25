// F-069: the first board of the Margin Library: the book being read lying open, its title, page and
// `Continue reading`, and from 4 columns the other books being read as a pile in the last column.
// The pictures of its two pages come in F-070; until then one sheet carries the title.
//
//   DOM (= Tab order): text · open book · pile      drawn: open book · text · pile
import type { LibraryScan } from '../../../../shared/ipc'
import { Button } from '../../components/ui/button'
import { shelfCount, spineColour } from '../../lib/spine'
import { bookTitleOf } from './library-card'
import { openFromLibrary } from './index'
import type { ShelfEntry } from './shelf'
import { useShelfKeys } from './shelf-keys'
import { bookKey, BookTip, clothStyle, Spine, useShelfBook } from './spine'

/** The thin lines at an outer edge: the pages lying at that side, 2 px each. */
const edgeWidth = (share: number): number => 2 * (1 + Math.round(4 * share))

function OpenBook({ book, scan }: { book: ShelfEntry; scan: LibraryScan }): React.JSX.Element {
  const { title, label, selected, ref, click } = useShelfBook(book, scan, book.recent)
  const page = book.page ?? 1
  const read = book.pageCount !== undefined && book.pageCount > 0 ? page / book.pageCount : 0
  // The saved page's side: an even page lies left, an odd one right.
  const side = page % 2 === 0 ? 0 : 1
  return (
    <div data-recent-card="">
      <div data-spine-box="">
        <button
          ref={ref}
          type="button"
          data-key={bookKey(book.path, true)}
          data-book-card=""
          data-spine=""
          data-open-book=""
          data-file-stem={bookTitleOf(book.fileName)}
          aria-label={label}
          aria-pressed={selected}
          onClick={click}
          style={clothStyle(spineColour(title))}
        >
          <span data-edge="" aria-hidden="true" style={{ width: edgeWidth(read) }} />
          {[0, 1].map((sheet) => (
            <span key={sheet} data-sheet="" aria-hidden="true">
              {sheet === side && <span dir="auto">{title}</span>}
            </span>
          ))}
          <span data-edge="" aria-hidden="true" style={{ width: edgeWidth(1 - read) }} />
        </button>
        <BookTip title={title} fileName={book.fileName} />
      </div>
    </div>
  )
}

function ReadingText({ book, scan }: { book: ShelfEntry; scan: LibraryScan }): React.JSX.Element {
  const { title } = useShelfBook(book, scan, book.recent)
  const { page = 1, pageCount = 1 } = book
  return (
    <div data-now-text="">
      <h4 dir="auto" title={title}>
        {title}
      </h4>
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
  const { stop, onFocus, onKeyDown } = useShelfKeys(pile.map((book) => bookKey(book.path, true)))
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
                    stop={bookKey(book.path, true) === stop}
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
