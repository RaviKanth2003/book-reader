// One book of the library (F-011): its cover (page 1), or a shimmer while it is made, or an error
// cover with the reason; the title below. The whole card is one button that opens the book.
//
//   in or next to the view ─► a cover the queue just made ─► shown at once
//                           ─► 'missing' in this scan ─► the cover queue makes it
//                           ─► else library:get-cover (covers\) ─► blob: URL
//   out of the view ─► the image is dropped (its blob: URL revoked); it comes back from covers\
import { BookOpen, FileWarning, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import type { LibraryBook, LibraryScan, RecentBook } from '../../../../shared/ipc'
import { CardButton } from '../../components/ui/card-button'
import { cardTitle } from '../../lib/book-title'
import { COVER_FAILURE_LABEL } from '../../lib/cover-failure'
import { pageOfLabel, progressPercent } from '../../lib/recent-progress'
import type { CoverState } from '../../stores/library-store'
import {
  coverAttribute,
  dropMadeCover,
  enqueueCover,
  enqueueTitle,
  libraryStore,
  madeCover,
  madeCoversStore,
  openFromLibrary,
  useLibrary
} from './index'
import { useNearView } from './use-near-view'

/** The file name without `.pdf`: the card's `data-file-stem` (F-027: the shown title can differ). */
export const bookTitleOf = (fileName: string): string => fileName.replace(/\.pdf$/i, '')

const webpUrl = (bytes: Uint8Array): string =>
  URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/webp' }))

export function LibraryCard({
  book,
  scan,
  state,
  recent
}: {
  book: LibraryBook
  /** The scan this card belongs to: a newer one that says 'missing' makes the cover again. */
  scan: LibraryScan
  state: CoverState | undefined
  /** F-012: a Recent card: its progress under the title, dimmed with a Missing badge when the file is gone. */
  recent?: RecentBook
}): React.JSX.Element {
  const [element, setElement] = useState<HTMLButtonElement | null>(null)
  const near = useNearView(element)
  const hasMade = useStore(madeCoversStore, (s) => s.made[book.path] !== undefined)
  /** The image shown, with the scan it was taken for. */
  const [image, setImage] = useState<{ url: string; scan: LibraryScan } | null>(null)
  const [loaded, setLoaded] = useState(false)
  /** A cached cover that can't be decoded is made again once (F-012, F-011's backlog). */
  const [remaking, setRemaking] = useState(false)
  /** The scan a remake was started in: a newer scan drops the cover queue, so the remake starts over. */
  const [remakingScan, setRemakingScan] = useState(scan)
  if (remakingScan !== scan) {
    setRemakingScan(scan)
    if (remaking) setRemaking(false)
  }
  /**
   * A Recent book outside every library folder gets its cover made like a library book's (batch-5:
   * main accepts the paths in `recentBooks` for library:read and save-cover); a missing file doesn't.
   */
  const missing = recent !== undefined && !recent.exists
  const error = typeof state === 'object' ? state.error : null
  // F-027: a title read this session comes before the scan's cached one; unread shows the cleaned file name.
  const readNow = useLibrary((s) => s.titles[book.path])
  const titleState = readNow ?? book.title

  // Adjusted during render (React's "previous value" pattern): drop the image when the card
  // leaves the view (memory, plan R1), or when a newer scan says the cover is 'missing' (a replaced
  // file): it is made again. An unchanged book keeps its image over a rescan (no flash); an
  // undecodable cached cover is handled by onImageError (F-012, F-011's backlog).
  if (image !== null && (!near || (image.scan !== scan && book.cover === 'missing'))) {
    setImage(null)
    setLoaded(false)
  }

  // Revoke each blob: URL when it is replaced or the card unmounts.
  useEffect(() => {
    if (image === null) return
    const { url } = image
    return () => URL.revokeObjectURL(url)
  }, [image])

  useEffect(() => {
    if (!near || error !== null || image !== null || missing) return
    const made = madeCover(book.path)
    // Being made again after an undecodable cover: wait for the fresh bytes (hasMade changes).
    if (remaking && made === null) return
    if (made === null && book.cover === 'missing' && state !== 'shown') {
      enqueueCover(book.path)
      return
    }
    let active = true
    // A cover the queue just made needs no trip to main (and works when covers\ can't be written).
    const request = made !== null ? Promise.resolve(made) : window.bookReader.libraryGetCover(book.path).catch(() => null)
    void request.then((bytes) => {
      if (!active) return
      if (bytes === null) {
        enqueueCover(book.path)
        return
      }
      setImage({ url: webpUrl(bytes), scan })
      dropMadeCover(book.path)
    })
    return () => {
      active = false
    }
  }, [near, error, image, scan, book.path, book.cover, state, hasMade, missing, remaking])

  // A newer scan kept the image of an unchanged book (no flash). Its cached file may have gone bad
  // since (F-012, F-011's backlog): read it again off screen; if it can't be decoded, drop the
  // image like onImageError does and make the cover again.
  const shownScan = image?.scan ?? null
  const imageErrorRef = useRef<() => void>(() => undefined)
  useEffect(() => {
    if (shownScan === null || shownScan === scan || missing || !near) return
    let active = true
    void window.bookReader
      .libraryGetCover(book.path)
      .catch(() => null)
      .then((bytes) => {
        if (!active || bytes === null) return
        const url = webpUrl(bytes)
        const probe = new Image()
        probe.onload = () => URL.revokeObjectURL(url)
        probe.onerror = () => {
          URL.revokeObjectURL(url)
          if (active) imageErrorRef.current()
        }
        probe.src = url
      })
    return () => {
      active = false
    }
  }, [shownScan, scan, book.path, missing, near])

  // F-027: a shown cover with no title read yet: ask for the title alone (once per path per queue).
  const titleUnread = titleState.state === 'unread'
  useEffect(() => {
    if (loaded && error === null && !missing && titleUnread) enqueueTitle(book.path)
  }, [loaded, error, missing, titleUnread, book.path])

  // The store says 'shown' once the image is on screen (also again after a new scan reset it).
  useEffect(() => {
    if (loaded && error === null && state !== 'shown') libraryStore.getState().setCover(book.path, 'shown')
  }, [loaded, error, state, book.path])

  const title = cardTitle(titleState, book.fileName)
  const label = error === null ? title : `${title} ${COVER_FAILURE_LABEL[error]}`
  const pageLabel = recent === undefined ? null : pageOfLabel(recent.page, recent.pageCount)

  // The image can't be decoded: drop it and ask the queue to make the cover again, once; a second
  // failure gives the error cover.
  const onImageError = (): void => {
    setImage(null)
    setLoaded(false)
    if (remaking) {
      libraryStore.getState().setCover(book.path, { error: 'unreadable' })
      return
    }
    setRemaking(true)
    libraryStore.getState().setCover(book.path, 'loading')
    enqueueCover(book.path)
  }

  useEffect(() => {
    imageErrorRef.current = onImageError
  })

  return (
    <CardButton
      ref={setElement}
      data-book-card=""
      data-file-stem={bookTitleOf(book.fileName)}
      data-cover={coverAttribute(state)}
      aria-label={label}
      title={book.fileName}
      onClick={() => void openFromLibrary(book.path)}
    >
      <span
        className={[
          'relative flex h-50 w-full items-center justify-center overflow-hidden rounded-md bg-surface-raised shadow-page',
          'transition-transform duration-(--duration-fast) ease-soft group-hover:-translate-y-1 group-focus-visible:-translate-y-1',
          missing ? 'opacity-50' : ''
        ].join(' ')}
      >
        {error !== null ? (
          <span className="flex flex-col items-center gap-2 p-3 text-center">
            <FileWarning aria-hidden="true" className="size-8 text-danger" />
            <span className="text-sm font-semibold text-text">{COVER_FAILURE_LABEL[error]}</span>
          </span>
        ) : (
          <>
            {/* ADV-05: a card waiting for its cover is a tinted tile with a book icon, never plain white. */}
            {!loaded && (
              <span
                data-cover-placeholder=""
                aria-hidden="true"
                className={[
                  'absolute inset-0 flex items-center justify-center bg-accent-soft text-muted',
                  missing ? '' : 'animate-pulse motion-reduce:animate-none'
                ].join(' ')}
              >
                <BookOpen className="size-10" />
              </span>
            )}
            {image !== null && (
              <img
                src={image.url}
                alt=""
                draggable={false}
                className={[
                  'relative h-full w-full object-contain transition-opacity duration-(--duration-fast) ease-soft motion-reduce:transition-none',
                  loaded ? 'opacity-100' : 'opacity-0'
                ].join(' ')}
                onLoad={() => setLoaded(true)}
                onError={onImageError}
              />
            )}
          </>
        )}
      </span>
      <span dir="auto" className="line-clamp-2 min-h-[2lh] text-sm font-semibold break-words text-text">
        {title}
      </span>
      {missing && (
        <span className="inline-flex w-fit items-center gap-1 rounded-pill bg-surface-raised px-2 py-0.5 text-xs font-semibold text-warning-text">
          <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />
          Missing
        </span>
      )}
      {recent !== undefined && pageLabel !== null && (
        <span className="mt-auto flex flex-col gap-2">
          <span data-numbers="" className="text-xs text-muted tabular-nums">{pageLabel}</span>
          <span
            role="progressbar"
            aria-label="Reading progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercent(recent.page, recent.pageCount)}
            className="block h-1 w-full overflow-hidden rounded-pill bg-muted/30"
          >
            <span
              className="block h-full min-w-1 rounded-pill bg-accent"
              style={{ width: `${progressPercent(recent.page, recent.pageCount)}%` }}
            />
          </span>
        </span>
      )}
    </CardButton>
  )
}
