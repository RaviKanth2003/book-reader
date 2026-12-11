// F-036: the renderer part of the test hook (`window.__bookReaderTest.meaning.state()`).
import type { MeaningStore } from '../../stores/meaning-store'

export interface MeaningHookState {
  open: boolean
  rect: { x: number; y: number; width: number; height: number } | null
  shownMs: number | null
}

/** The open popup's box in window coordinates, and the time it took to show. */
export function meaningTestState(store: MeaningStore): MeaningHookState {
  const { open, shownMs } = store.getState()
  const el = open ? document.querySelector('[role="region"][aria-label^="Meaning of"]') : null
  const box = el?.getBoundingClientRect()
  return {
    open,
    rect: box === undefined ? null : { x: box.x, y: box.y, width: box.width, height: box.height },
    shownMs
  }
}
