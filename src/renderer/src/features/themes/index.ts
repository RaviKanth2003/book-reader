// The app's settings store (F-005), wired to the preload API and the log. It lives here rather
// than in stores/settings-store.ts so the store module stays free of `window` (unit tests run in
// Node), the same split as features/highlights.
import { useStore } from 'zustand'
import { warn } from '../../app-log'
import { createSettingsStore, type SettingsState, type SettingsStore } from '../../stores/settings-store'

export const settingsStore: SettingsStore = createSettingsStore({
  getSettings: () => window.bookReader.getSaved('settings'),
  patchSettings: (changes) => window.bookReader.patchSaved('settings', changes),
  warn
})

/** Reads the app's settings store in a component. */
export function useSettings<T>(selector: (state: SettingsState) => T): T {
  return useStore(settingsStore, selector)
}
