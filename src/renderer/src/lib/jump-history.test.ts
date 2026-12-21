// F-037: the pure rules of the jump history (lib/jump-history.ts). Pages are 1-based; the
// spreads come from lib/spreads. Fixture shape used below: an 8-page book in spread mode, ltr:
// [1] [2, 3] [4, 5] [6, 7] [8] (outline.pdf), and a 100-page book in single mode.
import { describe, expect, it } from 'vitest'
import { backLabel, backTarget, isSamePlace, JUMP_CAP, popTo, push } from './jump-history'
import { computeSpreads } from './spreads'

const portrait = (count: number) => Array.from({ length: count }, () => ({ width: 432, height: 648 }))
const OUTLINE = computeSpreads(portrait(8), 'ltr', 'spread')
const SINGLE = computeSpreads(portrait(100), 'ltr', 'single')

describe('jump history rules', () => {
  // wrong implementation caught: a push that mutates its input / one that pushes every origin
  // (no same-spread rule) / one that never drops the oldest above the cap / a cap of 49 or 51
  it('F037_AC1_pushRecordsOriginOnce', () => {
    expect(JUMP_CAP).toBe(50)

    const empty: number[] = []
    const one = push(empty, 2, 50, OUTLINE)
    expect(one).toEqual([2])
    expect(empty).toEqual([]) // a copy, not a mutation

    // a different spread is a new entry
    expect(push([2], 6, 50, OUTLINE)).toEqual([2, 6])
    // the same spread as the newest entry (3 shares [2, 3] with 2) is not pushed again
    const same = push([2], 3, 50, OUTLINE)
    expect(same).toEqual([2])
    const input = [2]
    expect(push(input, 3, 50, OUTLINE)).not.toBe(input)
    expect(input).toEqual([2])
    // only the NEWEST entry is compared: an older entry in the same spread does not block a push
    expect(push([2, 6], 2, 50, OUTLINE)).toEqual([2, 6, 2])
    // the same page as the newest entry counts as the same place
    expect(push([6], 6, 50, OUTLINE)).toEqual([6])
    expect(push([6], 7, 50, OUTLINE)).toEqual([6])

    // the cap: the oldest drops, the newest stay
    const full = Array.from({ length: 50 }, (_, i) => i + 1)
    expect(push(full, 60, 50, SINGLE)).toEqual([...full.slice(1), 60])
    expect(push(full, 60, 50, SINGLE)).toHaveLength(50)
    expect(push([1, 2, 3], 9, 3, SINGLE)).toEqual([2, 3, 9])
    expect(push([1, 2], 9, 3, SINGLE)).toEqual([1, 2, 9])
    // 60 pushes through the real cap keep the 50 most recent
    let history: number[] = []
    for (let page = 1; page <= 60; page++) history = push(history, page, JUMP_CAP, SINGLE)
    expect(history).toEqual(Array.from({ length: 50 }, (_, i) => i + 11))
  })

  it('F037_AC1_isSamePlace', () => {
    expect(isSamePlace(OUTLINE, 2, 3)).toBe(true)
    expect(isSamePlace(OUTLINE, 3, 2)).toBe(true)
    expect(isSamePlace(OUTLINE, 6, 6)).toBe(true)
    expect(isSamePlace(OUTLINE, 3, 4)).toBe(false)
    expect(isSamePlace(OUTLINE, 1, 2)).toBe(false)
    expect(isSamePlace(SINGLE, 2, 3)).toBe(false) // single-page mode: every page is its own place
  })

  // wrong implementation caught: a target that is always the newest entry (an entry on screen
  // is not passed over) / the oldest entry / a pop that keeps the used entry or the newer ones
  it('F037_AC2_backTargetAndPopTo', () => {
    // empty history: no target
    expect(backTarget([], [2, 3])).toBeNull()
    // the newest entry not on screen (an index into the history)
    expect(backTarget([2, 4, 6], [8])).toBe(2)
    expect(backTarget([2, 4, 6], [6, 7])).toBe(1) // 6 is on screen: passed over, 4 is the target
    expect(backTarget([2, 6], [6, 7])).toBe(0)
    expect(backTarget([2], [2, 3])).toBeNull() // the only entry is on screen: nothing to go back to
    expect(backTarget([2, 3], [2, 3])).toBeNull() // every entry on screen
    expect(backTarget([2, 6, 3], [2, 3])).toBe(1) // newest first, skipping the on-screen 3, then 6
    expect(backTarget([5], [1])).toBe(0)

    // popTo removes the entry used and every newer one
    expect(popTo([2, 4, 6], 2)).toEqual([2, 4])
    expect(popTo([2, 4, 6], 1)).toEqual([2])
    expect(popTo([2, 6], 0)).toEqual([]) // [2, 6] with [6, 7] shown: Back to 2 leaves nothing
    const input = [2, 4, 6]
    popTo(input, 1)
    expect(input).toEqual([2, 4, 6])
  })

  // wrong implementation caught: no cut / cutting at 12 or 10 / a cut without the ellipsis /
  // an 11-character label shortened (the cut starts above 11)
  it('F037_AC7_backLabelCut', () => {
    const thirty = 'abcdefghijklmnopqrstuvwxyz0123'
    expect(thirty).toHaveLength(30)
    const cut = backLabel(thirty)
    expect(cut).toBe('abcdefghij…')
    expect(cut).toHaveLength(11)
    expect(cut.endsWith('…')).toBe(true)
    expect(`Back to page ${cut}`.length).toBeLessThanOrEqual(24)

    expect(backLabel('xii')).toBe('xii')
    expect(backLabel('Cover')).toBe('Cover')
    expect(backLabel('')).toBe('')
    expect(backLabel('12345678901')).toBe('12345678901') // exactly 11: unchanged
    expect(backLabel('123456789012')).toBe('1234567890…') // 12: cut to 11 ending in …
    expect(`Back to page ${backLabel('12345678901')}`).toHaveLength(24)
  })
})
