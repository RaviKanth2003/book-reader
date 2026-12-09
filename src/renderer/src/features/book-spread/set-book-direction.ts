// The direction toggle's click (F-021): the store changes at once, then the choice is saved for
// the open book. A failed save keeps the choice for this session and logs one line.
import type { StoreApi } from 'zustand/vanilla'
import type { ReadingDirection } from '../../lib/spreads'
import type { ReadingDirectionState } from '../../stores/reading-direction-store'

export interface DirectionSetterDeps {
  store: Pick<StoreApi<ReadingDirectionState>, 'getState'>
  save(bookKey: string, direction: ReadingDirection): Promise<unknown>
  /** Never a path or text: names the field and the error name. */
  warn(message: string): void
}

export function createDirectionSetter(deps: DirectionSetterDeps): (direction: ReadingDirection) => void {
  return (direction) => {
    const state = deps.store.getState()
    if (state.direction === direction) return
    state.setDirection(direction)
    const { bookKey } = deps.store.getState()
    if (bookKey === null) return
    deps.save(bookKey, direction).catch((error: unknown) => {
      deps.warn(`[direction] couldn't save the reading direction: ${error instanceof Error ? error.name : 'unknown'}`)
    })
  }
}
