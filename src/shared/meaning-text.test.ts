// F-036 AC-3: the limits of a "Meaning" text (at most 4 words, at most 80 characters, after F-035's text rule).
import { describe, expect, it } from 'vitest'
import { checkMeaningText, hasLatinLetter, MEANING_MAX_CHARS, MEANING_MAX_WORDS } from './meaning-text'

const ok = (text: string) => ({ ok: true, text })
const no = (reason: 'empty' | 'too-long' | 'too-many-words') => ({ ok: false, reason })

describe('checkMeaningText (F-036)', () => {
  // Catches: a limit of 5 words (or 3), a 79/81 character limit, counting before the text rule (padding or
  // soft hyphens counted), a hyphenated word counted as two, an empty text that passes, lost case.
  it('F036_AC3_limitsTable', () => {
    expect(MEANING_MAX_WORDS).toBe(4)
    expect(MEANING_MAX_CHARS).toBe(80)

    // words: 4 pass, 5 don't
    expect(checkMeaningText('look up the word')).toEqual(ok('look up the word'))
    expect(checkMeaningText('look up the word now')).toEqual(no('too-many-words'))
    expect(checkMeaningText('one')).toEqual(ok('one'))
    // the rule's whitespace handling: runs of any whitespace are one space, and padding is not counted
    expect(checkMeaningText('  two \n\t words   here ')).toEqual(ok('two words here'))
    expect(checkMeaningText('a\nb\nc\nd\ne')).toEqual(no('too-many-words'))
    // a hyphenated word is one word
    expect(checkMeaningText('a-b c-d e-f g-h')).toEqual(ok('a-b c-d e-f g-h'))
    expect(checkMeaningText('state-of-the-art well-known')).toEqual(ok('state-of-the-art well-known'))
    expect(checkMeaningText('a-b c-d e-f g-h i-j')).toEqual(no('too-many-words'))

    // characters: 80 pass, 81 don't (counted after the rule)
    expect(checkMeaningText('a'.repeat(80))).toEqual(ok('a'.repeat(80)))
    expect(checkMeaningText('a'.repeat(81))).toEqual(no('too-long'))
    const fourWords = ['a'.repeat(20), 'b'.repeat(20), 'c'.repeat(20), 'd'.repeat(17)].join(' ') // 77 + 3 spaces = 80
    expect(fourWords).toHaveLength(80)
    expect(checkMeaningText(fourWords)).toEqual(ok(fourWords))
    expect(checkMeaningText(fourWords + 'd')).toEqual(no('too-long'))
    expect(checkMeaningText('  ' + 'a'.repeat(80) + ' \n ')).toEqual(ok('a'.repeat(80)))
    // soft hyphens are removed first: 82 characters with two of them are 80
    expect(checkMeaningText('a'.repeat(40) + '\u00AD\u00AD' + 'a'.repeat(40))).toEqual(ok('a'.repeat(80)))

    // soft hyphen removed from the text; case is kept
    expect(checkMeaningText('co\u00ADoperate')).toEqual(ok('cooperate'))
    expect(checkMeaningText('Run')).toEqual(ok('Run'))

    // empty after the rule
    for (const raw of ['', '   ', '\n\t', '\u00AD', ' \u00AD\u00AD ']) {
      expect(checkMeaningText(raw), JSON.stringify(raw)).toEqual(no('empty'))
    }

    // hasLatinLetter. Catches: a test that accepts any letter or digit (a number, CJK or Arabic text would
    // be looked up), one that rejects a word with digits next to letters.
    expect(hasLatinLetter('12345')).toBe(false)
    expect(hasLatinLetter('日本語のテキスト')).toBe(false)
    expect(hasLatinLetter('中文测试')).toBe(false)
    expect(hasLatinLetter('مرحبا بالعالم')).toBe(false)
    expect(hasLatinLetter(' ... ')).toBe(false)
    expect(hasLatinLetter('')).toBe(false)
    expect(hasLatinLetter('run')).toBe(true)
    expect(hasLatinLetter('Run')).toBe(true)
    expect(hasLatinLetter('12345 a')).toBe(true)
    expect(hasLatinLetter('日本語 word')).toBe(true)
    // the soft hyphen is removed before the check
    expect(hasLatinLetter('\u00AD1\u00AD')).toBe(false)
  })
})
