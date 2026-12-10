// The reader's preferences from settings.json (F-005; F-006 and F-022 add their fields). A vanilla
// store, filled once before the app's first render, so code outside React (the theme sync, F-026's
// reopen) reads it directly.
//
//   load() ──► getSaved('settings') ──► settings + readOnly, loaded = true
//                                  └─► failure: one warn, defaults kept, loaded = true
//   setTheme(t) ──► state changes at once (the page repaints) ──► patchSaved('settings', { theme })
//                   (a newer setTheme drops an older answer: newest wins)
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { HighlightColor, OcrSetting, SavedResult, Settings } from '../../../shared/ipc'
import { DEFAULT_SEARCH_SITE, isSearchSite, type SearchSite } from '../../../shared/search-site'
import { DEFAULT_LOOK, DEFAULT_THEME, type Look, type Theme } from '../../../shared/themes'
import { DEFAULT_DIRECTION, type DefaultDirection } from '../../../shared/direction'
import { DEFAULT_ZOOM, type DefaultZoom } from '../../../shared/zoom'

export interface SettingsState {
  /** Starts as the three defaults (light, fit spread, left to right). */
  settings: Settings
  /** From the last get/patch result: a newer app's file, changes kept for this session (F-022 shows it). */
  readOnly: boolean
  loaded: boolean
  /** getSaved('settings') once. Never rejects: on failure → one warn (error name), defaults kept, loaded = true. */
  load(): Promise<void>
  /** Sets the theme at once, then patchSaved('settings', { theme }). */
  setTheme(theme: Theme): void
  /** F-033: the look (classic or japanese). */
  setLook(look: Look): void
  /** Same for `defaultZoom` (F-022). */
  setDefaultZoom(zoom: DefaultZoom): void
  /** Same for `defaultDirection` (F-022). */
  setDefaultDirection(direction: DefaultDirection): void
  /** F-016: the color the next highlight gets. */
  setHighlightColor(color: HighlightColor): void
  /** F-019: read scanned pages in the background ('auto') or not ('off'). */
  setOcr(ocr: OcrSetting): void
  /** F-035: the site "Search" opens. */
  setSearchSite(site: SearchSite): void
}

/** F-035: the `searchSite` setting; missing or unknown means Google. */
export const searchSiteOf = (settings: Settings): SearchSite =>
  isSearchSite(settings.searchSite) ? settings.searchSite : DEFAULT_SEARCH_SITE

/**
 * F-019: the `ocr` setting; a view without it (the store's defaults, before load) or with an unknown
 * value means 'auto' (the default again since F-020). A stored 'off' is kept.
 */
export const ocrSettingOf = (settings: Settings): OcrSetting => (settings.ocr === 'off' ? 'off' : 'auto')

export interface SettingsStoreDeps {
  getSettings(): Promise<SavedResult<Settings>>
  patchSettings(changes: Partial<Settings>): Promise<SavedResult<Settings>>
  /** Gets the error's name only, never a value. */
  warn(message: string): void
}

export type SettingsStore = StoreApi<SettingsState>

const errorName = (error: unknown): string => (error instanceof Error ? error.name : 'unknown')

export function createSettingsStore(deps: SettingsStoreDeps): SettingsStore {
  // Counts setting changes: a patch answer is kept only if no newer change started after it.
  let latestPatch = 0

  return createStore<SettingsState>()((set) => {
  /** Changes one setting at once, then saves it; the newest change wins; a failed save keeps the value. */
  const change = (changes: Partial<Settings>, what: string): void => {
    const patch = ++latestPatch
    set((state) => ({ settings: { ...state.settings, ...changes } }))
    deps.patchSettings(changes).then(
      (result) => {
        if (patch === latestPatch) set({ settings: result.data, readOnly: result.readOnly })
      },
      (error: unknown) => {
        // The chosen value stays for this session.
        deps.warn(`[settings] couldn't save the ${what}: ${errorName(error)}`)
      }
    )
  }

  return {
    settings: {
      theme: DEFAULT_THEME,
      look: DEFAULT_LOOK,
      defaultZoom: DEFAULT_ZOOM,
      defaultDirection: DEFAULT_DIRECTION,
      highlightColor: 'sunny'
    },
    readOnly: false,
    loaded: false,

    load: async () => {
      try {
        const result = await deps.getSettings()
        set({ settings: result.data, readOnly: result.readOnly, loaded: true })
      } catch (error) {
        deps.warn(`[settings] couldn't read the settings: ${errorName(error)}`)
        set({ loaded: true })
      }
    },

    setTheme: (theme) => change({ theme }, 'theme'),
    setLook: (look) => change({ look }, 'look'),
    setDefaultZoom: (defaultZoom) => change({ defaultZoom }, 'default zoom'),
    setDefaultDirection: (defaultDirection) => change({ defaultDirection }, 'default reading direction'),
    setHighlightColor: (highlightColor) => change({ highlightColor }, 'highlight color'),
    setOcr: (ocr) => change({ ocr }, 'scanned pages setting'),
    setSearchSite: (searchSite) => change({ searchSite }, 'search site')
  }
})
}
