import { describe, expect, it } from 'vitest'
import {
  applyPageOffset,
  checkPrintedPage,
  formatIndicator,
  printedPageRange,
  resolveGoTo,
  toRoman
} from './page-labels'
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

// F-040: page number offset. applyPageOffset gives the labels every display reads.
describe('F-040 page number offset (pure rules)', () => {
  const ROMANS: Array<[number, string]> = [
    [1, 'i'], [2, 'ii'], [3, 'iii'], [4, 'iv'], [5, 'v'], [9, 'ix'], [14, 'xiv'], [40, 'xl'],
    [49, 'xlix'], [99, 'xcix'], [444, 'cdxliv'], [900, 'cm'], [999, 'cmxcix']
  ]

  // Catches: an offset that returns the labels unsorted/duplicated, a roman table that misses
  // subtractive forms (iiii), an offset 0 that returns labels, real labels that are overwritten,
  // and bad offsets (non-integer, negative, > 999, >= pageCount) that are applied.
  it('F040_AC2_applyPageOffsetRule', () => {
    expect(applyPageOffset(null, 2, 4)).toEqual(['i', 'ii', '1', '2'])
    expect(applyPageOffset(null, 0, 4)).toBeNull()
    const twelve = applyPageOffset(null, 4, 12)
    expect(twelve?.slice(0, 6)).toEqual(['i', 'ii', 'iii', 'iv', '1', '2'])
    expect(twelve).toHaveLength(12)
    expect(twelve?.[11]).toBe('8')
    // real labels are never touched, whatever the offset
    const real = ['Cover', 'i', 'ii', '1']
    for (const offset of [0, 1, 2, 3, 4, 999, -1, 1.5]) {
      expect(applyPageOffset(real, offset, 4), `real labels, offset ${offset}`).toBe(real)
    }
    // bad offsets give the input back (null stays null)
    for (const bad of [-1, 1.5, 1000, 4, 5, 100, Number.NaN, Infinity]) {
      expect(applyPageOffset(null, bad, 4), `offset ${bad}`).toBeNull()
    }
    // the largest allowed offset on a long book: roman up to cmxcix, then 1
    const long = applyPageOffset(null, 999, 1200)
    expect(long?.[0]).toBe('i')
    expect(long?.[998]).toBe('cmxcix')
    expect(long?.[999]).toBe('1')
    expect(long?.[1199]).toBe('201')
    // offset = pageCount - 1: one numbered page
    expect(applyPageOffset(null, 3, 4)).toEqual(['i', 'ii', 'iii', '1'])
    // no two labels are equal, in every case
    for (const [offset, count] of [[2, 4], [4, 12], [999, 1200], [3, 4], [50, 120]] as const) {
      const labels = applyPageOffset(null, offset, count) as string[]
      expect(new Set(labels).size, `offset ${offset} of ${count}`).toBe(count)
    }
    // toRoman: samples, lower case, and every value 1..999 is different
    for (const [n, roman] of ROMANS) expect(toRoman(n), String(n)).toBe(roman)
    const all = Array.from({ length: 999 }, (_, i) => toRoman(i + 1))
    expect(new Set(all).size).toBe(999)
    expect(all.every((r) => r === r.toLowerCase() && /^[ivxlcdm]+$/.test(r))).toBe(true)
  })

  // Catches: go-to that ignores the offset labels (D19 label step missing), a case-sensitive
  // match, "3" refused instead of falling back to the PDF page, a message without the label form.
  it('F040_AC3_resolveGoToWithOffsetLabels', () => {
    const labels = applyPageOffset(null, 2, 4)
    const ok = (page: number) => ({ ok: true, page })
    expect(resolveGoTo('1', 4, labels)).toEqual(ok(3))
    expect(resolveGoTo('ii', 4, labels)).toEqual(ok(2))
    expect(resolveGoTo('II', 4, labels)).toEqual(ok(2))
    expect(resolveGoTo('2', 4, labels)).toEqual(ok(4))
    expect(resolveGoTo('3', 4, labels)).toEqual(ok(3))
    expect(resolveGoTo('zzz', 4, labels)).toEqual({
      ok: false,
      message: 'Enter a printed page number or a page from 1 to 4.'
    })
  })

  // Catches: an indicator that stays plain when the offset labels are the same as numbers only
  // on some pages, and a spread whose first and last label are taken in the wrong order.
  it('F040_AC1_indicatorFormsWithOffsetLabels', () => {
    const labels = applyPageOffset(null, 2, 4)
    const dash = '–'
    expect(formatIndicator(spread(4), 4, labels)).toBe('2 (4 of 4)')
    expect(formatIndicator(spread(2, 3), 4, labels)).toBe(`ii${dash}1 (2${dash}3 of 4)`)
    expect(formatIndicator(spread(1), 4, labels)).toBe('i (1 of 4)')
    expect(formatIndicator(spread(2, 3), 4, null)).toBe(`2${dash}3 of 4`)
  })

  // Catches: a range that lets the offset go above 999 (min stays 1), a max above the PDF page
  // (negative offset), a check that accepts 0, a sign, a decimal, text or an empty input.
  it('F040_AC8_printedPageRangeAndInputCheck', () => {
    expect(printedPageRange(1500)).toEqual({ min: 501, max: 1500 })
    expect(printedPageRange(12)).toEqual({ min: 1, max: 12 })
    expect(printedPageRange(1000)).toEqual({ min: 1, max: 1000 })
    expect(printedPageRange(1001)).toEqual({ min: 2, max: 1001 })
    const message = 'Enter a whole number from 1 to 2.'
    for (const bad of ['3', '0', '-1', '1.5', 'abc', '', '   ', '+1', '1e0']) {
      expect(checkPrintedPage(bad, 2), JSON.stringify(bad)).toEqual({ ok: false, message })
    }
    expect(checkPrintedPage('2', 2)).toEqual({ ok: true, offset: 0 })
    expect(checkPrintedPage('1', 2)).toEqual({ ok: true, offset: 1 })
    expect(checkPrintedPage(' 2 ', 2)).toEqual({ ok: true, offset: 0 })
    expect(checkPrintedPage('2', 4)).toEqual({ ok: true, offset: 2 })
    expect(checkPrintedPage('500', 1500)).toEqual({
      ok: false,
      message: 'Enter a whole number from 501 to 1500.'
    })
    expect(checkPrintedPage('501', 1500)).toEqual({ ok: true, offset: 999 })
  })
})
