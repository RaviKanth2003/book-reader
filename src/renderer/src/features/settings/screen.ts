// F-064: Settings is a screen over the reading row. `open` of the settings panel store is the one
// truth; these read it.
import { settingsButtonRef, settingsPanelStore, useSettingsPanel } from './index'

export function settingsScreenShown(): boolean {
  return settingsPanelStore.getState().open
}

export function useSettingsScreen(): boolean {
  return useSettingsPanel((state) => state.open)
}

/** A dialog asks something on the screen (the restore question): it must be answered first. */
export function settingsQuestionOpen(): boolean {
  return document.querySelector('dialog[open]') !== null
}

/** Back to where the reader was, with the focus on the rail's Settings. */
export function leaveSettingsScreen(): void {
  settingsPanelStore.getState().closePanel()
  settingsButtonRef.current?.focus()
}

/** The rail's Settings and Ctrl+,: open, and on the screen also close. */
export function pressSettings(): void {
  if (!settingsScreenShown()) settingsPanelStore.getState().openPanel()
  else if (!settingsQuestionOpen()) leaveSettingsScreen()
}
