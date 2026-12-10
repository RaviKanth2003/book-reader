// F-035: sends the text to main and turns the answer into a toast (or none). Pure of the DOM:
// the preload call, the stored site and the toast are injected.
import type { SearchOpenResult } from '../../../../shared/ipc'
import type { SearchSite } from '../../../../shared/search-site'

export const TRUNCATED_TOAST = 'Searched for the first 300 characters only.'
export const OPEN_FAILED_TOAST = "Couldn't open your browser. Nothing was searched."

export interface WebSearchRunnerDeps {
  searchWeb(text: string, site: SearchSite): Promise<SearchOpenResult>
  site(): SearchSite
  toast(tone: 'info' | 'error', message: string): void
}

export function createWebSearchRunner(deps: WebSearchRunnerDeps): { run(text: string): Promise<void> } {
  return {
    run: async (text) => {
      try {
        const result = await deps.searchWeb(text, deps.site())
        if (result === 'truncated') deps.toast('info', TRUNCATED_TOAST)
      } catch {
        deps.toast('error', OPEN_FAILED_TOAST)
      }
    }
  }
}
