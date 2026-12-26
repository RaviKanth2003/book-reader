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
import {
  DEFAULT_EVENING_FROM,
  DEFAULT_EVENING_THEME,
  DEFAULT_EVENING_TO,
  DEFAULT_LOOK,
  DEFAULT_THEME,
  isClockTime,
  isEvening,
  isEveningTheme,
  minutesOf,
  shownTheme,
  type EveningTheme,
  type Look,
  type Theme
} from '../../../shared/themes'
import { DEFAULT_DIRECTION, type DefaultDirection } from '../../../shared/direction'
import { DEFAULT_ZOOM, type DefaultZoom } from '../../../shared/zoom'

export interface SettingsState {
  /** Starts as the three defaults (light, fit spread, left to right). */
  settings: Settings
  /** From the last get/patch result: a newer app's file, changes kept for this session (F-022 shows it). */
  readOnly: boolean
  loaded: boolean
  /** F-043: a toolbar pick during the evening; memory only, cleared at each boundary and on an evening setting change. */
  themeOverride: Theme | null
  /** F-043: the page's last clock reading (minutes since midnight), set by checkClock. */
  minutesOfDay: number
  /**
   * Stores the time; clears the override when the evening started or ended since the last check.
   * `at` (epoch ms) also catches an end that was slept through, with both checks in an evening.
   */
  checkClock(minutesOfDay: number, at?: number): void
  /** Toolbar pick: in the evening an override (nothing saved); otherwise setTheme. */
  pickTheme(theme: Theme): void
  setEveningTheme(value: EveningTheme): void
  setEveningFrom(value: string): void
  setEveningTo(value: string): void
  /** getSaved('settings') once. Never rejects: on failure → one warn (error name), defaults kept, loaded = true. */
  load(): Promise<void>
  /** Sets the theme at once, then patchSaved('settings', { theme }). */
  setTheme(theme: Theme): void
  /** F-033: the look (F-067: only Margin is left). */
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
  /** F-065: notes beside the pages (Margin look). */
  setMarginNotes(on: boolean): void
}

/** F-035: the `searchSite` setting; missing or unknown means Google. */
export const searchSiteOf = (settings: Settings): SearchSite =>
  isSearchSite(settings.searchSite) ? settings.searchSite : DEFAULT_SEARCH_SITE

/** F-065: the `marginNotes` setting; missing means off. */
export const marginNotesOf = (settings: Settings): boolean => settings.marginNotes === true

/**
 * F-019: the `ocr` setting; a view without it (the store's defaults, before load) or with an unknown
 * value means 'auto' (the default again since F-020). A stored 'off' is kept.
 */
export const ocrSettingOf = (settings: Settings): OcrSetting => (settings.ocr === 'off' ? 'off' : 'auto')

/** F-043: the three evening settings with their defaults filled in. */
export const eveningOf = (s: Settings): { theme: EveningTheme; from: string; to: string } => ({
  theme: isEveningTheme(s.eveningTheme) ? s.eveningTheme : DEFAULT_EVENING_THEME,
  from: isClockTime(s.eveningFrom) ? s.eveningFrom : DEFAULT_EVENING_FROM,
  to: isClockTime(s.eveningTo) ? s.eveningTo : DEFAULT_EVENING_TO
})

/** F-043: the theme the page shows now. */
export const shownThemeOf = (state: SettingsState): Theme =>
  shownTheme(state.settings, state.minutesOfDay, state.themeOverride)

/** F-043: true while the evening theme applies (also with an override set). */
export const eveningActiveOf = (state: SettingsState): boolean => isEvening(state.settings, state.minutesOfDay)

/** F-043: how long from a clock reading (minutes since midnight) to the next `HH:MM`. */
const msUntil = (clockTime: string, fromMinutes: number): number =>
  ((minutesOf(clockTime) - fromMinutes + 24 * 60) % (24 * 60)) * 60_000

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
  // F-043: whether the last clock check was in the evening; null until the first check.
  let lastEvening: boolean | null = null
  // F-043: when that check happened (epoch ms), if the caller said.
  let lastAt: number | undefined

  return createStore<SettingsState>()((set, get) => {
  /** Changes one setting at once, then saves it; the newest change wins; a failed save keeps the value. */
  const change = (changes: Partial<Settings>, what: string): void => {
    const patch = ++latestPatch
    const eveningChanged = 'eveningTheme' in changes || 'eveningFrom' in changes || 'eveningTo' in changes
    set((state) => ({
      settings: { ...state.settings, ...changes },
      ...(eveningChanged ? { themeOverride: null } : {})
    }))
    if (eveningChanged && lastEvening !== null) {
      const state = get()
      lastEvening = isEvening(state.settings, state.minutesOfDay)
    }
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
    themeOverride: null,
    minutesOfDay: 12 * 60,

    checkClock: (minutesOfDay, at) => {
      const state = get()
      const evening = isEvening(state.settings, minutesOfDay)
      const sleptPastEnd =
        lastEvening === true &&
        lastAt !== undefined &&
        at !== undefined &&
        at - lastAt >= msUntil(eveningOf(state.settings).to, state.minutesOfDay)
      const flipped = (lastEvening !== null && evening !== lastEvening) || sleptPastEnd
      lastEvening = evening
      lastAt = at
      if (minutesOfDay === state.minutesOfDay && !flipped) return
      set(flipped ? { minutesOfDay, themeOverride: null } : { minutesOfDay })
    },

    pickTheme: (theme) => {
      const state = get()
      if (isEvening(state.settings, state.minutesOfDay)) set({ themeOverride: theme })
      else state.setTheme(theme)
    },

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
    setSearchSite: (searchSite) => change({ searchSite }, 'search site'),
    setEveningTheme: (eveningTheme) => change({ eveningTheme }, 'evening theme'),
    setEveningFrom: (eveningFrom) => change({ eveningFrom }, 'evening start time'),
    setEveningTo: (eveningTo) => change({ eveningTo }, 'evening end time'),
    setMarginNotes: (marginNotes) => change({ marginNotes }, 'margin notes choice')
  }
})
}
