// What to do when the window's renderer process ends (F-023 AC-6). Pure: the clock is injected.
//
//   crash ──► 'reload' (toast)       crash again < 60 s later ──► 'ask' (Reload / Quit box)
//
// Reloading forever after a crash that happens at every load would loop; the second crash within
// the window hands the choice to the reader instead.

/** A second unexpected exit this soon after the previous one asks instead of reloading. */
export const CRASH_WINDOW_MS = 60_000

export function createCrashPolicy(options: { windowMs?: number; now?: () => number } = {}): {
  onGone(reason: string): 'ignore' | 'reload' | 'ask'
} {
  const windowMs = options.windowMs ?? CRASH_WINDOW_MS
  const now = options.now ?? Date.now
  let lastUnexpected: number | null = null

  return {
    onGone(reason) {
      // A clean exit is not a crash and doesn't count towards the window.
      if (reason === 'clean-exit') return 'ignore'
      const time = now()
      const previous = lastUnexpected
      lastUnexpected = time
      return previous !== null && time - previous < windowMs ? 'ask' : 'reload'
    }
  }
}
