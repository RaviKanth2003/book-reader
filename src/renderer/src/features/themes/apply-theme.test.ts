import { describe, expect, it, vi } from 'vitest'
import { createSettingsStore } from '../../stores/settings-store'
import { startThemeSync } from './apply-theme'

function setup(initial?: 'sepia' | 'dark', initialLook: 'classic' | 'japanese' = 'classic') {
  const store = createSettingsStore({
    getSettings: () => Promise.resolve({ data: { theme: 'light', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'classic' }, readOnly: false }),
    patchSettings: (changes) =>
      Promise.resolve({ data: { theme: changes.theme ?? 'light', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'classic' }, readOnly: false }),
    warn: vi.fn()
  })
  if (initial !== undefined || initialLook !== 'classic') {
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
    store.setState({ settings: { theme: 'sepia', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'classic' } })
    expect(root.dataset.theme).toBe('sepia')
    expect(root.dataset.themeFading).not.toBeUndefined()
    expect(timers).toHaveLength(1)
    expect(timers[0]?.ms).toBe(200)
    timers[0]?.callback()
    expect(root.dataset.themeFading).toBeUndefined()

    store.setState({ settings: { theme: 'dark', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'classic' } })
    expect(root.dataset.theme).toBe('dark')
    expect(root.dataset.themeFading).not.toBeUndefined()

    // After the unsubscribe nothing follows the store.
    stop()
    store.setState({ settings: { theme: 'light', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'classic' } })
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
    const initial = setup(undefined, 'japanese')
    startThemeSync(initial.store, initial.root, initial.setTimer)
    expect(initial.root.dataset.look).toBe('japanese')
    expect(initial.root.dataset.theme).toBe('light')

    const { store, root, timers, setTimer } = setup()
    const stop = startThemeSync(store, root, setTimer)
    expect(root.dataset.look).toBe('classic')

    store.setState({ settings: { ...store.getState().settings, look: 'japanese' } })
    expect(root.dataset.look).toBe('japanese')
    expect(root.dataset.theme).toBe('light')
    expect(root.dataset.themeFading).toBeUndefined()
    expect(timers).toHaveLength(0)

    store.setState({ settings: { ...store.getState().settings, look: 'classic' } })
    expect(root.dataset.look).toBe('classic')

    // A theme change keeps the look.
    store.setState({ settings: { ...store.getState().settings, look: 'japanese' } })
    store.setState({ settings: { ...store.getState().settings, theme: 'dark' } })
    expect(root.dataset.look).toBe('japanese')
    expect(root.dataset.theme).toBe('dark')

    stop()
    store.setState({ settings: { ...store.getState().settings, look: 'classic' } })
    expect(root.dataset.look).toBe('japanese')
  })
})
