import { describe, expect, it } from 'vitest'
import { DEFAULT_DIRECTION, isDefaultDirection } from './direction'

describe('defaultDirection (F-022)', () => {
  it('F022_AC3_defaultDirectionValidator', () => {
    expect(DEFAULT_DIRECTION).toBe('ltr')
    for (const good of ['ltr', 'rtl']) expect(isDefaultDirection(good), good).toBe(true)
    for (const bad of ['up', 'LTR', 'Rtl', ' ltr', '', 1, null, undefined, {}, ['ltr'], true]) {
      expect(isDefaultDirection(bad), String(bad)).toBe(false)
    }
  })
})
