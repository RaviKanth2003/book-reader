// F-035: the only place a search URL is built. Text only ever goes into the one query value.
import { truncateCodePoints } from '../../shared/lookup-text'
import type { SearchSite } from '../../shared/search-site'

export const MAX_SENT_CODE_POINTS = 300

export const SEARCH_TEMPLATES: Record<SearchSite, { prefix: string; host: string }> = {
  google: { prefix: 'https://www.google.com/search?q=', host: 'www.google.com' },
  duckduckgo: { prefix: 'https://duckduckgo.com/?q=', host: 'duckduckgo.com' },
  bing: { prefix: 'https://www.bing.com/search?q=', host: 'www.bing.com' },
  wikipedia: { prefix: 'https://en.wikipedia.org/w/index.php?search=', host: 'en.wikipedia.org' }
}

/** Cuts to 300 code points, encodes, parses; null unless the result is https on the template's host. */
export function buildSearchUrl(site: SearchSite, normalized: string): { href: string; truncated: boolean } | null {
  const template = SEARCH_TEMPLATES[site]
  const cut = truncateCodePoints(normalized, MAX_SENT_CODE_POINTS)
  let url: URL
  try {
    url = new URL(template.prefix + encodeURIComponent(cut.text))
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.host !== template.host) return null
  return { href: url.href, truncated: cut.truncated }
}
