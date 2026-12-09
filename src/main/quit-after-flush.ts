// How the app ends after the saved files' last saves (F-023 plan risk R4, F-026 R1). Pure: the
// timer, the log and the exit are injected, so the timeout branch has a unit test.
//
//   will-quit ──► wait for every file's flush() ──┬──► exit(0)
//                 or QUIT_FLUSH_TIMEOUT_MS ───────┘    (timeout: one log line naming the files)
//
// exit(0), not a second app.quit(): a second quit runs the quit sequence again and was seen to
// hang (F-026 R1); exit ends the process at once, and the saves have settled (or timed out) by then.

/** The longest the quit waits for saves still in progress. */
export const QUIT_FLUSH_TIMEOUT_MS = 3000

export interface QuitAfterFlushDeps {
  /** One flush per file, keyed by its file name with `.json`, e.g. `session.json`. */
  flushes: Record<string, Promise<void>>
  setTimer(callback: () => void, ms: number): () => void
  warn(message: string): void
  exit(code: number): void
}

/**
 * Calls `exit(0)` once: when every flush has settled, or after QUIT_FLUSH_TIMEOUT_MS, whichever
 * comes first. On the timeout, first one warn line naming the files still saving (names only).
 */
export function quitAfterFlush(deps: QuitAfterFlushDeps): Promise<'flushed' | 'timeout'> {
  const pending = new Set(Object.keys(deps.flushes))
  for (const [name, flush] of Object.entries(deps.flushes)) {
    void flush.then(
      () => pending.delete(name),
      () => pending.delete(name)
    )
  }
  return new Promise((resolve) => {
    let done = false
    const finish = (winner: 'flushed' | 'timeout'): void => {
      if (done) return
      done = true
      cancelTimer()
      if (winner === 'timeout') {
        deps.warn(`[quit] still saving after ${QUIT_FLUSH_TIMEOUT_MS} ms: ${[...pending].join(', ')}; quitting anyway.`)
      }
      deps.exit(0)
      resolve(winner)
    }
    const cancelTimer = deps.setTimer(() => finish('timeout'), QUIT_FLUSH_TIMEOUT_MS)
    void Promise.allSettled(Object.values(deps.flushes)).then(() => finish('flushed'))
  })
}
