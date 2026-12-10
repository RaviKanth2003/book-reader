// F-035: the text "Search" would send: a text selection (its parts joined with one space, as
// F-008 stores them) or the selected text highlight's row. Null for none or an area.
import type { HighlightRow } from '../../lib/highlight-groups'
import type { HighlightSelection } from '../../stores/highlights-store'

export function searchTextOf(selection: HighlightSelection | null, selectedRow: HighlightRow | undefined): string | null {
  if (selection !== null) return selection.kind === 'text' ? selection.pages.map((part) => part.text).join(' ') : null
  return selectedRow?.kind === 'text' ? selectedRow.text : null
}
