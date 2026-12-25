// F-041: which controls a fullscreen reader sees. Pure: no DOM, no timers.

/** How long a control stays after it stops being wanted (F-038's wait). */
export const HIDE_AFTER_MS = 1500
/** The top and bottom zones that bring back the toolbar and the indicator row. */
export const EDGE_PX = 48
/** The side strips that bring back an arrow. */
export const SIDE_PX = 80

export type Control = 'toolbar' | 'indicator' | 'arrowStart' | 'arrowEnd'
export type ControlsShown = Record<Control, boolean>

export interface PointerZones {
  top: boolean
  bottom: boolean
  left: boolean
  right: boolean
}

/**
 * The zones the pointer is in. The top and bottom ones run across the window; the side strips are
 * at the reading area's edges (a side panel narrows it). null: the pointer is outside the window.
 */
export function pointerZones(
  point: { x: number; y: number } | null,
  windowHeight: number,
  area: { left: number; right: number }
): PointerZones {
  if (point === null) return { top: false, bottom: false, left: false, right: false }
  const { x, y } = point
  const inArea = x >= area.left && x <= area.right
  return {
    top: y < EDGE_PX,
    bottom: y >= windowHeight - EDGE_PX,
    left: inArea && x < area.left + SIDE_PX,
    right: inArea && x >= area.right - SIDE_PX
  }
}

/** F-061: the Margin rail's zone, at the left edge, in place of the toolbar's top one. */
export function railZone(point: { x: number; y: number } | null): boolean {
  return point !== null && point.x < EDGE_PX
}

export interface ControlsState {
  /** Fullscreen with a book shown: only then are controls hidden. */
  reading: boolean
  zones: PointerZones
  /** F-061: set in Margin, where `toolbar` is the rail; undefined: the top zone rules. */
  railZone?: boolean
  /** The control that has keyboard focus. */
  focused: Control | null
  /** Go-to-page, search, a panel, a popup or a dialog is open. */
  somethingOpen: boolean
  direction: 'ltr' | 'rtl'
}

/** The controls wanted now, before the wait that hides them. */
export function controlsShown(state: ControlsState): ControlsShown {
  const { reading, zones, focused, somethingOpen, direction } = state
  const ltr = direction === 'ltr'
  return {
    toolbar: !reading || (state.railZone ?? zones.top) || focused === 'toolbar' || somethingOpen,
    indicator: !reading || zones.bottom || focused === 'indicator' || somethingOpen,
    arrowStart: !reading || (ltr ? zones.left : zones.right) || focused === 'arrowStart',
    arrowEnd: !reading || (ltr ? zones.right : zones.left) || focused === 'arrowEnd'
  }
}
