import { describe, expect, it, vi } from 'vitest'
import type { SavedResult, Settings } from '../../../shared/ipc'
import { createSettingsStore, type SettingsStoreDeps } from './settings-store'

const result = (theme: Settings['theme'], readOnly = false): SavedResult<Settings> => ({
  data: { theme, defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'classic' },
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
    expect(store.getState().settings).toEqual({ theme: 'light', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'classic' })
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
    expect(store.getState().settings).toEqual({ theme: 'dark', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'classic' })
    expect(store.getState().readOnly).toBe(true)
    expect(store.getState().loaded).toBe(true)
  })

  it('F005_store_loadFailureKeepsDefaults', async () => {
    const failure = Object.assign(new Error('secret-detail-text'), { name: 'SavedReadError' })
    const { store, warn } = setup({ getSettings: () => Promise.reject(failure) })
    await expect(store.getState().load()).resolves.toBeUndefined()
    expect(store.getState().settings).toEqual({ theme: 'light', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'classic' })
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
  let server: Full = { theme: 'light', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', look: 'classic', ...initial }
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
      data: { theme: 'light', defaultZoom: 'fit-spread', defaultDirection, highlightColor: 'sunny', look: 'classic' },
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
    expect(store.getState().settings.look).toBe('classic')

    store.getState().setLook('japanese')
    expect(store.getState().settings.look).toBe('japanese')
    expect(fake.patchSettings).toHaveBeenCalledTimes(1)
    expect(fake.patchSettings).toHaveBeenCalledWith({ look: 'japanese' })
    await flush()
    expect(store.getState().settings.look).toBe('japanese')
    expect(fake.current().look).toBe('japanese')

    store.getState().setLook('classic')
    expect(store.getState().settings.look).toBe('classic')
    expect(fake.patchSettings).toHaveBeenLastCalledWith({ look: 'classic' })
    // The other settings are not touched by the look change.
    expect(store.getState().settings).toMatchObject({ theme: 'light', defaultZoom: 'fit-spread' })
  })
})
