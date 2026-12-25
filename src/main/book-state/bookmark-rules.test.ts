// F-039: which stored items count, and what adding and removing do to the stored array.
import { describe, expect, it } from 'vitest'
import { addBookmarks, removeBookmarks, visibleBookmarks } from './bookmark-rules'

const AT = '2026-12-25T10:00:00.000Z'
const OLD = '2026-11-20T10:00:00.000Z'
const mark = (page: unknown, createdAt: unknown = OLD) => ({ page, createdAt })

/** Invalid and duplicate items around the valid ones (a 10-page book). */
const MIXED: readonly unknown[] = [
  mark(0),
  mark(7),
  mark(11),
  mark(2),
  null,
  'junk',
  mark(2, AT),
  { page: 4 },
  mark(5, 'yesterday'),
  mark(3.5),
  mark('3'),
  mark(6, 12345),
  mark(1)
]

describe('F-039 bookmark rules', () => {
  // Catches: invalid items shown or thrown away on a save; a duplicate shown twice; rows unsorted;
  // an add blocked by an invalid item of that page; a remove that leaves a hidden duplicate behind.
  it('F039_AC5_itemsAndMerge', () => {
    expect(visibleBookmarks(MIXED, 10)).toEqual([mark(1), mark(2), mark(7)])
    expect(visibleBookmarks([], 10)).toEqual([])

    // add: page 2 has a valid item (nothing), page 4 has only an invalid one (added)
    const before = structuredClone(MIXED)
    const added = addBookmarks(MIXED, [2, 4], 10, AT)
    expect(added.added).toBe(1)
    expect(visibleBookmarks(added.items, 10)).toEqual([mark(1), mark(2), mark(4, AT), mark(7)])
    expect(added.items).toHaveLength(MIXED.length + 1)
    expect(MIXED, 'the input is not changed').toEqual(before)
    // every invalid or duplicate item stays, in its order (MIXED's 1, 3 and 12 are the shown ones)
    const skipped = MIXED.filter((_, i) => ![1, 3, 12].includes(i))
    expect(added.items.filter((item) => skipped.includes(item as never))).toEqual(skipped)
    // valid items are sorted among themselves
    expect(addBookmarks([mark(7), mark(2)], [4], 10, AT).items).toEqual([mark(2), mark(4, AT), mark(7)])
    expect(addBookmarks(MIXED, [2], 10, AT)).toEqual({ items: [...MIXED], added: 0 })

    // remove: every item of the page, valid or not, in one go
    const removed = removeBookmarks(MIXED, [2, 4])
    expect(removed.removed).toBeGreaterThan(0)
    expect(removed.items).toEqual(MIXED.filter((_, i) => ![3, 6, 7].includes(i)))
    expect(removeBookmarks(MIXED, [9])).toEqual({ items: [...MIXED], removed: 0 })
  })
})
