// The app's settings panel store (F-022) and a hook to read it in components. Here rather than in
// stores/ so the store module stays free of app wiring (the same split as features/zoom).
import { createRef } from 'react'
import { useStore } from 'zustand'
import type { StoreApi } from 'zustand/vanilla'
import {
  createSettingsPanelStore,
  type SettingsPanelState
} from '../../stores/settings-panel-store'

export const settingsPanelStore: StoreApi<SettingsPanelState> = createSettingsPanelStore()

/** The toolbar's Settings button: the dialog gives it the focus back when it closes. */
export const settingsButtonRef = createRef<HTMLButtonElement>()

/** Reads the app's settings panel store in a component. */
export function useSettingsPanel<T>(selector: (state: SettingsPanelState) => T): T {
  return useStore(settingsPanelStore, selector)
}
