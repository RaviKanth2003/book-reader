import { describe, expect, it } from 'vitest'
import { addMadeCover } from './made-covers'

const bytes = (n: number): Uint8Array => new Uint8Array([n])
const path = (n: number): string => `D:\\Books\\book-${n}.pdf`

function filled(count: number): Record<string, Uint8Array> {
  let made: Record<string, Uint8Array> = {}
  for (let n = 1; n <= count; n++) made = addMadeCover(made, path(n), bytes(n))
  return made
}

describe('made covers', () => {
  it('F012_backlog_madeCoversCapDropsOldest', () => {
    const full = filled(24)
    expect(Object.keys(full)).toHaveLength(24)

    // the 25th drops the first (the oldest)
    const next = addMadeCover(full, path(25), bytes(25))
    expect(Object.keys(next)).toHaveLength(24)
    expect(next[path(1)]).toBeUndefined()
    expect(next[path(2)]).toEqual(bytes(2))
    expect(next[path(25)]).toEqual(bytes(25))
    expect(Object.keys(next)[0]).toBe(path(2))
    expect(Object.keys(next).at(-1)).toBe(path(25))

    // pure: the input is untouched
    expect(Object.keys(full)).toHaveLength(24)
    expect(full[path(1)]).toEqual(bytes(1))

    // re-adding a path doesn't duplicate it and drops nothing
    const again = addMadeCover(full, path(10), bytes(99))
    expect(Object.keys(again)).toHaveLength(24)
    expect(again[path(10)]).toEqual(bytes(99))
    expect(again[path(1)]).toEqual(bytes(1))

    // a smaller cap is honored
    expect(Object.keys(addMadeCover(filled(3), path(4), bytes(4), 3))).toEqual([path(2), path(3), path(4)])
    // below the cap nothing is dropped
    expect(Object.keys(filled(5))).toHaveLength(5)
  })
})
