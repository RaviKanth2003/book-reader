import { win32 } from 'node:path'
import { describe, expect, it } from 'vitest'
import { bookKey, bookKeyFromNormalized, normalizeBookPath } from './book-key'

const failing = (): string => {
  throw new Error('ENOENT')
}

describe('book key (D4)', () => {
  it('F007_AC3_sameKeyForCaseSlashesAndDotDot', () => {
    const spellings = ['D:\\Books\\x.pdf', 'd:/books/X.PDF', 'D:\\Books\\sub\\..\\x.pdf']
    const keys = spellings.map((path) => bookKey(path, failing))
    expect(new Set(keys).size).toBe(1)
    const normalized = spellings.map((path) => normalizeBookPath(path, failing))
    expect(new Set(normalized).size).toBe(1)
    expect(normalized[0]).toBe('d:\\books\\x.pdf')
  })

  it('F007_AC3_realpathExpands83AndJunction', () => {
    const long = 'D:\\Books\\Long Folder\\x.pdf'
    const realpath = (path: string): string => {
      const lower = path.toLowerCase()
      if (lower === 'd:\\books~1\\x.pdf') return long
      if (lower === 'e:\\junction\\x.pdf') return long
      return path
    }
    const plain = bookKey(long, realpath)
    expect(bookKey('D:\\BOOKS~1\\x.pdf', realpath)).toBe(plain)
    expect(bookKey('E:\\Junction\\x.pdf', realpath)).toBe(plain)
    // control: without that realpath the spellings really differ
    expect(bookKey('D:\\BOOKS~1\\x.pdf', failing)).not.toBe(bookKey(long, failing))
  })

  it('F007_AC3_realpathFailureFallsBackToResolve', () => {
    const path = 'D:\\Books\\Sub\\..\\\u00dcn\u00ef.pdf'
    expect(normalizeBookPath(path, failing)).toBe(win32.resolve(path).normalize('NFC').toLowerCase())
    // a realpath that works is used (control that the fallback is not always taken)
    expect(normalizeBookPath(path, () => 'D:\\Real\\Place.pdf')).toBe('d:\\real\\place.pdf')
  })

  it('F007_AC3_keyIs32HexOfNfcLowercase', () => {
    const key = bookKey('D:\\Books\\x.pdf', failing)
    expect(key).toMatch(/^[0-9a-f]{32}$/)
    const composed = 'D:\\Books\\caf\u00e9.pdf'
    const decomposed = 'D:\\Books\\cafe\u0301.pdf'
    expect(composed).not.toBe(decomposed)
    expect(bookKey(composed, failing)).toBe(bookKey(decomposed, failing))
  })

  it('F007_AC3_differentFolderDifferentKey', () => {
    expect(bookKey('D:\\A\\x.pdf', failing)).not.toBe(bookKey('D:\\B\\x.pdf', failing))
    expect(bookKey('D:\\A\\x.pdf', failing)).not.toBe(bookKey('D:\\A\\y.pdf', failing))
  })
})

describe('bookKeyFromNormalized (F-011)', () => {
  it('F011_AC1_bookKeyFromNormalizedMatchesBookKey', () => {
    const realpath = (path: string): string =>
      path.toLowerCase() === 'e:\\junction\\x.pdf' ? 'D:\\Books\\Long Folder\\x.pdf' : path
    for (const path of ['D:\\Books\\x.pdf', 'd:/books/X.PDF', 'E:\\Junction\\x.pdf', 'D:\\Books\\caf\u00e9.pdf']) {
      const normalized = normalizeBookPath(path, realpath)
      expect(bookKeyFromNormalized(normalized)).toBe(bookKey(path, realpath))
      expect(bookKeyFromNormalized(normalized)).toMatch(/^[0-9a-f]{32}$/)
    }
    expect(bookKeyFromNormalized('d:\\a\\x.pdf')).not.toBe(bookKeyFromNormalized('d:\\b\\x.pdf'))
  })
})
