import { describe, expect, it } from 'vitest'
import { checkExternalUrl, MAX_EXTERNAL_URL_LENGTH } from './external-url'

const PREFIX = 'https://example.com/'
const ofLength = (n: number): string => `${PREFIX}${'a'.repeat(n - PREFIX.length)}`

describe('checkExternalUrl', () => {
  it('F025_AC4_urlRuleTable', () => {
    expect(MAX_EXTERNAL_URL_LENGTH).toBe(2048)

    const rejected: Array<[unknown, string]> = [
      ['file:///C:/Windows/win.ini', 'scheme'],
      ['javascript:alert(1)', 'scheme'],
      ['mailto:a@b.c', 'scheme'],
      ['https://u:p@example.com/', 'credentials'],
      ['https://u@example.com/', 'credentials'],
      [42, 'not-a-string'],
      [null, 'not-a-string'],
      [{}, 'not-a-string'],
      [ofLength(2049), 'too-long'],
      ['not a url', 'not-a-url']
    ]
    for (const [input, reason] of rejected) {
      const result = checkExternalUrl(input)
      expect(result.ok, String(input).slice(0, 40)).toBe(false)
      if (!result.ok) {
        expect(result.reason, String(input).slice(0, 40)).toBe(reason)
        expect(result.scheme.length).toBeLessThanOrEqual(20)
      }
    }

    const accepted: Array<[string, string]> = [
      ['https://example.com/', 'https://example.com/'],
      ['http://example.com/a?b#c', 'http://example.com/a?b#c'],
      [ofLength(2048), ofLength(2048)],
      ['https://example.com', 'https://example.com/'] // the canonical form (new URL().href)
    ]
    for (const [input, url] of accepted) {
      expect(checkExternalUrl(input), input.slice(0, 40)).toEqual({ ok: true, url })
    }
  })

  it('F025_AC4_schemeIsShortAndNeverTheWholeUrl', () => {
    const long = checkExternalUrl(`${'x'.repeat(40)}:rest`)
    expect(long.ok).toBe(false)
    if (!long.ok) expect(long.scheme.length).toBeLessThanOrEqual(20)
    const notAString = checkExternalUrl(42)
    expect(notAString.ok).toBe(false)
    if (!notAString.ok) expect(notAString.scheme).toBe('-')
  })
})
