// F-039: the ribbon beside the page indicator: filled while a shown page is bookmarked.
import { Bookmark } from 'lucide-react'
import { IconButton } from '../../components/ui/icon-button'
import { isSpreadBookmarked } from '../../lib/bookmarks'
import { bookmarksStore, useBookmarks } from './index'

export const ADD_LABEL = 'Bookmark this page (B)'
export const REMOVE_LABEL = 'Remove bookmark (B)'
export const READ_ONLY_TITLE = 'Saved by a newer version of Book Reader'

export function RibbonButton({
  shownPages,
  bar = false
}: {
  shownPages: readonly number[]
  /** F-059: 36 px on the Margin bar. */
  bar?: boolean
}): React.JSX.Element {
  const ready = useBookmarks((state) => state.status === 'ok')
  const readOnly = useBookmarks((state) => state.readOnly)
  const bookmarkPages = useBookmarks((state) => state.bookmarkPages)
  const on = isSpreadBookmarked(shownPages, bookmarkPages)
  return (
    <IconButton
      label={on ? REMOVE_LABEL : ADD_LABEL}
      tooltip={readOnly ? READ_ONLY_TITLE : undefined}
      aria-pressed={on}
      aria-keyshortcuts="B"
      disabled={!ready || readOnly}
      className={`pointer-events-auto relative z-10 ${bar ? 'size-9!' : 'size-8!'} disabled:opacity-50`}
      // A press keeps a text selection, like the pills.
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => void bookmarksStore.getState().toggle(shownPages)}
    >
      <Bookmark aria-hidden="true" className={`size-5 ${on ? 'fill-current text-accent' : 'text-muted'}`} />
    </IconButton>
  )
}
