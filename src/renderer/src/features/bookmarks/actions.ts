// F-039: the two bookmark keys' actions (main.tsx hands them to app-events).
import { flashIndicator } from '../../stores/fullscreen-store'
import { openBookStore } from '../../stores/open-book-store'
import { panelStore } from '../highlights-panel'
import { shownPages } from '../navigation/jump-app'
import { bookmarksStore } from './index'

export const bookmarkActions = {
  /** `B` does nothing, and queues nothing, while the bookmarks or another book load. */
  loading: (): boolean => bookmarksStore.getState().status !== 'ok' || openBookStore.getState().loading !== null,
  toggle: (): void => {
    void bookmarksStore.getState().toggle(shownPages())
    // F-041: the ribbon is seen for a moment while the controls are hidden.
    flashIndicator()
  },
  togglePanel: (): void => panelStore.getState().toggle('bookmarks')
}
