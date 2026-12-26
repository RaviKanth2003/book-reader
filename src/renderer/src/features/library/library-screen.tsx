// Where the library shows (F-011).
//
//   no book open:  first scan not back ─► the plain reading background
//                  no folders, no recent book at all ─► the empty shelf + "Add a library folder"
//                  else                ─► the library
//   a book open:   the library covers the reading area while shown; the book stays mounted
//                  under it (inert, so Tab can't reach it, and never redrawn)
import { useEffect, useRef } from 'react'
import { openBookStore } from '../../stores/open-book-store'
import { addLibraryFolder, libraryButtonRef, useLibrary } from './index'
import { LibraryView } from './library-view'
import { focusFirstRecentCard } from './recent-section'
import { ShelfEmpty } from './shelf-empty'

/** The reading area with no book open. */
export function LibraryScreen({
  onOpen,
  focusOpenButton
}: {
  onOpen(): void
  /** F-026 polish (3), passed on to the empty shelf. */
  focusOpenButton: boolean
}): React.JSX.Element | null {
  const scan = useLibrary((state) => state.scan)
  const recent = useLibrary((state) => state.recent)
  const tab = useLibrary((state) => state.tab)
  if (scan === null) return null
  // No folders and no recent book (even a Missing one counts): the empty shelf. Otherwise the library.
  const empty = scan.folders.length === 0 && recent.length === 0
  // F-061: the rail shows the Notebook with an empty Library too.
  return empty && tab === 'books' ? (
    <>
      <h1 className="sr-only">Library</h1>
      <ShelfEmpty onOpen={onOpen} focusOnMount={focusOpenButton} onAddFolder={() => void addLibraryFolder()} />
    </>
  ) : (
    <LibraryView onOpen={onOpen} focusRecent />
  )
}

/** The library over the open book. The first Recent card (or the heading) gets the focus when it shows. */
function LibraryOverlay({ onOpen }: { onOpen(): void }): React.JSX.Element {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    // The first Recent card when there is one (Enter opens it), else the heading.
    if (!focusFirstRecentCard()) heading.current?.focus()
    const bookPath = openBookStore.getState().book?.path
    return () => {
      // Closed over the same book (Escape, Ctrl+L, the button): focus goes back to the button.
      // When a book was opened from it, the focus stays with the page.
      if (openBookStore.getState().book?.path === bookPath) libraryButtonRef.current?.focus()
    }
  }, [])
  return (
    <div className="absolute inset-0">
      <LibraryView onOpen={onOpen} headingRef={heading} focusRecent />
    </div>
  )
}

/** Wraps the book view: while the library is shown over it, the book is inert under the library. */
export function LibraryOver({ onOpen, children }: { onOpen(): void; children: React.ReactNode }): React.JSX.Element {
  const shown = useLibrary((state) => state.shown)
  return (
    <>
      <div className="absolute inset-0" inert={shown}>
        {children}
      </div>
      {shown && <LibraryOverlay onOpen={onOpen} />}
    </>
  )
}
