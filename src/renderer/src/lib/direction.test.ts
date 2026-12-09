import { describe, expect, it } from 'vitest'
import { directionForBook } from './direction'
import type { ReadingDirection } from './spreads'

describe('directionForBook (F-022, F-021)', () => {
  // F-021 changed the signature to (saved, hint, default); the expectations are F-022's, with a
  // leading `null` (nothing saved for the book).
  it('F022_AC3_directionForBookTable', () => {
    expect(directionForBook(null, null, 'ltr')).toBe('ltr')
    expect(directionForBook(null, null, 'rtl')).toBe('rtl')
    expect(directionForBook(null, 'rtl', 'ltr')).toBe('rtl')
    // The /L2R edge case: the book's own hint beats a right-to-left default.
    expect(directionForBook(null, 'ltr', 'rtl')).toBe('ltr')
    expect(directionForBook(null, 'rtl', 'rtl')).toBe('rtl')
    expect(directionForBook(null, 'ltr', 'ltr')).toBe('ltr')
  })

  it('F021_AC1_directionForBookTable', () => {
    const saveds: Array<ReadingDirection | null> = [null, 'ltr', 'rtl']
    const hints: Array<ReadingDirection | null> = [null, 'ltr', 'rtl']
    const defaults: ReadingDirection[] = ['ltr', 'rtl']
    // saved beats hint beats default, in all 3 x 3 x 2 combinations
    for (const saved of saveds) {
      for (const hint of hints) {
        for (const defaultDirection of defaults) {
          const expected = saved ?? hint ?? defaultDirection
          expect(directionForBook(saved, hint, defaultDirection), `${saved} / ${hint} / ${defaultDirection}`).toBe(
            expected
          )
        }
      }
    }
    // the rows the spec names
    expect(directionForBook('rtl', 'ltr', 'ltr')).toBe('rtl') // /L2R hint, saved rtl
    expect(directionForBook('ltr', 'rtl', 'rtl')).toBe('ltr') // /R2L hint, saved ltr (rtl.pdf toggled)
    expect(directionForBook('ltr', null, 'rtl')).toBe('ltr') // default rtl, DeepWork saved ltr
    expect(directionForBook('rtl', null, 'ltr')).toBe('rtl') // DeepWork saved rtl, default ltr
    expect(directionForBook(null, 'rtl', 'ltr')).toBe('rtl') // never toggled: the hint
    expect(directionForBook(null, null, 'rtl')).toBe('rtl') // never toggled, no hint: the default
  })
})
