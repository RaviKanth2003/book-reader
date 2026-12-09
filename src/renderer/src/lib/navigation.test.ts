import { describe, expect, it } from 'vitest'
import {
  createRateLimiter,
  firstPage,
  isGlobalKey,
  keyToAction,
  lastPage,
  nextPage,
  previousPage,
  type NavKey
} from './navigation'
import type { Size } from './render-size'
import { computeSpreads, type ReadingDirection, type SpreadMode } from './spreads'

const PORTRAIT: Size = { width: 600, height: 800 }
const DIRECTIONS: ReadingDirection[] = ['ltr', 'rtl']

const key = (k: string, overrides: Partial<NavKey> = {}): NavKey => ({
  key: k,
  shiftKey: false,
  ctrlKey: false,
  altKey: false,
  repeat: false,
  ...overrides
})

const sizes = (count: number): Size[] => Array.from({ length: count }, () => PORTRAIT)

/** Spreads of `count` portrait 600 x 800 pages. */
const spreadsOf = (count: number, mode: SpreadMode = 'spread') =>
  computeSpreads(sizes(count), 'ltr', mode)

describe('navigation', () => {
  it('F004_AC1_keysLtr', () => {
    const act = (k: string, o: Partial<NavKey> = {}) => keyToAction(key(k, o), 'ltr')
    for (const k of ['ArrowRight', 'PageDown', ' ']) expect(act(k), k).toBe('next')
    for (const k of ['ArrowLeft', 'PageUp']) expect(act(k), k).toBe('previous')
    expect(act(' ', { shiftKey: true })).toBe('previous')
    expect(act('Home')).toBe('first')
    expect(act('End')).toBe('last')
    for (const k of ['ArrowUp', 'ArrowDown', 'Escape', 'a']) expect(act(k), k).toBeNull()
    expect(act('ArrowRight', { ctrlKey: true })).toBeNull()
    expect(act('ArrowLeft', { altKey: true })).toBeNull()
    expect(act('ArrowRight', { shiftKey: true })).toBeNull()
    expect(act('PageDown', { shiftKey: true })).toBeNull()
    // The caller limits held keys; the action is still 'next'.
    expect(act('ArrowRight', { repeat: true })).toBe('next')
    expect(act('g', { ctrlKey: true })).toBe('goto')
    expect(act('G', { ctrlKey: true })).toBe('goto')
    expect(act('G', { ctrlKey: true, shiftKey: true })).toBeNull()
    expect(act('g', { ctrlKey: true, repeat: true })).toBeNull()
  })

  it('F004_AC1_nextAndPreviousPage', () => {
    const spread = spreadsOf(190)
    expect(nextPage(spread, 2)).toBe(4)
    expect(nextPage(spread, 3)).toBe(4)
    expect(previousPage(spread, 4)).toBe(2)
    expect(previousPage(spread, 5)).toBe(2)
    expect(previousPage(spread, 2)).toBe(1)
    expect(nextPage(spread, 1)).toBe(2)
    const single = spreadsOf(190, 'single')
    expect(nextPage(single, 3)).toBe(4)
    expect(previousPage(single, 3)).toBe(2)
  })

  it('F004_AC2_keysRtl', () => {
    const act = (k: string, o: Partial<NavKey> = {}) => keyToAction(key(k, o), 'rtl')
    expect(act('ArrowLeft')).toBe('next')
    expect(act('ArrowRight')).toBe('previous')
    expect(act('PageDown')).toBe('next')
    expect(act(' ')).toBe('next')
    expect(act('PageUp')).toBe('previous')
    expect(act(' ', { shiftKey: true })).toBe('previous')
    expect(act('Home')).toBe('first')
    expect(act('End')).toBe('last')
  })

  it('F004_AC3_endsUnchanged', () => {
    for (const direction of DIRECTIONS) {
      const two = computeSpreads(sizes(2), direction, 'spread') // [1], [2]
      expect(previousPage(two, 1)).toBe(1)
      expect(nextPage(two, 2)).toBe(2)
      const one = computeSpreads(sizes(1), direction, 'spread')
      expect(previousPage(one, 1)).toBe(1)
      expect(nextPage(one, 1)).toBe(1)
      const odd = computeSpreads(sizes(119), direction, 'spread')
      expect(firstPage(odd, 50)).toBe(1)
      expect(lastPage(odd, 50)).toBe(118) // the last spread is [118, 119]
      expect(nextPage(odd, 118)).toBe(118)
      const even = computeSpreads(sizes(190), direction, 'spread')
      expect(lastPage(even, 50)).toBe(190)
      for (const stray of [0, 300]) {
        expect(nextPage(even, stray)).toBe(stray)
        expect(previousPage(even, stray)).toBe(stray)
      }
    }
    expect(nextPage([], 7)).toBe(7)
    expect(previousPage([], 7)).toBe(7)
    expect(firstPage([], 7)).toBe(7)
    expect(lastPage([], 7)).toBe(7)
  })

  it('F004_AC4_rateLimitFakeClock', () => {
    const limiter = createRateLimiter()
    expect(limiter.allow(0)).toBe(true)
    for (const t of [15, 30, 45, 60, 75, 90, 105, 120, 135, 150]) {
      expect(limiter.allow(t), `at ${t}`).toBe(false)
    }
    expect(limiter.allow(200)).toBe(true)
    expect(limiter.allow(399)).toBe(false)
    expect(limiter.allow(400)).toBe(true)
    // No start-up wait.
    expect(createRateLimiter().allow(5000)).toBe(true)
  })

  it('F004_AC7_focusedControlsKeepTheirKeys', () => {
    expect(isGlobalKey(' ', 'next', 'button')).toBe(false)
    expect(isGlobalKey(' ', 'previous', 'button')).toBe(false)
    expect(isGlobalKey('Enter', 'next', 'button')).toBe(false)
    expect(isGlobalKey('ArrowRight', 'next', 'button')).toBe(true)
    expect(isGlobalKey('Home', 'first', 'button')).toBe(true)
    expect(isGlobalKey('g', 'goto', 'button')).toBe(true)
    expect(isGlobalKey('ArrowRight', 'next', 'text')).toBe(false)
    expect(isGlobalKey(' ', 'next', 'text')).toBe(false)
    expect(isGlobalKey('Home', 'first', 'text')).toBe(false)
    expect(isGlobalKey('g', 'goto', 'text')).toBe(true)
    expect(isGlobalKey('o', 'open', 'text')).toBe(true)
    expect(isGlobalKey('ArrowRight', 'next', 'other')).toBe(true)
    expect(isGlobalKey(' ', 'next', 'other')).toBe(true)
    expect(isGlobalKey('Home', 'first', 'other')).toBe(true)
    expect(isGlobalKey('g', 'goto', 'other')).toBe(true)
  })

  // Moved from open-shortcut.test.ts (F-001); the same cases, now through keyToAction.
  it('F001_AC1_openShortcutIsCtrlO', () => {
    const isOpen = (overrides: Partial<NavKey>) =>
      keyToAction({ ...key('o', { ctrlKey: true }), metaKey: false, ...overrides }, 'ltr') ===
      'open'
    expect(isOpen({})).toBe(true)
    expect(isOpen({ key: 'O' })).toBe(true) // caps lock
    expect(isOpen({ shiftKey: true, key: 'O' })).toBe(false)
    expect(isOpen({ altKey: true })).toBe(false)
    expect(isOpen({ metaKey: true })).toBe(false)
    expect(isOpen({ ctrlKey: false })).toBe(false)
    expect(isOpen({ repeat: true })).toBe(false)
    expect(isOpen({ key: 'p' })).toBe(false)
  })
})
