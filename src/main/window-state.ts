// The window's saved size, position and maximized state (F-023 AC-1, AC-2). Placement and the
// save rules are pure, so they are unit-tested with fake windows and displays.

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** `session.json` → `window`. While maximized, the rect is the last normal bounds. */
export interface WindowState extends Rect {
  maximized: boolean
}

export const DEFAULT_SIZE = { width: 1280, height: 800 } as const
export const MIN_SIZE = { width: 640, height: 480 } as const
/** A saved window must overlap a work area by at least this much on both axes to stay put. */
const MIN_VISIBLE = 100

const WINDOW_KEYS = ['height', 'maximized', 'width', 'x', 'y']

/** Exactly the five keys; integer x, y, width ≥ 640, height ≥ 480; boolean maximized. Or null. */
export function isWindowState(value: unknown): value is WindowState | null {
  if (value === null) return true
  if (typeof value !== 'object' || Array.isArray(value)) return false
  const keys = Object.keys(value).sort()
  if (keys.length !== WINDOW_KEYS.length || keys.some((key, i) => key !== WINDOW_KEYS[i])) {
    return false
  }
  const v = value as Record<string, unknown>
  return (
    Number.isInteger(v['x']) &&
    Number.isInteger(v['y']) &&
    Number.isInteger(v['width']) &&
    Number.isInteger(v['height']) &&
    (v['width'] as number) >= MIN_SIZE.width &&
    (v['height'] as number) >= MIN_SIZE.height &&
    typeof v['maximized'] === 'boolean'
  )
}

const overlap = (a: Rect, b: Rect): { width: number; height: number } => ({
  width: Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x),
  height: Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
})

/**
 * AC-2: a saved window that overlaps some work area by ≥ 100 × 100 px stays as saved (even if it
 * is larger than that area or partly off-screen). Otherwise, or with nothing saved (then
 * 1280 × 800), it is centered on the primary work area, shrunk to fit it, but never below
 * 640 × 480 (a tiny work area only limits the size; the window is still centered on it).
 * `maximized` is kept either way.
 */
export function placeWindow(
  saved: WindowState | null,
  workAreas: readonly Rect[],
  primary: Rect
): { bounds: Rect; maximized: boolean } {
  if (saved !== null) {
    const bounds = { x: saved.x, y: saved.y, width: saved.width, height: saved.height }
    const visible = workAreas.some((area) => {
      const o = overlap(bounds, area)
      return o.width >= MIN_VISIBLE && o.height >= MIN_VISIBLE
    })
    if (visible) return { bounds, maximized: saved.maximized }
  }
  const wanted = saved ?? DEFAULT_SIZE
  const width = Math.max(MIN_SIZE.width, Math.min(wanted.width, primary.width))
  const height = Math.max(MIN_SIZE.height, Math.min(wanted.height, primary.height))
  return {
    bounds: {
      x: primary.x + Math.round((primary.width - width) / 2),
      y: primary.y + Math.round((primary.height - height) / 2),
      width,
      height
    },
    maximized: saved?.maximized ?? false
  }
}

/** What trackWindowState needs of a BrowserWindow. */
export interface TrackedWindow {
  on(event: 'move' | 'resize' | 'maximize' | 'unmaximize' | 'close', listener: () => void): void
  getNormalBounds(): Rect
  getBounds(): Rect
  isMaximized(): boolean
  isMinimized(): boolean
  isFullScreen(): boolean
}

/** Quiet time after the last move or resize before the window is saved. */
export const SAVE_DELAY_MS = 500

/**
 * move/resize → save after `delayMs` without another; maximize/unmaximize/close → save at once
 * (close also cancels a pending save). The state is the normal bounds plus `isMaximized()`, so a
 * maximized window keeps the bounds it returns to. While minimized, `isMaximized()` is false even
 * for a maximized window, so the last value seen while not minimized is saved instead.
 * F-041: nothing is saved while the window is fullscreen (close included).
 */
export function trackWindowState(
  win: TrackedWindow,
  save: (state: WindowState) => void,
  delayMs = SAVE_DELAY_MS
): { saveNow(): void } {
  let timer: ReturnType<typeof setTimeout> | null = null
  let maximized = win.isMaximized()
  let lastOuter: Rect = win.getBounds()
  const remember = (): void => {
    if (win.isMinimized()) return
    maximized = win.isMaximized()
    if (!maximized) lastOuter = win.getBounds()
  }
  const cancel = (): void => {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }
  const saveNow = (): void => {
    cancel()
    if (win.isFullScreen()) return
    remember()
    // ADV-22: at non-100% scaling getNormalBounds and getBounds round differently, so saving the
    // normal bounds of a window that is not maximized grew it a few px per start. Outer bounds
    // both ways. A maximized window saves its normal bounds; a minimized one that was not
    // maximized saves the last outer bounds seen (its getBounds is off-screen).
    const { x, y, width, height } = maximized
      ? win.getNormalBounds()
      : win.isMinimized()
        ? lastOuter
        : win.getBounds()
    save({ x, y, width, height, maximized })
  }
  const saveLater = (): void => {
    if (win.isFullScreen()) return cancel()
    remember()
    cancel()
    timer = setTimeout(saveNow, delayMs)
  }
  win.on('move', saveLater)
  win.on('resize', saveLater)
  win.on('maximize', saveNow)
  win.on('unmaximize', saveNow)
  win.on('close', saveNow)
  return { saveNow }
}
