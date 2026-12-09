// Navigation decisions (F-004): which key or wheel event does what (the spec's Input map), which
// page the next or previous spread starts on, and the rate limit for held keys and the wheel.
// Pure: no DOM, no PDF.js. Pages are 1-based (D16); the result is always a page, never a spread
// index.
import { spreadIndexForPage, type ReadingDirection, type Spread } from './spreads'

export type NavAction = 'next' | 'previous' | 'first' | 'last' | 'goto' | 'open'
export type MoveAction = 'next' | 'previous' | 'first' | 'last'

/** The parts of a KeyboardEvent the Input map reads. A KeyboardEvent fits it as is. */
export interface NavKey {
  key: string
  shiftKey: boolean
  ctrlKey: boolean
  altKey: boolean
  repeat: boolean
  /** Optional: KeyboardEvent has it; any action needs it false (keeps F-001's Ctrl+O rule). */
  metaKey?: boolean
}

/**
 * The Input map. Navigation keys act only without Ctrl, Alt or Meta, and Shift only with Space
 * (Shift+Space = previous). Ctrl+G and Ctrl+O act only with no other modifier and not on a key
 * repeat. A repeated navigation key still returns its action: the caller rate-limits it.
 * ArrowUp, ArrowDown and every other key give null.
 */
export function keyToAction(e: NavKey, direction: ReadingDirection): NavAction | null {
  if (e.altKey || e.metaKey === true) return null
  if (e.ctrlKey) {
    if (e.shiftKey || e.repeat) return null
    const key = e.key.toLowerCase() // either case, so caps lock doesn't matter
    if (key === 'g') return 'goto'
    if (key === 'o') return 'open'
    return null
  }
  if (e.key === ' ') return e.shiftKey ? 'previous' : 'next'
  if (e.shiftKey) return null
  switch (e.key) {
    case 'ArrowRight':
      return direction === 'ltr' ? 'next' : 'previous'
    case 'ArrowLeft':
      return direction === 'ltr' ? 'previous' : 'next'
    case 'PageDown':
      return 'next'
    case 'PageUp':
      return 'previous'
    case 'Home':
      return 'first'
    case 'End':
      return 'last'
    default:
      return null
  }
}

/** What has focus when a key arrives. */
export type FocusKind = 'text' | 'button' | 'other'

/**
 * Whether the window-wide handler may act on a key (the Input map's notes):
 * - a focused button keeps Space (with or without Shift) and Enter, so one press never moves
 *   two spreads; every other key is global;
 * - a focused text input keeps everything except Ctrl+G and Ctrl+O;
 * - anywhere else, every key is global.
 */
export function isGlobalKey(key: string, action: NavAction, focus: FocusKind): boolean {
  if (focus === 'button') return key !== ' ' && key !== 'Enter'
  if (focus === 'text') return action === 'goto' || action === 'open'
  return true
}

/** First page (reading order) of the next spread; `currentPage` at the last spread or in none. */
export function nextPage(spreads: readonly Spread[], currentPage: number): number {
  const index = spreadIndexForPage(spreads, currentPage)
  if (index === -1 || index === spreads.length - 1) return currentPage
  return spreads[index + 1].pages[0]
}

/** First page of the previous spread; `currentPage` at the first spread or in none. */
export function previousPage(spreads: readonly Spread[], currentPage: number): number {
  const index = spreadIndexForPage(spreads, currentPage)
  if (index <= 0) return currentPage
  return spreads[index - 1].pages[0]
}

/** First page of the first spread; `currentPage` when there are no spreads. */
export function firstPage(spreads: readonly Spread[], currentPage: number): number {
  return spreads.length === 0 ? currentPage : spreads[0].pages[0]
}

/** First page of the last spread; `currentPage` when there are no spreads. */
export function lastPage(spreads: readonly Spread[], currentPage: number): number {
  return spreads.length === 0 ? currentPage : spreads[spreads.length - 1].pages[0]
}

/** The page a move action leads to (unchanged at the ends). */
export function pageFor(action: MoveAction, spreads: readonly Spread[], currentPage: number): number {
  switch (action) {
    case 'next':
      return nextPage(spreads, currentPage)
    case 'previous':
      return previousPage(spreads, currentPage)
    case 'first':
      return firstPage(spreads, currentPage)
    case 'last':
      return lastPage(spreads, currentPage)
  }
}

/** Wheel events and held-down keys share one limit of one spread change per 200 ms. */
export const NAV_RATE_LIMIT_MS = 200

export interface RateLimiter {
  /** true (and remembers `now`) when no allowed call happened in the last interval; else false. */
  allow(now: number): boolean
}

/** A limiter with no start-up wait: the first call is always allowed. */
export function createRateLimiter(intervalMs: number = NAV_RATE_LIMIT_MS): RateLimiter {
  let last: number | null = null
  return {
    allow(now) {
      if (last !== null && now - last < intervalMs) return false
      last = now
      return true
    }
  }
}
