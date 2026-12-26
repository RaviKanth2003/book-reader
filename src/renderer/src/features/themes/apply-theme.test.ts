import { describe, expect, it, vi } from 'vitest'
import type { Look } from '../../../../shared/themes'
import { createSettingsStore } from '../../stores/settings-store'
import { startThemeSync } from './apply-theme'

/** F-067: Margin is the only look, so a second value (to see a change) is one the type doesn't know. */
const OTHER_LOOK = 'another' as string as Look

function setup(initial?: 'sepia' | 'dark', initialLook: Look = 'margin') {
  const store = createSettingsStore({
    getSettings: () => Promise.resolve({ data: { theme: 'light', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'margin' }, readOnly: false }),
    patchSettings: (changes) =>
      Promise.resolve({ data: { theme: changes.theme ?? 'light', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'margin' }, readOnly: false }),
    warn: vi.fn()
  })
  if (initial !== undefined || initialLook !== 'margin') {
    store.setState({ settings: { theme: initial ?? 'light', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: initialLook } })
  }
  const root = { dataset: {} as DOMStringMap }
  const timers: Array<{ callback: () => void; ms: number; cancelled: boolean }> = []
  const setTimer = (callback: () => void, ms: number): (() => void) => {
    const timer = { callback, ms, cancelled: false }
    timers.push(timer)
    return () => {
      timer.cancelled = true
    }
  }
  return { store, root, timers, setTimer }
}

describe('theme sync (F-005)', () => {
  it('F005_AC1_themeSyncSetsDataTheme', () => {
    const { store, root, timers, setTimer } = setup()
    const stop = startThemeSync(store, root, setTimer)

    // On start: the store's theme, and no fade (the first paint is not animated).
    expect(root.dataset.theme).toBe('light')
    expect(root.dataset.themeFading).toBeUndefined()
    expect(timers).toHaveLength(0)

    // A change updates the theme and starts the fade, which the timer removes after 200 ms.
    store.setState({ settings: { theme: 'sepia', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'margin' } })
    expect(root.dataset.theme).toBe('sepia')
    expect(root.dataset.themeFading).not.toBeUndefined()
    expect(timers).toHaveLength(1)
    expect(timers[0]?.ms).toBe(200)
    timers[0]?.callback()
    expect(root.dataset.themeFading).toBeUndefined()

    store.setState({ settings: { theme: 'dark', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'margin' } })
    expect(root.dataset.theme).toBe('dark')
    expect(root.dataset.themeFading).not.toBeUndefined()

    // After the unsubscribe nothing follows the store.
    stop()
    store.setState({ settings: { theme: 'light', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'margin' } })
    expect(root.dataset.theme).toBe('dark')
  })

  it('F005_AC2_themeSyncFirstSetHasNoFade', () => {
    const { store, root, timers, setTimer } = setup('dark')
    startThemeSync(store, root, setTimer)
    expect(root.dataset.theme).toBe('dark')
    expect(root.dataset.themeFading).toBeUndefined()
    expect(timers).toHaveLength(0)
  })

  // Catches: a sync that sets data-look only at start (no change at once), one that fades the
  // look (the look has no fade flag), and one that lets a look change disturb data-theme.
  it('F033_AC2_lookSyncSetsDataLookAtStartAndOnChange', () => {
    const initial = setup(undefined, OTHER_LOOK)
    startThemeSync(initial.store, initial.root, initial.setTimer)
    expect(initial.root.dataset.look).toBe(OTHER_LOOK)
    expect(initial.root.dataset.theme).toBe('light')

    const { store, root, timers, setTimer } = setup()
    const stop = startThemeSync(store, root, setTimer)
    expect(root.dataset.look).toBe('margin')

    store.setState({ settings: { ...store.getState().settings, look: OTHER_LOOK } })
    expect(root.dataset.look).toBe(OTHER_LOOK)
    expect(root.dataset.theme).toBe('light')
    expect(root.dataset.themeFading).toBeUndefined()
    expect(timers).toHaveLength(0)

    store.setState({ settings: { ...store.getState().settings, look: 'margin' } })
    expect(root.dataset.look).toBe('margin')

    // A theme change keeps the look.
    store.setState({ settings: { ...store.getState().settings, look: OTHER_LOOK } })
    store.setState({ settings: { ...store.getState().settings, theme: 'dark' } })
    expect(root.dataset.look).toBe(OTHER_LOOK)
    expect(root.dataset.theme).toBe('dark')

    stop()
    store.setState({ settings: { ...store.getState().settings, look: 'margin' } })
    expect(root.dataset.look).toBe(OTHER_LOOK)
  })
})

describe('theme sync: evening theme (F-043)', () => {
  const NIGHT = { eveningTheme: 'dark', eveningFrom: '20:00', eveningTo: '07:00' } as const

  /** A clock the test moves by hand; `every` and `listen` record their callbacks and cancellations. */
  function fakeClock(start: Date) {
    let now = start
    const everyCalls: Array<{ callback: () => void; ms: number; cancelled: boolean }> = []
    const listeners: Array<{ onWake: () => void; cancelled: boolean }> = []
    return {
      clock: {
        now: () => now,
        every: (callback: () => void, ms: number) => {
          const entry = { callback, ms, cancelled: false }
          everyCalls.push(entry)
          return () => {
            entry.cancelled = true
          }
        },
        listen: (onWake: () => void) => {
          const entry = { onWake, cancelled: false }
          listeners.push(entry)
          return () => {
            entry.cancelled = true
          }
        }
      },
      move: (date: Date) => {
        now = date
      },
      /** The minute check fires, if it is still running. */
      tick: () => everyCalls.filter((e) => !e.cancelled).forEach((e) => e.callback()),
      wake: () => listeners.filter((l) => !l.cancelled).forEach((l) => l.onWake()),
      everyCalls,
      listeners
    }
  }

  /** `<html>` stand-in that records every `data-theme` value written, in order. */
  function recordingRoot() {
    const themes: string[] = []
    const store: Record<string, string> = {}
    const dataset = new Proxy(store, {
      set(target, key, value: string) {
        if (key === 'theme') themes.push(value)
        target[String(key)] = value
        return true
      },
      deleteProperty(target, key) {
        delete target[String(key)]
        return true
      }
    }) as unknown as DOMStringMap
    return { root: { dataset }, themes }
  }

  const day = (hours: number, minutes = 0): Date => new Date(2026, 11, 20, hours, minutes, 0)

  // Catches: a start-up that applies settings.theme first and corrects it later (a flash of Light),
  // a minute check that never fires or fires on the 200 ms fade timer, a switch with no fade, a
  // wake (focus / visible) that does not re-check, a sync that writes the evening theme into
  // settings.theme, and an unsubscribe that leaves the interval or the listeners running.
  it('F043_AC2_themeSyncSwitchesByClock', () => {
    // Start in the evening: the very first data-theme is Dark.
    const { store, timers, setTimer } = setup()
    store.setState({ settings: { ...store.getState().settings, ...NIGHT } })
    const { root, themes } = recordingRoot()
    const time = fakeClock(day(21))
    const stop = startThemeSync(store, root, setTimer, time.clock)
    expect(themes[0], 'first applied theme').toBe('dark')
    expect(themes).not.toContain('light')
    expect(root.dataset.themeFading).toBeUndefined()
    expect(timers).toHaveLength(0)
    expect(time.everyCalls).toHaveLength(1)
    expect(time.everyCalls[0]?.ms).toBe(60_000)
    expect(time.listeners).toHaveLength(1)

    // The minute check at 07:00 (and a minute before it): Light, with the fade.
    time.move(day(6, 59))
    time.tick()
    expect(root.dataset.theme).toBe('dark')
    time.move(new Date(2026, 11, 21, 7, 0, 0))
    time.tick()
    expect(root.dataset.theme).toBe('light')
    expect(root.dataset.themeFading).not.toBeUndefined()
    expect(timers).toHaveLength(1)
    expect(timers[0]?.ms).toBe(200)
    timers[0]?.callback()
    expect(root.dataset.themeFading).toBeUndefined()

    // 20:00 again: Dark, fading.
    time.move(new Date(2026, 11, 21, 20, 0, 0))
    time.tick()
    expect(root.dataset.theme).toBe('dark')
    expect(root.dataset.themeFading).not.toBeUndefined()
    timers[1]?.callback()

    // The saved theme is never written by the clock.
    expect(store.getState().settings.theme).toBe('light')

    // A wake (focus, visible) re-checks at once, with no timer needed (the PC slept over 07:00).
    time.move(new Date(2026, 11, 22, 7, 30, 0))
    time.wake()
    expect(root.dataset.theme).toBe('light')

    // A manual pick in the evening is an override the same sync shows.
    time.move(new Date(2026, 11, 22, 21, 0, 0))
    time.tick()
    expect(root.dataset.theme).toBe('dark')
    store.getState().pickTheme('sepia')
    expect(root.dataset.theme).toBe('sepia')
    expect(store.getState().settings.theme).toBe('light')
    time.tick()
    expect(root.dataset.theme).toBe('sepia')

    // The unsubscribe stops the check and the listeners.
    stop()
    expect(time.everyCalls.every((e) => e.cancelled)).toBe(true)
    expect(time.listeners.every((l) => l.cancelled)).toBe(true)
    time.move(new Date(2026, 11, 23, 12, 0, 0))
    time.tick()
    time.wake()
    expect(root.dataset.theme).toBe('sepia')
  })

  // Catches: a sync that applies the evening theme only on a store change (the minute check alone
  // must be enough), and a daytime start that is not Light.
  it('F043_AC2_themeSyncStartsInDaytimeThenEntersEvening', () => {
    const { store, setTimer } = setup()
    store.setState({ settings: { ...store.getState().settings, ...NIGHT } })
    const { root, themes } = recordingRoot()
    const time = fakeClock(day(19, 59))
    startThemeSync(store, root, setTimer, time.clock)
    expect(themes).toEqual(['light'])
    time.move(day(20, 0))
    time.tick()
    expect(themes).toEqual(['light', 'dark'])
    expect(root.dataset.themeFading).not.toBeUndefined()
  })
})
