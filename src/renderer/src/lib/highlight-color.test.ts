import { describe, expect, it } from 'vitest'
import { stored } from '../../../../test-utils/highlights'
import type { Highlight } from '../../../shared/ipc'
import { colorOfDigit, COLOR_LABELS, displayColor, displayNote } from './highlight-color'

const withExtra = (extra: Record<string, unknown>): Highlight => ({ ...stored(1), ...extra }) as Highlight

describe('highlight color helpers', () => {
  it('F016_AC4_displayColorAndNote', () => {
    // colors: the five are kept, anything else (or nothing) is Sunny
    for (const color of ['sunny', 'mint', 'sky', 'pink', 'lavender']) {
      expect(displayColor(withExtra({ color })), color).toBe(color)
    }
    expect(displayColor(stored(1))).toBe('sunny')
    for (const odd of ['red', 'Mint', '', 3, null, ['mint'], {}]) {
      expect(displayColor(withExtra({ color: odd })), JSON.stringify(odd)).toBe('sunny')
    }

    // notes: a string of 1-2,000 characters is kept as it is, anything else is null
    expect(displayNote(withExtra({ note: 'zebra' }))).toBe('zebra')
    expect(displayNote(withExtra({ note: 'a\nb' }))).toBe('a\nb')
    expect(displayNote(withExtra({ note: 'a'.repeat(2000) }))).toBe('a'.repeat(2000))
    expect(displayNote(stored(1))).toBeNull()
    for (const odd of [42, '', 'a'.repeat(2001), null, true, ['x'], { a: 1 }]) {
      expect(displayNote(withExtra({ note: odd })), JSON.stringify(odd)?.slice(0, 20)).toBeNull()
    }

    // labels
    expect(COLOR_LABELS).toEqual({ sunny: 'Sunny', mint: 'Mint', sky: 'Sky', pink: 'Pink', lavender: 'Lavender' })

    // digits 1-5
    expect(['1', '2', '3', '4', '5'].map(colorOfDigit)).toEqual(['sunny', 'mint', 'sky', 'pink', 'lavender'])
    for (const k of ['0', '6', 'a', '', '12', 'Enter']) expect(colorOfDigit(k), k).toBeNull()
  })
})
