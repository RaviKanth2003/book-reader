import { describe, expect, it } from 'vitest'
import {
  MAX_MATCHES,
  MAX_QUERY_CHARS,
  findMatches,
  normalizeQuery,
  normalizeText,
  orderFrom,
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
