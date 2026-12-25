import { describe, expect, it } from 'vitest'
import {
  MAX_MATCHES,
  MAX_QUERY_CHARS,
  findMatches,
  normalizeQuery,
  normalizeText,
  orderFrom,
  snippetOf,
  stepIndex
} from './search-text'

const item = (str: string, hasEOL = false) => ({ str, hasEOL })

describe('search text (F-014)', () => {
  it('F014_AC1_normalizeAndFindMatches', () => {
    // Items split mid-word join: "Hel" + "lo" finds "hello".
    const split = normalizeText([item('Hel'), item('lo')])
    expect(split.text).toBe('hello')
    expect(findMatches(split.text, 'hello', 10)).toEqual([{ start: 0, end: 5 }])
    // The map has one entry per character, pointing at the item and the offset in it.
    expect(split.map).toEqual([
      { item: 0, offset: 0 },
      { item: 0, offset: 1 },
      { item: 0, offset: 2 },
      { item: 1, offset: 0 },
      { item: 1, offset: 1 }
    ])

    // hasEOL gives a space, so a sentence over two lines is found (S2).
    const lines = normalizeText([
      item('make this sentence wrap onto a second line, so', true),
      item('its highlight needs two rects')
    ])
    expect(lines.text).toBe('make this sentence wrap onto a second line, so its highlight needs two rects')
    expect(findMatches(lines.text, 'line, so its highlight', 10)).toHaveLength(1)
    expect(lines.map).toHaveLength(lines.text.length)
    const itsAt = lines.text.indexOf('its')
    expect(lines.map[itsAt]).toEqual({ item: 1, offset: 0 })

    // NFKC: the ligature "fi" (U+FB01) matches "fi"; both letters point at the ligature's own offset.
    const ligature = normalizeText([item('a ﬁsh')])
    expect(ligature.text).toBe('a fish')
    expect(findMatches(ligature.text, 'fi', 10)).toEqual([{ start: 2, end: 4 }])
    expect(ligature.map).toHaveLength(6)
    expect(ligature.map[2]).toEqual({ item: 0, offset: 2 })
    expect(ligature.map[3]).toEqual({ item: 0, offset: 2 })
    expect(ligature.map[4]).toEqual({ item: 0, offset: 3 })

    // Soft hyphens are removed and the map stays in step: "t" is at offset 4 of "con­tract".
    const soft = normalizeText([item('con­tract')])
    expect(soft.text).toBe('contract')
    expect(soft.map).toHaveLength(8)
    expect(soft.map[2]).toEqual({ item: 0, offset: 2 })
    expect(soft.map[3]).toEqual({ item: 0, offset: 4 })
    expect(soft.map[7]).toEqual({ item: 0, offset: 8 })

    // Whitespace runs collapse to one space; the character after the run keeps its own place.
    const spaced = normalizeText([item('a   b')])
    expect(spaced.text).toBe('a b')
    expect(spaced.map).toHaveLength(3)
    expect(spaced.map[2]).toEqual({ item: 0, offset: 4 })
    const across = normalizeText([item('a '), item(' \t b')])
    expect(across.text).toBe('a b')
    expect(across.map[2]).toEqual({ item: 1, offset: 3 })

    // Case is folded.
    expect(normalizeText([item('HeLLo WORLD')]).text).toBe('hello world')

    // findMatches: non-overlapping, left to right, `limit` honoured.
    expect(findMatches('aaa', 'aa', 10)).toEqual([{ start: 0, end: 2 }])
    expect(findMatches('abcabcabc', 'abc', 10)).toEqual([
      { start: 0, end: 3 },
      { start: 3, end: 6 },
      { start: 6, end: 9 }
    ])
    expect(findMatches('abcabcabc', 'abc', 2)).toEqual([
      { start: 0, end: 3 },
      { start: 3, end: 6 }
    ])
    expect(findMatches('abc', 'zzz', 10)).toEqual([])

    // Hebrew is found in logical order.
    const hebrew = normalizeText([item('פרק א')])
    expect(findMatches(hebrew.text, 'פרק', 10)).toEqual([{ start: 0, end: 3 }])
  })

  it('F014_AC1_orderFromAndStepWrap', () => {
    const matches = [{ page: 2 }, { page: 2 }, { page: 5 }, { page: 9 }]
    expect(orderFrom(matches, 1)).toBe(0)
    expect(orderFrom(matches, 2)).toBe(0)
    expect(orderFrom(matches, 3)).toBe(2)
    expect(orderFrom(matches, 5)).toBe(2)
    expect(orderFrom(matches, 9)).toBe(3)
    // None on or after the page: wrap to the first.
    expect(orderFrom(matches, 10)).toBe(0)
    // No matches at all.
    expect(orderFrom([], 3)).toBe(-1)

    expect(stepIndex(0, 4, 1)).toBe(1)
    expect(stepIndex(3, 4, 1)).toBe(0)
    expect(stepIndex(1, 4, -1)).toBe(0)
    expect(stepIndex(0, 4, -1)).toBe(3)
    expect(stepIndex(0, 1, 1)).toBe(0)
    expect(stepIndex(0, 1, -1)).toBe(0)
    expect(stepIndex(0, 0, 1)).toBe(-1)
    expect(stepIndex(-1, 0, -1)).toBe(-1)
  })

  it('F014_AC3_normalizeQueryLimits', () => {
    expect(MAX_QUERY_CHARS).toBe(200)
    expect(MAX_MATCHES).toBe(1000)
    expect(normalizeQuery('')).toBeNull()
    expect(normalizeQuery('   \t ')).toBeNull()
    expect(normalizeQuery('  Hello   World ')).toBe('hello world')
    expect(normalizeQuery('A'.repeat(250))).toBe('a'.repeat(200))
    // Normalized like the text.
    expect(normalizeQuery('ﬁsh')).toBe('fish')
    expect(normalizeQuery('Con­tract')).toBe('contract')
  })
})

describe('search snippets (F-049)', () => {
  /** The snippet of the first match of `query` in the page made of `items`, as the runner gets it. */
  const snippet = (query: string, ...items: ReturnType<typeof item>[]) => {
    const page = normalizeText(items)
    expect(page.display, 'one entry per character of the text').toHaveLength(page.text.length)
    const [at] = findMatches(page.text, normalizeQuery(query)!, 1)
    expect(at, `"${query}" is on the page`).toBeDefined()
    return snippetOf(page.text, at.start, at.end, page.display)
  }

  // Wrong implementation caught, row by row: a cut inside a word; `…` on an uncut side or for a line-end
  // space; no limit when there is no space; a long match shown whole; output cut from `text` (lowercased)
  // or one `display` entry per code point; a mark shifted by a collapsed space or an expanded ligature.
  it('F049_AC5_snippetRuleTable', () => {
    const rows: Array<[string, ReturnType<typeof snippet>, ReturnType<typeof snippet>]> = [
      [
        'middle of a long line',
        snippet('needle', item('one two three four eleven six seven eight nine ten Needle alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi')),
        { before: '…six seven eight nine ten ', match: 'Needle', after: ' alpha beta gamma delta epsilon zeta eta theta iota kappa…' }
      ],
      [
        'start of the page',
        snippet('needle', item('Needle at the start of a short page')),
        { before: '', match: 'Needle', after: ' at the start of a short page' }
      ],
      [
        'end of the page, with a line end',
        snippet('needle', item('A short page that ends with Needle', true)),
        { before: 'A short page that ends with ', match: 'Needle', after: '' }
      ],
      [
        'exactly 60 after, then only the line-end space',
        snippet('needle', item(`Needle ${'z'.repeat(59)}`, true)),
        { before: '', match: 'Needle', after: ` ${'z'.repeat(59)}` }
      ],
      [
        'no space for 100 characters',
        snippet('needle', item(`${'x'.repeat(100)}needle${'y'.repeat(100)}`)),
        { before: `…${'x'.repeat(30)}`, match: 'needle', after: `${'y'.repeat(60)}…` }
      ],
      [
        'a match of 120 characters',
        snippet('m'.repeat(120), item(`lead in ${'m'.repeat(120)} tail words`)),
        { before: 'lead in ', match: `${'m'.repeat(80)}…`, after: '' }
      ],
      [
        'a match over a line break',
        snippet('second line', item('Words wrap on a second', true), item(' \t line of text')),
        { before: 'Words wrap on a ', match: 'second line', after: ' of text' }
      ],
      [
        'mixed case on the page, lower case typed',
        snippet('quick brown', item('The QUICK Brown Fox')),
        { before: 'The ', match: 'QUICK Brown', after: ' Fox' }
      ],
      [
        'a ligature and a soft hyphen',
        snippet('fine contract', item('A \ufb01ne Con\u00adtract Here')),
        { before: 'A ', match: 'fine Contract', after: ' Here' }
      ],
      [
        'a letter that lowercasing makes longer',
        snippet('stan', item('\u0130stanbul Map')),
        { before: '\u0130', match: 'stan', after: 'bul Map' }
      ],
      // rtl.pdf's heading, in logical order.
      ['Hebrew', snippet('פרק', item('פרק א')), { before: '', match: 'פרק', after: ' א' }]
    ]
    for (const [name, actual, expected] of rows) {
      // Whether the space before a closing `…` stays is not the spec's concern.
      expect({ ...actual, after: actual.after.replace(/ …$/, '…') }, name).toEqual(expected)
      expect(actual.before.length + actual.match.length + actual.after.length, name).toBeLessThanOrEqual(180)
    }
  })
})
