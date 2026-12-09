import { describe, expect, it } from 'vitest'
import { formatIndicator, resolveGoTo } from './page-labels'
import type { Spread } from './spreads'

const ROMAN = [
  'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x',
  'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi', 'xvii', 'xviii', 'xix', 'xx'
]
const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => String(from + i))

// Effective Java: page 1 "Cover", pages 2-21 "i"-"xx", pages 22-413 "1"-"392".
const EJ = ['Cover', ...ROMAN, ...range(1, 392)]
// Shaped like Java SE 17 BOOK: "Cover", "i"-"xxii", then labels without a "1" (243 entries).
const SE17 = ['Cover', ...ROMAN, 'xxi', 'xxii', ...range(1001, 1001 + 243 - 23 - 1)]
// Labels equal to the page numbers (java precisely).
const EQ = range(1, 119)

/** A spread of the given pages in reading order (slots are not used by formatIndicator). */
const spread = (...pages: number[]): Spread => ({
  pages,
  slots: pages.map((page) => ({ page, side: 'left' as const }))
})

const NO_LABELS_MSG = 'Enter a page from 1 to 190.'
const LABELS_MSG = 'Enter a printed page number or a page from 1 to 413.'

describe('page labels', () => {
  it('F004_AC5_goToNumberNoLabels', () => {
    const ok = (page: number) => ({ ok: true, page })
    expect(resolveGoTo('120', 190, null)).toEqual(ok(120))
    expect(resolveGoTo(' 120 ', 190, null)).toEqual(ok(120))
    expect(resolveGoTo('012', 190, null)).toEqual(ok(12))
    expect(resolveGoTo('1', 190, null)).toEqual(ok(1))
    expect(resolveGoTo('190', 190, null)).toEqual(ok(190))
    for (const bad of ['0', '191', 'abc', '12.5', '+12', '1e2', '-3', '', '   ']) {
      expect(resolveGoTo(bad, 190, null), JSON.stringify(bad)).toEqual({
        ok: false,
        message: NO_LABELS_MSG
      })
    }
  })

  it('F004_AC6_goToLabels', () => {
    expect(EJ).toHaveLength(413)
    expect(SE17).toHaveLength(243)
    const ok = (page: number) => ({ ok: true, page })
    expect(resolveGoTo('xii', 413, EJ)).toEqual(ok(13))
    expect(resolveGoTo('XII', 413, EJ)).toEqual(ok(13))
    expect(resolveGoTo('1', 413, EJ)).toEqual(ok(22))
    expect(resolveGoTo('cover', 413, EJ)).toEqual(ok(1))
    expect(resolveGoTo('392', 413, EJ)).toEqual(ok(413))
    expect(resolveGoTo('400', 413, EJ)).toEqual(ok(400)) // no such label: a valid page number
    for (const bad of ['zzz', '414', '']) {
      expect(resolveGoTo(bad, 413, EJ), JSON.stringify(bad)).toEqual({
        ok: false,
        message: LABELS_MSG
      })
    }
    expect(resolveGoTo('1', 243, SE17)).toEqual(ok(1))
    // A duplicate label goes to the first page that has it.
    expect(resolveGoTo('b', 4, ['a', 'b', 'c', 'b'])).toEqual(ok(2))
  })

  it('F004_AC6_indicatorForms', () => {
    const dash = '–'
    expect(formatIndicator(spread(12, 13), 413, EJ)).toBe(`xi${dash}xii (12${dash}13 of 413)`)
    expect(formatIndicator(spread(22, 23), 413, EJ)).toBe(`1${dash}2 (22${dash}23 of 413)`)
    expect(formatIndicator(spread(1), 413, EJ)).toBe('Cover (1 of 413)')
    expect(formatIndicator(spread(12, 13), 190, null)).toBe(`12${dash}13 of 190`)
    expect(formatIndicator(spread(1), 190, null)).toBe('1 of 190')
    expect(formatIndicator(spread(168), 239, null)).toBe('168 of 239')
    expect(formatIndicator(spread(2, 3), 119, EQ)).toBe(`2${dash}3 of 119`)
    expect(formatIndicator(spread(1), 119, EQ)).toBe('1 of 119')
    // Only one of the two labels differs: the label form.
    expect(formatIndicator(spread(21, 22), 413, EJ)).toBe(`xx${dash}1 (21${dash}22 of 413)`)
    // Pages are in reading order, also for a right-to-left spread.
    expect(formatIndicator(spread(13, 12), 413, EJ)).toBe(`xii${dash}xi (13${dash}12 of 413)`)
  })
})
