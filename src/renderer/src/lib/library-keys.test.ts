import { describe, expect, it } from 'vitest'
import { isLibraryKey } from './library-keys'

const key = (init: Partial<Parameters<typeof isLibraryKey>[0]>) => ({
  key: 'l',
  ctrlKey: true,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...init
})

describe('isLibraryKey', () => {
  it('F011_AC3_ctrlLIsTheLibraryKey', () => {
    expect(isLibraryKey(key({}))).toBe(true)
    // Caps Lock gives an upper-case L
    expect(isLibraryKey(key({ key: 'L' }))).toBe(true)
    // metaKey may be missing on the event-like object
    expect(isLibraryKey({ key: 'l', ctrlKey: true, altKey: false, shiftKey: false })).toBe(true)

    expect(isLibraryKey(key({ ctrlKey: false }))).toBe(false)
    expect(isLibraryKey(key({ altKey: true }))).toBe(false)
    expect(isLibraryKey(key({ shiftKey: true }))).toBe(false)
    expect(isLibraryKey(key({ metaKey: true }))).toBe(false)
    expect(isLibraryKey(key({ key: 'k' }))).toBe(false)
    expect(isLibraryKey(key({ key: 'o' }))).toBe(false)
    expect(isLibraryKey(key({ key: 'Control' }))).toBe(false)
    expect(isLibraryKey(key({ key: 'll' }))).toBe(false)
  })
})
