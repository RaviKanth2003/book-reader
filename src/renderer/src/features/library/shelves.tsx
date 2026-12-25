// F-060: the Margin look's Library body: the Recent shelf, then one shelf for each library folder.
// A book stands in the row of the longest folder that holds it, and also in Recent.
import { RefreshCw, TriangleAlert, X } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { LibraryBook, LibraryScan, RecentBook } from '../../../../shared/ipc'
import { Button } from '../../components/ui/button'
import { IconButton } from '../../components/ui/icon-button'
import { isSameBookPath } from '../../lib/book-file'
import { folderName, rowOfBook, spinesInLines } from '../../lib/spine'
import { middleTruncate, UNREACHABLE_MESSAGE } from './folder-pills'
import { refreshLibrary, removeLibraryFolder, useLibrary } from './index'
import { RECENT_HEADING_ID, useFocusFirstRecent } from './recent-section'
import { Spine, spineSize } from './spine'

const BLANKS = 6
const ROW = 'flex items-start gap-4 border-b border-(--hairline) pb-4'
const LABEL = 'flex w-37.5 shrink-0 flex-col items-start gap-1'
const NAME = 'max-w-full text-base font-semibold break-words text-text'
const SPINES = 'flex w-full min-w-0 flex-wrap items-start gap-1'

/**
 * F-062: a row's spines. One longer than two lines shows two, with `Show all <n>` (the choice isn't
 * kept); the selected spine is always among those shown.
 */
function ShelfSpines<T extends { path: string; pageCount?: number }>({
  books,
  fromRecent,
  render,
  children
}: {
  books: readonly T[]
  fromRecent: boolean
  render(book: T): React.ReactNode
  children?: React.ReactNode
}): React.JSX.Element {
  const row = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState<number | null>(null)
  const [all, setAll] = useState(false)
  const covers = useLibrary((state) => state.covers)
  const selected = useLibrary((state) => state.selected)

  useLayoutEffect(() => {
    const element = row.current
    if (element === null) return
    const measure = (): void => setWidth(element.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const widths = books.map((book) => spineSize(book.pageCount, covers[book.path]))
  const fits = width === null ? books.length : spinesInLines(widths, width)
  const long = fits < books.length
  const chosen =
    selected !== null && selected.fromRecent === fromRecent
      ? books.findIndex((book) => isSameBookPath(book.path, selected.path))
      : -1
  const shown = all || !long ? books : books.slice(0, Math.max(fits, chosen + 1))

  return (
    <div className="flex min-w-0 flex-1 flex-col items-start gap-3">
      <div ref={row} className={SPINES}>
        {shown.map(render)}
        {children}
      </div>
      {long && (
        <Button variant="secondary" size="sm" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${books.length}`}
        </Button>
      )}
    </div>
  )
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
  useFocusFirstRecent(focusRecent, scan !== null && recent.length > 0)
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

  if (scan === null) {
    return (
      <div className={ROW} aria-hidden="true">
        <div className={LABEL} />
        <div className={`${SPINES} flex-1`}>
          {Array.from({ length: BLANKS }, (_, i) => (
            <div
              key={i}
              data-testid="spine-blank"
              className="h-37.5 w-10 animate-pulse rounded-sm bg-(--hairline) motion-reduce:animate-none"
            />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {scan.folders.length === 0 && recent.length === 0 && (
        <p className="border-b border-(--hairline) pb-4 text-muted">Your shelf is empty.</p>
      )}
      {recent.length > 0 && (
        <section data-shelf-row="" data-recent-books="" aria-labelledby={RECENT_HEADING_ID} className={ROW}>
          <div data-shelf-label="" className={LABEL}>
            <h3 id={RECENT_HEADING_ID} tabIndex={-1} className={NAME}>
              Recent
            </h3>
          </div>
          <ShelfSpines
            books={recent}
            fromRecent
            render={(book) => (
              <Spine
                key={book.path}
                scan={scan}
                recent={book}
                book={{
                  path: book.path,
                  fileName: book.fileName,
                  title: book.title ?? byPath.get(book.path)?.title ?? { state: 'unread' },
                  page: book.page,
                  pageCount: book.pageCount
                }}
              />
            )}
          />
        </section>
      )}
      {scan.folders.map((folder, index) => {
        const books = byFolder.get(folder.path) ?? []
        const unreachable = folder.status === 'unreachable'
        const headingId = `shelf-folder-${index}`
        return (
          <section key={folder.path} data-shelf-row="" aria-labelledby={headingId} className={ROW}>
            <div data-shelf-label="" className={LABEL}>
              <h3 id={headingId} className={NAME}>
                {folderName(folder.path)}
              </h3>
              <p className="max-w-full text-sm break-words text-muted" title={folder.path}>
                Folder · {middleTruncate(folder.path)}
              </p>
              {unreachable && (
                <p className="flex flex-col gap-1 text-sm text-muted">
                  <TriangleAlert aria-hidden="true" className="size-4 text-warning" />
                  {UNREACHABLE_MESSAGE}
                </p>
              )}
              <IconButton size="sm" label="Remove folder" onClick={() => void removeLibraryFolder(folder.path)}>
                <X aria-hidden="true" className="size-4" />
              </IconButton>
            </div>
            <ShelfSpines books={books} fromRecent={false} render={(book) => <Spine key={book.path} scan={scan} book={book} />}>
              {!unreachable && books.length === 0 && (
                <div className="flex flex-col items-start gap-2">
                  <p className="text-muted">No PDF files here yet.</p>
                  <Button variant="secondary" size="sm" onClick={() => void refreshLibrary()}>
                    <RefreshCw aria-hidden="true" className="size-4" />
                    Rescan
                  </Button>
                </div>
              )}
            </ShelfSpines>
          </section>
        )
      })}
      {scan.truncated && <p className="text-sm text-muted">Showing the first 5,000 books.</p>}
    </div>
  )
}
