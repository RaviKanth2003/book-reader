// Applies the theme (F-005): the settings store's theme → `<html data-theme>`. Components never
// read the theme in code; the CSS tokens under `html[data-theme=…]` do the rest (ui-design skill).
import { localMinutesOfDay } from '../../../../shared/themes'
import { shownThemeOf, type SettingsStore } from '../../stores/settings-store'

/** How long `data-theme-fading` stays: the 150 ms fade (--duration-fast) plus a margin. */
const FADE_MS = 200

const defaultTimer = (callback: () => void, ms: number): (() => void) => {
  const timer = setTimeout(callback, ms)
  return () => clearTimeout(timer)
}

/** The page's clock: the time, the one-minute check, and the "wake" events (focus, visible again). */
export interface ThemeClock {
  now(): Date
  every(callback: () => void, ms: number): () => void
  listen(onWake: () => void): () => void
}

const CHECK_MS = 60_000

const defaultClock: ThemeClock = {
  now: () => new Date(),
  every: (callback, ms) => {
    const timer = setInterval(callback, ms)
    return () => clearInterval(timer)
  },
  listen: (onWake) => {
    // Unit tests run in Node, with no window: nothing to listen to.
    if (typeof window === 'undefined') return () => {}
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') onWake()
    }
    window.addEventListener('focus', onWake)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', onWake)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }
}

/**
 * Sets root.dataset.theme (the shown theme: F-043's evening rule) now and on every change. On a change
 * (not the first set) it also sets root.dataset.themeFading, which turns on the color fade in
 * styles.css, then removes it after 200 ms. Only a store change fades: a direct `data-theme` change
 * (tests) stays instant. It also reads the clock at start, every minute, and on focus / visible
 * (the store keeps the time). Returns the unsubscribe.
 */
export function startThemeSync(
  store: SettingsStore,
  root: { dataset: DOMStringMap },
  setTimer: (callback: () => void, ms: number) => () => void = defaultTimer,
  clock: ThemeClock = defaultClock
): () => void {
  const check = (): void => {
    const now = clock.now()
    store.getState().checkClock(localMinutesOfDay(now), now.getTime())
  }
  check()
  let applied = shownThemeOf(store.getState())
  root.dataset.theme = applied
  let appliedLook = store.getState().settings.look
  root.dataset.look = appliedLook
  let cancelFade: (() => void) | null = null

  const unsubscribe = store.subscribe((state) => {
    // F-033: the look has no fade; it is set at once.
    if (state.settings.look !== appliedLook) {
      appliedLook = state.settings.look
      root.dataset.look = appliedLook
    }
    const theme = shownThemeOf(state)
    if (theme === applied) return
    applied = theme
    cancelFade?.()
    root.dataset.themeFading = ''
    root.dataset.theme = theme
    cancelFade = setTimer(() => {
      cancelFade = null
      delete root.dataset.themeFading
    }, FADE_MS)
  })
  const cancelEvery = clock.every(check, CHECK_MS)
  const cancelListen = clock.listen(check)

  return () => {
    unsubscribe()
    cancelEvery()
    cancelListen()
    if (cancelFade !== null) {
      cancelFade()
      cancelFade = null
      delete root.dataset.themeFading
    }
  }
}
