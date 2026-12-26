import { describe, expect, it, vi } from 'vitest'
import type { SavedResult, Settings } from '../../../shared/ipc'
import { startThemeSync } from '../features/themes/apply-theme'
import {
  createSettingsStore,
  eveningActiveOf,
  eveningOf,
  shownThemeOf,
  type SettingsStoreDeps
} from './settings-store'
import type { Look, Theme } from '../../../shared/themes'

/** F-067: Margin is the only look, so a second value (to see a change) is one the type doesn't know. */
const OTHER_LOOK = 'another' as string as Look

const result = (theme: Settings['theme'], readOnly = false): SavedResult<Settings> => ({
  data: { theme, defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'margin' },
  readOnly
})

/** A promise the test settles by hand. */
function deferred<T>(): { promise: Promise<T>; resolve(value: T): void } {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

function setup(overrides: Partial<SettingsStoreDeps> = {}) {
  const warn = vi.fn<(message: string) => void>()
  const patchSettings = vi.fn<SettingsStoreDeps['patchSettings']>((changes) =>
    Promise.resolve(result(changes.theme ?? 'light'))
  )
  const getSettings = vi.fn<SettingsStoreDeps['getSettings']>(() => Promise.resolve(result('light')))
  const store = createSettingsStore({ getSettings, patchSettings, warn, ...overrides })
  return { store, warn, patchSettings, getSettings }
}

const flush = (): Promise<void> => new Promise((done) => setTimeout(done, 0))

describe('settings store (F-005)', () => {
  it('F005_AC1_setThemeAppliesAtOnceThenPatches', async () => {
    const { store, patchSettings } = setup()
    expect(store.getState().settings).toEqual({ theme: 'light', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'margin' })
    expect(store.getState().loaded).toBe(false)

    store.getState().setTheme('sepia')
    // Synchronously: the store has changed, so the subscription repaints at once.
    expect(store.getState().settings.theme).toBe('sepia')
    expect(patchSettings).toHaveBeenCalledTimes(1)
    expect(patchSettings).toHaveBeenCalledWith({ theme: 'sepia' })

    await flush()
    expect(store.getState().settings.theme).toBe('sepia')
    expect(store.getState().readOnly).toBe(false)
  })

  it('F005_AC2_loadUsesSavedThemeAndReadOnly', async () => {
    const { store, getSettings } = setup({
      getSettings: vi.fn(() => Promise.resolve(result('dark', true)))
    })
    expect(getSettings).not.toHaveBeenCalled()
    await store.getState().load()
    expect(store.getState().settings).toEqual({ theme: 'dark', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'margin' })
    expect(store.getState().readOnly).toBe(true)
    expect(store.getState().loaded).toBe(true)
  })

  it('F005_store_loadFailureKeepsDefaults', async () => {
    const failure = Object.assign(new Error('secret-detail-text'), { name: 'SavedReadError' })
    const { store, warn } = setup({ getSettings: () => Promise.reject(failure) })
    await expect(store.getState().load()).resolves.toBeUndefined()
    expect(store.getState().settings).toEqual({ theme: 'light', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'margin' })
    expect(store.getState().readOnly).toBe(false)
    expect(store.getState().loaded).toBe(true)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0]?.[0])).toContain('SavedReadError')
  })

  it('F005_store_patchFailureKeepsChoice', async () => {
    const failure = Object.assign(new Error('refused'), { name: 'SavedPatchError' })
    const { store, warn } = setup({ patchSettings: () => Promise.reject(failure) })
    store.getState().setTheme('dark')
    expect(store.getState().settings.theme).toBe('dark')
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(1))
    await flush()
    expect(warn).toHaveBeenCalledTimes(1)
    const line = String(warn.mock.calls[0]?.[0])
    expect(line).toContain('SavedPatchError')
    expect(line).not.toContain('dark')
    expect(store.getState().settings.theme).toBe('dark')
  })

  it('F005_store_olderPatchResultIgnored', async () => {
    const first = deferred<SavedResult<Settings>>()
    const second = deferred<SavedResult<Settings>>()
    const answers = [first, second]
    const patchSettings = vi.fn<SettingsStoreDeps['patchSettings']>(
      () => (answers.shift() ?? second).promise
    )
    const { store } = setup({ patchSettings })

    store.getState().setTheme('sepia')
    store.getState().setTheme('dark')
    expect(store.getState().settings.theme).toBe('dark')
    expect(patchSettings.mock.calls.map((call) => call[0])).toEqual([
      { theme: 'sepia' },
      { theme: 'dark' }
    ])

    second.resolve(result('dark'))
    await flush()
    first.resolve(result('sepia', true)) // the older answer arrives last
    await flush()
    expect(store.getState().settings.theme).toBe('dark')
    expect(store.getState().readOnly).toBe(false)
  })

  it('F005_store_readOnlyPatchKeepsChoiceAndFlag', async () => {
    const { store } = setup({ patchSettings: () => Promise.resolve(result('sepia', true)) })
    store.getState().setTheme('sepia')
    expect(store.getState().settings.theme).toBe('sepia')
    await vi.waitFor(() => expect(store.getState().readOnly).toBe(true))
    expect(store.getState().settings.theme).toBe('sepia')
  })
})

// F-022: the zoom and direction setters, and the shared change helper.
type Full = Settings

/** A fake main process: keeps the settings and merges every patch, like saved:patch does. */
function serverFake(initial: Partial<Full> = {}, readOnly = false) {
  let server: Full = { theme: 'light', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'margin', ...initial }
  const patchSettings = vi.fn<SettingsStoreDeps['patchSettings']>((changes) => {
    server = { ...server, ...changes }
    return Promise.resolve({ data: server, readOnly })
  })
  return { patchSettings, current: () => server }
}

describe('settings store setters (F-022)', () => {
  it('F022_AC2_setThemeStillPatchesAtOnce', async () => {
    const fake = serverFake()
    const { store } = setup({ patchSettings: fake.patchSettings })

    // A theme change and a zoom change started back to back: both survive.
    store.getState().setTheme('dark')
    expect(store.getState().settings.theme).toBe('dark')
    store.getState().setDefaultZoom('fit-width')
    expect(store.getState().settings).toMatchObject({ theme: 'dark', defaultZoom: 'fit-width' })
    expect(fake.patchSettings.mock.calls.map((call) => call[0])).toEqual([
      { theme: 'dark' },
      { defaultZoom: 'fit-width' }
    ])

    await flush()
    expect(store.getState().settings).toMatchObject({ theme: 'dark', defaultZoom: 'fit-width' })
    expect(fake.current()).toMatchObject({ theme: 'dark', defaultZoom: 'fit-width' })
  })

  it('F022_AC5_setDefaultZoomUpdatesThenPatches', async () => {
    const fake = serverFake()
    const { store } = setup({ patchSettings: fake.patchSettings })

    store.getState().setDefaultZoom('fit-width')
    // Synchronously, before the patch resolves: the store has changed; only this field is sent.
    expect(store.getState().settings.defaultZoom).toBe('fit-width')
    expect(fake.patchSettings).toHaveBeenCalledTimes(1)
    expect(fake.patchSettings).toHaveBeenCalledWith({ defaultZoom: 'fit-width' })
    await flush()
    expect(store.getState().settings.defaultZoom).toBe('fit-width')
    expect(store.getState().readOnly).toBe(false)
  })

  it('F022_AC5_setDefaultZoomSaveFailureKeepsValueAndWarnsOnce', async () => {
    const failure = Object.assign(new Error('disk full'), { name: 'SavedPatchError' })
    const { store, warn } = setup({ patchSettings: () => Promise.reject(failure) })

    store.getState().setDefaultZoom('fit-width')
    expect(store.getState().settings.defaultZoom).toBe('fit-width')
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(1))
    await flush()
    expect(warn).toHaveBeenCalledTimes(1)
    const line = String(warn.mock.calls[0]?.[0])
    expect(line).toContain('SavedPatchError')
    expect(line).not.toContain('fit-width')
    expect(store.getState().settings.defaultZoom).toBe('fit-width')
  })

  it('F022_AC3_setDefaultDirectionUpdatesThenPatches', async () => {
    const fake = serverFake()
    const { store } = setup({ patchSettings: fake.patchSettings })

    store.getState().setDefaultDirection('rtl')
    expect(store.getState().settings.defaultDirection).toBe('rtl')
    expect(fake.patchSettings).toHaveBeenCalledTimes(1)
    expect(fake.patchSettings).toHaveBeenCalledWith({ defaultDirection: 'rtl' })
    await flush()
    expect(store.getState().settings.defaultDirection).toBe('rtl')
    expect(store.getState().settings.theme).toBe('light')
  })

  it('F022_AC3_setDefaultDirectionSaveFailureKeepsValueAndWarnsOnce', async () => {
    const failure = Object.assign(new Error('disk full'), { name: 'SavedPatchError' })
    const { store, warn } = setup({ patchSettings: () => Promise.reject(failure) })

    store.getState().setDefaultDirection('rtl')
    expect(store.getState().settings.defaultDirection).toBe('rtl')
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(1))
    await flush()
    expect(warn).toHaveBeenCalledTimes(1)
    const line = String(warn.mock.calls[0]?.[0])
    expect(line).toContain('SavedPatchError')
    expect(line).not.toContain('rtl')
    expect(store.getState().settings.defaultDirection).toBe('rtl')
  })

  it('F022_AC3_newestDirectionChangeWinsEvenIfOlderAnswerArrivesLast', async () => {
    const first = deferred<SavedResult<Settings>>()
    const second = deferred<SavedResult<Settings>>()
    const answers = [first, second]
    const patchSettings = vi.fn<SettingsStoreDeps['patchSettings']>(
      () => (answers.shift() ?? second).promise
    )
    const { store } = setup({ patchSettings })
    const answer = (defaultDirection: Full['defaultDirection'], readOnly = false): SavedResult<Settings> => ({
      data: { theme: 'light', defaultZoom: 'fit-spread', defaultDirection, highlightColor: 'sunny', look: 'margin' },
      readOnly
    })

    store.getState().setDefaultDirection('rtl')
    store.getState().setDefaultDirection('ltr')
    expect(store.getState().settings.defaultDirection).toBe('ltr')

    second.resolve(answer('ltr'))
    await flush()
    first.resolve(answer('rtl', true)) // the older answer arrives last
    await flush()
    expect(store.getState().settings.defaultDirection).toBe('ltr')
    expect(store.getState().readOnly).toBe(false)
  })

  it('F022_AC6_readOnlyKeptAfterChange', async () => {
    const fake = serverFake({}, true)
    const { store } = setup({ patchSettings: fake.patchSettings })

    store.getState().setDefaultDirection('rtl')
    await vi.waitFor(() => expect(store.getState().readOnly).toBe(true))
    expect(store.getState().settings.defaultDirection).toBe('rtl')

    store.getState().setDefaultZoom('fit-width')
    await flush()
    expect(store.getState().settings).toMatchObject({ defaultDirection: 'rtl', defaultZoom: 'fit-width' })
    expect(store.getState().readOnly).toBe(true)
  })
})

describe('settings store (F-016)', () => {
  it('F016_AC1_setHighlightColorSaves', async () => {
    const { store, patchSettings } = setup()
    expect(store.getState().settings.highlightColor).toBe('sunny')

    store.getState().setHighlightColor('mint')
    // at once, before main answers
    expect(store.getState().settings.highlightColor).toBe('mint')
    expect(patchSettings).toHaveBeenCalledTimes(1)
    expect(patchSettings).toHaveBeenCalledWith({ highlightColor: 'mint' })
    await flush()
    // the other settings are untouched
    expect(store.getState().settings.theme).toBe('light')
    expect(store.getState().settings.defaultZoom).toBe('fit-spread')

    store.getState().setHighlightColor('lavender')
    expect(store.getState().settings.highlightColor).toBe('lavender')
    expect(patchSettings).toHaveBeenLastCalledWith({ highlightColor: 'lavender' })
  })
})

describe('settings store look (F-033)', () => {
  // Catches: a setLook that waits for main before the store changes (no instant data-look), one
  // that patches more than { look }, or one that never patches (the choice is lost on restart).
  it('F033_AC2_setLookAppliesAtOnceThenPatchesLookOnly', async () => {
    const fake = serverFake()
    const { store } = setup({ patchSettings: fake.patchSettings })
    expect(store.getState().settings.look).toBe('margin')

    store.getState().setLook(OTHER_LOOK)
    expect(store.getState().settings.look).toBe(OTHER_LOOK)
    expect(fake.patchSettings).toHaveBeenCalledTimes(1)
    expect(fake.patchSettings).toHaveBeenCalledWith({ look: OTHER_LOOK })
    await flush()
    expect(store.getState().settings.look).toBe(OTHER_LOOK)
    expect(fake.current().look).toBe(OTHER_LOOK)

    store.getState().setLook('margin')
    expect(store.getState().settings.look).toBe('margin')
    expect(fake.patchSettings).toHaveBeenLastCalledWith({ look: 'margin' })
    // The other settings are not touched by the look change.
    expect(store.getState().settings).toMatchObject({ theme: 'light', defaultZoom: 'fit-spread' })
  })
})

describe('settings store: evening theme (F-043)', () => {
  const NIGHT = { theme: 'light', eveningTheme: 'dark', eveningFrom: '20:00', eveningTo: '07:00' } as const
  const m = (hours: number, minutes = 0): number => hours * 60 + minutes

  /** A store whose settings are Light with evening Dark 20:00-07:00, and a patch that echoes the changes. */
  function evening() {
    const saved: Settings = { ...result('light').data, ...NIGHT }
    const patchSettings = vi.fn<SettingsStoreDeps['patchSettings']>((changes) => {
      Object.assign(saved, changes)
      return Promise.resolve({ data: { ...saved }, readOnly: false })
    })
    const { store, warn } = setup({ patchSettings })
    store.setState({ settings: { ...saved } })
    return { store, patchSettings, warn }
  }

  // Catches: a pick in the evening that saves settings.theme (the daytime theme changes), one that
  // is not shown, an override that survives a boundary (either direction), one that is cleared by
  // every check (not only at a boundary), a setter that keeps the override, a Settings -> Theme
  // change that drops the override, and a daytime pick that is only an override (never saved).
  it('F043_AC3_overrideRules', async () => {
    const { store, patchSettings } = evening()
    const state = () => store.getState()

    // Defaults for a settings object without the fields.
    expect(eveningOf(result('light').data)).toEqual({ theme: 'off', from: '20:00', to: '07:00' })
    expect(state().themeOverride).toBeNull()

    // Evening, Dark shown; a pick is an override: nothing is saved, settings.theme stays Light.
    state().checkClock(m(21))
    expect(eveningActiveOf(state())).toBe(true)
    expect(shownThemeOf(state())).toBe('dark')
    state().pickTheme('sepia')
    expect(patchSettings).not.toHaveBeenCalled()
    expect(state().themeOverride).toBe('sepia')
    expect(state().settings.theme).toBe('light')
    expect(shownThemeOf(state())).toBe('sepia')

    // Later checks in the same evening keep it (also across midnight).
    state().checkClock(m(21, 1))
    state().checkClock(m(23, 59))
    state().checkClock(m(0, 0))
    state().checkClock(m(6, 59))
    expect(shownThemeOf(state())).toBe('sepia')
    expect(state().minutesOfDay).toBe(m(6, 59))

    // The evening ends: the override is gone, Light is shown.
    state().checkClock(m(7))
    expect(state().themeOverride).toBeNull()
    expect(eveningActiveOf(state())).toBe(false)
    expect(shownThemeOf(state())).toBe('light')

    // The next evening starts: Dark, not the old pick.
    state().checkClock(m(20))
    expect(shownThemeOf(state())).toBe('dark')

    // An override set in the daytime by other means is cleared when the evening starts.
    state().checkClock(m(12))
    store.setState({ themeOverride: 'sepia' })
    state().checkClock(m(20))
    expect(state().themeOverride).toBeNull()
    expect(shownThemeOf(state())).toBe('dark')

    // Settings -> Theme (setTheme) saves settings.theme and leaves the override alone.
    state().pickTheme('sepia')
    state().setTheme('dark')
    expect(patchSettings).toHaveBeenLastCalledWith({ theme: 'dark' })
    expect(state().themeOverride).toBe('sepia')
    expect(shownThemeOf(state())).toBe('sepia')
    state().setTheme('light')

    // Each of the three evening setters clears the override, and saves its own field.
    const setters: Array<[string, () => void, Record<string, string>]> = [
      ['setEveningTheme', () => state().setEveningTheme('sepia'), { eveningTheme: 'sepia' }],
      ['setEveningFrom', () => state().setEveningFrom('19:30'), { eveningFrom: '19:30' }],
      ['setEveningTo', () => state().setEveningTo('08:15'), { eveningTo: '08:15' }]
    ]
    for (const [name, call, patch] of setters) {
      state().checkClock(m(21))
      state().pickTheme('light')
      expect(state().themeOverride, `${name}: override before`).toBe('light')
      patchSettings.mockClear()
      call()
      expect(state().themeOverride, `${name}: override after`).toBeNull()
      expect(patchSettings, name).toHaveBeenCalledTimes(1)
      expect(patchSettings, name).toHaveBeenCalledWith(patch)
    }
    await flush()

    // Daytime: a pick is saved as settings.theme, as before, and no override is kept.
    store.setState({ settings: { ...state().settings, ...NIGHT }, themeOverride: null })
    state().checkClock(m(12))
    patchSettings.mockClear()
    state().pickTheme('sepia')
    expect(patchSettings).toHaveBeenCalledTimes(1)
    expect(patchSettings).toHaveBeenCalledWith({ theme: 'sepia' })
    expect(state().themeOverride).toBeNull()
    expect(state().settings.theme).toBe('sepia')
    expect(shownThemeOf(state())).toBe('sepia')
  })

  // Catches: a pick that survives a sleep from one evening into the next, because both checks
  // say "evening"; and one that is dropped by a long sleep inside the same evening.
  it('F043_AC3_overrideClearedAfterSleepingThroughADaytime', () => {
    const at = (day: number, hours: number, minutes = 0): Date => new Date(2026, 0, day, hours, minutes)
    const cases: Array<[string, Date, Date, Theme]> = [
      ['same evening, across midnight', at(5, 21), at(6, 6, 59), 'sepia'],
      ['next evening, earlier clock time', at(5, 23), at(6, 20, 30), 'dark'],
      ['next evening, later clock time', at(5, 21), at(6, 22), 'dark'],
      ['exactly one day later', at(5, 21), at(6, 21), 'dark'],
      ['several days later', at(5, 21), at(9, 21, 5), 'dark']
    ]
    for (const [name, before, after, shown] of cases) {
      const { store } = evening()
      let now = before
      let wake = (): void => {}
      const stop = startThemeSync(store, { dataset: {} }, () => () => {}, {
        now: () => now,
        every: () => () => {},
        listen: (onWake) => {
          wake = onWake
          return () => {}
        }
      })
      store.getState().pickTheme('sepia')
      now = after
      wake()
      expect(shownThemeOf(store.getState()), name).toBe(shown)
      stop()
    }
  })
})
