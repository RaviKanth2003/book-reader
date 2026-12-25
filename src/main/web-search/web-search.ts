// F-035: `search:open`. Every check runs here, in the spec's order; a refusal logs one line with
// the field and the reason, never the text. Dependencies are injected.
import type { SearchOpenResult } from '../../shared/ipc'
import { normalizeLookupText } from '../../shared/lookup-text'
import { isSearchSite } from '../../shared/search-site'
import { createRateLimiter } from './rate-limit'
import { buildSearchUrl } from './search-templates'

export const MAX_TEXT_LENGTH = 10_000
export const RATE_WINDOW_MS = 1000

export interface WebSearchDeps {
  openExternal(url: string): Promise<void>
  linkQuestionPending(): boolean
  log(message: string): void
  now(): number
}

export interface WebSearch {
  /** Rejects on a refusal or a failed open; resolves 'too-soon' inside the rate window. */
  open(args: readonly unknown[], fromMainPage: boolean): Promise<SearchOpenResult>
}

export function createWebSearch(deps: WebSearchDeps): WebSearch {
  const limiter = createRateLimiter(RATE_WINDOW_MS)
  // True while a call waits on openExternal: a second call meanwhile is 'too-soon' (one tab).
  let opening = false
  const refuse = (field: string, reason: string): Promise<never> => {
    deps.log(`[search] rejected (${field}: ${reason})`)
    return Promise.reject(new Error(`Search refused (${field}).`))
  }

  return {
    open: async (args, fromMainPage) => {
      if (!fromMainPage) return refuse('sender', 'not the app window')
      if (args.length !== 2) return refuse('arguments', 'expected two')
      const [text, site] = args
      if (typeof text !== 'string') return refuse('text', 'not a string')
      if (text.length > MAX_TEXT_LENGTH) return refuse('text', 'too long')
      if (!isSearchSite(site)) return refuse('site', 'unknown')
      if (deps.linkQuestionPending()) return refuse('state', 'link question open')
      const normalized = normalizeLookupText(text)
      if (normalized === '') return refuse('text', 'empty')
      if (opening || !limiter.check(deps.now())) {
        deps.log('[search] rejected (rate: too soon)')
        return 'too-soon'
      }
      const built = buildSearchUrl(site, normalized)
      if (built === null) return refuse('url', 'not an https search address')
      opening = true
      // The window counts from here, not from when a slow open resolves; a failed open starts none.
      const reachedAt = deps.now()
      try {
        await deps.openExternal(built.href)
      } finally {
        opening = false
      }
      limiter.markOpened(reachedAt)
      deps.log(`[search] ${site}: opened (${Array.from(normalized).slice(0, 300).length} chars)`)
      return built.truncated ? 'truncated' : 'opened'
    }
  }
}
