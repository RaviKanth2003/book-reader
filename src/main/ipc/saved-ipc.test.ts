import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createBookAccess } from '../book-access'
import { createAppSavedFiles, type AppSavedFiles } from '../saved/app-files'
import { lastBookPathCheck } from '../saved/last-book'
import { savedGet, savedPatch, savedPatchSync, type SavedIpcDeps } from './saved-ipc'

const WINDOW = { x: 10, y: 20, width: 900, height: 600, maximized: false }

let stored: Record<string, Record<string, unknown>>
let save: ReturnType<typeof vi.fn<(name: string, data: object) => Promise<void>>>
let warn: ReturnType<typeof vi.fn<(message: string) => void>>
let files: AppSavedFiles
let deps: SavedIpcDeps

beforeEach(async () => {
  stored = {
    settings: { testA: 'a-stored', mystery: 7 },
    session: { window: WINDOW, secretField: 'hidden' }
  }
  save = vi.fn<(name: string, data: object) => Promise<void>>(() => Promise.resolve())
  warn = vi.fn<(message: string) => void>()
  const storage = {
    load: vi.fn((name: string) =>
      Promise.resolve({ data: structuredClone(stored[name] ?? {}), readOnly: false })
    ),
    save
  }
  // testMode: true, so `settings` has the test fields testA and testB.
  files = createAppSavedFiles({
    storage: storage as never,
    log: { info: vi.fn(), warn, error: vi.fn() },
    testMode: true
  })
  await Promise.all([files.settings.load(), files.session.load()])
  deps = { files, log: { warn } }
})

describe('savedPatch rejections', () => {
  const rejected: Array<{ label: string; file: unknown; changes: unknown; value?: string }> = [
    { label: 'an unknown file', file: 'highlights', changes: { testA: 'x' } },
    { label: 'a file that is not a string', file: { toString: () => 'settings' }, changes: {} },
    { label: 'null', file: 'settings', changes: null },
    { label: 'an array', file: 'settings', changes: ['testA'] },
    { label: 'a string', file: 'settings', changes: 'testA' },
    {
      label: 'window from the renderer',
      file: 'session',
      changes: { window: { ...WINDOW, x: 777 } },
      value: '777'
    },
    {
      label: 'an unknown field',
      file: 'settings',
      changes: { mystery: 'SECRET-VALUE-1' },
      value: 'SECRET-VALUE-1'
    },
    { label: 'an invalid value', file: 'settings', changes: { testA: 424242 }, value: '424242' },
    {
      label: 'a valid field next to an invalid one',
      file: 'settings',
      changes: { testA: 'ok', testB: 424242 },
      value: '424242'
    }
  ]

  it.each(rejected)('F023_AC3_ipcRejectsBadInputChangesNothing: $label', async (c) => {
    const settingsBefore = files.settings.get()
    const sessionBefore = files.session.get()
    const viewBefore = savedGet(deps, 'settings')

    await expect(savedPatch(deps, c.file, c.changes)).rejects.toBeInstanceOf(Error)

    expect(files.settings.get()).toEqual(settingsBefore)
    expect(files.session.get()).toEqual(sessionBefore)
    expect(savedGet(deps, 'settings')).toEqual(viewBefore)
    expect(save).not.toHaveBeenCalled()
    // One log line; for a known file it names the file, and it never holds the value.
    expect(warn).toHaveBeenCalledTimes(1)
    const line = String(warn.mock.calls[0]?.[0])
    if (typeof c.file === 'string' && (c.file === 'settings' || c.file === 'session')) {
      expect(line).toContain(c.file)
    }
    if (c.value !== undefined) expect(line).not.toContain(c.value)
  })

  it('F023_AC3_ipcRejectsWhenTheExtraCheckRefuses', async () => {
    const checkValue = vi.fn((file: string, field: string) =>
      file === 'settings' && field === 'testA' ? 'not-allowed-here' : null
    )
    const strict: SavedIpcDeps = { ...deps, checkValue }

    await expect(savedPatch(strict, 'settings', { testA: 'x' })).rejects.toBeInstanceOf(Error)

    expect(checkValue).toHaveBeenCalledWith('settings', 'testA', 'x')
    expect(files.settings.get().data).toMatchObject({ testA: 'a-stored' })
    expect(save).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledTimes(1)
  })
})

describe('the renderer views', () => {
  it('F023_AC3_ipcViewsHideMainOnlyAndUnknownFields', async () => {
    // session: `window` is main-only, so the view holds `lastBook` only (F-026); unknown stored
    // fields never show.
    expect(savedGet(deps, 'session')).toEqual({ data: { lastBook: null }, readOnly: false })
    const settings = savedGet(deps, 'settings')
    expect(settings).toEqual({ data: { testA: 'a-stored', testB: '', theme: 'light', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', ocr: 'auto', look: 'margin', searchSite: 'google', eveningTheme: 'off', eveningFrom: '20:00', eveningTo: '07:00', marginNotes: false }, readOnly: false })
    expect(JSON.stringify(settings)).not.toContain('mystery')

    // A valid patch returns only the renderer fields.
    const patched = await savedPatch(deps, 'settings', { testB: 'b' })
    expect(patched).toEqual({ data: { testA: 'a-stored', testB: 'b', theme: 'light', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', ocr: 'auto', look: 'margin', searchSite: 'google', eveningTheme: 'off', eveningFrom: '20:00', eveningTo: '07:00', marginNotes: false }, readOnly: false })
    expect(save).toHaveBeenCalledTimes(1)
    // The unknown field is still written back, though the page never sees it.
    expect(save.mock.calls[0]?.[1]).toMatchObject({ mystery: 7, testB: 'b' })

    // An unknown file name on get throws.
    expect(() => savedGet(deps, 'highlights')).toThrow(Error)
    expect(() => savedGet(deps, 42)).toThrow(Error)
  })

  it('F023_AC3_ipcEmptyPatchReturnsViewWithoutSaving', async () => {
    const result = await savedPatch(deps, 'settings', {})
    expect(result).toEqual({ data: { testA: 'a-stored', testB: '', theme: 'light', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', ocr: 'auto', look: 'margin', searchSite: 'google', eveningTheme: 'off', eveningFrom: '20:00', eveningTo: '07:00', marginNotes: false }, readOnly: false })
    expect(save).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })
})

describe('look through saved:patch (F-067)', () => {
  // Catches: a patch that still accepts an old look (in memory or on disk), one that applies the
  // valid half of a mixed patch, and a log line that holds the value.
  it('F067_AC4_oldLookPatchRefused', async () => {
    const before = savedGet(deps, 'settings')
    for (const changes of [{ look: 'classic' }, { look: 'japanese' }, { look: 'classic', theme: 'dark' }]) {
      warn.mockClear()
      await expect(savedPatch(deps, 'settings', changes), changes.look).rejects.toBeInstanceOf(Error)
      expect(savedGet(deps, 'settings'), changes.look).toEqual(before)
      expect(save, changes.look).not.toHaveBeenCalled()
      expect(warn, changes.look).toHaveBeenCalledTimes(1)
      expect(String(warn.mock.calls[0]?.[0])).not.toContain(changes.look)
    }
    expect(before.data).toMatchObject({ look: 'margin' })
  })
})

describe('theme through saved:patch (F-005)', () => {
  it('F005_AC2_ipcPatchesThemeAndRejectsInvalid', async () => {
    const patched = await savedPatch(deps, 'settings', { theme: 'sepia' })
    expect(patched).toEqual({ data: { testA: 'a-stored', testB: '', theme: 'sepia', defaultZoom: 'fit-spread', defaultDirection: 'ltr', highlightColor: 'sunny', ocr: 'auto', look: 'margin', searchSite: 'google', eveningTheme: 'off', eveningFrom: '20:00', eveningTo: '07:00', marginNotes: false }, readOnly: false })
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0]?.[1]).toMatchObject({ theme: 'sepia', mystery: 7 })

    for (const bad of ['purple', 'Dark', '', 7, null]) {
      save.mockClear()
      warn.mockClear()
      await expect(savedPatch(deps, 'settings', { theme: bad })).rejects.toBeInstanceOf(Error)
      expect(savedGet(deps, 'settings').data.theme).toBe('sepia')
      expect(save).not.toHaveBeenCalled()
      expect(warn).toHaveBeenCalledTimes(1)
      const line = String(warn.mock.calls[0]?.[0])
      expect(line).toContain('settings')
      if (typeof bad === 'string' && bad !== '') expect(line).not.toContain(bad)
    }
  })

  it('F005_AC2_invalidStoredThemeFallsBackToLight', async () => {
    stored['settings'] = { theme: 'purple', testA: 'kept' }
    await files.settings.load()
    expect(files.settings.get().data).toMatchObject({ theme: 'light', testA: 'kept' })
    expect(savedGet(deps, 'settings').data.theme).toBe('light')
  })
})

describe('lastBook through saved:patch (F-026)', () => {
  const CHOSEN = 'C:\\Books\\Chosen Secret Title.pdf'
  const STRANGER = 'C:\\Books\\Stranger Secret Title.pdf'
  const lastBook = (path: string) => ({
    path,
    page: 40,
    pageCount: 65,
    fingerprint: 'fp-1',
    fileSize: 1234
  })
  const guarded = (): SavedIpcDeps => {
    const access = createBookAccess()
    access.allow(CHOSEN)
    return { ...deps, checkValue: lastBookPathCheck(access) }
  }

  it('F026_patchRejectsUnchosenLastBookPath', async () => {
    const strict = guarded()
    const sessionBefore = files.session.get()

    await expect(savedPatch(strict, 'session', { lastBook: lastBook(STRANGER) })).rejects.toBeInstanceOf(Error)

    expect(files.session.get()).toEqual(sessionBefore)
    expect(save).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledTimes(1)
    const line = String(warn.mock.calls[0]?.[0])
    expect(line).toContain('lastBook')
    expect(line).not.toContain('Stranger')
    expect(line).not.toContain('Books')
  })

  it('F026_patchAcceptsChosenLastBookPath', async () => {
    const strict = guarded()

    const result = await savedPatch(strict, 'session', { lastBook: lastBook(CHOSEN) })

    expect(result).toEqual({ data: { lastBook: lastBook(CHOSEN) }, readOnly: false })
    expect(save).toHaveBeenCalledTimes(1)
    expect(warn).not.toHaveBeenCalled()
    expect(savedGet(strict, 'session')).toEqual({
      data: { lastBook: lastBook(CHOSEN) },
      readOnly: false
    })
    // `window` stays main-only and is still saved.
    expect(save.mock.calls[0]?.[1]).toMatchObject({ window: WINDOW, lastBook: lastBook(CHOSEN) })
  })
})

describe('savedPatchSync (the last save while the page unloads)', () => {
  const CHOSEN = 'C:\\Books\\Chosen Secret Title.pdf'
  const STRANGER = 'C:\\Books\\Stranger Secret Title.pdf'
  const lastBook = (path: string) => ({
    path,
    page: 40,
    pageCount: 65,
    fingerprint: 'fp-1',
    fileSize: 1234
  })
  const guarded = (): SavedIpcDeps => {
    const access = createBookAccess()
    access.allow(CHOSEN)
    return { ...deps, checkValue: lastBookPathCheck(access) }
  }
  const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

  it('F026_savedPatchSync_chosenPathChangesMemoryAtOnceAndSavesOnce', async () => {
    const strict = guarded()

    const result = savedPatchSync(strict, 'session', { lastBook: lastBook(CHOSEN) })

    // Nothing was awaited: memory already holds the change.
    expect(result).toEqual({ ok: true })
    expect(files.session.get().data).toMatchObject({ lastBook: lastBook(CHOSEN), window: WINDOW })
    await tick()
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0]?.[1]).toMatchObject({ lastBook: lastBook(CHOSEN), window: WINDOW })
    expect(warn).not.toHaveBeenCalled()
  })

  const refused: Array<{ label: string; file: unknown; changes: unknown; value?: string }> = [
    { label: 'an unknown file', file: 'highlights', changes: { lastBook: null } },
    { label: 'null', file: 'session', changes: null },
    { label: 'an array', file: 'session', changes: ['lastBook'] },
    { label: 'a string', file: 'session', changes: 'lastBook' },
    { label: 'window', file: 'session', changes: { window: { ...WINDOW, x: 777 } }, value: '777' },
    { label: 'an unknown field', file: 'session', changes: { mystery: 'SECRET-VALUE-2' }, value: 'SECRET-VALUE-2' },
    { label: 'an invalid value', file: 'session', changes: { lastBook: { ...lastBook(CHOSEN), page: 0 } }, value: 'Chosen' },
    { label: 'a path that was not chosen', file: 'session', changes: { lastBook: lastBook(STRANGER) }, value: 'Stranger' }
  ]
  it.each(refused)('F026_savedPatchSync_refusalChangesNothing: $label', async (c) => {
    const strict = guarded()
    const before = files.session.get()

    const result = savedPatchSync(strict, c.file, c.changes)

    expect(result.ok).toBe(false)
    expect(result.ok ? '' : result.error).toMatch(/\S/)
    expect(files.session.get()).toEqual(before)
    await tick()
    expect(save).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledTimes(1)
    const line = String(warn.mock.calls[0]?.[0])
    if (c.value !== undefined) expect(line).not.toContain(c.value)
    expect(line).not.toContain('Books')
  })

  it('F026_savedPatchSync_emptyObjectIsOkWithoutSaving', async () => {
    expect(savedPatchSync(guarded(), 'session', {})).toEqual({ ok: true })
    await tick()
    expect(save).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })

  it('F026_savedPatchSync_failedSaveIsOneWarnLine', async () => {
    const failing = {
      ...files.session,
      patch: vi.fn(() => Promise.reject(new TypeError(`disk full at ${CHOSEN}`)))
    }
    const base = guarded()
    const strict: SavedIpcDeps = { ...base, files: { ...base.files, session: failing as never } }

    expect(savedPatchSync(strict, 'session', { lastBook: lastBook(CHOSEN) })).toEqual({ ok: true })
    await tick()

    expect(failing.patch).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledTimes(1)
    const line = String(warn.mock.calls[0]?.[0])
    expect(line).toContain('TypeError')
    expect(line).not.toContain('Books')
    expect(line).not.toContain('disk full')
  })
})

describe('defaultDirection through saved:patch (F-022)', () => {
  it('F022_AC3_invalidDefaultDirectionRejected', async () => {
    // The default is 'ltr'.
    expect(savedGet(deps, 'settings').data).toMatchObject({ defaultDirection: 'ltr' })

    for (const bad of ['up', 'LTR', '', 7, null]) {
      save.mockClear()
      warn.mockClear()
      await expect(savedPatch(deps, 'settings', { defaultDirection: bad })).rejects.toBeInstanceOf(Error)
      expect(savedGet(deps, 'settings').data).toMatchObject({ defaultDirection: 'ltr' })
      expect(save).not.toHaveBeenCalled()
      expect(warn).toHaveBeenCalledTimes(1)
      const line = String(warn.mock.calls[0]?.[0])
      expect(line).toContain('settings')
      if (typeof bad === 'string' && bad !== '') expect(line).not.toContain(bad)
    }

    const patched = await savedPatch(deps, 'settings', { defaultDirection: 'rtl' })
    expect(patched.data).toMatchObject({ defaultDirection: 'rtl' })
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0]?.[1]).toMatchObject({ defaultDirection: 'rtl', mystery: 7 })
    expect(savedGet(deps, 'settings').data).toMatchObject({ defaultDirection: 'rtl' })
  })

  it('F022_AC3_invalidStoredDefaultDirectionFallsBackToLtr', async () => {
    stored['settings'] = { defaultDirection: 'sideways', testA: 'kept' }
    await files.settings.load()
    expect(savedGet(deps, 'settings').data).toMatchObject({ defaultDirection: 'ltr', testA: 'kept' })
  })
})

describe('F-012: afterPatch and the main-only recentBooks', () => {
  const CHOSEN = 'C:\\Books\\Chosen Secret Title.pdf'
  const STRANGER = 'C:\\Books\\Stranger Secret Title.pdf'
  const lastBook = (path: string) => ({ path, page: 40, pageCount: 65, fingerprint: 'fp-1', fileSize: 1234 })
  const guarded = (afterPatch: SavedIpcDeps['afterPatch']): SavedIpcDeps => {
    const access = createBookAccess()
    access.allow(CHOSEN)
    return { ...deps, checkValue: lastBookPathCheck(access), ...(afterPatch === undefined ? {} : { afterPatch }) }
  }
  const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

  it('F012_AC1_acceptedLastBookPatchCallsAfterPatch', async () => {
    const seenInMemory: unknown[] = []
    const afterPatch = vi.fn((...args: [string, Record<string, unknown>]) => {
      void args
      seenInMemory.push((files.session.get().data as { lastBook: unknown }).lastBook)
    })
    const strict = guarded(afterPatch)

    await savedPatch(strict, 'session', { lastBook: lastBook(CHOSEN) })
    expect(afterPatch).toHaveBeenCalledTimes(1)
    expect(afterPatch).toHaveBeenLastCalledWith('session', { lastBook: lastBook(CHOSEN) })
    // called after the change is applied in memory
    expect(seenInMemory).toEqual([lastBook(CHOSEN)])

    const second = { ...lastBook(CHOSEN), page: 41 }
    expect(savedPatchSync(strict, 'session', { lastBook: second })).toEqual({ ok: true })
    expect(afterPatch).toHaveBeenCalledTimes(2)
    expect(afterPatch).toHaveBeenLastCalledWith('session', { lastBook: second })
    expect(seenInMemory[1]).toEqual(second)
    await tick()

    // refused patches (both channels) never call it
    await expect(savedPatch(strict, 'session', { lastBook: lastBook(STRANGER) })).rejects.toBeInstanceOf(Error)
    expect(savedPatchSync(strict, 'session', { lastBook: lastBook(STRANGER) }).ok).toBe(false)
    await expect(savedPatch(strict, 'session', { lastBook: { ...lastBook(CHOSEN), page: 0 } })).rejects.toBeInstanceOf(Error)
    expect(afterPatch).toHaveBeenCalledTimes(2)

    // a throwing hook doesn't fail either patch; one warn line each, without the message
    const boom = vi.fn(() => {
      throw new TypeError(`boom at ${CHOSEN}`)
    })
    const throwing = guarded(boom)
    warn.mockClear()
    const result = await savedPatch(throwing, 'session', { lastBook: lastBook(CHOSEN) })
    expect(result.data).toEqual({ lastBook: lastBook(CHOSEN) })
    expect(warn).toHaveBeenCalledTimes(1)
    expect(savedPatchSync(throwing, 'session', { lastBook: second })).toEqual({ ok: true })
    expect(warn).toHaveBeenCalledTimes(2)
    await tick()
    expect(boom).toHaveBeenCalledTimes(2)
    for (const [line] of warn.mock.calls) expect(String(line)).not.toContain('Books')
  })

  it('F012_AC1_recentBooksIsNotWritableOrVisible', async () => {
    // main keeps the field with its default; the renderer can neither see nor write it
    expect((files.session.get().data as { recentBooks?: unknown }).recentBooks).toEqual([])
    expect(savedGet(deps, 'session')).toEqual({ data: { lastBook: null }, readOnly: false })
    expect(JSON.stringify(savedGet(deps, 'session'))).not.toContain('recentBooks')

    const before = files.session.get()
    const entries = [{ path: 'C:\\Books\\x.pdf', openedAt: '2026-11-20T10:00:00.000Z' }]
    await expect(savedPatch(deps, 'session', { recentBooks: entries })).rejects.toBeInstanceOf(Error)
    expect(savedPatchSync(deps, 'session', { recentBooks: entries }).ok).toBe(false)

    expect(files.session.get()).toEqual(before)
    expect(save).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledTimes(2)
    for (const [line] of warn.mock.calls) {
      expect(String(line)).toContain('recentBooks')
      expect(String(line)).toContain('not-writable')
      expect(String(line)).not.toContain('x.pdf')
    }
  })
})

describe('F-057 shelves in settings.json', () => {
  // Catches: `shelves` as a renderer field (the page could write any list), or not a saved field at all.
  it('F057_AC9_savedPatchRefusesShelves', async () => {
    const shelf = { id: '00000000-0000-4000-8000-000000000001', name: 'Java' }
    stored['settings'] = { shelves: [shelf] }
    const fresh = createAppSavedFiles({
      storage: { load: (name: string) => Promise.resolve({ data: structuredClone(stored[name] ?? {}), readOnly: false }), save } as never,
      log: { info: vi.fn(), warn, error: vi.fn() },
      testMode: false
    })
    await Promise.all([fresh.settings.load(), fresh.session.load()])
    const own: SavedIpcDeps = { files: fresh, log: { warn } }
    const shelves = (): unknown => (fresh.settings.get().data as unknown as { shelves?: unknown }).shelves
    expect(shelves()).toEqual([shelf])
    expect(savedGet(own, 'settings').data).not.toHaveProperty('shelves')

    await expect(savedPatch(own, 'settings', { shelves: [] })).rejects.toBeInstanceOf(Error)
    await expect(Promise.resolve().then(() => savedPatchSync(own, 'settings', { shelves: [] }))).resolves.toMatchObject({
      ok: false
    })
    expect(shelves()).toEqual([shelf])
    expect(save).not.toHaveBeenCalled()
  })
})
