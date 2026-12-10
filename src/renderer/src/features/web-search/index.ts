// F-035: "Search the web". The runner is wired to the preload API, the settings store and the toasts.
import { noticesStore } from '../../stores/notices-store'
import { searchSiteOf } from '../../stores/settings-store'
import { settingsStore } from '../themes'
import { createWebSearchRunner } from './run-web-search'

export { searchTextOf } from './selected-text'
export { SearchPillButton } from './search-pill-button'

export const webSearch = createWebSearchRunner({
  searchWeb: (text, site) => window.bookReader.searchWeb(text, site),
  site: () => searchSiteOf(settingsStore.getState().settings),
  toast: (tone, message) => {
    noticesStore.getState().push(tone, message)
  }
})
