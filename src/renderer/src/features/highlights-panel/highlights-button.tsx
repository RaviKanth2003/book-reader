// The toolbar's "Highlights" button (F-010): before the zoom group; pressed while the panel is
// open; disabled with no book open (AC-4).
import { Highlighter } from 'lucide-react'
import { IconButton } from '../../components/ui/icon-button'
import { useOpenBook } from '../../stores/open-book-store'
import { highlightsButtonRef, toggleHighlights, usePanel } from './index'

export const HIGHLIGHTS_BUTTON_LABEL = 'Highlights (Ctrl+Shift+H)'
export const PANEL_ID = 'highlights-panel'

export function HighlightsButton(): React.JSX.Element {
  const open = usePanel((state) => state.sidePanel === 'highlights')
  const hasBook = useOpenBook((state) => state.book !== null)
  return (
    <IconButton
      ref={highlightsButtonRef}
      label={HIGHLIGHTS_BUTTON_LABEL}
      aria-keyshortcuts="Control+Shift+H"
      aria-pressed={open}
      aria-controls={PANEL_ID}
      disabled={!hasBook}
      // Below 800 px every toolbar icon button is 32 px (F-010 spike R1, learner decision).
      className="disabled:opacity-50 aria-pressed:bg-accent-soft aria-pressed:text-accent-hover max-[800px]:size-8"
      onClick={toggleHighlights}
    >
      <Highlighter aria-hidden="true" className="size-5" />
    </IconButton>
  )
}
