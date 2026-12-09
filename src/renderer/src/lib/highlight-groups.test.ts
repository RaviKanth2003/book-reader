import { describe, expect, it } from 'vitest'
import type { Highlight } from '../../../shared/ipc'
import { firstShownPart, groupHighlights, rowIndex } from './highlight-groups'

const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const G = uuid(900)
// has hex letters, so upper-casing really changes it (G has none)
const UPPER = 'abcdef00-0000-4000-8000-000000000900'.toUpperCase()

function text(n: number, page: number, body = `Sentence ${n}.`, extra: Record<string, unknown> = {}): Highlight {
  return {
    id: uuid(n),
    createdAt: '2026-11-20T10:00:00.000Z',
    kind: 'text',
    page,
    rects: [[72, 500, 300, 514]],
    text: body,
    ...extra
  } as unknown as Highlight
}
function area(n: number, page: number, extra: Record<string, unknown> = {}): Highlight {
  return {
    id: uuid(n),
    createdAt: '2026-11-20T10:00:00.000Z',
    kind: 'area',
    page,
    rects: [[10, 20, 110, 220]],
    ...extra
  } as unknown as Highlight
}
const half = (n: number, page: number, groupId: unknown = G, extra: Record<string, unknown> = {}): Highlight =>
  text(n, page, `Part ${n}.`, { groupId, ...extra })

describe('groupHighlights (F-029)', () => {
  it('F029_AC2_groupHighlightsJoinsPairInPageOrder', () => {
    const single1 = text(1, 1, 'One.')
    const single2 = text(2, 5, 'Two.')
    const part3 = text(4, 3, 'the end of it.', { groupId: G })
    const part2 = text(3, 2, 'The start of it,', { groupId: G })
    const input = [single1, part3, single2, part2]

    const rows = groupHighlights(input)

    expect(rows).toHaveLength(3)
    // order = first appearance in the list
    expect(rows.map((row) => row.id)).toEqual([single1.id, part2.id, single2.id])
    const pair = rows[1]!
    expect(pair.ids).toEqual([part2.id, part3.id])
    expect(pair.parts).toEqual([part2, part3])
    expect(pair.page).toBe(2)
    expect(pair.lastPage).toBe(3)
    expect(pair.kind).toBe('text')
    expect(pair.text).toBe('The start of it, the end of it.')
    expect(rows[0]).toMatchObject({ ids: [single1.id], page: 1, lastPage: 1, text: 'One.' })
    expect(rows[2]).toMatchObject({ ids: [single2.id], page: 5, lastPage: 5 })

    const index = rowIndex(rows)
    expect(index.get(part2.id)).toBe(pair)
    expect(index.get(part3.id)).toBe(pair)
    expect(index.get(single1.id)).toBe(rows[0])
    expect(index.size).toBe(4)
    // the input is untouched
    expect(input).toEqual([single1, part3, single2, part2])
    expect(groupHighlights([])).toEqual([])
  })

  it('F029_AC3_rowUsesFirstPartColourAndNote', () => {
    const part3 = text(2, 3, 'second', { groupId: G, color: 'pink', note: 'b' })
    const part2 = text(1, 2, 'first', { groupId: G, color: 'mint', note: 'a' })

    const [row] = groupHighlights([part3, part2])

    expect(row?.color).toBe('mint')
    expect(row?.note).toBe('a')
    expect(row?.id).toBe(part2.id)
    expect(firstShownPart(row!, [3]).id).toBe(part3.id)
    expect(firstShownPart(row!, [2, 3]).id).toBe(part2.id)
    expect(firstShownPart(row!, [3, 2]).id).toBe(part2.id)
    expect(firstShownPart(row!, []).id).toBe(part2.id)
    expect(firstShownPart(row!, [7]).id).toBe(part2.id)

    // a single row has its own colour and note; a missing colour reads Sunny
    const [plain] = groupHighlights([text(5, 4)])
    expect(plain).toMatchObject({ color: 'sunny', note: null })
    expect(firstShownPart(plain!, [4]).id).toBe(uuid(5))
  })

  it('F029_AC5_brokenGroupsAreSingleRows', () => {
    const table: Array<[string, Highlight[]]> = [
      ['a lone half', [half(1, 2)]],
      ['three items with one groupId', [half(1, 2), half(2, 3), half(3, 4)]],
      ['groupId "abc"', [half(1, 2, 'abc'), half(2, 3, 'abc')]],
      ['an uppercase UUID', [half(1, 2, UPPER), half(2, 3, UPPER)]],
      ['a number groupId', [half(1, 2, 7), half(2, 3, 7)]],
      ['pages 2 and 4', [half(1, 2), half(2, 4)]],
      ['both on page 2', [half(1, 2), half(2, 2)]],
      ['one area item', [half(1, 2), area(2, 3, { groupId: G })]]
    ]
    for (const [label, items] of table) {
      const rows = groupHighlights(items)
      expect(rows, label).toHaveLength(items.length)
      expect(rows.map((row) => row.ids), label).toEqual(items.map((item) => [item.id]))
      for (const row of rows) {
        expect(row.parts, label).toHaveLength(1)
        expect(row.lastPage, label).toBe(row.page)
      }
      expect(rowIndex(rows).size, label).toBe(items.length)
    }
  })
})
