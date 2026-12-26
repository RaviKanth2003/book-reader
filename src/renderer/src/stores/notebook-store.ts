// The Notebook's list (F-050): what main answered the last time the Notebook was shown. A vanilla
// store, so the test hook reads it directly.
//
//   Notebook shown ─► load(): 'loading' ─► main's answer ─► 'ok' · a refusal ─► 'failed' (+ reason)
//   Notebook left  ─► clear(): 'idle', no rows kept; an answer that arrives later is dropped
//                     (no error, no toast); a newer load's answer beats an older one
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { BookReaderApi, NotebookLoadResult } from '../../../shared/ipc'

export type NotebookStatus = 'idle' | 'loading' | 'ok' | 'failed'

export interface NotebookState {
  status: NotebookStatus
  result: NotebookLoadResult | null
  /** The reason of a failed load. */
  error: string | null
  /** F-051: what the filter box holds. It, `applied` and the opened row live until the app closes. */
  filter: string
  /** F-051: the text that filters the list (the box's, 150 ms after the last keystroke). */
  applied: string
  /** F-051: the item key (`r:<book>:<row>`) of the row last opened. */
  lastOpenedRowId: string | null
  /** F-051: the box only; an empty text also empties `applied`. */
  setFilter(text: string): void
  applyFilter(): void
  setLastOpened(key: string): void
  /** Loads the list; resolves when this load ended (also when its answer was dropped). Never rejects. */
  load(): Promise<void>
  /** Leaving the Notebook: drops the rows and any load still running. */
  clear(): void
}

export type NotebookStore = StoreApi<NotebookState>

/** What the reader is told: Electron's "Error invoking remote method" wrapper taken off. */
function reasonOf(error: unknown): string {
  const message = error instanceof Error ? error.message : 'unknown error'
  return message.replace(/^Error invoking remote method '[^']*': /, '').replace(/^Error: /, '')
}

export function createNotebookStore(api: Pick<BookReaderApi, 'loadNotebook'>): NotebookStore {
  /** Each load (and each clear) takes a new token; an answer with a stale token is dropped. */
  let token = 0
  return createStore<NotebookState>()((set) => ({
    status: 'idle',
    result: null,
    error: null,
    filter: '',
    applied: '',
    lastOpenedRowId: null,
    setFilter(text) {
      set(text === '' ? { filter: '', applied: '' } : { filter: text })
    },
    applyFilter() {
      set((state) => ({ applied: state.filter }))
    },
    setLastOpened(key) {
      set({ lastOpenedRowId: key })
    },
    async load() {
      token += 1
      const mine = token
      set({ status: 'loading', result: null, error: null })
      try {
        const result = await api.loadNotebook()
        if (mine === token) set({ status: 'ok', result, error: null })
      } catch (error) {
        if (mine === token) set({ status: 'failed', result: null, error: reasonOf(error) })
      }
    },
    clear() {
      token += 1
      set({ status: 'idle', result: null, error: null })
    }
  }))
}
