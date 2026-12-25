// F-025: following a link with the app's stores; the link areas and F-045's preview use it.
import { warn } from '../../app-log'
import type { LinkTarget } from '../../pdf'
import { noticesStore } from '../../stores/notices-store'
import { openBookStore } from '../../stores/open-book-store'
import { shownThemeOf } from '../../stores/settings-store'
import { jumpToPage } from '../navigation/jump-app'
import { settingsStore } from '../themes'
import { followLink } from './follow-link'

export function follow(target: LinkTarget): void {
  followLink(target, 'link', {
    currentPage: () => openBookStore.getState().book?.currentPage ?? null,
    jumpToPage,
    openExternal: (url) => window.bookReader.openExternal(url, shownThemeOf(settingsStore.getState())),
    toast: (message) => {
      noticesStore.getState().push('error', message)
    },
    warn
  })
}
