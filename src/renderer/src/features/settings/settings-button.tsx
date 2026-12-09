// The toolbar's Settings button (F-022): a gear at the right end; opens the settings panel.
import { Settings } from 'lucide-react'
import { IconButton } from '../../components/ui/icon-button'
import { settingsButtonRef, settingsPanelStore } from './index'

export function SettingsButton(): React.JSX.Element {
  return (
    <IconButton
      ref={settingsButtonRef}
      label="Settings (Ctrl+,)"
      aria-keyshortcuts="Control+,"
      // F-010 (spike R1, learner decision): below 800 px every toolbar icon button is 32 px.
      className="max-[800px]:size-8"
      onClick={() => settingsPanelStore.getState().openPanel()}
    >
      <Settings aria-hidden="true" className="size-5" />
    </IconButton>
  )
}
