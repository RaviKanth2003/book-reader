import { describe, expect, it } from 'vitest'
import { normalizeLookupText } from '../../shared/lookup-text'
import { SEARCH_SITES, type SearchSite } from '../../shared/search-site'
import { buildSearchUrl, MAX_SENT_CODE_POINTS, SEARCH_TEMPLATES } from './search-templates'

const EXPECTED: Record<SearchSite, { host: string; path: string; param: string; prefix: string }> = {
  google: { host: 'www.google.com', path: '/search', param: 'q', prefix: 'https://www.google.com/search?q=' },
  duckduckgo: { host: 'duckduckgo.com', path: '/', param: 'q', prefix: 'https://duckduckgo.com/?q=' },
  bing: { host: 'www.bing.com', path: '/search', param: 'q', prefix: 'https://www.bing.com/search?q=' },
  wikipedia: {
    host: 'en.wikipedia.org',
    path: '/w/index.php',
    param: 'search',
    prefix: 'https://en.wikipedia.org/w/index.php?search='
  }
}

describe('search templates (F-035)', () => {
  it('F035_AC4_fourSitesWithTheSpecTemplates', () => {
    expect([...SEARCH_SITES].sort()).toEqual(['bing', 'duckduckgo', 'google', 'wikipedia'])
    for (const site of SEARCH_SITES) {
      expect(SEARCH_TEMPLATES[site].prefix, site).toBe(EXPECTED[site].prefix)
      expect(SEARCH_TEMPLATES[site].host, site).toBe(EXPECTED[site].host)
    }
  })

  // Catches: a missing encode (an `&` starts a second parameter, `#` starts a fragment), a double
  // encode, encoding the raw text instead of the normalized one, a cap by UTF-16 units, a cap
  // of 299 or 301, no `truncated` flag.
  it('F035_AC5_encodeAndCapAt300CodePoints', () => {
    const table = [
      'a & b # c ? d % e',
      'she said "hi" and \'bye\'',
      'line one\nline two',
      'infor\u00ADmation',
      'Ελληνικά 日本語 العربية',
      'emoji 😀 pair 𝒳',
      '100%25 done',
      'plus + and = and ;'
    ]
    for (const site of SEARCH_SITES) {
      for (const raw of table) {
        const normalized = normalizeLookupText(raw)
        const built = buildSearchUrl(site, normalized)
        expect(built, `${site}: ${raw}`).not.toBeNull()
        expect(built?.truncated, `${site}: ${raw}`).toBe(false)
        const href = built?.href ?? ''
        // The spec passes the parsed url.href: the URL parser rewrites an apostrophe to %27.
        expect(href, `${site}: ${raw}`).toBe(new URL(EXPECTED[site].prefix + encodeURIComponent(normalized)).href)
        const url = new URL(href)
        expect([...url.searchParams.keys()], `${site}: ${raw}`).toEqual([EXPECTED[site].param])
        expect(url.searchParams.get(EXPECTED[site].param), `${site}: ${raw}`).toBe(normalized)
        expect(url.hash, `${site}: ${raw}`).toBe('')
      }
    }

    expect(MAX_SENT_CODE_POINTS).toBe(300)
    const exactly300 = 'a'.repeat(300)
    expect(buildSearchUrl('google', exactly300)).toEqual({
      href: EXPECTED.google.prefix + exactly300,
      truncated: false
    })
    const over = buildSearchUrl('google', 'b'.repeat(301))
    expect(over?.truncated).toBe(true)
    expect(over?.href).toBe(EXPECTED.google.prefix + 'b'.repeat(300))

    // Surrogate pairs count once: 301 emoji -> 300 emoji, never half a pair.
    const emoji = buildSearchUrl('bing', '😀'.repeat(301))
    expect(emoji?.truncated).toBe(true)
    expect(emoji?.href).toBe(EXPECTED.bing.prefix + encodeURIComponent('😀'.repeat(300)))
    // 200 emoji are 400 UTF-16 units but only 200 code points: nothing is cut.
    const short = buildSearchUrl('bing', '😀'.repeat(200))
    expect(short?.truncated).toBe(false)
    expect(short?.href).toBe(EXPECTED.bing.prefix + encodeURIComponent('😀'.repeat(200)))
  })

  // Catches: a template built by string concatenation that lets text change host, path or
  // parameter name, and a final href taken from the string before the parse.
  it('F035_AC7_everyTemplateKeepsHostPathParam', () => {
    const hostile = [
      'https://evil.test',
      '@evil.test',
      'evil.test@',
      '\\\\evil.test',
      '%00',
      '#x',
      '&q=2',
      '&search=2',
      'javascript:alert(1)',
      'file:///c:/windows',
      '../../etc',
      '?q=evil',
      'http://127.0.0.1:80/',
      '\u202Egpj.exe',
      '%2f%2fevil.test'
    ]
    for (const site of SEARCH_SITES) {
      for (const text of hostile) {
        const built = buildSearchUrl(site, normalizeLookupText(text))
        expect(built, `${site}: ${text}`).not.toBeNull()
        const url = new URL(built?.href ?? '')
        expect(url.protocol, `${site}: ${text}`).toBe('https:')
        expect(url.host, `${site}: ${text}`).toBe(EXPECTED[site].host)
        expect(url.pathname, `${site}: ${text}`).toBe(EXPECTED[site].path)
        expect(url.username + url.password, `${site}: ${text}`).toBe('')
        expect(url.port, `${site}: ${text}`).toBe('')
        expect(url.hash, `${site}: ${text}`).toBe('')
        expect([...url.searchParams.keys()], `${site}: ${text}`).toEqual([EXPECTED[site].param])
        expect(built?.href, `${site}: ${text}`).toBe(url.href)
      }
    }
  })
})
