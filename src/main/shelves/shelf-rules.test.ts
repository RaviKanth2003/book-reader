// F-057: the pure rules of shelves: names (AC-7), the two stored lists (AC-8).
import { describe, expect, it } from 'vitest'
import { changeShelfIds, checkShelfName, cleanShelfName, isShelf, liveShelves, shelvesOf } from './shelf-rules'

const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const J = id(1)
const R = id(2)
const GONE = id(3)
const STALE = id(4)

describe('shelf names (F-057)', () => {
  // Catches: no trim, controls or bidi overrides kept, the limit counted in UTF-16 units or off by
  // one, "same name" compared with case or without NFC.
  it('F057_AC7_cleanAndCheckNames', () => {
    const rows: Array<[string, string]> = [
      ['  Java  ', 'Java'],
      ['Java    books', 'Java books'],
      ['Java\tbooks', 'Java books'],
      ['Java\r\nbooks', 'Java books'],
      ['Ja\u0007v\u0000a', 'Java'],
      ['abc\u202Edef', 'abcdef'],
      ['\u2066Java\u2069', 'Java'],
      ['a \u202E b', 'a b'],
      ['<img src=x>', '<img src=x>'],
      ['ספרים', 'ספרים']
    ]
    for (const [raw, clean] of rows) {
      expect(cleanShelfName(raw), JSON.stringify(raw)).toBe(clean)
      expect(cleanShelfName(cleanShelfName(raw)), `twice ${JSON.stringify(raw)}`).toBe(clean)
    }
    const check = (raw: string, others: string[] = []): string | null => checkShelfName(cleanShelfName(raw), others)
    expect(check('')).toBe('empty')
    expect(check('  \u202E ')).toBe('empty')
    expect(check('a'.repeat(40))).toBeNull()
    expect(check('a'.repeat(41))).toBe('too-long')
    // 40 code points, 80 UTF-16 units
    expect(check('😀'.repeat(40))).toBeNull()
    expect(check('😀'.repeat(41))).toBe('too-long')
    expect(check('java', ['Java'])).toBe('taken')
    expect(check('  JAVA ', ['Java'])).toBe('taken')
    expect(check('e\u0301cole', ['\u00C9cole'])).toBe('taken')
    expect(check('Java 2', ['Java'])).toBeNull()
    expect(check('Java', [])).toBeNull()
  })
})

describe('the stored lists (F-057)', () => {
  // Catches: one bad item emptying the list, a duplicate id shown twice, an uncleaned name shown,
  // more than 30, a throw on a value that is not an array.
  it('F057_AC8_badItemsHiddenAndKept', () => {
    const good = { id: J, name: 'Java' }
    const bad: unknown[] = [
      { id: R, name: 5 },
      { id: 'abc', name: 'Not a uuid' },
      { id: GONE, name: '  Java  ' },
      { id: STALE, name: '' },
      { id: id(9), name: 'a'.repeat(41) },
      { name: 'no id' },
      null,
      'text'
    ]
    expect(isShelf(good)).toBe(true)
    for (const item of bad) expect(isShelf(item), JSON.stringify(item)).toBe(false)

    const stored = [...bad, good, { id: J, name: 'Again' }, { id: R, name: 'Ref', colour: 'red' }]
    const before = structuredClone(stored)
    expect(liveShelves(stored).map((s) => [s.id, s.name])).toEqual([
      [J, 'Java'],
      [R, 'Ref']
    ])
    expect(stored).toEqual(before)

    const many = Array.from({ length: 31 }, (_, i) => ({ id: id(100 + i), name: `S${i}` }))
    const live = liveShelves([{ id: id(99), name: 7 }, ...many])
    expect(live.map((s) => s.name)).toEqual(many.slice(0, 30).map((s) => s.name))

    for (const value of [undefined, null, {}, 'shelves']) expect(liveShelves(value)).toEqual([])

    const shelves = liveShelves(stored)
    expect(shelvesOf([J, J, STALE, 5, R], shelves)).toEqual([J, R])
    expect(shelvesOf(undefined, shelves)).toEqual([])
    expect(shelvesOf('x', shelves)).toEqual([])
  })

  // Catches: bad items rewritten away, a session-deleted id dropped (Undo not exact), a write when
  // nothing changes, a duplicate id, the input mutated.
  it('F057_AC8_changeShelfIdsKeepsWhatItMust', () => {
    const known = new Set([J, R, GONE]) // J and R live, GONE deleted in this session
    const stored: unknown[] = [5, 'junk', GONE, STALE, J]
    const before = structuredClone(stored)

    const added = changeShelfIds(stored, { on: R }, known)
    expect(added).toHaveLength(5)
    expect(added).toEqual(expect.arrayContaining([5, 'junk', GONE, J, R]))
    expect(added).not.toContain(STALE)
    expect(stored).toEqual(before)

    // nothing changes: no list to write, though a stale id is there
    expect(changeShelfIds(stored, { on: J }, known)).toBeNull()
    expect(changeShelfIds(stored, { off: R }, known)).toBeNull()
    expect(changeShelfIds([], { off: J }, known)).toBeNull()

    expect(changeShelfIds([J], { on: R, off: J }, known)).toEqual([R])
    expect(changeShelfIds([J, R], { on: R, off: J }, known)).toEqual([R])
    expect(changeShelfIds([J, R], { off: J }, known)).toEqual([R])
    expect(changeShelfIds([], { on: J }, known)).toEqual([J])
  })
})
