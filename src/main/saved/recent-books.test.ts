import { describe, expect, it } from 'vitest'
import { bookKey } from '../highlights/book-key'
import { dropRecent, MAX_RECENT_BOOKS, pushRecent, recentBooksField, type RecentEntry } from './recent-books'

const AT = '2026-11-20T10:00:00.000Z'
const entry = (path: string, openedAt = AT): RecentEntry => ({ path, openedAt })
const book = (n: number): RecentEntry => entry(`D:\\Books\\book-${n}.pdf`)
const many = (count: number): RecentEntry[] => Array.from({ length: count }, (_, i) => book(i + 1))

describe('recentBooksField', () => {
  it('F012_AC2_recentBooksFieldRules', () => {
    expect(MAX_RECENT_BOOKS).toBe(12)
    expect(recentBooksField.default).toEqual([])

    expect(recentBooksField.isValid([])).toBe(true)
    expect(recentBooksField.isValid(many(1))).toBe(true)
    expect(recentBooksField.isValid(many(12))).toBe(true)
    expect(recentBooksField.isValid([entry('\\\\server\\share\\x.pdf')])).toBe(true)
    expect(recentBooksField.isValid([entry('D:\\Books\\UPPER.PDF')])).toBe(true)

    const invalid: Array<[string, unknown]> = [
      ['13 entries', many(13)],
      ['two spellings of one book', [entry('D:\\Books\\x.pdf'), entry('d:/books/X.PDF')]],
      ['the same path twice', [entry('D:\\Books\\x.pdf'), entry('D:\\Books\\x.pdf')]],
      ['openedAt not ISO', [entry('D:\\Books\\x.pdf', 'yesterday')]],
      ['openedAt without milliseconds', [entry('D:\\Books\\x.pdf', '2026-11-20T10:00:00Z')]],
      ['openedAt not a string', [{ path: 'D:\\Books\\x.pdf', openedAt: 5 }]],
      ['relative path', [entry('Books\\x.pdf')]],
      ['rooted without a drive', [entry('\\x.pdf')]],
      ['no .pdf', [entry('D:\\Books\\x.txt')]],
      ['path too long', [entry(`D:\\${'a'.repeat(32_767)}.pdf`)]],
      ['an extra key', [{ path: 'D:\\Books\\x.pdf', openedAt: AT, page: 3 }]],
      ['a missing key', [{ path: 'D:\\Books\\x.pdf' }]],
      ['an entry that is a string', ['D:\\Books\\x.pdf']],
      ['null entry', [null]],
      ['a non-array object', { 0: entry('D:\\Books\\x.pdf') }],
      ['a string', 'D:\\Books\\x.pdf'],
      ['null', null]
    ]
    for (const [label, value] of invalid) {
      expect(recentBooksField.isValid(value), label).toBe(false)
    }
  })
})

describe('pushRecent and dropRecent', () => {
  it('F012_AC2_pushRecentFrontDedupeCap12', () => {
    const [a, b, c] = [book(1), book(2), book(3)] as [RecentEntry, RecentEntry, RecentEntry]
    // a new entry goes to the front
    expect(pushRecent([b, c], a)).toEqual([a, b, c])
    expect(pushRecent([], a)).toEqual([a])
    // an entry of the same book moves to the front (once), with the new openedAt
    const again = entry(c.path, '2026-11-21T09:00:00.000Z')
    expect(pushRecent([a, b, c], again)).toEqual([again, a, b])
    // the key decides, not the spelling
    const spelled = entry('d:/books/BOOK-2.PDF')
    expect(pushRecent([a, b, c], spelled)).toEqual([spelled, a, c])
    // a given keyOf is used
    const keyOf = (path: string): string => path.slice(-5, -4)
    expect(pushRecent([entry('X:\\one-1.pdf'), entry('X:\\two-2.pdf')], entry('Y:\\other-1.pdf'), keyOf)).toEqual([
      entry('Y:\\other-1.pdf'),
      entry('X:\\two-2.pdf')
    ])
    // the 13th drops the oldest (the last)
    const full = many(12)
    const thirteenth = book(13)
    const pushed = pushRecent(full, thirteenth)
    expect(pushed).toHaveLength(12)
    expect(pushed[0]).toEqual(thirteenth)
    expect(pushed.at(-1)).toEqual(book(11))
    expect(pushed).not.toContainEqual(book(12))
    // pushing a book already in a full list keeps all 12
    expect(pushRecent(full, book(12))).toHaveLength(12)
    // pure: the input is untouched
    expect(full).toEqual(many(12))

    // dropRecent removes only the entry with that key
    expect(dropRecent([a, b, c], b.path)).toEqual([a, c])
    expect(dropRecent([a, b, c], 'd:/books/BOOK-2.PDF')).toEqual([a, c])
    expect(dropRecent([a, b, c], 'D:\\Books\\unknown.pdf')).toEqual([a, b, c])
    // sanity: the default key is F-007's
    expect(bookKey(a.path)).not.toBe(bookKey(b.path))
  })
})
