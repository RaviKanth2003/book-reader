// F-065: the margin notes' state for this session: why they show or not (the book view writes it, the
// rail's hint reads it), the slip pointed at (its highlight gets an outline) and the open "+n" list.
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import type { NoteMarginsState } from '../lib/note-margins'

export interface MarginNotesState {
  state: NoteMarginsState
  /** The row id of the slip under the pointer or with the focus. */
  pointedId: string | null
  /** The first folded id of the open "+n" list. */
  openFold: string | null
  setState(state: NoteMarginsState): void
  point(id: string | null): void
  openList(id: string): void
  closeList(): void
}

export const marginNotesStore = createStore<MarginNotesState>()((set) => ({
  state: 'off',
  pointedId: null,
  openFold: null,
  setState: (state) => set({ state }),
  point: (pointedId) => set({ pointedId }),
  openList: (openFold) => set({ openFold }),
  closeList: () => set({ openFold: null })
}))

export function useMarginNotes<T>(selector: (state: MarginNotesState) => T): T {
  return useStore(marginNotesStore, selector)
}
