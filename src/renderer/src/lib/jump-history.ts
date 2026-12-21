// F-037: the pure rules of the jump history: a stack of origin pages (1-based), one per open book.
import { spreadIndexForPage, type Spread } from './spreads'

export const JUMP_CAP = 50

/** Two pages are the same place when they are in the same spread (or are the same page). */
export function isSamePlace(spreads: readonly Spread[], a: number, b: number): boolean {
  if (a === b) return true
  const index = spreadIndexForPage(spreads, a)
  return index !== -1 && spreads[index].pages.includes(b)
}

/** Records `origin`: skipped when it is the same place as the newest entry; the oldest drops above `cap`. */
export function push(history: readonly number[], origin: number, cap: number, spreads: readonly Spread[]): number[] {
  const newest = history[history.length - 1]
  if (newest !== undefined && isSamePlace(spreads, newest, origin)) return [...history]
  const next = [...history, origin]
  return next.length > cap ? next.slice(next.length - cap) : next
}

/** The index of the newest entry not on screen, or null. */
export function backTarget(history: readonly number[], shownPages: readonly number[]): number | null {
  for (let i = history.length - 1; i >= 0; i--) {
    if (!shownPages.includes(history[i])) return i
  }
  return null
}

/** Removes the entry at `index` and every newer one. */
export function popTo(history: readonly number[], index: number): number[] {
  return history.slice(0, index)
}

/** The label part of the button text: cut to 11 characters ending in an ellipsis above 11. */
export function backLabel(label: string): string {
  return label.length > 11 ? `${label.slice(0, 10)}…` : label
}
