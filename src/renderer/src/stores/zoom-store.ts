// The zoom (F-006): a renderer store, not saved. Reset to `defaultZoom` whenever a book opens
// (features/zoom/reset-on-open.ts); kept across page turns and resizes (fit modes refit, a
// percent stays). BookView publishes the shown spread's effective percent, which is what the
// toolbar shows and what a zoom step starts from in a fit mode.
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { DefaultZoom } from '../../../shared/zoom'
import { nextZoomStep, type Zoom } from '../lib/zoom'

export interface ZoomState {
  zoom: Zoom
  /** The shown spread's effective percent, rounded; null with no spread laid out. BookView sets it. */
  effectivePercent: number | null
  setZoom(zoom: Zoom): void
  /** The next step from the current percent → percent mode; nothing at an end or with no spread. */
  zoomStep(direction: 'in' | 'out'): void
  resetForBook(defaultZoom: DefaultZoom): void
  setEffectivePercent(percent: number | null): void
}

export type ZoomStore = StoreApi<ZoomState>

export function createZoomStore(): ZoomStore {
  return createStore<ZoomState>()((set, get) => ({
    zoom: { mode: 'fit-spread' },
    effectivePercent: null,
    setZoom: (zoom) => set({ zoom }),
    zoomStep: (direction) => {
      const { zoom, effectivePercent } = get()
      if (effectivePercent === null) return
      // In percent mode the chosen percent, so two quick steps never start from a stale one.
      const from = zoom.mode === 'percent' ? zoom.percent : effectivePercent
      const next = nextZoomStep(from, direction)
      if (next !== null) set({ zoom: { mode: 'percent', percent: next } })
    },
    resetForBook: (defaultZoom) => set({ zoom: { mode: defaultZoom } }),
    setEffectivePercent: (percent) => {
      if (get().effectivePercent !== percent) set({ effectivePercent: percent })
    }
  }))
}
