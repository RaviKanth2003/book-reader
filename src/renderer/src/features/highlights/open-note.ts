// F-066: opening and closing the note editor without losing text: an open editor gives way only
// once its text is saved. `openNoteEditor` stays the one way into the store.
import { highlightsStore } from './app-highlights'
import { rowsOf } from './highlight-rows'
import { openNoteCloser } from './note-editor'

/** True when saved and closed, or when there is no editor. */
export function closeOpenNote(): Promise<boolean> {
  return openNoteCloser()?.close() ?? Promise.resolve(true)
}

/** Opens the editor of highlight `id`; another one that is open saves and closes first. */
export async function openNote(id: string): Promise<void> {
  const state = highlightsStore.getState()
  if (state.readOnly) return
  const open = openNoteCloser()
  if (open === null) {
    state.openNoteEditor(id)
    return
  }
  const { byId } = rowsOf(state.highlights)
  if (byId.get(open.id) === byId.get(id)) return
  const bookKey = state.book?.bookKey
  if (!(await open.close())) return
  const now = highlightsStore.getState()
  if (now.book?.bookKey === bookKey && now.selectedId === id) now.openNoteEditor(id)
}
