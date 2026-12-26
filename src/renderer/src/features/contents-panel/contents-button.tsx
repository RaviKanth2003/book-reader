// Opening Contents (F-013): the panel's id and its toggle.
import { panelStore } from '../highlights-panel'

export const CONTENTS_PANEL_ID = 'contents-panel'

/** The rail's button and Ctrl+Shift+C. */
export function toggleContents(): void {
  panelStore.getState().toggle('contents')
}

