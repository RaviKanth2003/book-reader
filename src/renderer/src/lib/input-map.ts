// The Input map after F-006: what a key or a wheel event does, given whether the shown spread
// fits the reading area or overflows it, what has focus, and whether a dialog or panel is open
// (`modalOpen`). Pure: no DOM. F-004's keyToAction and focus rules are reused unchanged.
import { isGlobalKey, keyToAction, type FocusKind, type MoveAction, type NavKey } from './navigation'
import type { ReadingDirection } from './spreads'
import { wheelDeltaPx, type Overflow } from './zoom'

export interface InputContext {
  /** A book is shown, not loading. */
  enabled: boolean
  modalOpen: boolean
  direction: ReadingDirection
  overflow: Overflow
  /** The reading area's client size, for the 10 % key scroll steps. */
  area: { width: number; height: number }
}

export type InputDecision =
  | { kind: 'none'; prevent: boolean }
  | { kind: 'move'; action: MoveAction; repeat: boolean }
  | { kind: 'goto' }
  | { kind: 'scroll'; dx: number; dy: number }
  | { kind: 'zoom'; action: 'in' | 'out' | 'fit-spread' }
  /** For the paging accumulator. */
  | { kind: 'page-delta'; deltaPx: number }
  /** For the Ctrl + wheel accumulator. */
  | { kind: 'zoom-delta'; deltaPx: number }

const NONE: InputDecision = { kind: 'none', prevent: false }
/** Share of the area one arrow key scrolls. */
const KEY_SCROLL_SHARE = 0.1

/**
 * Zoom keys: Ctrl with '=' or '+' (with or without Shift; numpad '+'), '-' (numpad '-') or '0';
 * never with Alt or Meta.
 */
export function keyToZoom(e: NavKey): 'in' | 'out' | 'fit-spread' | null {
  if (!e.ctrlKey || e.altKey || e.metaKey === true) return null
  switch (e.key) {
    case '=':
    case '+':
      return 'in'
    case '-':
      return 'out'
    case '0':
      return 'fit-spread'
    default:
      return null
  }
}

/** Ctrl + ',' with no Alt, Shift or Meta: opens the settings panel (F-022). */
export function isSettingsKey(e: Pick<NavKey, 'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>): boolean {
  return e.key === ',' && e.ctrlKey && !e.altKey && !e.shiftKey && e.metaKey !== true
}

/** F-041: F11 with no Ctrl, Alt, Shift or Meta: enters or leaves fullscreen. */
export function isFullscreenKey(e: Pick<NavKey, 'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>): boolean {
  return e.key === 'F11' && !e.ctrlKey && !e.altKey && !e.shiftKey && e.metaKey !== true
}

/** Ctrl + Shift + H with no Alt or Meta: toggles the highlights panel (F-010). */
export function isPanelKey(e: Pick<NavKey, 'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>): boolean {
  return (e.key === 'h' || e.key === 'H') && e.ctrlKey && e.shiftKey && !e.altKey && e.metaKey !== true
}

/** Ctrl + Shift + C with no Alt or Meta: toggles the contents panel (F-013). */
export function isContentsKey(e: Pick<NavKey, 'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>): boolean {
  return (e.key === 'c' || e.key === 'C') && e.ctrlKey && e.shiftKey && !e.altKey && e.metaKey !== true
}

/** F-014: Ctrl + F with no Alt, Shift or Meta: opens the search box. */
export function isSearchKey(e: Pick<NavKey, 'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>): boolean {
  return (e.key === 'f' || e.key === 'F') && e.ctrlKey && !e.shiftKey && !e.altKey && e.metaKey !== true
}

/** F-014: F3 steps to the next match, Shift + F3 to the previous one; never with Ctrl, Alt or Meta. */
export function searchStepKey(e: Pick<NavKey, 'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>): 1 | -1 | null {
  if (e.key !== 'F3' || e.ctrlKey || e.altKey || e.metaKey === true) return null
  return e.shiftKey ? -1 : 1
}

/** F-008: Ctrl + A (with or without Shift), never with Alt or Meta. */
const isSelectAllKey = (e: NavKey): boolean =>
  e.ctrlKey && !e.altKey && e.metaKey !== true && (e.key === 'a' || e.key === 'A')

const plain = (e: NavKey): boolean => !e.ctrlKey && !e.altKey && !e.shiftKey && e.metaKey !== true

/**
 * A key, per the Input map:
 * - no book shown (or loading) → nothing; while `modalOpen` → nothing (Ctrl+G included);
 * - a focused text input keeps every key but Ctrl+G (Ctrl+O belongs to app-events);
 *   a focused button keeps Space and Enter (its own click moves one spread);
 * - zoom keys zoom; `→`/`←` scroll 10 % of the width when the spread overflows sideways, else
 *   move by reading direction; `↑`/`↓` scroll 10 % of the height when it overflows vertically,
 *   else nothing; PageUp/PageDown, Space, Home and End always move.
 */
export function decideKey(e: NavKey, focus: FocusKind, ctx: InputContext): InputDecision {
  // F-008: select-all would select the text layers of every page; outside a text input it is
  // blocked (with or without a book), inside one it keeps its meaning.
  if (isSelectAllKey(e)) return focus === 'text' ? NONE : { kind: 'none', prevent: true }
  if (!ctx.enabled) return NONE

  const zoom = keyToZoom(e)
  if (zoom !== null) {
    if (focus === 'text' || ctx.modalOpen) return NONE
    return { kind: 'zoom', action: zoom }
  }

  const isArrowX = e.key === 'ArrowRight' || e.key === 'ArrowLeft'
  const isArrowY = e.key === 'ArrowDown' || e.key === 'ArrowUp'
  if (isArrowY && plain(e)) {
    if (focus === 'text' || ctx.modalOpen || !ctx.overflow.y) return NONE
    const step = ctx.area.height * KEY_SCROLL_SHARE
    return { kind: 'scroll', dx: 0, dy: e.key === 'ArrowDown' ? step : -step }
  }

  const action = keyToAction(e, ctx.direction)
  if (action === null || action === 'open') return NONE
  if (!isGlobalKey(e.key, action, focus)) return NONE
  if (ctx.modalOpen) return NONE
  if (action === 'goto') return { kind: 'goto' }

  if (isArrowX && ctx.overflow.x) {
    // Scrolling follows the screen, not the reading order.
    const step = ctx.area.width * KEY_SCROLL_SHARE
    return { kind: 'scroll', dx: e.key === 'ArrowRight' ? step : -step, dy: 0 }
  }
  return { kind: 'move', action, repeat: e.repeat }
}

export interface WheelInput {
  deltaX: number
  deltaY: number
  deltaMode: number
  ctrlKey: boolean
  shiftKey: boolean
}

/**
 * A wheel event, per the Input map:
 * - Ctrl + wheel (and pinch) → zoom-delta when a book is shown and no modal is open; otherwise
 *   nothing, but always prevented so Chromium's own zoom never acts;
 * - vertical delta: scrolls when the spread overflows vertically, else turns spreads
 *   (accumulated);
 * - horizontal delta (deltaX, or Shift + wheel): scrolls when the spread overflows sideways,
 *   else ignored.
 */
export function decideWheel(e: WheelInput, ctx: InputContext): InputDecision {
  if (e.ctrlKey) {
    if (!ctx.enabled || ctx.modalOpen) return { kind: 'none', prevent: true }
    return { kind: 'zoom-delta', deltaPx: wheelDeltaPx(e.deltaY, e.deltaMode) }
  }
  if (!ctx.enabled || ctx.modalOpen) return NONE

  const dx = wheelDeltaPx(e.deltaX, e.deltaMode)
  const dy = wheelDeltaPx(e.deltaY, e.deltaMode)
  // Shift + wheel is horizontal; Chromium may already have moved it to deltaX.
  const horizontal = e.shiftKey ? (dx !== 0 ? dx : dy) : dx
  const vertical = e.shiftKey ? 0 : dy

  if (vertical !== 0) {
    if (ctx.overflow.y) return { kind: 'scroll', dx: ctx.overflow.x ? horizontal : 0, dy: vertical }
    return { kind: 'page-delta', deltaPx: vertical }
  }
  if (horizontal !== 0 && ctx.overflow.x) return { kind: 'scroll', dx: horizontal, dy: 0 }
  return NONE
}

/** F-037: what the Alt+Left / Alt+Right key decision needs. */
export interface BackKeyContext {
  /** A book is open and not loading, and the library is not shown. */
  enabled: boolean
  modalOpen: boolean
  hasTarget: boolean
}

/**
 * F-037: Alt+Left goes Back (both reading directions). Any Alt+ArrowLeft/ArrowRight is
 * default-prevented, so Chromium's own history keys never act; null = not this key.
 */
export function decideBackKey(
  e: NavKey,
  ctx: BackKeyContext
): { kind: 'back' } | { kind: 'none'; prevent: true } | null {
  if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return null
  if (
    e.key === 'ArrowLeft' &&
    !e.shiftKey &&
    !e.ctrlKey &&
    e.metaKey !== true &&
    !e.repeat &&
    ctx.enabled &&
    !ctx.modalOpen &&
    ctx.hasTarget
  ) {
    return { kind: 'back' }
  }
  return { kind: 'none', prevent: true }
}

/** F-039: what the B / Ctrl+Shift+B decision needs. */
export interface BookmarkKeyContext {
  hasBook: boolean
  /** The bookmarks (or another book) are loading: B does nothing and is not queued. */
  loading: boolean
  /** A dialog or the link question; the library over a book is `libraryShown`. */
  modalOpen: boolean
  libraryShown: boolean
  focus: FocusKind
}

/**
 * F-039: B toggles the shown spread's bookmark, Ctrl+Shift+B the panel (from any focus and while
 * loading). null = not one of them; 'none' = the key, but nothing happens (a held key included).
 */
export function decideBookmarkKey(
  e: NavKey,
  ctx: BookmarkKeyContext
): { kind: 'toggle' } | { kind: 'panel' } | { kind: 'none' } | null {
  if (e.key !== 'b' && e.key !== 'B') return null
  if (e.altKey || e.metaKey === true || (e.ctrlKey && !e.shiftKey)) return null
  if (e.repeat || !ctx.hasBook || ctx.modalOpen || ctx.libraryShown) return { kind: 'none' }
  if (e.ctrlKey) return { kind: 'panel' }
  if (ctx.loading || ctx.focus === 'text') return { kind: 'none' }
  return { kind: 'toggle' }
}

/** F-065: M (also Shift+M) turns Margin notes on or off; in a text input it types. */
export function isMarginNotesKey(e: NavKey, focus: FocusKind): boolean {
  if (e.key !== 'm' && e.key !== 'M') return false
  return !e.ctrlKey && !e.altKey && e.metaKey !== true && !e.repeat && focus !== 'text'
}
