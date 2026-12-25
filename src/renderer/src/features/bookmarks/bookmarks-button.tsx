// F-039: the toolbar's "Bookmarks" button, next to Highlights; not shown with no book open.
import { BookMarked } from 'lucide-react'
import { createRef } from 'react'
import { IconButton } from '../../components/ui/icon-button'
import { useOpenBook } from '../../stores/open-book-store'
import { panelStore, usePanel } from '../highlights-panel'

export const BOOKMARKS_BUTTON_LABEL = 'Bookmarks (Ctrl+Shift+B)'
export const BOOKMARKS_PANEL_ID = 'bookmarks-panel'

/** Escape in the panel closes it and gives this the focus. */
export const bookmarksButtonRef = createRef<HTMLButtonElement>()

export function BookmarksButton(): React.JSX.Element | null {
  const open = usePanel((state) => state.sidePanel === 'bookmarks')
  const hasBook = useOpenBook((state) => state.book !== null)
  if (!hasBook) return null
  return (
    <IconButton
      ref={bookmarksButtonRef}
      label={BOOKMARKS_BUTTON_LABEL}
      aria-keyshortcuts="Control+Shift+B"
      aria-pressed={open}
      aria-controls={BOOKMARKS_PANEL_ID}
      // Below 800 px every toolbar icon button is 32 px (F-010 spike R1).
      className="aria-pressed:bg-accent-soft aria-pressed:text-accent-hover max-[800px]:size-8"
      onClick={() => panelStore.getState().toggle('bookmarks')}
    >
      <BookMarked aria-hidden="true" className="size-5" />
    </IconButton>
  )
}
