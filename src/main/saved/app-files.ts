// The app's two saved files (v0.1b saved-data contract): `settings.json` (preferences the reader
// chooses) and `session.json` (state the app remembers by itself). Later features add fields here.
import type { TestSettings } from '../../shared/e2e'
import { HIGHLIGHT_COLORS, type HighlightColor, type LastBook, type OcrSetting, type Settings } from '../../shared/ipc'
import { DEFAULT_DIRECTION, isDefaultDirection, type DefaultDirection } from '../../shared/direction'
import { DEFAULT_SEARCH_SITE, isSearchSite, type SearchSite } from '../../shared/search-site'
import {
  DEFAULT_EVENING_FROM,
  DEFAULT_EVENING_THEME,
  DEFAULT_EVENING_TO,
  DEFAULT_LOOK,
  DEFAULT_THEME,
  isClockTime,
  isEveningTheme,
  isLook,
  isTheme,
  type EveningTheme,
  type Look,
  type Theme
} from '../../shared/themes'
import { DEFAULT_ZOOM, isDefaultZoom, type DefaultZoom } from '../../shared/zoom'
import type { Log } from '../log'
import type { Storage } from '../storage/storage'
import { isWindowState, type WindowState } from '../window-state'
import { lastBookField } from './last-book'
import { libraryFoldersField } from './library-folders'
import { recentBooksField, type RecentEntry } from './recent-books'
import { createSavedFile, type SavedFile } from './saved-file'
import type { FieldSpec, FieldSpecs } from './saved-fields'

/**
 * `session.json`. `window` is main-only (never sent to or written by the renderer); `lastBook`
 * (F-026) is the renderer's, with a path main checks (last-book.ts).
 */
export interface Session {
  window: WindowState | null
  lastBook: LastBook | null
  /** F-012: the books opened last, newest first (main only: not a renderer field). */
  recentBooks: RecentEntry[]
}

/**
 * `settings.json` as main sees it: the renderer's `Settings` plus the main-only `libraryFolders`
 * (F-011) and `shelves` (F-057: kept as stored; shelf-rules picks the items that count), which the
 * page can neither see nor write (they aren't renderer fields).
 */
export type SettingsFile = Settings & { ocr: OcrSetting; searchSite: SearchSite; libraryFolders: string[]; shelves: unknown[] }

export interface AppSavedFiles {
  settings: SavedFile<SettingsFile>
  session: SavedFile<Session>
}

/** F-005: one of the three themes; anything else falls back to Light. */
const themeField: FieldSpec<Theme> = { default: DEFAULT_THEME, isValid: isTheme }

/** F-033, F-067: 'margin' only; anything else (a saved 'classic' or 'japanese' too) reads as Margin. */
const lookField: FieldSpec<Look> = { default: DEFAULT_LOOK, isValid: isLook }

/** F-006: 'fit-spread' or 'fit-width'; anything else falls back to fit spread. */
const defaultZoomField: FieldSpec<DefaultZoom> = { default: DEFAULT_ZOOM, isValid: isDefaultZoom }

/** F-022: 'ltr' or 'rtl'; anything else falls back to left to right. */
const defaultDirectionField: FieldSpec<DefaultDirection> = {
  default: DEFAULT_DIRECTION,
  isValid: isDefaultDirection
}

/** F-016: one of the five highlight colors; anything else falls back to Sunny. */
const highlightColorField: FieldSpec<HighlightColor> = {
  default: 'sunny',
  isValid: (value: unknown): value is HighlightColor => HIGHLIGHT_COLORS.some((color) => color === value)
}

/**
 * F-019: 'auto' (read scanned pages in the background) or 'off'; anything else falls back to 'auto'
 * (the default again since F-020, learner 2026-11-28). A stored 'off' is kept (no migration).
 */
const ocrField: FieldSpec<OcrSetting> = {
  default: 'auto',
  isValid: (value: unknown): value is OcrSetting => value === 'auto' || value === 'off'
}

/** F-035: one of the four search sites; anything else falls back to Google. */
const searchSiteField: FieldSpec<SearchSite> = { default: DEFAULT_SEARCH_SITE, isValid: isSearchSite }

/** F-043: the evening theme (off, sepia, dark) and its two clock times "HH:MM". */
const eveningThemeField: FieldSpec<EveningTheme> = { default: DEFAULT_EVENING_THEME, isValid: isEveningTheme }
const eveningFromField: FieldSpec<string> = { default: DEFAULT_EVENING_FROM, isValid: isClockTime }
const eveningToField: FieldSpec<string> = { default: DEFAULT_EVENING_TO, isValid: isClockTime }

/** F-065: the notes beside the pages (Margin look); anything but a boolean counts as off. */
const marginNotesField: FieldSpec<boolean> = {
  default: false,
  isValid: (value: unknown): value is boolean => typeof value === 'boolean'
}

/** F-057: any list is valid, so one bad item never empties it; its items are checked when read. */
const shelvesField: FieldSpec<unknown[]> = {
  default: [],
  isValid: (value: unknown): value is unknown[] => Array.isArray(value)
}

const testText: FieldSpec<string> = {
  default: '',
  isValid: (value: unknown): value is string => typeof value === 'string'
}

/**
 * settings: `theme` (F-005) and `defaultZoom` (F-006), both renderer fields (the renderer can only
 * see its fields, and it must read `defaultZoom`; F-022's screen writes it); under BOOK_READER_E2E
 * only, also the test fields `testA` and `testB` (strings, default '', renderer-writable) for AC-3's e2e.
 * session: `window` (default null, main only) and `lastBook` (default null, renderer-writable,
 * F-026). settings also has `libraryFolders` (F-011) and `shelves` (F-057), both default [], main
 * only, never a renderer field. Both at schemaVersion 1, no migrations yet (a field with a default needs no bump).
 */
export function createAppSavedFiles(deps: { storage: Storage; log: Log; testMode: boolean }): AppSavedFiles {
  const { storage, log } = deps
  const settings: SavedFile<SettingsFile> = deps.testMode
    ? createSavedFile<SettingsFile & TestSettings>({
        storage,
        name: 'settings',
        currentVersion: 1,
        migrations: {},
        fields: {
          theme: themeField,
          look: lookField,
          defaultZoom: defaultZoomField,
          defaultDirection: defaultDirectionField,
          highlightColor: highlightColorField,
          ocr: ocrField,
          searchSite: searchSiteField,
          eveningTheme: eveningThemeField,
          eveningFrom: eveningFromField,
          eveningTo: eveningToField,
          marginNotes: marginNotesField,
          libraryFolders: libraryFoldersField,
          shelves: shelvesField,
          testA: testText,
          testB: testText
        },
        rendererFields: ['theme', 'look', 'defaultZoom', 'defaultDirection', 'highlightColor', 'ocr', 'searchSite', 'eveningTheme', 'eveningFrom', 'eveningTo', 'marginNotes', 'testA', 'testB'],
        log
      })
    : createSavedFile<SettingsFile>({
        storage,
        name: 'settings',
        currentVersion: 1,
        migrations: {},
        fields: {
          theme: themeField,
          look: lookField,
          defaultZoom: defaultZoomField,
          defaultDirection: defaultDirectionField,
          highlightColor: highlightColorField,
          ocr: ocrField,
          searchSite: searchSiteField,
          eveningTheme: eveningThemeField,
          eveningFrom: eveningFromField,
          eveningTo: eveningToField,
          marginNotes: marginNotesField,
          libraryFolders: libraryFoldersField,
          shelves: shelvesField
        },
        rendererFields: ['theme', 'look', 'defaultZoom', 'defaultDirection', 'highlightColor', 'ocr', 'searchSite', 'eveningTheme', 'eveningFrom', 'eveningTo', 'marginNotes'],
        log
      })

  const sessionFields: FieldSpecs<Session> = {
    window: { default: null, isValid: isWindowState },
    lastBook: lastBookField,
    recentBooks: recentBooksField
  }
  const session = createSavedFile<Session>({
    storage,
    name: 'session',
    currentVersion: 1,
    migrations: {},
    fields: sessionFields,
    rendererFields: ['lastBook'],
    log
  })
  return { settings, session }
}
