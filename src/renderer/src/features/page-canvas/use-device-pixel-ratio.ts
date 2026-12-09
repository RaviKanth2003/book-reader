import { useSyncExternalStore } from 'react'

/**
 * Watches the device pixel ratio. A `(resolution: Ndppx)` media query only matches the current
 * ratio, so after each change the listener moves to a query for the new ratio.
 */
function subscribe(onChange: () => void): () => void {
  let query: MediaQueryList | null = null
  const handleChange = (): void => {
    listen()
    onChange()
  }
  const listen = (): void => {
    query?.removeEventListener('change', handleChange)
    query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
    query.addEventListener('change', handleChange)
  }
  listen()
  return () => query?.removeEventListener('change', handleChange)
}

const getRatio = (): number => window.devicePixelRatio

/** The current device pixel ratio; changes when the window moves to another monitor. */
export function useDevicePixelRatio(): number {
  return useSyncExternalStore(subscribe, getRatio)
}
