// F-016: the note badges of one page: a 20 px round badge just above the right end of the first rect
// of each highlight that has a note. A sibling of the blended highlight layer (never see-through or
// multiplied); the layer lets clicks through, the badges don't. A click selects the highlight and
// opens its note editor. F-029: a cross-page highlight has one badge, on its first shown part (the
// layer decides which items get one).
import { StickyNote } from 'lucide-react'
import type { PageGeometry } from '../../pdf/types'
import { linkBox } from '../../lib/link-geometry'
import type { Size } from '../../pdf'
import type { Highlight } from '../../../../shared/ipc'
import { highlightsStore } from './app-highlights'

const BADGE_PX = 20

export interface NoteBadgesProps {
  /** The highlights of this page that get a badge. */
  noted: ReadonlyArray<{ highlight: Highlight; note: string }>
  geometry: PageGeometry
  shown: Size
}

export function NoteBadges({ noted, geometry, shown }: NoteBadgesProps): React.JSX.Element {
  return (
    <>
      {noted.map(({ highlight }) => {
        const first = highlight.rects[0]
        if (first === undefined) return null
        const box = linkBox(first, geometry, shown)
        // Clear of the text (ADV-11): its right edge on the line's end, just above the line; below the
        // line when there is no room above. Kept inside the page box.
        const left = Math.max(0, Math.min(box.x + box.width - BADGE_PX, shown.width - BADGE_PX))
        const above = box.y - BADGE_PX
        const top = Math.max(0, Math.min(above >= 0 ? above : box.y + box.height, shown.height - BADGE_PX))
        return (
          <button
            key={highlight.id}
            type="button"
            data-testid="note-badge"
            data-highlight-id={highlight.id}
            aria-label="Note"
            title="Note"
            className="absolute z-10 flex size-5 cursor-pointer items-center justify-center rounded-pill border border-border bg-surface-raised text-text"
            style={{ left: `${left}px`, top: `${top}px` }}
            onClick={() => {
              const state = highlightsStore.getState()
              state.select(highlight.id)
              state.openNoteEditor(highlight.id)
            }}
          >
            <StickyNote aria-hidden="true" className="size-3" />
          </button>
        )
      })}
    </>
  )
}
