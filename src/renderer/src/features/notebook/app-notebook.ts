// The app's Notebook (F-050): its store, wired to the preload API. Components read it with
// useNotebook. The test switches (a delay, a failure of the next load) wrap the call here, so main
// has no test hook for it.
import { useStore } from 'zustand'
import { createNotebookStore, type NotebookState, type NotebookStore } from '../../stores/notebook-store'
import { notebookTestHook } from './test-hook'


/** Test mode only: the next load waits this long before it answers. */
let nextDelayMs = 0
/** Test mode only: the next load rejects with this reason. */
let nextFailure: string | null = null

export function setNotebookDelay(ms: number): void {
  nextDelayMs = Number.isFinite(ms) && ms > 0 ? ms : 0
}

export function failNextNotebookLoad(reason?: string): void {
  nextFailure = reason ?? 'load failed'
}

export const notebookStore: NotebookStore = createNotebookStore({
  loadNotebook: async () => {
    const ms = nextDelayMs
    const failure = nextFailure
    nextDelayMs = 0
    nextFailure = null
    if (ms > 0) {
      await new Promise((resolve) => {
        window.setTimeout(resolve, ms)
      })
    }
    if (failure !== null) throw new Error(failure)
    return window.bookReader.loadNotebook()
  }
})

/** Reads the app's Notebook store in a component. */
export function useNotebook<T>(selector: (state: NotebookState) => T): T {
  return useStore(notebookStore, selector)
}

/** The test hook's four members (window.__bookReaderTest). */
export const notebookHook = notebookTestHook(notebookStore, setNotebookDelay, failNextNotebookLoad)
