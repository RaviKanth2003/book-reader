import { Buffer } from 'node:buffer'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { icoFromPngs, readIcoEntries } from './ico.mjs'

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const fakePng = (filler) => Buffer.concat([PNG_SIGNATURE, Buffer.alloc(20, filler)])
const SIZES = [16, 24, 32, 48, 64, 256]

describe('ico', () => {
  it('F018_AC1_iconHasSixPngSizes', () => {
    const icon = readFileSync(new URL('../../build/icon.ico', import.meta.url))
    const entries = readIcoEntries(icon)
    expect(entries.map((entry) => entry.size)).toEqual(SIZES)
    expect(entries.every((entry) => entry.isPng)).toBe(true)
  })

  it('F018_AC1_icoFromPngsRoundTrips', () => {
    const ico = icoFromPngs(SIZES.map((size, i) => ({ size, png: fakePng(i) })))
    // ICONDIR: reserved 0, type 1 (icon), count 6.
    expect(ico.readUInt16LE(0)).toBe(0)
    expect(ico.readUInt16LE(2)).toBe(1)
    expect(ico.readUInt16LE(4)).toBe(6)
    // The 256 px entry (the sixth, 16 bytes each after the 6-byte header) stores width 0.
    expect(ico.readUInt8(6 + 5 * 16)).toBe(0)
    expect(ico.readUInt8(6 + 0 * 16)).toBe(16)
    expect(readIcoEntries(ico)).toEqual(SIZES.map((size) => ({ size, isPng: true })))
  })

  it('F018_AC1_icoEntryThatIsNotPngIsReported', () => {
    const ico = icoFromPngs([{ size: 16, png: Buffer.alloc(28, 7) }])
    expect(readIcoEntries(ico)).toEqual([{ size: 16, isPng: false }])
  })
})
