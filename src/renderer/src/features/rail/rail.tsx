// F-061: the Margin look's rail. It takes the toolbar's place, down the left edge of every screen.
// In fullscreen it is F-041's "toolbar" control.
import { Bookmark, Highlighter, Library, List, Notebook, Search, Settings } from 'lucide-react'
import { libraryRailAction } from '../../lib/rail'
import { useControls } from '../../stores/fullscreen-store'
import { useOpenBook } from '../../stores/open-book-store'
import { bookmarksButtonRef, BOOKMARKS_PANEL_ID } from '../bookmarks/bookmarks-button'
import { CONTENTS_PANEL_ID, toggleContents } from '../contents-panel/contents-button'
import { contentsButtonRef } from '../contents-panel'
import { highlightsButtonRef, panelStore, toggleHighlights, usePanel } from '../highlights-panel'
import { PANEL_ID } from '../highlights-panel/highlights-button'
import { libraryButtonRef, libraryStore, toggleLibrary, useLibrary } from '../library'
import { searchButtonRef, toggleSearch, useSearch } from '../search'
import { SEARCH_BOX_ID } from '../search/search-button'
import { settingsButtonRef, settingsPanelStore, useSettingsPanel } from '../settings'
import { pressSettings, useSettingsScreen } from '../settings/screen'
import { MarginNotesButton } from './margin-notes-button'
import { RailButton } from './rail-button'
import { ViewMenu } from './view-menu'

export function Rail(): React.JSX.Element {
  const hasBook = useOpenBook((state) => state.book !== null)
  const hasDocument = useOpenBook((state) => state.document !== null)
  const libraryShown = useLibrary((state) => state.shown)
  const tab = useLibrary((state) => state.tab)
  const shown = useControls((state) => state.shown.toolbar)
  const searchOpen = useSearch((state) => state.open)
  const sidePanel = usePanel((state) => state.sidePanel)
  const settingsOpen = useSettingsPanel((state) => state.open)
  // With no book the Library is the screen.
  const over = !hasBook || libraryShown
  // F-064: the Settings screen lies over everything else, so only Settings is framed.
  const settingsScreen = useSettingsScreen()

  const onLibrary = (): void => {
    if (settingsScreen) {
      settingsPanelStore.getState().closePanel()
      if (!over) toggleLibrary()
      libraryStore.getState().setTab('books')
      return
    }
    const action = libraryRailAction(over, tab, hasBook)
    if (action === 'books') libraryStore.getState().setTab('books')
    else if (action !== 'none') toggleLibrary()
  }

  return (
    <nav aria-label="Tools" data-rail="" data-overlay="toolbar" data-shown={shown}>
      <RailButton
        ref={(element) => {
          libraryButtonRef.current = element
        }}
        name="Library"
        shortcut="Ctrl+L"
        Icon={Library}
        aria-keyshortcuts="Control+L"
        aria-pressed={!settingsScreen && over && tab === 'books'}
        onClick={onLibrary}
      />
      <RailButton
        name="Notebook"
        Icon={Notebook}
        aria-pressed={!settingsScreen && over && tab === 'notebook'}
        onClick={() => {
          if (settingsScreen) settingsPanelStore.getState().closePanel()
          if (!over || tab !== 'notebook') libraryStore.getState().showNotebook()
        }}
      />
      {hasBook && hasDocument && !libraryShown && !settingsScreen && (
        <>
          <div aria-hidden="true" data-rail-separator="" />
          <RailButton
            ref={searchButtonRef}
            name="Search"
            shortcut="Ctrl+F"
            Icon={Search}
            aria-keyshortcuts="Control+F"
            aria-pressed={searchOpen}
            aria-controls={SEARCH_BOX_ID}
            onClick={toggleSearch}
          />
          <RailButton
            ref={contentsButtonRef}
            name="Contents"
            shortcut="Ctrl+Shift+C"
            Icon={List}
            aria-keyshortcuts="Control+Shift+C"
            aria-pressed={sidePanel === 'contents'}
            aria-controls={CONTENTS_PANEL_ID}
            onClick={toggleContents}
          />
          <RailButton
            ref={highlightsButtonRef}
            name="Highlights"
            shortcut="Ctrl+Shift+H"
            Icon={Highlighter}
            aria-keyshortcuts="Control+Shift+H"
            aria-pressed={sidePanel === 'highlights'}
            aria-controls={PANEL_ID}
            onClick={toggleHighlights}
          />
          <RailButton
            ref={bookmarksButtonRef}
            name="Bookmarks"
            shortcut="Ctrl+Shift+B"
            Icon={Bookmark}
            aria-keyshortcuts="Control+Shift+B"
            aria-pressed={sidePanel === 'bookmarks'}
            aria-controls={BOOKMARKS_PANEL_ID}
            onClick={() => panelStore.getState().toggle('bookmarks')}
          />
          <MarginNotesButton />
          <ViewMenu />
        </>
      )}
      <div data-rail-spacer="" />
      <RailButton
        ref={settingsButtonRef}
        name="Settings"
        shortcut="Ctrl+,"
        Icon={Settings}
        aria-keyshortcuts="Control+,"
        aria-pressed={settingsOpen}
        onClick={pressSettings}
      />
    </nav>
  )
}
