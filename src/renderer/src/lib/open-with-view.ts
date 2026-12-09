// F-018 AC-5: what the settings screen's "Windows" section says for each Open with status. Pure.
import type { OpenWithStatus } from '../../../shared/ipc'

export interface OpenWithView {
  text: string
  /** null: nothing to do here (the non-packaged app outside test mode). */
  button: { label: string; action: 'register' | 'unregister' } | null
}

/** The toast when reg.exe refused a change (F-001's error toast). */
export const OPEN_WITH_ERROR = "Couldn't change the Open with list. Windows refused the change."

export function openWithView(status: OpenWithStatus): OpenWithView {
  if (!status.available) return { text: 'Open with is available in the packaged app.', button: null }
  switch (status.state) {
    case 'registered':
      return {
        text: 'PDFs can be opened with Book Reader.',
        button: { label: 'Remove from Open with', action: 'unregister' }
      }
    case 'other-location':
      return {
        text: 'Book Reader was added from another folder.',
        button: { label: 'Update location', action: 'register' }
      }
    case 'not-registered':
      return {
        text: "Book Reader isn't in the Open with list yet.",
        button: { label: 'Add to Open with', action: 'register' }
      }
  }
}
