import { describe, expect, it } from 'vitest'
import { isTestMode } from './test-mode'

describe('isTestMode', () => {
  it('is on only when BOOK_READER_E2E is "1"', () => {
    expect(isTestMode({ BOOK_READER_E2E: '1' }, false)).toBe(true)
    expect(isTestMode({ BOOK_READER_E2E: '0' }, false)).toBe(false)
    expect(isTestMode({}, false)).toBe(false)
  })

  it('F018_AC4_isTestModeOnlyUnpacked', () => {
    expect(isTestMode({ BOOK_READER_E2E: '1' }, false)).toBe(true)
    expect(isTestMode({ BOOK_READER_E2E: '1' }, true)).toBe(false)
    expect(isTestMode({ BOOK_READER_E2E: '0' }, true)).toBe(false)
    expect(isTestMode({}, true)).toBe(false)
  })
})
