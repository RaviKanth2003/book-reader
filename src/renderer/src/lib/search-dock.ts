// F-063: the pure rules of the Margin look's one Search panel.
import type { SidePanel } from '../stores/panel-store'

/** An opened search shows the panel: always in Margin; elsewhere F-049's list memory decides. */
export function opensSearchPanel(margin: boolean, listOpen: boolean): boolean {
  return margin || listOpen
}

/** In Margin the panel is the search: leaving it, however it happened, ends the search. */
export function endsSearch(margin: boolean, before: SidePanel, after: SidePanel, open: boolean): boolean {
  return margin && open && before === 'search' && after !== 'search'
}

/** Enter from the page steps through the matches; a focused control keeps its own Enter. */
export function pageEnterStep(
  event: { key: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey?: boolean },
  focusOnControl: boolean
): 1 | -1 | null {
  if (focusOnControl || event.key !== 'Enter') return null
  if (event.ctrlKey || event.altKey || event.metaKey) return null
  return event.shiftKey ? -1 : 1
}
