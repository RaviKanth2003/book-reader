// The library page (F-011): the header (heading, Add folder, Rescan, Open a file) and the shelves
// (F-060), or, on the Notebook (F-050), every book's highlights.
import { FolderPlus, Plus, RefreshCw } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { MAX_SHELVES } from '../../../../shared/shelf-names'
import { Button } from '../../components/ui/button'
import { displayTitle } from '../../lib/book-title'
import { SHELF_LIMIT_HINT } from '../../lib/shelf-messages'
import { useOpenBook } from '../../stores/open-book-store'
import { notebookStore, NotebookView } from '../notebook'
import { BookRecordPanel, narrowWindow } from './book-record'
import { BackToBookButton } from './back-to-book-button'
import { DragCopy, NewShelfDrop, useDropRoom } from './drag-copy'
import { addLibraryFolder, refreshLibrary, useLibrary } from './index'
import { LIBRARY_HEADING_ID } from './recent-section'
import { openNameBox } from './shelf-actions'
import { setDragRoot } from './shelf-drag'
import { ShelfNameDialog } from './shelf-name-dialog'
import { Shelves } from './shelves'
import { NearViewRootContext } from './use-near-view'

/** Rescan's icon spins only for a scan that takes longer than this (no flicker on a fast one). */
const SPIN_AFTER_MS = 300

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
  focusRecent = false
}: {
  onOpen(): void
  /** Over a book, the heading gets the focus when the library is shown. */
  headingRef?: React.Ref<HTMLHeadingElement>
  /** ADV-12: the first Recent card gets the focus when it shows, so Enter opens it. */
  focusRecent?: boolean
}): React.JSX.Element {
  const scan = useLibrary((state) => state.scan)
  const recent = useLibrary((state) => state.recent)
  const spinning = useSlowScan()
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  // F-050: every visit starts on Books; the Notebook's list is loaded when it is shown and dropped when it is left.
  const tab = useLibrary((state) => state.tab)
  // F-061: the header has the way back and the screen's heading; the rail has the tabs.
  const bookTitle = useOpenBook((state) =>
    state.book === null ? null : displayTitle(state.metaTitle, state.book.fileName)
  )
  useEffect(() => {
    if (tab === 'notebook') void notebookStore.getState().load()
    return () => notebookStore.getState().clear()
  }, [tab])
  const notebook = tab === 'notebook'
  // F-062: the record beside the rows; in a narrow window it covers them.
  const [header, setHeader] = useState<HTMLDivElement | null>(null)
  const selected = useLibrary((state) => state.selected !== null)
  const narrow = useSyncExternalStore(narrowWindow.subscribe, narrowWindow.matches)

  // F-057: my own shelves (Books): the button, the name box and the drag.
  const ownShelves = !notebook
  const full = useLibrary((state) => state.shelves.length >= MAX_SHELVES)
  const dropRoom = useDropRoom()
  useEffect(() => {
    if (!ownShelves) return
    setDragRoot(root)
    return () => setDragRoot(null)
  }, [ownShelves, root])

  return (
    <div className="relative h-full">
    <div ref={setRoot} className="h-full overflow-auto bg-reading-bg">
      <NearViewRootContext value={root}>
        <div className="mx-auto flex max-w-6xl flex-col gap-6 p-8">
          <div
            ref={setHeader}
            className="sticky top-0 z-10 -mx-8 -mt-8 flex flex-wrap items-center gap-3 px-8 pt-8 bg-reading-bg"
          >
            {bookTitle !== null && (
              <div className="flex max-w-2/5 min-w-0">
                <BackToBookButton title={bookTitle} />
              </div>
            )}
            <h1 id={LIBRARY_HEADING_ID} ref={headingRef} tabIndex={-1} className="text-2xl font-semibold text-text">
              {notebook ? 'Notebook' : 'Library'}
            </h1>
            <div className="relative ml-auto flex flex-wrap items-center gap-2" data-drop-room={dropRoom ? '' : undefined}>
              {ownShelves && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={full || scan === null}
                  title={full ? SHELF_LIMIT_HINT : undefined}
                  onClick={() => openNameBox({ kind: 'new' })}
                >
                  <Plus aria-hidden="true" className="size-4" />
                  New shelf
                </Button>
              )}
              {/* F-051: the Notebook's heading line has neither Add folder nor Open a file. */}
              {!notebook && (
                <Button variant="secondary" size="sm" onClick={() => void addLibraryFolder()}>
                  <FolderPlus aria-hidden="true" className="size-4" />
                  Add folder
                </Button>
              )}
              {!notebook && (
                <Button variant="secondary" size="sm" onClick={() => void refreshLibrary()}>
                  <RefreshCw aria-hidden="true" className={spinning ? 'size-4 animate-spin' : 'size-4'} />
                  Rescan
                </Button>
              )}
              {!notebook && (
                <Button variant="secondary" size="sm" onClick={onOpen}>
                  Open a file
                </Button>
              )}
              {dropRoom && <NewShelfDrop />}
            </div>
          </div>
          {notebook ? (
            <NotebookView scrollRoot={root} />
          ) : (
            <div data-shelf-rows="" inert={selected && narrow} className={selected && !narrow ? 'pr-90' : undefined}>
              <Shelves scan={scan} recent={recent} focusRecent={focusRecent} />
              <DragCopy />
            </div>
          )}
        </div>
      </NearViewRootContext>
    </div>
    {ownShelves && <BookRecordPanel root={root} header={header} narrow={narrow} />}
    {ownShelves && <ShelfNameDialog />}
    </div>
  )
}
