// The toolbar's "Search" button (F-014): next to Contents; pressed while the box is open;
// disabled with no book open (AC-3).
import { Search } from 'lucide-react'
import { IconButton } from '../../components/ui/icon-button'
import { useOpenBook } from '../../stores/open-book-store'
import { searchButtonRef, toggleSearch, useSearch } from './index'

export const SEARCH_BUTTON_LABEL = 'Search (Ctrl+F)'
export const SEARCH_BOX_ID = 'search-box'

export function SearchButton(): React.JSX.Element {
  const open = useSearch((state) => state.open)
  const hasBook = useOpenBook((state) => state.book !== null)
  return (
    <IconButton
      ref={searchButtonRef}
      label={SEARCH_BUTTON_LABEL}
      aria-keyshortcuts="Control+F"
      aria-pressed={open}
      aria-controls={SEARCH_BOX_ID}
      disabled={!hasBook}
      // Below 800 px every toolbar icon button is 32 px (F-010 spike R1, learner decision).
      className="disabled:opacity-50 aria-pressed:bg-accent-soft aria-pressed:text-accent-hover max-[800px]:size-8"
      onClick={toggleSearch}
    >
      <Search aria-hidden="true" className="size-5" />
    </IconButton>
  )
}
