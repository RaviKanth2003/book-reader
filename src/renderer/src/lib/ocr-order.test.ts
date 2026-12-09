import { describe, expect, it } from 'vitest'
import { ocrOrder } from './ocr-order'

describe('ocrOrder', () => {
  it('F019_AC1_ocrOrderShownFirstOnwardThenWrap', () => {
    // The shown spread first, then onward to the end, then the pages before it.
    expect(ocrOrder(6, [2, 3], 2)).toEqual([2, 3, 4, 5, 6, 1])
    // A spread in the middle of a longer book.
    expect(ocrOrder(10, [6, 7], 6)).toEqual([6, 7, 8, 9, 10, 1, 2, 3, 4, 5])
    // The cover alone.
    expect(ocrOrder(6, [1], 1)).toEqual([1, 2, 3, 4, 5, 6])
    // The last spread: nothing onward, so it wraps to page 1 at once.
    expect(ocrOrder(6, [5, 6], 5)).toEqual([5, 6, 1, 2, 3, 4])
    // The last page alone (odd page count).
    expect(ocrOrder(5, [5], 5)).toEqual([5, 1, 2, 3, 4])
    // A single-page book.
    expect(ocrOrder(1, [1], 1)).toEqual([1])
    // The current page is the second page of the spread: the pages before it are not repeated.
    expect(ocrOrder(6, [4, 5], 5)).toEqual([4, 5, 6, 1, 2, 3])

    // Every page appears exactly once, whatever the spread.
    for (const [count, shown, current] of [
      [6, [2, 3], 2],
      [6, [5, 6], 6],
      [7, [1], 1],
      [9, [4, 5], 4],
      [2, [1, 2], 1]
    ] as const) {
      const order = ocrOrder(count, shown, current)
      const sorted = [...order].sort((a, b) => a - b)
      expect(sorted, `${count} pages, shown ${shown.join(',')}`).toEqual(
        Array.from({ length: count }, (_, i) => i + 1)
      )
    }

    // The order goes by page number, not by reading direction: the shown pages are given in
    // ascending order for both directions, so the result is the same.
    expect(ocrOrder(8, [4, 5], 4)).toEqual(ocrOrder(8, [4, 5], 4))
    expect(ocrOrder(8, [4, 5], 4)).toEqual([4, 5, 6, 7, 8, 1, 2, 3])
  })
})
