// Applies the theme (F-005): the settings store's theme → `<html data-theme>`. Components never
// read the theme in code; the CSS tokens under `html[data-theme=…]` do the rest (ui-design skill).
import type { SettingsStore } from '../../stores/settings-store'

/** How long `data-theme-fading` stays: the 150 ms fade (--duration-fast) plus a margin. */
const FADE_MS = 200

const defaultTimer = (callback: () => void, ms: number): (() => void) => {
  const timer = setTimeout(callback, ms)
  return () => clearTimeout(timer)
}

/**
 * Sets root.dataset.theme now and on every change. On a change (not the first set) it also sets
 * root.dataset.themeFading, which turns on the color fade in styles.css, then removes it after
 * 200 ms. Only a store change fades: a direct `data-theme` change (tests) stays instant.
 * Returns the unsubscribe.
 */
export function startThemeSync(
  store: SettingsStore,
  root: { dataset: DOMStringMap },
  setTimer: (callback: () => void, ms: number) => () => void = defaultTimer
): () => void {
  let applied = store.getState().settings.theme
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
    const theme = state.settings.theme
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

  return () => {
    unsubscribe()
    if (cancelFade !== null) {
      cancelFade()
      cancelFade = null
      delete root.dataset.themeFading
    }
  }
}
