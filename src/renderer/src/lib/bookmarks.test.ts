// F-039: which page a bookmark marks and when a spread counts as bookmarked.
import { describe, expect, it } from 'vitest'
import { bookmarkTarget, isSpreadBookmarked } from './bookmarks'

describe('F-039 bookmarks of a spread', () => {
  // Catches: the left page of an RTL spread taken (the higher number), the first array item taken,
  // or a spread counted as bookmarked only when its first page is.
  it('F039_AC1_targetAndSpreadBookmarked', () => {
    expect(bookmarkTarget([4, 5])).toBe(4)
    expect(bookmarkTarget([7, 6])).toBe(6) // right-to-left order
    expect(bookmarkTarget([1])).toBe(1) // cover alone (D17)
    expect(bookmarkTarget([5])).toBe(5) // single-page mode

    expect(isSpreadBookmarked([4, 5], [5])).toBe(true)
    expect(isSpreadBookmarked([4, 5], [4])).toBe(true)
    expect(isSpreadBookmarked([7, 6], [2, 7])).toBe(true)
    expect(isSpreadBookmarked([4, 5], [3, 6])).toBe(false)
    expect(isSpreadBookmarked([4, 5], [])).toBe(false)
    expect(isSpreadBookmarked([8], [8])).toBe(true)
    expect(isSpreadBookmarked([8], [7])).toBe(false)
  })
})
