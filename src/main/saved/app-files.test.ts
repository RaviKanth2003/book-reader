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
  // Catches: a validator that accepts any string, a default of japanese, a field missing from
  // one of the two lists or from rendererFields, and a load that writes the file.
  it('F033_AC1_lookFieldDefaultsAndRejectsBadValues', async () => {
    for (const testMode of [false, true]) {
      const label = testMode ? 'test mode' : 'normal'
      const fresh = await settingsWith({}, testMode)
      expect(fresh.settings.get().data, `${label}: no look in the file`).toMatchObject({ look: 'classic' })
      expect(fresh.save, `${label}: load writes nothing`).not.toHaveBeenCalled()

      const japanese = await settingsWith({ look: 'japanese' }, testMode)
      expect(japanese.settings.get().data, `${label}: japanese kept`).toMatchObject({ look: 'japanese' })
      const classic = await settingsWith({ look: 'classic' }, testMode)
      expect(classic.settings.get().data, `${label}: classic kept`).toMatchObject({ look: 'classic' })

      for (const bad of ['zen', 'Japanese', '', 1, null, {}, ['japanese'], true]) {
        const odd = await settingsWith({ look: bad, theme: 'dark', highlightColor: 'mint' }, testMode)
        expect(odd.settings.get().data, `${label}: ${JSON.stringify(bad)}`).toMatchObject({
          look: 'classic',
          theme: 'dark',
          highlightColor: 'mint'
        })
        expect(odd.save, `${label}: ${JSON.stringify(bad)} is not rewritten`).not.toHaveBeenCalled()
      }

      const writable = await settingsWith({}, testMode)
      expect(writable.settings.rendererFields, label).toContain('look')
      await writable.settings.patch({ look: 'japanese' })
      expect(writable.settings.get().data, label).toMatchObject({ look: 'japanese' })
      expect(writable.save).toHaveBeenCalledTimes(1)
      expect(writable.save.mock.calls[0]?.[1], label).toMatchObject({ look: 'japanese' })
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
