import { describe, expect, it } from 'vitest'
import { hasSearchableChars, normalizeLookupText, truncateCodePoints } from './lookup-text'

describe('normalizeLookupText (F-035)', () => {
  // Catches: a rule that keeps the soft hyphen (searches "infor\u00ADmation"), one that turns it
  // into a space, one that only trims the ends, one that changes case, one that joins `infor-`
  // and `mation` (the spec keeps a real hyphen).
  it('F035_AC5_normalizeLookupText', () => {
    expect(normalizeLookupText('infor\u00ADmation')).toBe('information')
    expect(normalizeLookupText('\u00AD\u00ADa\u00AD\u00ADb\u00AD')).toBe('ab')
    expect(normalizeLookupText('one   two\t\tthree')).toBe('one two three')
    expect(normalizeLookupText('line one\nline two\r\n\r\nline three')).toBe('line one line two line three')
    expect(normalizeLookupText('  \n padded text \n ')).toBe('padded text')
    expect(normalizeLookupText('MiXed Case')).toBe('MiXed Case')
    expect(normalizeLookupText('infor-\nmation')).toBe('infor- mation')
    expect(normalizeLookupText('\u00A0no-break\u2003and em space')).toBe('no-break and em space')
    expect(normalizeLookupText('   \n\t ')).toBe('')
    expect(normalizeLookupText('')).toBe('')
    expect(normalizeLookupText('日本語 の\nテキスト')).toBe('日本語 の テキスト')
  })

  // Catches: "has a character" instead of "has a letter or digit", an ASCII-only letter test.
  it('F035_AC5_hasSearchableChars', () => {
    expect(hasSearchableChars('word')).toBe(true)
    expect(hasSearchableChars('7')).toBe(true)
    expect(hasSearchableChars('日本語')).toBe(true)
    expect(hasSearchableChars('привет')).toBe(true)
    expect(hasSearchableChars('  ... -- ?! ')).toBe(false)
    expect(hasSearchableChars('\u00AD \n\t')).toBe(false)
    expect(hasSearchableChars('')).toBe(false)
    expect(hasSearchableChars('"(…)"')).toBe(false)
  })

  // Catches: cutting by UTF-16 units (splits a surrogate pair), an off-by-one at the cap.
  it('F035_AC5_truncateCodePoints', () => {
    expect(truncateCodePoints('abc', 3)).toEqual({ text: 'abc', truncated: false })
    expect(truncateCodePoints('abcd', 3)).toEqual({ text: 'abc', truncated: true })
    const emoji = '😀'.repeat(5)
    expect(truncateCodePoints(emoji, 5)).toEqual({ text: emoji, truncated: false })
    expect(truncateCodePoints(emoji, 3)).toEqual({ text: '😀😀😀', truncated: true })
    expect(truncateCodePoints('', 3)).toEqual({ text: '', truncated: false })
  })
})
