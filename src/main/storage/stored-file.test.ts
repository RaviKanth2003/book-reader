import { describe, expect, it } from 'vitest'
import { formatLocalTimestamp, isValidStorageName, parseStoredFile } from './stored-file'

describe('stored-file', () => {
  it('F000_AC3_timestampIsLocalTime', () => {
    expect(formatLocalTimestamp(new Date(2026, 0, 2, 3, 4, 5))).toBe('20260102-030405')
  })

  it('F000_AC3_validFileAccepted', () => {
    expect(parseStoredFile('{"schemaVersion":2,"a":1}')).toEqual({
      ok: true,
      version: 2,
      data: { a: 1 }
    })
  })
})

describe('storage names (finding 12)', () => {
  const devices = [
    'con',
    'prn',
    'aux',
    'nul',
    ...Array.from({ length: 9 }, (_, i) => `com${i + 1}`),
    ...Array.from({ length: 9 }, (_, i) => `lpt${i + 1}`)
  ]

  it.each(devices)('F000_AC3_deviceNameIsNotAValidName %s', (name) => {
    expect(isValidStorageName(name)).toBe(false)
  })

  it.each(['settings', 'library-2', 'console', 'com10', 'com0', 'lpt0', 'aux-1', 'nulls'])(
    'F000_AC3_ordinaryNameIsValid %s',
    (name) => {
      expect(isValidStorageName(name)).toBe(true)
    }
  )
})
