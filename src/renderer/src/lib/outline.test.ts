import { describe, expect, it } from 'vitest'
import type { OutlineEntry, OutlineTarget } from '../pdf/types'
import { currentEntryId, flattenOutline, type OutlineRow } from './outline'

const page = (n: number): OutlineTarget => ({ kind: 'page', page: n })
const entry = (id: string, title: string, target: OutlineTarget, children: OutlineEntry[] = []): OutlineEntry => ({
  id,
  title,
  target,
  children
})

/** outline.pdf's tree (F-013 spec, fixture section). */
const outlinePdf = (): OutlineEntry[] => [
  entry('0', 'Preface', page(2)),
  entry('1', 'Part One', page(4), [
    entry('1.0', 'Chapter 1 Lantern', page(4)),
    entry('1.1', 'Chapter 2 Orchid', page(6), [entry('1.1.0', 'Section 2.1', page(7))])
  ]),
  entry('2', 'Broken entry', { kind: 'none' }),
  entry('3', 'Website', { kind: 'web', url: 'https://example.com/' }),
  entry('4', 'Part Two', page(8))
]

const deepFreeze = <T>(value: T): T => {
  if (typeof value === 'object' && value !== null) {
    Object.freeze(value)
    for (const child of Object.values(value)) deepFreeze(child)
  }
  return value
}

const titles = (rows: OutlineRow[]): string[] => rows.map((r) => r.title)

describe('flattenOutline', () => {
  it('F013_AC1_flattenOutlineLevelsAndCollapse', () => {
    const entries = deepFreeze(outlinePdf())
    const snapshot = JSON.stringify(entries)

    // Everything expanded: document order, levels 0/0/1/1/2/0/0/0.
    const all = flattenOutline(entries, new Set())
    expect(titles(all)).toEqual([
      'Preface',
      'Part One',
      'Chapter 1 Lantern',
      'Chapter 2 Orchid',
      'Section 2.1',
      'Broken entry',
      'Website',
      'Part Two'
    ])
    expect(all.map((r) => r.level)).toEqual([0, 0, 1, 1, 2, 0, 0, 0])
    expect(all.map((r) => r.id)).toEqual(['0', '1', '1.0', '1.1', '1.1.0', '2', '3', '4'])
    expect(all.map((r) => r.hasChildren)).toEqual([false, true, false, true, false, false, false, false])
    expect(all[1]?.expanded).toBe(true)
    expect(all[3]?.expanded).toBe(true)
    expect(all[3]?.target).toEqual(page(6))
    expect(all[6]?.target).toEqual({ kind: 'web', url: 'https://example.com/' })

    // Collapsing "Part One" hides its three descendants and says so on its row.
    const partOneCollapsed = flattenOutline(entries, new Set(['1']))
    expect(titles(partOneCollapsed)).toEqual(['Preface', 'Part One', 'Broken entry', 'Website', 'Part Two'])
    expect(partOneCollapsed[1]).toMatchObject({ id: '1', hasChildren: true, expanded: false, level: 0 })

    // Collapsing a nested parent hides only its own children.
    const nestedCollapsed = flattenOutline(entries, new Set(['1.1']))
    expect(titles(nestedCollapsed)).toEqual([
      'Preface',
      'Part One',
      'Chapter 1 Lantern',
      'Chapter 2 Orchid',
      'Broken entry',
      'Website',
      'Part Two'
    ])
    expect(nestedCollapsed[3]).toMatchObject({ id: '1.1', hasChildren: true, expanded: false, level: 1 })
    expect(nestedCollapsed[1]?.expanded).toBe(true)

    // An id of an entry without children, or an unknown id, changes nothing.
    expect(flattenOutline(entries, new Set(['0', 'nope']))).toEqual(all)

    // The input is not mutated (it is frozen, so a write would also have thrown).
    expect(JSON.stringify(entries)).toBe(snapshot)

    // 5,000 entries flatten, in order, at level 0.
    const many = Array.from({ length: 5000 }, (_, i) => entry(String(i), `Entry ${i}`, page((i % 100) + 1)))
    const rows = flattenOutline(many, new Set())
    expect(rows).toHaveLength(5000)
    expect(rows[0]?.title).toBe('Entry 0')
    expect(rows[4999]?.title).toBe('Entry 4999')
    expect(rows.every((r) => r.level === 0)).toBe(true)
  })
})

const row = (id: string, target: OutlineTarget): OutlineRow => ({
  id,
  title: `Entry ${id}`,
  level: 0,
  target,
  hasChildren: false,
  expanded: false
})

describe('currentEntryId', () => {
  it('F013_AC2_currentEntryIdTable', () => {
    const rows = flattenOutline(outlinePdf(), new Set())

    // Before the first entry: none. Exactly on an entry, and between entries.
    expect(currentEntryId(rows, 1)).toBeNull()
    expect(currentEntryId(rows, 2)).toBe('0')
    expect(currentEntryId(rows, 3)).toBe('0')
    expect(currentEntryId(rows, 6)).toBe('1.1')
    expect(currentEntryId(rows, 7)).toBe('1.1.0')
    expect(currentEntryId(rows, 8)).toBe('4')

    // Two entries on one page: the later one wins ("Chapter 1 Lantern" after "Part One" on page 4).
    expect(currentEntryId(rows, 4)).toBe('1.0')
    expect(currentEntryId(rows, 5)).toBe('1.0')

    // Entries that point to no page or to a web address are skipped, also when they come last.
    const withTail = [row('a', page(2)), row('b', { kind: 'none' }), row('c', { kind: 'web', url: 'https://example.com/' })]
    expect(currentEntryId(withTail, 9)).toBe('a')
    expect(currentEntryId([row('b', { kind: 'none' })], 9)).toBeNull()

    // Out of page order (an appendix listed first): the last one in document order whose page <= current.
    const appendixFirst = [row('app', page(50)), row('c1', page(5)), row('c2', page(20))]
    expect(currentEntryId(appendixFirst, 4)).toBeNull()
    expect(currentEntryId(appendixFirst, 5)).toBe('c1')
    expect(currentEntryId(appendixFirst, 30)).toBe('c2')
    expect(currentEntryId(appendixFirst, 60)).toBe('c2') // c2 is later in document order than the appendix
    const appendixLast = [row('c1', page(5)), row('c2', page(20)), row('app', page(50))]
    expect(currentEntryId(appendixLast, 60)).toBe('app')

    // An empty list.
    expect(currentEntryId([], 1)).toBeNull()
  })
})
