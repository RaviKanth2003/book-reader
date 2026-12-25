// F-041: fullscreen as main last told it, and what the controls show because of it
// (features/fullscreen/use-controls.ts writes `reading`, `shown` and `bottomZone`).
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import type { ControlsShown } from '../lib/fullscreen'

export const fullscreenStore = createStore<{ fullscreen: boolean }>()(() => ({ fullscreen: false }))

export interface ControlsViewState {
  /** Fullscreen with a book shown: the controls are overlays. */
  reading: boolean
  shown: ControlsShown
  /** Go-to-page is open (its state lives in Navigation). */
  goToOpen: boolean
  /** +1 for every jump or bookmark toggle: the indicator row shows for a moment. */
  flashSeq: number
  /** The pointer is near the bottom edge (F-038's bar shows with the row). */
  bottomZone: boolean
}

export const controlsStore = createStore<ControlsViewState>()(() => ({
  reading: false,
  shown: { toolbar: true, indicator: true, arrowStart: true, arrowEnd: true },
  goToOpen: false,
  flashSeq: 0,
  bottomZone: false
}))

export function useControls<T>(selector: (state: ControlsViewState) => T): T {
  return useStore(controlsStore, selector)
}

export function flashIndicator(): void {
  controlsStore.setState((state) => ({ flashSeq: state.flashSeq + 1 }))
}
