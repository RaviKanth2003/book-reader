// F-035: the sites "Search" can open. The search URLs themselves are built in main only.

export const SEARCH_SITES = ['google', 'duckduckgo', 'bing', 'wikipedia'] as const
export type SearchSite = (typeof SEARCH_SITES)[number]
export const DEFAULT_SEARCH_SITE: SearchSite = 'google'

export const isSearchSite = (value: unknown): value is SearchSite =>
  typeof value === 'string' && (SEARCH_SITES as readonly string[]).includes(value)

export const SEARCH_SITE_LABELS: Record<SearchSite, string> = {
  google: 'Google',
  duckduckgo: 'DuckDuckGo',
  bing: 'Bing',
  wikipedia: 'Wikipedia (English)'
}
