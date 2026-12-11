// F-036: the meaning popup. The runner is wired to the preload API, the clock and the app's store.
import { useStore } from 'zustand'
import { createMeaningStore, type MeaningState, type MeaningStore } from '../../stores/meaning-store'
import { createMeaningRunner } from './run-meaning'

export const meaningStore: MeaningStore = createMeaningStore()

export const meaning = createMeaningRunner({
  lookup: (text) => window.bookReader.lookupMeaning(text),
  now: () => performance.now(),
  store: meaningStore
})

/** Reads the popup's store in a component. */
export function useMeaning<T>(selector: (state: MeaningState) => T): T {
  return useStore(meaningStore, selector)
}

export { meaningTextOf, selectionRects } from './selected-text'
export { MeaningPillButton } from './meaning-pill-button'
export { closeMeaning, MeaningPopup } from './meaning-popup'
export { meaningTestState } from './test-hook'
