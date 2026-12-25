import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  isWindowState,
  placeWindow,
  trackWindowState,
  type Rect,
  type TrackedWindow,
  type WindowState
} from './window-state'

type Event = Parameters<TrackedWindow['on']>[0]

/** A fake window: tests change `normal` and `maximized`, then fire events. */
function fakeWindow() {
  const listeners = new Map<Event, Array<() => void>>()
  const win = {
    normal: { x: 100, y: 80, width: 1000, height: 700 } as Rect,
    maximized: false,
    minimized: false,
    fullscreen: false,
    isFullScreen() {
      return win.fullscreen
    },
    on(event: Event, listener: () => void) {
      listeners.set(event, [...(listeners.get(event) ?? []), listener])
    },
    getNormalBounds() {
      return { ...win.normal }
    },
    // The outer bounds; equal to `normal` unless a test sets `outer` (scaling rounding, ADV-22).
    outer: null as Rect | null,
    getBounds() {
      return { ...(win.outer ?? win.normal) }
    },
    isMaximized() {
      return win.maximized
    },
    isMinimized() {
      return win.minimized
    },
    fire(event: Event) {
      for (const listener of listeners.get(event) ?? []) listener()
    }
  }
  return win
}

describe('trackWindowState', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('F023_AC1_normalBoundsKeptWhileMaximized', () => {
    const win = fakeWindow()
    const save = vi.fn<(state: WindowState) => void>()
    trackWindowState(win, save)

    // Maximized: the window's own size is the whole screen, but getNormalBounds is what to keep.
    win.maximized = true
    win.fire('maximize')

    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenLastCalledWith({ x: 100, y: 80, width: 1000, height: 700, maximized: true })

    win.maximized = false
    win.fire('unmaximize')
    expect(save).toHaveBeenLastCalledWith({ x: 100, y: 80, width: 1000, height: 700, maximized: false })
  })

  it('F023_AC1_saveDebouncedAndImmediateOnMaximizeClose', () => {
    const win = fakeWindow()
    const save = vi.fn<(state: WindowState) => void>()
    trackWindowState(win, save)

    // Three resizes within 400 ms: one save, 500 ms after the last.
    win.fire('resize')
    vi.advanceTimersByTime(200)
    win.normal = { x: 100, y: 80, width: 1100, height: 700 }
    win.fire('move')
    vi.advanceTimersByTime(200)
    win.normal = { x: 100, y: 80, width: 1200, height: 700 }
    win.fire('resize')
    vi.advanceTimersByTime(499)
    expect(save).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenLastCalledWith({ x: 100, y: 80, width: 1200, height: 700, maximized: false })

    // maximize and unmaximize save at once.
    win.maximized = true
    win.fire('maximize')
    expect(save).toHaveBeenCalledTimes(2)
    win.maximized = false
    win.fire('unmaximize')
    expect(save).toHaveBeenCalledTimes(3)

    // close saves at once and cancels the pending timer: no second save later.
    win.normal = { x: 5, y: 6, width: 800, height: 600 }
    win.fire('resize')
    win.fire('close')
    expect(save).toHaveBeenCalledTimes(4)
    expect(save).toHaveBeenLastCalledWith({ x: 5, y: 6, width: 800, height: 600, maximized: false })
    vi.advanceTimersByTime(5000)
    expect(save).toHaveBeenCalledTimes(4)
  })

  // Catches: a fullscreen-sized window saved on move, resize, maximize, close or a pending timer.
  it('F041_AC7_nothingSavedWhileFullscreen', () => {
    const win = fakeWindow()
    const save = vi.fn<(state: WindowState) => void>()
    const tracker = trackWindowState(win, save)

    // Saved at once on request (before entering), while still normal.
    tracker.saveNow()
    const normal = { x: 100, y: 80, width: 1000, height: 700, maximized: false }
    expect(save.mock.calls).toEqual([[normal]])

    // A save already waiting when the window goes fullscreen saves nothing.
    win.fire('resize')
    win.fullscreen = true
    win.normal = { x: 0, y: 0, width: 1920, height: 1080 }
    vi.advanceTimersByTime(5000)
    for (const event of ['move', 'resize', 'maximize', 'unmaximize'] as const) win.fire(event)
    vi.advanceTimersByTime(5000)
    tracker.saveNow()
    win.fire('close')
    vi.advanceTimersByTime(5000)
    expect(save.mock.calls).toEqual([[normal]])

    // Back to normal: saved again.
    win.fullscreen = false
    win.normal = { x: 1, y: 2, width: 900, height: 600 }
    win.fire('resize')
    vi.advanceTimersByTime(500)
    expect(save).toHaveBeenLastCalledWith({ x: 1, y: 2, width: 900, height: 600, maximized: false })
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('F023_AC1_closeWithNothingPendingStillSaves', () => {
    const win = fakeWindow()
    const save = vi.fn<(state: WindowState) => void>()
    trackWindowState(win, save)
    win.fire('close')
    expect(save).toHaveBeenCalledTimes(1)
  })

  // Backlog batch-1: Electron reports isMaximized() false while a maximized window is minimized.
  it('F023_AC1_maximizedThenMinimizedThenClosedStaysMaximized', () => {
    const win = fakeWindow()
    const save = vi.fn<(state: WindowState) => void>()
    trackWindowState(win, save)

    win.maximized = true
    win.fire('maximize')
    // Minimizing: no longer "maximized", and Windows moves and resizes the window.
    win.maximized = false
    win.minimized = true
    win.fire('move')
    win.fire('resize')
    vi.advanceTimersByTime(500)
    expect(save).toHaveBeenLastCalledWith({ x: 100, y: 80, width: 1000, height: 700, maximized: true })

    win.fire('close')
    expect(save).toHaveBeenLastCalledWith({ x: 100, y: 80, width: 1000, height: 700, maximized: true })
  })

  it('F023_AC1_createdMaximizedThenMinimizedThenClosedStaysMaximized', () => {
    const win = fakeWindow()
    win.maximized = true
    const save = vi.fn<(state: WindowState) => void>()
    trackWindowState(win, save)

    win.maximized = false
    win.minimized = true
    win.fire('close')
    expect(save).toHaveBeenLastCalledWith({ x: 100, y: 80, width: 1000, height: 700, maximized: true })
  })

  it('F023_AC1_normalThenMinimizedThenClosedStaysNormal', () => {
    const win = fakeWindow()
    const save = vi.fn<(state: WindowState) => void>()
    trackWindowState(win, save)

    win.maximized = true
    win.fire('maximize')
    win.maximized = false
    win.fire('unmaximize')
    win.minimized = true
    win.fire('close')
    expect(save).toHaveBeenLastCalledWith({ x: 100, y: 80, width: 1000, height: 700, maximized: false })
  })
})

describe('trackWindowState rounding (ADV-22)', () => {
  it('ADV22_notMaximized_savesOuterBoundsNotNormalBounds', () => {
    const win = fakeWindow()
    win.normal = { x: 100, y: 80, width: 1003, height: 700 }
    win.outer = { x: 100, y: 80, width: 1000, height: 700 }
    const save = vi.fn()
    trackWindowState(win, save)
    win.fire('close')
    expect(save).toHaveBeenLastCalledWith({ x: 100, y: 80, width: 1000, height: 700, maximized: false })
  })

  it('ADV22_minimizedNotMaximized_savesLastOuterBoundsNotNormalBounds', () => {
    const win = fakeWindow()
    win.normal = { x: 100, y: 80, width: 1003, height: 700 }
    win.outer = { x: 100, y: 80, width: 1000, height: 700 }
    const save = vi.fn()
    trackWindowState(win, save)
    win.fire('resize')
    win.minimized = true
    win.fire('close')
    expect(save).toHaveBeenLastCalledWith({ x: 100, y: 80, width: 1000, height: 700, maximized: false })
  })

  it('ADV22_maximized_savesNormalBounds', () => {
    const win = fakeWindow()
    win.maximized = true
    win.normal = { x: 100, y: 80, width: 1000, height: 700 }
    win.outer = { x: 0, y: 0, width: 1920, height: 1040 }
    const save = vi.fn()
    trackWindowState(win, save)
    win.fire('close')
    expect(save).toHaveBeenLastCalledWith({ x: 100, y: 80, width: 1000, height: 700, maximized: true })
  })
})

describe('placeWindow', () => {
  const area: Rect = { x: 0, y: 0, width: 1920, height: 1040 }
  const saved = (changes: Partial<WindowState> = {}): WindowState => ({
    x: 100,
    y: 80,
    width: 1000,
    height: 700,
    maximized: false,
    ...changes
  })

  const cases: Array<{
    label: string
    saved: WindowState | null
    areas?: Rect[]
    primary?: Rect
    bounds: Rect
    maximized?: boolean
  }> = [
    {
      label: 'on screen: as saved',
      saved: saved(),
      bounds: { x: 100, y: 80, width: 1000, height: 700 }
    },
    {
      label: 'off every display (x = 5000): centered, saved size',
      saved: saved({ x: 5000 }),
      bounds: { x: 460, y: 170, width: 1000, height: 700 }
    },
    {
      label: 'maximized flag is kept when it is moved',
      saved: saved({ x: 5000, maximized: true }),
      bounds: { x: 460, y: 170, width: 1000, height: 700 },
      maximized: true
    },
    {
      label: '100 x 100 overlap: left as saved',
      saved: saved({ x: 1820, y: 940 }),
      bounds: { x: 1820, y: 940, width: 1000, height: 700 }
    },
    {
      label: '99 px of overlap across: centered',
      saved: saved({ x: 1821, y: 940 }),
      bounds: { x: 460, y: 170, width: 1000, height: 700 }
    },
    {
      label: '99 px of overlap down: centered',
      saved: saved({ x: 1820, y: 941 }),
      bounds: { x: 460, y: 170, width: 1000, height: 700 }
    },
    {
      label: 'larger than the work area and off screen: shrunk to fit',
      saved: saved({ x: 5000, width: 3000, height: 2000 }),
      bounds: { x: 0, y: 0, width: 1920, height: 1040 }
    },
    {
      label: 'work area under 640 x 480: never below the minimum',
      saved: saved({ x: 5000 }),
      areas: [{ x: 0, y: 0, width: 600, height: 400 }],
      primary: { x: 0, y: 0, width: 600, height: 400 },
      bounds: { x: -20, y: -40, width: 640, height: 480 }
    },
    {
      label: 'second display: on screen there, as saved',
      saved: saved({ x: 2000 }),
      areas: [area, { x: 1920, y: 0, width: 1920, height: 1040 }],
      bounds: { x: 2000, y: 80, width: 1000, height: 700 }
    },
    {
      label: 'primary display not at the origin: centered on it',
      saved: saved({ x: 9000 }),
      areas: [{ x: 0, y: 0, width: 1920, height: 1040 }, { x: 1920, y: 0, width: 1280, height: 1000 }],
      primary: { x: 1920, y: 0, width: 1280, height: 1000 },
      bounds: { x: 2060, y: 150, width: 1000, height: 700 }
    },
    {
      label: 'no saved window: 1280 x 800 centered',
      saved: null,
      bounds: { x: 320, y: 120, width: 1280, height: 800 }
    },
    {
      label: 'no saved window on a small screen: shrunk to fit',
      saved: null,
      areas: [{ x: 0, y: 0, width: 1366, height: 728 }],
      primary: { x: 0, y: 0, width: 1366, height: 728 },
      bounds: { x: 43, y: 0, width: 1280, height: 728 }
    }
  ]

  it.each(cases)('F023_AC2_placeWindow: $label', (c) => {
    const result = placeWindow(c.saved, c.areas ?? [area], c.primary ?? area)
    expect(result.bounds).toEqual(c.bounds)
    expect(result.maximized).toBe(c.maximized ?? false)
  })
})

describe('isWindowState', () => {
  const valid = { x: 0, y: 0, width: 640, height: 480, maximized: false }

  it('F023_AC3_windowFieldValidOnlyAsWhole', () => {
    expect(isWindowState(null)).toBe(true)
    expect(isWindowState(valid)).toBe(true)
    expect(isWindowState({ ...valid, x: -1920, y: -30, maximized: true })).toBe(true)

    const missing: Record<string, unknown> = { ...valid }
    delete missing['maximized']
    const bad: unknown[] = [
      undefined,
      'window',
      [],
      missing,
      { ...valid, extra: 1 },
      { ...valid, x: 1.5 },
      { ...valid, y: Number.NaN },
      { ...valid, width: 639 },
      { ...valid, height: 479 },
      { ...valid, width: '800' },
      { ...valid, maximized: 'yes' }
    ]
    for (const value of bad) expect(isWindowState(value), JSON.stringify(value)).toBe(false)
  })
})
