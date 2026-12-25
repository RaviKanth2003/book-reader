// F-048: the highlights panel's pressed colours. Kept here (not in the panel) so closing the panel
// keeps them, cleared when another book opens or the book closes, and never saved.
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { HighlightColor } from '../../../shared/ipc'
import type { OpenBookStore } from './open-book-store'

export interface ColourFilterState {
  /** Empty: every colour shows. */
  pressed: ReadonlySet<HighlightColor>
  toggle(colour: HighlightColor): void
  clear(): void
}

export function createColourFilterStore(books: OpenBookStore): StoreApi<ColourFilterState> {
  const store = createStore<ColourFilterState>()((set) => ({
    pressed: new Set(),
    toggle: (colour) =>
      set((state) => {
        const pressed = new Set(state.pressed)
        if (!pressed.delete(colour)) pressed.add(colour)
        return { pressed }
      }),
    clear: () => set({ pressed: new Set() })
  }))
  books.subscribe((state, previous) => {
    if (state.document !== previous.document) store.getState().clear()
  })
  return store
}
