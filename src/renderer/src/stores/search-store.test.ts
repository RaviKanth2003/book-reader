import { describe, expect, it } from 'vitest'
import type { SearchMatch } from '../lib/search-runner'
import { createSearchStore, type SearchProgress } from './search-store'

const match = (page: number, start = 0): SearchMatch => ({
  page,
  start,
  end: start + 1,
  snippet: { before: '', match: 'a', after: '' }
})
const progress = (matches: SearchMatch[]): SearchProgress => ({
  matches,
  scannedSkipped: 0,
  unreadSkipped: 0,
  offSkipped: 0,
  failedPages: 0,
  capped: false
})
/** What the runner reports after each of three pages. */
const STEPS = [[match(1)], [match(1), match(3), match(3, 2)], [match(1), match(3), match(3, 2), match(8)]]

describe('search store, result list (F-049)', () => {
  // Wrong implementation caught: a store that keeps only new matches or reorders them, a reset() that
  // forgets the reader's list choice, or a setCurrent that doesn't jump (or accepts any index).
  it('F049_AC3_storeClearsRowsAndKeepsListChoice', () => {
    const store = createSearchStore()
    const state = () => store.getState()
    const fill = (): void => {
      state().openBox()
      state().setQuery('a', true)
      for (const matches of STEPS) state().applyProgress(progress(matches), 1)
    }
    expect(state().listOpen).toBe(false)
    state().openBox()
    state().setQuery('a', true)
    for (const matches of STEPS) {
      state().applyProgress(progress(matches), 1)
      expect(state().matches).toHaveLength(matches.length)
      expect(state().matches.map((m) => [m.page, m.start])).toEqual(matches.map((m) => [m.page, m.start]))
    }

    state().setListOpen(true)
    expect(state().listOpen).toBe(true)
    const clears = [() => state().setQuery('b', true), () => state().closeBox(), () => state().reset()]
    for (const clear of clears) {
      fill()
      clear()
      expect(state().matches).toEqual([])
      expect(state().listOpen).toBe(true)
    }
    state().setListOpen(false)
    state().openBox()
    expect(state().listOpen).toBe(false)

    fill()
    const seq = state().jumpSeq
    state().setCurrent(2)
    expect(state().current).toBe(2)
    expect(state().jumpSeq).toBe(seq + 1)
    // The same row again is still a move the reader asked for.
    state().setCurrent(2)
    expect(state().jumpSeq).toBe(seq + 2)
    for (const index of [-1, 4]) state().setCurrent(index)
    expect(state().current).toBe(2)
    expect(state().jumpSeq).toBe(seq + 2)
  })
})
