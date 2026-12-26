import '@fontsource-variable/atkinson-hyperlegible-mono'
import '@fontsource-variable/atkinson-hyperlegible-next'
import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { startAppEvents } from './app-events'
import { bookmarksSnapshot, publishedBookmarkRows, setBookStateLoadDelay } from './features/bookmarks'
import { bookmarkActions } from './features/bookmarks/actions'
import {
  areaSelection,
  highlightBoxes,
  highlightsStore,
  setHighlightsLoadDelay,
  failNextHighlightsLoad,
  ocrLayerBoxes,
  startSelectionWatch,
  textRangeBoxes
} from './features/highlights'
import { watchOpenBook } from './features/highlights/load-on-open'
import { bookOpener } from './features/open-book'
import { fullscreenActions, startFullscreen } from './features/fullscreen/actions'
import { controlsStore } from './stores/fullscreen-store'
import { pageDrawingIn } from './features/book-spread/page-drawing'
import { renderedPagesIn } from './features/book-spread/rendered-pages'
import { peekTestState, setPeekDelay } from './features/link-peek'
import { focusNotebookFilter, notebookHook } from './features/notebook'
import { installTestHook } from './features/open-book/test-hook'
import { toggleContents } from './features/contents-panel/contents-button'
import { contentsStore, failNextOutline, publishedContentsRows, setOutlineDelay, startContentsPanel } from './features/contents-panel'
import { toggleMarginNotes } from './features/rail/margin-notes-button'
import { startLinkQuestionState } from './features/links/link-question-state'
import { highlightsLoadingSince, publishedHeaders, publishedRows, panelStore, startHighlightsPanel, toggleHighlights } from './features/highlights-panel'
import { openSearch, pageTextRequests, searchPanelShown, searchRowsSnapshot, searchSnapshot, searchStore, startSearch, stepSearch } from './features/search'
import { searchMarkBoxes } from './features/search/search-marks'
import { leaveSettingsScreen, pressSettings, settingsQuestionOpen, settingsScreenShown } from './features/settings/screen'
import { forceOcr, getOcrPage, holdOcr, ocrTestState, setOcrFailure, startOcr } from './features/ocr'
import { coverAttribute, libraryStore, startLibrary } from './features/library'
import { coverStats } from './pdf'
import { startLastBook } from './features/reopen'
import { settingsStore } from './features/themes'
import { startThemeSync } from './features/themes/apply-theme'
import { modalStore, zoomStore } from './features/zoom'
import { meaningStore, meaningTestState } from './features/meaning'
import { startZoomReset } from './features/zoom/reset-on-open'
import { jumpHistory, startJump, startJumpKeys } from './features/navigation/jump-app'
import { librarySnapshot } from './features/library/shelf-hook'
import { holdOpenPages, openBookPagesSnapshot } from './features/library/open-pages-store'
import { scrubberSnapshot } from './features/navigation/scrubber-hook'
import { Root } from './root'
import { noticesStore } from './stores/notices-store'
import { openBookStore } from './stores/open-book-store'

/**
 * Starts the page once, outside React, so StrictMode's double effects can't subscribe twice.
 * F-005: settings.json's view arrives first, so the theme is set before the first render and the
 * settings store is filled before F-026's reopen. Main's notices and open-path messages wait in
 * main's outbox until the page subscribes, so nothing is lost while this waits.
 */
async function start(): Promise<void> {
  await settingsStore.getState().load()
  startThemeSync(settingsStore, document.documentElement)

  // F-001: app events.
  startAppEvents({
    api: window.bookReader,
    opener: bookOpener,
    books: openBookStore,
    notices: noticesStore,
    target: window,
    doc: document,
    openSettings: pressSettings,
    // F-064: the link question drops its own keys; the restore question is a dialog on the screen.
    settingsScreen: {
      shown: settingsScreenShown,
      questionOpen: () => settingsQuestionOpen() || modalStore.getState().isHeldBy('link-question'),
      leave: leaveSettingsScreen
    },
    modal: modalStore,
    library: libraryStore,
    togglePanel: toggleHighlights,
    toggleContents,
    bookmarks: bookmarkActions,
    marginNotes: { available: () => true, toggle: toggleMarginNotes },
    search: { open: openSearch, isOpen: () => searchStore.getState().open, step: stepSearch, panelShown: searchPanelShown },
    fullscreen: fullscreenActions,
    notebookFilter: { focus: focusNotebookFilter }
  })
  // F-041: the window's state now (a reloaded page may already be fullscreen) and every change.
  startFullscreen()

  // F-028: while main's link question is open, the page holds `modalOpen` and drops every key;
  // focus comes back after.
  startLinkQuestionState({
    onLinkQuestion: (callback) => window.bookReader.onLinkQuestion(callback),
    setModalOpen: (open, owner) => modalStore.getState().setModalOpen(open, owner),
    activeElement: () => (document.activeElement instanceof HTMLElement ? document.activeElement : null),
    keys: window
  })

  // The e2e test hook, only when the preload exposed the test API (BOOK_READER_E2E=1).
  if (window.bookReaderE2E !== undefined) {
    installTestHook(window, {
      books: openBookStore,
      opener: bookOpener,
      e2e: window.bookReaderE2E,
      highlights: highlightsStore,
      setHighlightsLoadDelay,
      failNextHighlightsLoad,
      renderedPages: () => renderedPagesIn(document),
      pageDrawing: (n) => pageDrawingIn(document, n),
      zoom: zoomStore,
      modal: modalStore,
      highlightBoxes,
      textRangeBoxes,
      ocrLayerBoxes,
      areaSelection,
      library: libraryStore,
      coverAttribute,
      coverStats,
      panelRows: publishedRows,
      panelHeaders: publishedHeaders,
      contentsRows: publishedContentsRows,
      setOutlineDelay,
      failNextOutline,
      loadingSince: () => ({ highlights: highlightsLoadingSince(), contents: contentsStore.getState().since }),
      searchState: searchSnapshot,
      searchRows: searchRowsSnapshot,
      searchMarkBoxes,
      pageTextRequests,
      ocrState: ocrTestState,
      forceOcr,
      getOcrPage,
      setOcrFailure,
      holdOcr,
      jumpHistory,
      peek: peekTestState,
      setPeekDelay,
      scrubber: scrubberSnapshot,
      libraryShelves: librarySnapshot,
      openBookPages: openBookPagesSnapshot,
      holdOpenPages,
      bookmarks: { getBookmarks: bookmarksSnapshot, setBookStateLoadDelay, bookmarksRows: publishedBookmarkRows },
      meaning: { state: () => meaningTestState(meaningStore) },
      notebook: notebookHook,
      fullscreen: fullscreenActions.isOn,
      controls: () => ({ ...controlsStore.getState().shown })
    })
  }

  // F-007: every book that opens loads its highlights; before startLastBook, so the reopen does too.
  watchOpenBook(openBookStore, highlightsStore.getState())
  // F-008: a page change or a new book deselects and clears the selection.
  startSelectionWatch()

  // F-010: the highlights panel's loading clock (its shimmer waits 300 ms from a load's start).
  startHighlightsPanel()
  // F-013: the contents panel drops its outline when the book changes.
  startContentsPanel()

  // F-014: another book resets the search; a move the reader asked for shows the match's page.
  startSearch(panelStore)

  // F-037: the jump history clears with the book; Alt+Left goes Back (and Alt+Arrow never acts as browser history).
  startJump()
  startJumpKeys()

  // F-006: every book opens at settings.json's defaultZoom; before startLastBook, so the reopen
  // does too. The setting is read when the book opens.
  startZoomReset(openBookStore, zoomStore, () => settingsStore.getState().settings.defaultZoom)

  // F-011: the library follows the open book; before startLastBook, so a reopened book hides it.
  startLibrary()

  // F-019: scanned pages of the open book are read in the background (settings.json's `ocr`).
  startOcr()

  // F-026: remember the open book and its page, and reopen the last one (once per page).
  startLastBook()

  const root = document.getElementById('root')
  if (root === null) throw new Error('The #root element is missing from index.html')

  createRoot(root).render(
    <StrictMode>
      <Root />
    </StrictMode>
  )
}

void start()
