// The toolbar's "Contents" button (F-013): next to Highlights; pressed while the panel is open;
// disabled with no book open (AC-3).
import { ListTree } from 'lucide-react'
import { IconButton } from '../../components/ui/icon-button'
import { useOpenBook } from '../../stores/open-book-store'
import { panelStore, usePanel } from '../highlights-panel'
import { contentsButtonRef } from './index'

export const CONTENTS_BUTTON_LABEL = 'Contents (Ctrl+Shift+C)'
export const CONTENTS_PANEL_ID = 'contents-panel'

/** The toolbar button and Ctrl+Shift+C. */
export function toggleContents(): void {
  panelStore.getState().toggle('contents')
}

export function ContentsButton(): React.JSX.Element {
  const open = usePanel((state) => state.sidePanel === 'contents')
  const hasBook = useOpenBook((state) => state.book !== null)
  return (
    <IconButton
      ref={contentsButtonRef}
      label={CONTENTS_BUTTON_LABEL}
      aria-keyshortcuts="Control+Shift+C"
      aria-pressed={open}
      aria-controls={CONTENTS_PANEL_ID}
      disabled={!hasBook}
      // Below 800 px every toolbar icon button is 32 px (F-010 spike R1, learner decision).
      className="disabled:opacity-50 aria-pressed:bg-accent-soft aria-pressed:text-accent-hover max-[800px]:size-8"
      onClick={toggleContents}
    >
      <ListTree aria-hidden="true" className="size-5" />
    </IconButton>
  )
}
