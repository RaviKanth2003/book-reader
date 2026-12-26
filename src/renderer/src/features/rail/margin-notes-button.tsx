// F-065: the rail button that turns the notes beside the pages on and off. Its name never changes;
// when the choice is on but the margins can't show, its label says why.
import { createLucideIcon } from 'lucide-react'
import type { NoteMarginsState } from '../../lib/note-margins'
import { useMarginNotes } from '../../stores/margin-notes-store'
import { marginNotesOf } from '../../stores/settings-store'
import { settingsStore, useSettings } from '../themes'
import { RailButton } from './rail-button'

/** The drawing's icon (docs/design/margin/drawings/DetailNotes): a page with lines at both sides. */
const MarginNotesIcon = createLucideIcon('margin-notes', [
  ['path', { d: 'M8 3h8v18H8zM2 7h3M2 11h3M19 9h3M19 14h3', key: 'margin-notes' }]
])

const HINTS: Partial<Record<NoteMarginsState, string>> = {
  zoom: 'Margin notes show at Fit spread',
  narrow: 'Margin notes show in a wider window'
}

export function toggleMarginNotes(): void {
  const { settings, setMarginNotes } = settingsStore.getState()
  setMarginNotes(!marginNotesOf(settings))
}

export function MarginNotesButton(): React.JSX.Element {
  const on = useSettings((state) => marginNotesOf(state.settings))
  const state = useMarginNotes((notes) => notes.state)
  return (
    <RailButton
      name="Margin notes"
      shortcut="M"
      hint={HINTS[state]}
      Icon={MarginNotesIcon}
      aria-keyshortcuts="M"
      aria-pressed={on}
      onClick={toggleMarginNotes}
    />
  )
}
