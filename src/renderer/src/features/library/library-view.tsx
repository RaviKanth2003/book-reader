// The library page (F-011): the header (heading, Add folder, Rescan, Open a file), the folder
// pills and "All books" as a grid of cards, with its loading, empty and error states.
// F-050: a `Books | Notebook` switch in the heading's place (the heading stays, hidden but for
// screen readers); `Notebook` shows every book's highlights instead of the folders, Recent and grid.
import { BookOpen, FolderPlus, RefreshCw } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Button } from '../../components/ui/button'
import { displayTitle } from '../../lib/book-title'
import { useOpenBook } from '../../stores/open-book-store'
import { notebookStore, NotebookTabs, NotebookView } from '../notebook'
import { useSettings } from '../themes'
import { BookRecordPanel, narrowWindow } from './book-record'
import { FolderPills } from './folder-pills'
import { BackToBookButton } from './back-to-book-button'
import { addLibraryFolder, libraryStore, refreshLibrary, useLibrary } from './index'
import { LibraryCard } from './library-card'
import { LIBRARY_HEADING_ID, RecentSection } from './recent-section'
import { Shelves } from './shelves'
import { NearViewRootContext } from './use-near-view'

/** Rescan's icon spins only for a scan that takes longer than this (no flicker on a fast one). */
const SPIN_AFTER_MS = 300
const SHIMMER_CARDS = 6
const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-6'

function useSlowScan(): boolean {
  const scanning = useLibrary((state) => state.scanning)
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!scanning) return
    const timer = window.setTimeout(() => setSlow(true), SPIN_AFTER_MS)
    return () => {
      window.clearTimeout(timer)
      setSlow(false)
    }
  }, [scanning])
  return scanning && slow
}

export function LibraryView({
  onOpen,
  headingRef,
  focusRecent = false,
  transparent = false
}: {
  onOpen(): void
  /** Over a book, the heading gets the focus when the library is shown. */
  headingRef?: React.Ref<HTMLHeadingElement>
  /** ADV-12: the first Recent card gets the focus when it shows, so Enter opens it. */
  focusRecent?: boolean
  /** F-033: no background of its own, so the art layer behind it shows. */
  transparent?: boolean
}): React.JSX.Element {
  const scan = useLibrary((state) => state.scan)
  const covers = useLibrary((state) => state.covers)
  const recent = useLibrary((state) => state.recent)
  const spinning = useSlowScan()
  // F-060: the Margin look shows shelf rows of spines in place of the pills, Recent and grid.
  const margin = useSettings((state) => state.settings.look) === 'margin'
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  // F-050: every visit starts on Books; the Notebook's list is loaded when it is shown and dropped when it is left.
  const tab = useLibrary((state) => state.tab)
  const { setTab } = libraryStore.getState()
  // F-061: in Margin the header has the way back and the screen's heading; the rail has the tabs.
  const bookTitle = useOpenBook((state) =>
    state.book === null ? null : displayTitle(state.metaTitle, state.book.fileName)
  )
  useEffect(() => {
    if (tab === 'notebook') void notebookStore.getState().load()
    return () => notebookStore.getState().clear()
  }, [tab])
  const notebook = tab === 'notebook'
  // F-062: the Margin record beside the rows; in a narrow window it covers them.
  const [header, setHeader] = useState<HTMLDivElement | null>(null)
  const selected = useLibrary((state) => state.selected !== null)
  const narrow = useSyncExternalStore(narrowWindow.subscribe, narrowWindow.matches)

  let body: React.ReactNode
  if (scan === null) {
    // Before the first scan result (only reachable over a book): shimmer cards.
    body = (
      <div className={GRID} aria-hidden="true">
        {Array.from({ length: SHIMMER_CARDS }, (_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <div className="h-50 animate-pulse rounded-md bg-surface-raised shadow-page" />
            <div className="h-4 w-3/4 animate-pulse rounded-sm bg-surface-raised" />
          </div>
        ))}
      </div>
    )
  } else if (scan.folders.length === 0) {
    body = <p className="text-muted">No library folders yet. Add a folder to see your books here.</p>
  } else if (scan.books.length === 0) {
    body = (
      <p className="flex items-center gap-2 text-muted">
        <BookOpen aria-hidden="true" className="size-5 shrink-0" />
        No PDF files in these folders yet.
      </p>
    )
  } else {
    body = (
      <section data-all-books="" aria-labelledby="library-all-books" className="flex flex-col gap-4">
        <h3 id="library-all-books" className="text-lg font-extrabold text-text">
          All books ({scan.books.length})
        </h3>
        {scan.truncated && <p className="text-sm text-muted">Showing the first 5,000 books.</p>}
        <div className={GRID}>
          {scan.books.map((book) => (
            <LibraryCard key={book.path} book={book} scan={scan} state={covers[book.path]} />
          ))}
        </div>
      </section>
    )
  }

  return (
    <div className="relative h-full">
    <div ref={setRoot} className={`h-full overflow-auto${transparent ? '' : ' bg-reading-bg'}`}>
      <NearViewRootContext value={root}>
        <div className="mx-auto flex max-w-6xl flex-col gap-6 p-8">
          <div
            ref={setHeader}
            className={`sticky top-0 z-10 -mx-8 -mt-8 flex flex-wrap items-center gap-3 px-8 pt-8 pb-3${
              transparent ? ' bg-reading-bg/90 backdrop-blur-sm' : ' bg-reading-bg'
            }`}
          >
            {margin ? (
              <>
                {bookTitle !== null && (
                  <div className="flex max-w-2/5 min-w-0">
                    <BackToBookButton title={bookTitle} />
                  </div>
                )}
                <h1 id={LIBRARY_HEADING_ID} ref={headingRef} tabIndex={-1} className="text-2xl font-semibold text-text">
                  {notebook ? 'Notebook' : 'Library'}
                </h1>
              </>
            ) : (
              <>
                <h2 id={LIBRARY_HEADING_ID} ref={headingRef} tabIndex={-1} className="sr-only">
                  Library
                </h2>
                <NotebookTabs tab={tab} onSelect={setTab} />
              </>
            )}
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => void addLibraryFolder()}>
                <FolderPlus aria-hidden="true" className="size-4" />
                Add folder
              </Button>
              {!notebook && (
                <Button variant="secondary" size="sm" onClick={() => void refreshLibrary()}>
                  <RefreshCw aria-hidden="true" className={spinning ? 'size-4 animate-spin' : 'size-4'} />
                  Rescan
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={onOpen}>
                Open a file
              </Button>
            </div>
          </div>
          {notebook ? (
            <NotebookView scrollRoot={root} />
          ) : margin ? (
            <div data-shelf-rows="" inert={selected && narrow} className={selected && !narrow ? 'pr-90' : undefined}>
              <Shelves scan={scan} recent={recent} focusRecent={focusRecent} />
            </div>
          ) : (
            <>
              {scan !== null && <FolderPills folders={scan.folders} />}
              {scan !== null && <RecentSection recent={recent} scan={scan} covers={covers} focusOnShow={focusRecent} />}
              {body}
            </>
          )}
        </div>
      </NearViewRootContext>
    </div>
    {margin && !notebook && <BookRecordPanel root={root} header={header} narrow={narrow} />}
    </div>
  )
}
