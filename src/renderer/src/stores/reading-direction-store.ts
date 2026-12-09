// The reading direction (F-003, D12): a session setting. It starts as left to right at every
// launch; F-021 saves a toggle per book, F-022 sets the default. A vanilla
// store, the same pattern as open-book-store.ts.
import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { ReadingDirection } from '../lib/spreads'

export interface ReadingDirectionState {
  direction: ReadingDirection
  /** The key of the open book (F-021), null when its saved state couldn't be loaded. */
  bookKey: string | null
  setDirection(direction: ReadingDirection): void
  /** An open sets the direction and the book it belongs to together. */
  setBook(direction: ReadingDirection, bookKey: string | null): void
}

export function createReadingDirectionStore(): StoreApi<ReadingDirectionState> {
  return createStore<ReadingDirectionState>()((set) => ({
    direction: 'ltr',
    bookKey: null,
    setDirection: (direction) => set({ direction }),
    setBook: (direction, bookKey) => set({ direction, bookKey })
  }))
}

/** The app's reading-direction store. */
export const readingDirectionStore: StoreApi<ReadingDirectionState> = createReadingDirectionStore()

/** Reads the app's reading-direction store in a component. */
export function useReadingDirection<T>(selector: (state: ReadingDirectionState) => T): T {
  return useStore(readingDirectionStore, selector)
}
