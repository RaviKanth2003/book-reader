// F-009: the pending area selection for the test hook: its page and box (CSS px relative to the
// page box), or null when there is none or its page isn't shown.
import type { Box } from '../../lib/link-geometry'
import { highlightsStore } from './app-highlights'
import { SHOWN_PAGE_SELECTOR } from './read-selection'

export function areaSelection(): { page: number; box: Box } | null {
  const { selection } = highlightsStore.getState()
  if (selection?.kind !== 'area') return null
  if (document.querySelector(`${SHOWN_PAGE_SELECTOR}[data-page="${selection.page}"]`) === null) return null
  return { page: selection.page, box: { ...selection.box } }
}
