import { useState } from 'react'
import { BookmarksButton } from './features/bookmarks/bookmarks-button'
import { BookmarksPanel } from './features/bookmarks/bookmarks-panel'
import { BookView } from './features/book-spread/book-view'
import { DirectionToggle } from './features/book-spread/direction-toggle'
import { NoticeStack } from './features/notices/notice-stack'
import { bookOpener } from './features/open-book'
import { DropOverlay } from './features/open-book/drop-overlay'
import { ContentsButton } from './features/contents-panel/contents-button'
import { ContentsPanel } from './features/contents-panel/contents-panel'
import { HighlightsButton } from './features/highlights-panel/highlights-button'
import { HighlightsPanel } from './features/highlights-panel/highlights-panel'
import { ResultsPanel } from './features/search/results-panel'
import { BackToBookButton } from './features/library/back-to-book-button'
import { LibraryButton } from './features/library/library-button'
import { LibraryOver, LibraryScreen } from './features/library/library-screen'
import { LoadingIndicator } from './features/open-book/loading-indicator'
import { Toolbar } from './features/open-book/toolbar'
import { SearchBox } from './features/search/search-box'
import { SearchButton } from './features/search/search-button'
import { SettingsButton } from './features/settings/settings-button'
import { SettingsDialog } from './features/settings/settings-dialog'
import { ThemeControl } from './features/themes/theme-control'
import { ZoomControl } from './features/zoom/zoom-control'
import { useFileDrop } from './features/open-book/use-file-drop'
import { displayTitle } from './lib/book-title'
import type { DropEntry } from './lib/drop'
import { useLibrary } from './features/library'
import { FullscreenButton } from './features/fullscreen/fullscreen-button'
import { useFullscreenControls } from './features/fullscreen/use-controls'
import { useControls } from './stores/fullscreen-store'
import { useOpenBook } from './stores/open-book-store'
import { Rail } from './features/rail/rail'
import { useSettings } from './features/themes'

const openWithDialog = (): void => {
  void bookOpener.openWithDialog()
}

/**
 * Opens a dropped file. Runs inside the drop event: `dataTransfer.items` (which tells files from
 * folders) can only be read there.
 */
function openDropped(data: DataTransfer): void {
  const files = Array.from(data.files)
  const items = Array.from(data.items).filter((item) => item.kind === 'file')
  const entries: DropEntry[] = files.map((file, i) => {
    const entry = items[i]?.webkitGetAsEntry() ?? null
    return { name: entry?.name ?? file.name, isDirectory: entry?.isDirectory ?? false }
  })
  void bookOpener.openDrop(entries, (i) => {
    const file = files[i]
    return file === undefined ? '' : window.bookReader.getDroppedFilePath(file)
  })
}

export function App(): React.JSX.Element {
  const book = useOpenBook((state) => state.book)
  const metaTitle = useOpenBook((state) => state.metaTitle)
  // F-027: the PDF's own title when sensible, else the cleaned file name.
  const shownTitle = book === null ? '' : displayTitle(metaTitle, book.fileName)
  const doc = useOpenBook((state) => state.document)
  const loading = useOpenBook((state) => state.loading)
  const starting = useOpenBook((state) => state.starting)
  const libraryShown = useLibrary((state) => state.shown)
  const dragging = useFileDrop(openDropped)
  // F-041: fullscreen with a book shown: the controls are overlays that step back.
  useFullscreenControls()
  const reading = useControls((state) => state.reading)
  // F-061: the Margin look has a rail at the left in the toolbar's place.
  const margin = useSettings((state) => state.settings.look) === 'margin'

  // F-026: while the start flow may still reopen a book, the reading area stays plain (AC-2).
  const showEmpty = doc === null && loading === null && !starting
  const indicatorInstead = doc === null && loading !== null
  // Polish (3): when the indicator replaced the empty state (a slow open from it), "Open a book"
  // gets the focus back when the empty state returns (the open failed). Not on the first start:
  // the empty state was never there, and a focused button would catch the reader's Space.
  // Adjusted during render (React's "previous value" pattern), so no effect or extra paint.
  const [previous, setPrevious] = useState({ showEmpty, indicatorInstead })
  const [focusOpenButton, setFocusOpenButton] = useState(false)
  if (previous.showEmpty !== showEmpty || previous.indicatorInstead !== indicatorInstead) {
    if (previous.showEmpty && indicatorInstead) setFocusOpenButton(true)
    else if (!showEmpty && !indicatorInstead) setFocusOpenButton(false) // a book is shown
    setPrevious({ showEmpty, indicatorInstead })
  }

  return (
    <div className={`relative flex h-full ${margin ? 'flex-row' : 'flex-col'}`} data-reading={reading || undefined}>
      {margin ? (
        <Rail />
      ) : (
      <Toolbar
        // The book's name hides while the library is shown: it would read as if that book were open.
        title={book === null || libraryShown ? 'Book Reader' : shownTitle}
        onOpen={openWithDialog}
        afterOpen={<LibraryButton />}
        back={book !== null && libraryShown ? <BackToBookButton title={shownTitle} /> : undefined}
      >
        {/* The reading tools show only with the reading area; the theme buttons also style the library. */}
        {!libraryShown && (
          <>
            <SearchButton />
            <ContentsButton />
            <HighlightsButton />
            <BookmarksButton />
            <ZoomControl />
          </>
        )}
        <ThemeControl />
        {!libraryShown && <DirectionToggle />}
        <FullscreenButton />
        <SettingsButton />
      </Toolbar>
      )}
      {/* F-010: the reading area and the highlights panel side by side; the panel stays on the
          right in both reading directions (app chrome, not reading order). */}
      <div data-testid="reading-row" className="relative flex min-h-0 min-w-0 flex-1">
        <main aria-label="Reading area" className="relative min-w-0 flex-1 overflow-hidden bg-reading-bg">
          {/* With no book open, the indicator takes the empty state's place rather than
              covering its heading; with a book open, it sits over the page. While the start flow
              may still reopen a book (F-026), neither shows: only the reading background. */}
          {/* F-011: with no book open the library (or, with no library folders, the empty state)
              is the screen; over a book it covers the reading area while shown. */}
          {doc !== null && book !== null ? (
            <LibraryOver onOpen={openWithDialog}>
              <BookView doc={doc} currentPage={book.currentPage} />
            </LibraryOver>
          ) : (
            showEmpty && <LibraryScreen onOpen={openWithDialog} focusOpenButton={focusOpenButton} />
          )}
          {loading !== null && <LoadingIndicator fileName={loading.fileName} />}
          {/* F-014: the search box floats over the reading area. */}
          <SearchBox />
        </main>
        <HighlightsPanel />
        <ContentsPanel />
        <BookmarksPanel />
        <ResultsPanel />
      </div>
      {dragging && <DropOverlay />}
      <NoticeStack />
      <SettingsDialog />
    </div>
  )
}
