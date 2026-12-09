// Whether the settings panel (F-022) is open. A store of its own so the toolbar's button and
// Ctrl+, (which lives outside React) open the same dialog.
import { createStore, type StoreApi } from 'zustand/vanilla'

export interface SettingsPanelState {
  open: boolean
  openPanel(): void
  closePanel(): void
}

export function createSettingsPanelStore(): StoreApi<SettingsPanelState> {
  return createStore<SettingsPanelState>()((set) => ({
    open: false,
    openPanel: () => set({ open: true }),
    closePanel: () => set({ open: false })
  }))
}
