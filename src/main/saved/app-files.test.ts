import { describe, expect, it, vi } from 'vitest'
import { createAppSavedFiles } from './app-files'

/** A storage over a plain object: `stored` is what settings.json holds when it is loaded. */
async function settingsWith(stored: Record<string, unknown>, testMode: boolean) {
  const save = vi.fn<(name: string, data: object) => Promise<void>>(() => Promise.resolve())
  const storage = {
    load: vi.fn((name: string) =>
      Promise.resolve({ data: structuredClone(name === 'settings' ? stored : {}), readOnly: false })
    ),
    save
  }
  const files = createAppSavedFiles({
    storage: storage as never,
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    testMode
  })
  await files.settings.load()
  return { settings: files.settings, save }
}

describe('settings.json: highlightColor (F-016)', () => {
  it('F016_AC1_highlightColorFieldDefaultAndInvalid', async () => {
    for (const testMode of [false, true]) {
      const label = testMode ? 'test mode' : 'normal'
      // default: Sunny
      const fresh = await settingsWith({}, testMode)
      expect(fresh.settings.get().data, label).toMatchObject({ highlightColor: 'sunny' })

      // every valid stored value is kept
      for (const color of ['sunny', 'mint', 'sky', 'pink', 'lavender']) {
        const valid = await settingsWith({ highlightColor: color }, testMode)
        expect(valid.settings.get().data, `${label} ${color}`).toMatchObject({ highlightColor: color })
      }

      // anything else falls back to Sunny
      for (const bad of ['red', 'Sunny', '', 3, null, ['mint']]) {
        const odd = await settingsWith({ highlightColor: bad }, testMode)
        expect(odd.settings.get().data, `${label} ${JSON.stringify(bad)}`).toMatchObject({
          highlightColor: 'sunny'
        })
      }

      // the renderer sees and may write it
      const writable = await settingsWith({}, testMode)
      expect(writable.settings.rendererFields, label).toContain('highlightColor')
      await writable.settings.patch({ highlightColor: 'pink' })
      expect(writable.settings.get().data, label).toMatchObject({ highlightColor: 'pink' })
      expect(writable.save).toHaveBeenCalledTimes(1)
      expect(writable.save.mock.calls[0]?.[1], label).toMatchObject({ highlightColor: 'pink' })
    }
  })
})

describe('settings.json: ocr (F-020)', () => {
  // F-019 shipped with Off; F-020 returns the default to Automatically. A stored "off" is kept
  // (Fable's decision 1: it can't be told from a choice).
  it('F020_ocrDefaultAutoStoredOffKept', async () => {
    for (const testMode of [false, true]) {
      const label = testMode ? 'test mode' : 'normal'
      const fresh = await settingsWith({}, testMode)
      expect(fresh.settings.get().data, `${label}: no ocr in the file`).toMatchObject({ ocr: 'auto' })

      const off = await settingsWith({ ocr: 'off' }, testMode)
      expect(off.settings.get().data, `${label}: a stored off`).toMatchObject({ ocr: 'off' })
      const auto = await settingsWith({ ocr: 'auto' }, testMode)
      expect(auto.settings.get().data, `${label}: a stored auto`).toMatchObject({ ocr: 'auto' })

      for (const bad of ['Off', 'on', '', 3, null, true, ['off']]) {
        const odd = await settingsWith({ ocr: bad }, testMode)
        expect(odd.settings.get().data, `${label}: ${JSON.stringify(bad)}`).toMatchObject({ ocr: 'auto' })
      }
    }
  })
})

describe('settings.json: look (F-033)', () => {
  // Catches: a validator that accepts any string, a default other than margin (F-067), a field missing
  // from one of the two lists or from rendererFields, and a load that writes the file.
  it('F033_AC1_lookFieldDefaultsAndRejectsBadValues', async () => {
    for (const testMode of [false, true]) {
      const label = testMode ? 'test mode' : 'normal'
      const fresh = await settingsWith({}, testMode)
      expect(fresh.settings.get().data, `${label}: no look in the file`).toMatchObject({ look: 'margin' })
      expect(fresh.save, `${label}: load writes nothing`).not.toHaveBeenCalled()

      const margin = await settingsWith({ look: 'margin' }, testMode)
      expect(margin.settings.get().data, `${label}: margin kept`).toMatchObject({ look: 'margin' })

      for (const bad of ['zen', 'classic', 'japanese', 'Margin', '', 1, null, {}, ['margin'], true]) {
        const odd = await settingsWith({ look: bad, theme: 'dark', highlightColor: 'mint' }, testMode)
        expect(odd.settings.get().data, `${label}: ${JSON.stringify(bad)}`).toMatchObject({
          look: 'margin',
          theme: 'dark',
          highlightColor: 'mint'
        })
        expect(odd.save, `${label}: ${JSON.stringify(bad)} is not rewritten`).not.toHaveBeenCalled()
      }

      const writable = await settingsWith({}, testMode)
      expect(writable.settings.rendererFields, label).toContain('look')
      await writable.settings.patch({ look: 'margin' })
      expect(writable.settings.get().data, label).toMatchObject({ look: 'margin' })
      expect(writable.save).toHaveBeenCalledTimes(1)
      expect(writable.save.mock.calls[0]?.[1], label).toMatchObject({ look: 'margin' })
    }
  })

  // The reader's saved data. Catches: an old look that resets another field, one that drops a field
  // this version doesn't know, a load that rewrites the file, and a next save that keeps the old
  // look or loses a field.
  it('F067_AC2_storedOldLookKeepsEveryOtherField', async () => {
    const others = {
      theme: 'sepia',
      defaultZoom: 'fit-width',
      defaultDirection: 'rtl',
      highlightColor: 'mint',
      ocr: 'off',
      searchSite: 'duckduckgo',
      eveningTheme: 'dark',
      eveningFrom: '21:15',
      eveningTo: '06:45',
      marginNotes: true,
      libraryFolders: ['C:\\Books'],
      shelves: [{ id: '0b6f0f0e-6c55-4a53-9a53-0d1f5a2b7c11', name: 'Evening reading', books: [] }],
      zz: 7
    }
    for (const testMode of [false, true]) {
      // What the same file gives with a look that was always fine: the old look may differ in nothing.
      const expected = (await settingsWith({ look: 'margin', ...others }, testMode)).settings.get().data
      expect(expected).toMatchObject({ theme: 'sepia', defaultZoom: 'fit-width', ocr: 'off', marginNotes: true })
      for (const stored of [{ look: 'classic' }, { look: 'japanese' }, { look: 5 }, {}]) {
        const label = `${testMode ? 'test mode' : 'normal'}: ${JSON.stringify(stored)}`
        const old = await settingsWith({ ...stored, ...others }, testMode)
        expect(old.settings.get().data, label).toEqual(expected)
        expect(old.save, `${label}: the start writes nothing`).not.toHaveBeenCalled()

        await old.settings.patch({ theme: 'dark' })
        expect(old.save, label).toHaveBeenCalledTimes(1)
        expect(old.save.mock.calls[0]?.[1], label).toMatchObject({ ...others, look: 'margin', theme: 'dark' })
      }
    }
  })
})

describe('settings.json: searchSite (F-035)', () => {
  // Catches: a validator that accepts any string, a default other than google, a field missing
  // from one of the two lists or from rendererFields, and a load that rewrites the file.
  it('F035_AC4_searchSiteFieldFallsBackToGoogle', async () => {
    for (const testMode of [false, true]) {
      const label = testMode ? 'test mode' : 'normal'
      const fresh = await settingsWith({}, testMode)
      expect(fresh.settings.get().data, `${label}: no searchSite in the file`).toMatchObject({ searchSite: 'google' })
      expect(fresh.save, `${label}: load writes nothing`).not.toHaveBeenCalled()

      for (const site of ['google', 'duckduckgo', 'bing', 'wikipedia']) {
        const valid = await settingsWith({ searchSite: site }, testMode)
        expect(valid.settings.get().data, `${label}: ${site}`).toMatchObject({ searchSite: site })
      }

      for (const bad of ['yahoo', 'Google', 'DuckDuckGo', '', 5, null, {}, ['bing'], true]) {
        const odd = await settingsWith({ searchSite: bad, theme: 'dark' }, testMode)
        expect(odd.settings.get().data, `${label}: ${JSON.stringify(bad)}`).toMatchObject({
          searchSite: 'google',
          theme: 'dark'
        })
        expect(odd.save, `${label}: ${JSON.stringify(bad)} is not rewritten`).not.toHaveBeenCalled()
      }

      const writable = await settingsWith({}, testMode)
      expect(writable.settings.rendererFields, label).toContain('searchSite')
      await writable.settings.patch({ searchSite: 'wikipedia' })
      expect(writable.settings.get().data, label).toMatchObject({ searchSite: 'wikipedia' })
      expect(writable.save).toHaveBeenCalledTimes(1)
      expect(writable.save.mock.calls[0]?.[1], label).toMatchObject({ searchSite: 'wikipedia' })
    }
  })
})

describe('settings.json: evening theme (F-043)', () => {
  async function load(stored: Record<string, unknown>, testMode: boolean) {
    const save = vi.fn<(name: string, data: object) => Promise<void>>(() => Promise.resolve())
    const warn = vi.fn()
    const storage = {
      load: vi.fn((name: string) =>
        Promise.resolve({ data: structuredClone(name === 'settings' ? stored : {}), readOnly: false })
      ),
      save
    }
    const files = createAppSavedFiles({
      storage: storage as never,
      log: { info: vi.fn(), warn, error: vi.fn() },
      testMode
    })
    await files.settings.load()
    return { settings: files.settings, save, warn }
  }

  // Catches: a missing default, a validator that accepts any string ("purple", "25:99"), a field
  // missing from one of the two lists or from rendererFields, a bad value that takes the other
  // settings down with it, a log line that holds the bad value, and a load that rewrites the file.
  it('F043_AC6_savedFieldsDefaultAndRejectBadPatch', async () => {
    for (const testMode of [false, true]) {
      const label = testMode ? 'test mode' : 'normal'

      const fresh = await load({}, testMode)
      expect(fresh.settings.get().data, `${label}: defaults`).toMatchObject({
        eveningTheme: 'off',
        eveningFrom: '20:00',
        eveningTo: '07:00'
      })
      expect(fresh.save, `${label}: load writes nothing`).not.toHaveBeenCalled()
      expect(fresh.warn, `${label}: nothing to log`).not.toHaveBeenCalled()

      const valid = await load({ eveningTheme: 'sepia', eveningFrom: '00:00', eveningTo: '23:59' }, testMode)
      expect(valid.settings.get().data, `${label}: valid values kept`).toMatchObject({
        eveningTheme: 'sepia',
        eveningFrom: '00:00',
        eveningTo: '23:59'
      })

      // Bad stored values: that field alone gets its default; the others are used as saved.
      const odd = await load(
        { theme: 'dark', highlightColor: 'mint', eveningTheme: 'purple', eveningFrom: '25:99', eveningTo: '06:30' },
        testMode
      )
      expect(odd.settings.get().data, `${label}: bad values`).toMatchObject({
        theme: 'dark',
        highlightColor: 'mint',
        eveningTheme: 'off',
        eveningFrom: '20:00',
        eveningTo: '06:30'
      })
      expect(odd.save, `${label}: bad values are not rewritten`).not.toHaveBeenCalled()
      const lines = odd.warn.mock.calls.map((call) => String(call[0]))
      expect(lines, `${label}: one line per bad field`).toHaveLength(2)
      expect(lines.filter((line) => line.includes('eveningTheme')), label).toHaveLength(1)
      expect(lines.filter((line) => line.includes('eveningFrom')), label).toHaveLength(1)
      for (const line of lines) {
        expect(line, label).not.toContain('purple')
        expect(line, label).not.toContain('25:99')
      }
      for (const [field, bad] of [
        ['eveningFrom', '7:00'],
        ['eveningTo', '07:00:00'],
        ['eveningTheme', 'light'],
        ['eveningTo', 700]
      ] as const) {
        const one = await load({ [field]: bad }, testMode)
        expect(one.warn, `${label}: ${field} ${String(bad)}`).toHaveBeenCalledTimes(1)
      }

      // The renderer sees and writes all three; main refuses a bad value and changes nothing.
      const writable = await load({}, testMode)
      for (const field of ['eveningTheme', 'eveningFrom', 'eveningTo']) {
        expect(writable.settings.rendererFields, `${label}: ${field}`).toContain(field)
      }
      await writable.settings.patch({ eveningTheme: 'dark', eveningFrom: '21:15', eveningTo: '06:45' })
      expect(writable.settings.get().data, label).toMatchObject({
        eveningTheme: 'dark',
        eveningFrom: '21:15',
        eveningTo: '06:45'
      })
      expect(writable.save).toHaveBeenCalledTimes(1)
      expect(writable.save.mock.calls[0]?.[1], label).toMatchObject({
        eveningTheme: 'dark',
        eveningFrom: '21:15',
        eveningTo: '06:45'
      })
      for (const bad of [{ eveningTheme: 'light' }, { eveningTheme: 'purple' }, { eveningFrom: '25:99' }, { eveningTo: '7:00' }, { eveningTo: 700 }]) {
        await expect(writable.settings.patch(bad as never), `${label}: ${JSON.stringify(bad)}`).rejects.toThrow(/invalid-value/)
      }
      expect(writable.save, `${label}: nothing written for a bad patch`).toHaveBeenCalledTimes(1)
      expect(writable.settings.get().data, label).toMatchObject({ eveningTheme: 'dark', eveningFrom: '21:15', eveningTo: '06:45' })
    }
  })
})

describe('settings.json: marginNotes (F-065)', () => {
  // Catches: a default of true, a truthy string counted as on, a bad value taking the other fields
  // with it, and a field the renderer can't write (or one missing from a mode's list).
  it('F065_AC1_marginNotesField', async () => {
    for (const testMode of [false, true]) {
      const label = testMode ? 'test mode' : 'normal'
      const fresh = await settingsWith({}, testMode)
      expect(fresh.settings.get().data, label).toMatchObject({ marginNotes: false })
      for (const bad of ['yes', 'true', 1, null, []]) {
        const odd = await settingsWith({ marginNotes: bad, highlightColor: 'mint' }, testMode)
        expect(odd.settings.get().data, `${label} ${JSON.stringify(bad)}`).toMatchObject({
          marginNotes: false,
          highlightColor: 'mint'
        })
      }
      const on = await settingsWith({ marginNotes: true }, testMode)
      expect(on.settings.get().data, label).toMatchObject({ marginNotes: true })
      expect(on.save, `${label}: a load writes nothing`).not.toHaveBeenCalled()

      const writable = await settingsWith({}, testMode)
      expect(writable.settings.rendererFields, label).toContain('marginNotes')
      await writable.settings.patch({ marginNotes: true })
      expect(writable.settings.get().data, label).toMatchObject({ marginNotes: true })
      expect(writable.save.mock.calls[0]?.[1], label).toMatchObject({ marginNotes: true })
    }
  })
})

describe('settings.json: fields after the old looks left (F-068)', () => {
  // Catches: a field removed, renamed or added with the old looks, or a default that moved.
  it('F068_AC3_savedFieldsUnchanged', async () => {
    const fresh = await settingsWith({}, false)
    expect(fresh.settings.get().data).toStrictEqual({
      theme: 'light',
      look: 'margin',
      defaultZoom: 'fit-spread',
      defaultDirection: 'ltr',
      highlightColor: 'sunny',
      ocr: 'auto',
      searchSite: 'google',
      eveningTheme: 'off',
      eveningFrom: '20:00',
      eveningTo: '07:00',
      marginNotes: false,
      libraryFolders: [],
      shelves: []
    })
    expect(fresh.save).not.toHaveBeenCalled()
  })
})
