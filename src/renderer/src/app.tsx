import { useState } from 'react'
import { BookmarksPanel } from './features/bookmarks/bookmarks-panel'
import { BookView } from './features/book-spread/book-view'
import { NoticeStack } from './features/notices/notice-stack'
import { bookOpener } from './features/open-book'
import { DropOverlay } from './features/open-book/drop-overlay'
import { ContentsPanel } from './features/contents-panel/contents-panel'
import { HighlightsPanel } from './features/highlights-panel/highlights-panel'
import { ResultsPanel } from './features/search/results-panel'
import { LibraryOver, LibraryScreen } from './features/library/library-screen'
import { LoadingIndicator } from './features/open-book/loading-indicator'
import { useSettingsScreen } from './features/settings/screen'
import { SettingsScreen } from './features/settings/settings-screen'
import { useFileDrop } from './features/open-book/use-file-drop'
import type { DropEntry } from './lib/drop'
import { useFullscreenControls } from './features/fullscreen/use-controls'
import { useControls } from './stores/fullscreen-store'
import { useOpenBook } from './stores/open-book-store'
import { Rail } from './features/rail/rail'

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
  const doc = useOpenBook((state) => state.document)
  const loading = useOpenBook((state) => state.loading)
  const starting = useOpenBook((state) => state.starting)
  const dragging = useFileDrop(openDropped)
  // F-041: fullscreen with a book shown: the controls are overlays that step back.
  useFullscreenControls()
  const reading = useControls((state) => state.reading)
  // F-064: Settings is a screen over the reading row.
  const settingsScreen = useSettingsScreen()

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

  const panels = (
    <>
      <HighlightsPanel />
      <ContentsPanel />
      <BookmarksPanel />
      <ResultsPanel />
    </>
  )

  return (
    <div className="relative flex h-full flex-row" data-reading={reading || undefined}>
      {/* F-061: the rail stands at the left edge of every screen. */}
      <Rail />
      {/* F-063: the reading area and the side panels side by side; the panels stand on the left,
          between the rail and the pages, in both reading directions. */}
      <div data-testid="reading-row" data-screen={settingsScreen ? 'settings' : undefined} className="relative flex min-h-0 min-w-0 flex-1">
        {panels}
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
        </main>
        {settingsScreen && <SettingsScreen />}
      </div>
      {dragging && <DropOverlay />}
      <NoticeStack />
    </div>
  )
}
