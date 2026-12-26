// F-062: the Margin look's book record: the selected book's cover, page, latest highlights and
// actions, at the right of the shelf rows (over them in a narrow window).
//
//   click on a spine ─► selected ─► record        Escape / Close ─► closed, focus on the spine
//   second click of a double-click (anywhere) ─► opens the first click's book
//   Tab, beside the rows:  spine ─► main button … Close ─► what follows the spine in the rows ─► header
import { FileWarning, FolderSearch, LoaderCircle, TriangleAlert, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { BookNotesResult, LibraryScan } from '../../../../shared/ipc'
import { Button } from '../../components/ui/button'
import { IconButton } from '../../components/ui/icon-button'
import { positionTexts, recordOf, type RecordBook } from '../../lib/book-record'
import { cardTitle } from '../../lib/book-title'
import { COVER_FAILURE_LABEL } from '../../lib/cover-failure'
import { COLOR_LABELS } from '../../lib/highlight-color'
import { rowLabel } from '../../lib/highlight-order'
import { applyPageOffset } from '../../lib/page-labels'
import { modalStore } from '../zoom'
import {
  dropMadeCover,
  libraryStore,
  madeCover,
  madeCoversStore,
  openFromLibrary,
  removeFromRecent,
  requestCover,
  useLibrary
} from './index'
import { LIBRARY_HEADING_ID } from './recent-section'
import { RecordShelves } from './record-shelves'
import { relocateBook } from './relocate-book'

const narrowQuery = (): MediaQueryList => window.matchMedia('(max-width: 899.98px)')

/** Under 900 px the record covers the rows. For useSyncExternalStore. */
export const narrowWindow = {
  subscribe(changed: () => void): () => void {
    const query = narrowQuery()
    query.addEventListener('change', changed)
    return () => query.removeEventListener('change', changed)
  },
  matches: (): boolean => narrowQuery().matches
}

/** The book of the last single click on a spine; set before the record is mounted. */
let pendingOpen: string | null = null

/** null: a drag began (F-057), so no click opens anything. */
export function setPendingOpen(path: string | null): void {
  pendingOpen = path
}

const selectedSpine = (): HTMLElement | null => document.querySelector('[data-spine][aria-pressed="true"]')

/** The next or previous spine of the Recent row, taken before the selected one is removed. */
function recentNeighbour(): HTMLElement | undefined {
  const spines = [...document.querySelectorAll<HTMLElement>('[data-recent-card] [data-spine]')]
  const index = spines.findIndex((spine) => spine.getAttribute('aria-pressed') === 'true')
  return spines[index + 1] ?? spines[index - 1]
}

/** F-069: the columns change as books move, so a book may be drawn anew: found by its key. */
const byKey = (key: string | undefined): HTMLElement | null =>
  key === undefined ? null : document.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)

function closeRecord(): void {
  const spine = selectedSpine()
  libraryStore.getState().closeRecord()
  // After the render: in a narrow window the rows are inert until then.
  const key = spine?.dataset.key
  window.setTimeout(() => byKey(key)?.focus({ preventScroll: true }), 0)
}

interface RecordCover {
  url: string | null
  /** A second picture that can't be drawn: the plain cover, with nothing on its way. */
  broken: boolean
  onError(): void
}

/**
 * The cover's object URL: the queue's fresh bytes, else the saved one, else asked from the queue.
 * A picture that can't be drawn (a damaged cache file) is made again, once for each run of the effect.
 */
function useRecordCover(path: string, missing: boolean, failed: boolean, scan: LibraryScan | null): RecordCover {
  const [url, setUrl] = useState<string | null>(null)
  const [broken, setBroken] = useState(false)
  const remade = useRef(false)
  useEffect(() => {
    remade.current = false
    if (failed) return
    let alive = true
    const show = (bytes: Uint8Array): void => {
      setUrl(URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/webp' })))
    }
    const takeMade = (): boolean => {
      const bytes = madeCover(path)
      if (bytes === null) return false
      show(bytes)
      dropMadeCover(path)
      return true
    }
    const unsubscribe = madeCoversStore.subscribe(() => void takeMade())
    if (!takeMade()) {
      void window.bookReader
        .libraryGetCover(path)
        .catch(() => null)
        .then((bytes) => {
          if (!alive) return
          if (bytes !== null) show(bytes)
          else {
            setUrl(null)
            if (!missing) requestCover(path)
          }
        })
    }
    return () => {
      alive = false
      unsubscribe()
      setBroken(false)
    }
  }, [path, missing, failed, scan])
  // A new scan keeps the picture on show until another one is in; each URL goes when its img has left it.
  useEffect(() => {
    if (url === null) return
    return () => URL.revokeObjectURL(url)
  }, [url])
  const onError = (): void => {
    setUrl(null)
    if (remade.current || missing) return setBroken(true)
    remade.current = true
    requestCover(path)
  }
  return { url, broken, onError }
}

/** The book's latest highlights; null while they load. Read again after a new scan. */
function useBookNotes(path: string, scan: LibraryScan | null): BookNotesResult | null {
  const [notes, setNotes] = useState<BookNotesResult | null>(null)
  useEffect(() => {
    let alive = true
    void window.bookReader
      .loadBookNotes(path)
      .catch((): BookNotesResult => ({ status: 'unavailable' }))
      .then((result) => {
        if (alive) setNotes(result)
      })
    return () => {
      alive = false
    }
  }, [path, scan])
  return notes
}

function Highlights({ notes, pageCount }: { notes: BookNotesResult | null; pageCount?: number }): React.JSX.Element {
  let body: React.ReactNode
  if (notes === null) {
    body = (
      <div data-record-shimmer="highlights" aria-hidden="true" className="flex flex-col gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-4 animate-pulse rounded-sm bg-(--hairline) motion-reduce:animate-none" />
        ))}
      </div>
    )
  } else if (notes.status === 'unavailable') {
    body = <p className="text-muted">Highlights can't be shown.</p>
  } else if (notes.count === 0) {
    body = <p className="text-muted">No highlights yet.</p>
  } else {
    // A closed book: the highest page stands in when the page count isn't known.
    const pages = pageCount ?? Math.max(...notes.latest.map((note) => note.page))
    const labels = applyPageOffset(null, notes.pageOffset, pages)
    body = (
      <ul className="flex flex-col gap-3">
        {notes.latest.map((note, index) => (
          <li key={index} data-record-highlight="" className="flex items-start gap-2">
            <span
              data-record-swatch=""
              role="img"
              aria-label={COLOR_LABELS[note.color]}
              style={{ backgroundColor: `var(--highlight-${note.color})` }}
            />
            <div className="min-w-0 flex-1">
              <p dir="auto" className="line-clamp-2 break-words">
                {note.text ?? 'Area highlight'}
              </p>
              <p data-numbers="" className="text-sm text-muted">
                {rowLabel(note.page, labels)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    )
  }
  return (
    <section className="flex w-full flex-col gap-2">
      <h4 className="text-sm font-semibold">Latest highlights</h4>
      {body}
    </section>
  )
}

function RecordContent({ book, scan }: { book: RecordBook; scan: LibraryScan | null }): React.JSX.Element {
  const readNow = useLibrary((state) => state.titles[book.path])
  const cover = useLibrary((state) => state.covers[book.path])
  const [relocating, setRelocating] = useState(false)
  const title = cardTitle(readNow ?? book.title, book.fileName)
  const error = !book.missing && typeof cover === 'object' ? cover.error : null
  const { url, broken, onError } = useRecordCover(book.path, book.missing, error !== null, scan)
  /** No cover is on its way: the plain one doesn't shimmer. */
  const still = book.missing || cover === 'plain' || broken
  const notes = useBookNotes(book.path, scan)
  const position = positionTexts(book.page, book.pageCount, notes?.status === 'ok' ? notes.pageOffset : 0)
  const recent = book.recent

  const relocate = (): void => {
    if (recent === undefined) return
    setRelocating(true)
    void relocateBook(recent).finally(() => setRelocating(false))
  }

  const remove = async (): Promise<void> => {
    const neighbourKey = recentNeighbour()?.dataset.key
    await removeFromRecent(book.path)
    window.setTimeout(() => {
      // The record stays for a book on a folder's shelf; else focus goes to the next Recent spine.
      const target =
        libraryStore.getState().selected !== null
          ? document.querySelector<HTMLElement>('[data-record-main]')
          : (byKey(neighbourKey) ?? document.getElementById(LIBRARY_HEADING_ID))
      target?.focus()
    }, 0)
  }

  let image: React.ReactNode
  if (error !== null) {
    image = (
      <div className="flex h-34 w-24 flex-col items-center justify-center gap-2 rounded-sm border border-(--hairline) text-center text-sm">
        <FileWarning aria-hidden="true" className="size-6 text-(--danger)" />
        {COVER_FAILURE_LABEL[error]}
      </div>
    )
  } else if (url !== null) {
    image = <img src={url} alt="" onError={onError} className="h-34 w-24 rounded-sm border border-(--hairline) object-cover" />
  } else {
    image = (
      <div
        data-record-shimmer={still ? undefined : 'cover'}
        aria-hidden="true"
        className={`h-34 w-24 rounded-sm bg-(--hairline)${still ? '' : ' animate-pulse motion-reduce:animate-none'}`}
      />
    )
  }

  return (
    <div data-record-body="">
      <div data-record-head="" className="flex gap-4">
        <div className="shrink-0">{image}</div>
        <div className="flex min-w-0 flex-col items-start gap-1.5">
          <h3 data-record-title="" dir="auto" title={title} className="line-clamp-3 max-w-full font-semibold break-words">
            {title}
          </h3>
          <p dir="auto" data-record-file="" className="max-w-full break-words text-muted">
            {book.fileName}
          </p>
          {book.missing ? (
            <p className="flex items-center gap-2 text-sm font-semibold">
              <TriangleAlert aria-hidden="true" className="size-4 text-warning" />
              Missing
            </p>
          ) : (
            <p data-numbers="" className="text-muted">
              {position.line}
            </p>
          )}
        </div>
      </div>
      {book.missing ? (
        <Button
          data-record-main=""
          variant="primary"
          size="lg"
          className="w-full"
          disabled={relocating}
          aria-busy={relocating}
          onClick={relocate}
        >
          {relocating ? (
            <LoaderCircle aria-hidden="true" className="size-4 shrink-0 motion-safe:animate-spin" />
          ) : (
            <FolderSearch aria-hidden="true" className="size-4 shrink-0" />
          )}
          Relocate book…
        </Button>
      ) : (
        <Button
          data-record-main=""
          variant="primary"
          size="lg"
          className="w-full"
          onClick={() => void openFromLibrary(book.path)}
        >
          {position.button}
        </Button>
      )}
      {!book.missing && error === null && <RecordShelves path={book.path} />}
      <Highlights notes={notes} pageCount={book.pageCount} />
      {notes?.status === 'ok' && notes.count > notes.latest.length && (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => libraryStore.getState().showNotebook()}>
          All {notes.count} highlights in the Notebook
        </Button>
      )}
      <div data-record-path="">
        <h4 className="text-muted">File</h4>
        <p dir="auto" className="text-muted">
          {book.path}
        </p>
      </div>
      {recent !== undefined && (
        <Button variant="ghost" size="sm" data-record-remove="" onClick={() => void remove()}>
          Remove from recent
        </Button>
      )}
    </div>
  )
}

/** What Tab can reach in the shelf rows, in page order. */
const rowControls = (): HTMLElement[] => [
  ...document.querySelectorAll<HTMLElement>('[data-shelf-rows] button:not(:disabled):not([tabindex="-1"])')
]

export function BookRecordPanel({
  root,
  header,
  narrow
}: {
  /** The Library's scrolling element and its sticky header: the record goes below and beside them. */
  root: HTMLElement | null
  header: HTMLElement | null
  narrow: boolean
}): React.JSX.Element | null {
  const selected = useLibrary((state) => state.selected)
  const scan = useLibrary((state) => state.scan)
  const recent = useLibrary((state) => state.recent)
  const panel = useRef<HTMLElement>(null)
  const [place, setPlace] = useState({ top: 0, right: 0 })
  const book = selected === null ? null : recordOf(selected.path, scan, recent)
  const open = book !== null
  const path = selected?.path

  useEffect(() => {
    const click = (event: MouseEvent): void => {
      if (event.detail <= 1) pendingOpen = null
      if (event.detail !== 2 || pendingOpen === null) return
      event.preventDefault()
      event.stopPropagation()
      void openFromLibrary(pendingOpen)
      pendingOpen = null
    }
    window.addEventListener('click', click, true)
    return () => {
      window.removeEventListener('click', click, true)
      pendingOpen = null
    }
  }, [])

  useEffect(() => {
    if (!open || root === null || header === null) return
    const measure = (): void => setPlace({ top: header.offsetHeight, right: root.offsetWidth - root.clientWidth })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(header)
    observer.observe(root)
    return () => observer.disconnect()
  }, [open, root, header, narrow])

  // Under 900 px the spine is inert behind the record: the focus goes to the main button.
  useEffect(() => {
    if (open && narrow) panel.current?.querySelector<HTMLElement>('[data-record-main]')?.focus({ preventScroll: true })
  }, [open, narrow, path])

  useEffect(() => {
    if (!open) return
    // On `document`, so it runs before the window's listeners (the Library, then fullscreen).
    const keydown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || modalStore.getState().isModalOpenExcept('library')) return
      if (event.key === 'Escape') {
        event.preventDefault()
        closeRecord()
        return
      }
      if (event.key !== 'Tab' || narrow || panel.current === null) return
      const spine = selectedSpine()
      if (spine === null) return
      const controls = [...panel.current.querySelectorAll<HTMLElement>('button:not(:disabled)')]
      const first = controls[0]
      const last = controls[controls.length - 1]
      const rows = rowControls()
      // F-057: a book can come to a shelf whose Tab stop is another book: that one stands in for it.
      const stop = rows.includes(spine)
        ? spine
        : (spine.closest('[data-now-pile], [data-shelf-row]')?.querySelector<HTMLElement>('[data-spine][tabindex="0"]') ?? spine)
      const after = rows[rows.indexOf(stop) + 1]
      const active = document.activeElement
      // F-057: the record had its turn after the spine: from the last shelf control Tab goes on past it
      // (from its last button, by the browser), else the header is never reached.
      if (!event.shiftKey && active !== spine && active !== stop && active === rows[rows.length - 1]) {
        last?.focus({ preventScroll: true })
        return
      }
      let target: HTMLElement | undefined
      if (!event.shiftKey && (active === spine || active === stop)) target = first
      else if (event.shiftKey && active === first) target = spine
      else if (!event.shiftKey && active === last) target = after
      else if (event.shiftKey && active === after) target = last
      if (target === undefined) return
      event.preventDefault()
      target.focus()
    }
    document.addEventListener('keydown', keydown)
    return () => document.removeEventListener('keydown', keydown)
  }, [open, narrow])

  if (book === null) return null
  return (
    <aside
      ref={panel}
      data-book-record=""
      aria-label="Book record"
      className={narrow ? 'left-0' : 'w-90'}
      style={{ top: place.top, right: place.right }}
    >
      <RecordContent key={book.path} book={book} scan={scan} />
      {/* Last in Tab order, drawn at the top right. */}
      <IconButton label="Close" className="absolute top-3 right-3" onClick={closeRecord}>
        <X aria-hidden="true" className="size-5" />
      </IconButton>
    </aside>
  )
}
