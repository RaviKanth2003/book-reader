import { describe, expect, it } from 'vitest'
import { newArea, stored, uuid } from '../../test-utils/highlights'
import { groupMembers, isLinkedPair, partsOf } from './highlight-pairs'
import type { Highlight } from './ipc'

const G = uuid(900)
// has hex letters, so upper-casing really changes it (G has none)
const UPPER = 'abcdef00-0000-4000-8000-000000000900'.toUpperCase()
const withGroup = (item: Highlight, groupId: unknown): Highlight => ({ ...item, groupId }) as unknown as Highlight
const half = (n: number, page: number, groupId: unknown = G): Highlight => withGroup(stored(n, page), groupId)
const area = (n: number, page: number, groupId: unknown = G): Highlight =>
  ({ ...newArea(page), id: uuid(n), createdAt: '2026-11-20T10:00:00.000Z', groupId }) as unknown as Highlight

describe('F-029 pair rule', () => {
  it('F029_AC5_isLinkedPairTable', () => {
    const a = half(1, 2)
    const b = half(2, 3)

    // true: two text items, consecutive pages, one v4 UUID, either list order
    expect(isLinkedPair([a, b])).toBe(true)
    expect(isLinkedPair([b, a])).toBe(true)
    expect(partsOf(a, [a, b])).toEqual([a, b])
    expect(partsOf(b, [a, b])).toEqual([a, b])
    expect(partsOf(b, [b, a])).toEqual([a, b]) // page order, not list order

    // false: each case leaves every item a single
    const table: Array<[string, Highlight[]]> = [
      ['a lone half', [a]],
      ['three items with one groupId', [a, b, half(3, 4)]],
      ['groupId "abc"', [half(1, 2, 'abc'), half(2, 3, 'abc')]],
      ['an uppercase UUID', [half(1, 2, UPPER), half(2, 3, UPPER)]],
      ['a number groupId', [half(1, 2, 7), half(2, 3, 7)]],
      ['pages 2 and 4', [half(1, 2), half(2, 4)]],
      ['both on page 2', [half(1, 2), half(2, 2)]],
      ['one area item', [half(1, 2), area(2, 3)]],
      ['different groupIds', [half(1, 2), half(2, 3, uuid(901))]]
    ]
    for (const [label, parts] of table) {
      expect(isLinkedPair(parts), label).toBe(false)
      const everything = [...parts, stored(50, 9)]
      for (const item of parts) {
        expect(partsOf(item, everything, groupMembers(everything)), `${label}: partsOf`).toEqual([item])
        expect(partsOf(item, everything), `${label}: partsOf, no map`).toEqual([item])
      }
    }

    // an item with no groupId is its own single
    const plain = stored(60, 5)
    expect(partsOf(plain, [plain, a, b])).toEqual([plain])
  })
})
