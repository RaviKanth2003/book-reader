// F-036: asks main for the entry, then shows the popup. The preload call, the clock and the store are
// injected. A second request replaces the first; an older answer that arrives late is dropped.
import type { MeaningResult } from '../../../../shared/ipc'
import type { Rect } from '../../lib/meaning-placement'
import type { MeaningStore } from '../../stores/meaning-store'

export interface MeaningRunnerDeps {
  lookup(text: string): Promise<MeaningResult>
  now(): number
  store: MeaningStore
}

export function createMeaningRunner(deps: MeaningRunnerDeps): {
  request(text: string, anchor: Rect[]): Promise<void>
  close(): void
} {
  let sequence = 0
  return {
    request: async (text, anchor) => {
      const state = deps.store.getState()
      // D again for the same text: the popup stays as it is.
      if (state.open && state.text === text) return
      const mine = ++sequence
      const startedAt = deps.now()
      let result: MeaningResult
      try {
        result = await deps.lookup(text)
      } catch {
        result = { status: 'unreadable' }
      }
      if (mine !== sequence) return
      deps.store.getState().show({ text, result, anchor, startedAt })
    },
    close: () => {
      sequence += 1
      deps.store.getState().close()
    }
  }
}
