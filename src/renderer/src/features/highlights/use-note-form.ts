// F-066: the note editor is a popover or the slip itself. When the margins start or stop showing,
// an open editor closes (its unmounting saves); the other form never opens by itself, so a second
// draft is never made from a note whose save is still on its way.
// The margin notes store's state is the form last drawn (F-065: the rail's hint reads it too).
import { useLayoutEffect } from 'react'
import type { NoteMarginsState } from '../../lib/note-margins'
import { marginNotesStore, useMarginNotes } from '../../stores/margin-notes-store'
import { highlightsStore } from './app-highlights'

/** Records the margins' state. `changing`: the form is about to change; neither place may draw an editor. */
export function useNoteForm(state: NoteMarginsState): { changing: boolean } {
  const drawnInSlips = useMarginNotes((notes) => notes.state === 'shown')
  const changing = drawnInSlips !== (state === 'shown')
  useLayoutEffect(() => {
    const notes = marginNotesStore.getState()
    if ((notes.state === 'shown') !== (state === 'shown')) highlightsStore.getState().closeNoteEditor()
    notes.setState(state)
  }, [state])
  return { changing }
}
