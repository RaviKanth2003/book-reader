/**
 * Typed IPC contracts shared by main, preload and renderer.
 * Features add their channel names and API functions here; main validates every argument.
 */
import type { EveningTheme, Look, Theme } from './themes'
import type { SearchSite } from './search-site'
import type { DefaultDirection } from './direction'
import type { DefaultZoom } from './zoom'

/** IPC channel names. */
export const IpcChannel = {
  /** F-041: renderer → main, payload: boolean; answers OcrReply<boolean>, the window's state after. */
  windowSetFullscreen: 'window:set-fullscreen',
  /** F-041: main → renderer, payload: boolean. */
  windowFullscreenChanged: 'window:fullscreen-changed',
  /** F-041: renderer → main, no payload: main answers with `window:fullscreen-changed(current)`. */
  windowFullscreenSubscribe: 'window:fullscreen-subscribe',
  /** main → renderer, payload: StorageNotice (F-000). */
  storageNotice: 'storage:notice',
  /** renderer → main, no payload: the page is ready to receive storage notices. */
  storageNoticeSubscribe: 'storage:notice-subscribe',
  /** main → renderer, payload: absolute path of a PDF handed over by a second launch (F-000). */
  bookOpenPath: 'book:open-path',
  /** renderer → main, no payload: the page is ready to receive open-path messages. */
  bookOpenPathSubscribe: 'book:open-path-subscribe',
  /** renderer → main (invoke), test mode only: path of a fixture PDF → TestReadPdfResult (F-002). */
  testReadPdf: 'test:read-pdf',
  /** renderer → main (invoke), no args → string | null: the file dialog's chosen path (F-001). */
  bookOpenDialog: 'book:open-dialog',
  /** renderer → main (invoke), (path: unknown) → ReadBookResult (F-001). */
  bookRead: 'book:read',
  /** renderer → main (send), (path: unknown): a dropped .pdf path; from the preload only (F-001). */
  bookAllowDropped: 'book:allow-dropped',
  /** renderer → main (invoke), (path: unknown) → boolean; test mode only (F-001). */
  testAllowOpenPath: 'test:allow-open-path',
  /** renderer → main (invoke), (file: unknown) → SavedResult of the renderer's view (F-023). */
  savedGet: 'saved:get',
  /** renderer → main (invoke), (file: unknown, changes: unknown) → SavedResult; rejects on bad input (F-023). */
  savedPatch: 'saved:patch',
  /** renderer → main (sendSync), (file: unknown, changes: unknown) → SavedPatchSyncResult. Only for
   *  the last save while the page unloads (F-026): main applies it before the window can close. */
  savedPatchSync: 'saved:patch-sync',
  /** renderer → main (send), (level: unknown, message: unknown): a renderer warning for the log (F-023). */
  logWrite: 'log:write',
  /** main → renderer, payload: AppNotice, e.g. after the window was reloaded (F-023). */
  appNotice: 'app:notice',
  /** renderer → main, no payload: the page is ready to receive app notices. */
  appNoticeSubscribe: 'app:notice-subscribe',
  /** renderer → main (invoke), (book: unknown) → HighlightsLoadResult (F-007). */
  highlightsLoad: 'highlights:load',
  /** renderer → main (invoke), (bookKey: unknown, input: unknown) → HighlightReply<Highlight>, after the save (F-007);
   *  an array of two text inputs on pages n and n+1 → HighlightReply<Highlight[]>, a linked pair in one save (F-029). */
  highlightsAdd: 'highlights:add',
  /** renderer → main (invoke), (bookKey: unknown, id: unknown) → HighlightReply<Highlight[]>: every item removed (one,
   *  or both parts of a linked pair; `[]` when nothing was), after the save (F-007, F-029). */
  highlightsRemove: 'highlights:remove',
  /** renderer → main (invoke), (bookKey: unknown, items: unknown) → HighlightReply<Highlight[]>: 1 or 2 items, all or
   *  none, after the save (F-007, F-029). */
  highlightsRestore: 'highlights:restore',
  /** renderer → main (invoke), (bookKey: unknown, id: unknown, changes: unknown) → HighlightReply<Highlight[]>: every
   *  item changed (both parts of a linked pair), after the save (F-016, F-029). */
  highlightsUpdate: 'highlights:update',
  /** renderer → main (sendSync), same arguments as `highlights:update` → HighlightSyncResult. Only for the
   *  note editor's last save while the page unloads (F-016): main applies it before the window closes. */
  highlightsUpdateSync: 'highlights:update-sync',
  /** renderer → main (invoke), (url: unknown) → OpenExternalResult: shows the link question (F-025, F-028). */
  linkOpenExternal: 'link:open-external',
  /** link question view → main (invoke), no args → LinkQuestionData | null (F-028; that view only). */
  linkDialogGet: 'link-dialog:get',
  /** link question view → main (invoke), (choice: unknown) → boolean: accepted or ignored (F-028; that view only). */
  linkDialogDecide: 'link-dialog:decide',
  /** main → renderer (send), payload: boolean: the link question is open (F-028; sets F-006's modalOpen). */
  linkDialogState: 'link-dialog:state',
  /** renderer → main (invoke), no args → LibraryScan: scans the library folders (F-011). */
  libraryScan: 'library:scan',
  /** renderer → main (invoke), no args → LibraryScan | null: main's folder dialog; null = cancelled (F-011). */
  libraryAddFolder: 'library:add-folder',
  /** renderer → main (invoke), (path: unknown) → LibraryScan; rejects for an unlisted folder (F-011). */
  libraryRemoveFolder: 'library:remove-folder',
  /** renderer → main (invoke), (path: unknown) → LibraryScan: Undo puts back a folder main removed this session; rejects any other (ADV-04). */
  libraryRestoreFolder: 'library:restore-folder',
  /** renderer → main (invoke), (path: unknown) → ReadBookResult; rejects outside the allow-list or over 128 MiB (F-011). */
  libraryRead: 'library:read',
  /** renderer → main (invoke), (path: unknown) → boolean: allows F-001's book:read for a listed book (F-011). */
  libraryOpen: 'library:open',
  /** renderer → main (invoke), (path: unknown) → Uint8Array | null: the cached cover (F-011). */
  libraryGetCover: 'library:get-cover',
  /** renderer → main (invoke), (path: unknown, bytes: unknown) → void: saves a WebP cover (F-011). */
  librarySaveCover: 'library:save-cover',
  /** renderer → main (invoke), (path: unknown, title: unknown) → void: caches a book's PDF title (F-027). */
  librarySaveTitle: 'library:save-title',
  /** renderer → main (invoke), (name: unknown, path?: unknown) → CreateShelfReply: a new shelf, with that book on it (F-057). */
  shelvesCreate: 'shelves:create',
  /** renderer → main (invoke), (id: unknown, name: unknown) → ShelvesReply (F-057). */
  shelvesRename: 'shelves:rename',
  /** renderer → main (invoke), (id: unknown) → ShelvesReply: no book file is touched (F-057). */
  shelvesDelete: 'shelves:delete',
  /** renderer → main (invoke), (id: unknown) → ShelvesReply: Undo of a delete of this session (F-057). */
  shelvesRestore: 'shelves:restore',
  /** renderer → main (invoke), (path: unknown, change: unknown) → SetBookShelfReply: `{ on?, off? }` shelf ids (F-057). */
  shelvesSetBook: 'shelves:set-book',
  /** renderer → main (invoke), (book: unknown) → BookStateLoadResult: the book's saved page (F-012). */
  bookStateLoad: 'book-state:load',
  /** renderer → main (invoke), (path: unknown) → RecentBook[]: drops a book from Recent (F-012). */
  recentRemove: 'recent:remove',
  /** renderer → main (invoke), (bookKey: unknown, direction: unknown) → BookDirectionResult: saves the reading direction of a loaded book (F-021). */
  bookStateSetDirection: 'book-state:set-direction',
  /** renderer → main (invoke), (bookKey: unknown, offset: unknown) → BookPageOffsetResult: saves the page number offset of a loaded book (F-040). */
  bookStateSetPageOffset: 'book-state:set-page-offset',
  /** renderer → main (invoke), (bookKey: unknown, pages: unknown, on: unknown) → BookmarksResult: adds or removes bookmarks of a loaded book (F-039). */
  bookStateSetBookmarks: 'book-state:set-bookmarks',
  /** renderer → main (invoke), (oldPath: unknown) → string | null: main's dialog to find a moved book (F-030). */
  bookRelocateDialog: 'book:relocate-dialog',
  /** renderer → main (invoke), (oldPath: unknown, identity: unknown) → RelocateResult: moves the saved data (F-030). */
  bookRelocate: 'book:relocate',
  /** renderer → main (invoke), no args → OpenWithStatus (F-018). */
  openWithStatus: 'open-with:status',
  /** renderer → main (invoke), no args → OpenWithStatus; rejects when Windows refused the change (F-018). */
  openWithRegister: 'open-with:register',
  /** renderer → main (invoke), no args → OpenWithStatus; rejects when Windows refused the change (F-018). */
  openWithUnregister: 'open-with:unregister',
  /** renderer → main (invoke), (fileName: unknown, markdown: unknown) → ExportReply: save dialog, then the file (F-017). */
  highlightsExport: 'highlights:export',
  /** renderer → main (invoke), (fileId: unknown) → boolean: Explorer shows a file this session's export wrote (ADV-13). */
  highlightsShowInFolder: 'highlights:show-in-folder',
  /** renderer → main (invoke), (bookKey: unknown) → number[]: the pages with a cache file (F-019). */
  ocrPages: 'ocr:pages',
  /** renderer → main (invoke), (bookKey: unknown, page: unknown) → OcrReply<OcrPage | null> (F-019). */
  ocrGet: 'ocr:get',
  /** renderer → main (invoke), (bookKey: unknown, page: unknown, result: unknown) → OcrReply<void> (F-019). */
  ocrSave: 'ocr:save',
  /** renderer → main (invoke), (text: unknown, site: unknown) → SearchOpenResult; rejects when refused (F-035). */
  searchOpen: 'search:open',
  /** renderer → main (invoke), (text: unknown) → OcrReply<MeaningResult>; rejects when refused (F-036). */
  meaningLookup: 'meaning:lookup',
  /** renderer → main (invoke), no args → DataBackupReply: flush, collect, save dialog, write (F-031). */
  dataBackup: 'data:backup',
  /** renderer → main (invoke), no args → DataRestorePickResult: open dialog, check; main keeps the checked backup (F-031). */
  dataRestorePick: 'data:restore-pick',
  /** renderer → main (invoke), no args → void: writes restore-pending.json and restarts; rejects with nothing checked (F-031). */
  dataRestoreConfirm: 'data:restore-confirm',
  /** renderer → main (invoke), no args → void: forgets the checked backup (Cancel, Escape; F-031 review). */
  dataRestoreCancel: 'data:restore-cancel',
  /** renderer → main (invoke), no arguments → NotebookLoadResult: every saved highlight, read-only (F-050). */
  notebookLoad: 'notebook:load',
  /** renderer → main (invoke), a listed book's path → BookNotesResult: that book's latest highlights, read-only (F-062). */
  notebookBook: 'notebook:book'
} as const

/** What the storage layer had to do to keep the user's data safe (F-000). */
export type StorageNoticeKind =
  | 'recovered'
  | 'unreadable'
  | 'migration-failed'
  | 'read-only'
  | 'save-failed'

export interface StorageNotice {
  kind: StorageNoticeKind
  /** The file name with `.json`, for example `settings.json`. */
  file: string
  /** Plain, user-facing text (the F-000 message table). */
  message: string
}

export type ReadBookFailure = 'not-pdf' | 'unreadable'
export type ReadBookResult =
  | { ok: true; path: string; fileName: string; bytes: Uint8Array }
  | {
      ok: false
      path: string
      fileName: string
      reason: ReadBookFailure
      /** library:read only: a share path the reader didn't open in this session, so nobody looked at the file. */
      notOpened?: true
    }

/** The saved files the renderer may read and patch (v0.1b saved-data contract, F-023). */
export type SavedFileName = 'settings' | 'session'
/** The renderer's view of `settings.json`: `theme` (F-005), `defaultZoom` (F-006), `defaultDirection` (F-022). */
export interface Settings {
  theme: Theme
  /** F-033: always 'margin' since F-067. */
  look: Look
  defaultZoom: DefaultZoom
  defaultDirection: DefaultDirection
  /** F-016: the color the next highlight gets. */
  highlightColor: HighlightColor
  /**
   * F-019: read the text on scanned pages in the background ('auto', the default since F-020) or not
   * ('off'). Main always sends it; optional only so a view without it (older unit-test stubs) still
   * type-checks: missing means 'auto'.
   */
  ocr?: OcrSetting
  /** F-035: the site "Search" opens. Main always sends it; optional like `ocr`: missing means Google. */
  searchSite?: SearchSite
  /** F-043: the evening theme by the clock. Main always sends all three; missing means off, 20:00, 07:00. */
  eveningTheme?: EveningTheme
  eveningFrom?: string
  eveningTo?: string
  /** F-065: the Margin look's notes beside the pages. Main always sends it; missing means off. */
  marginNotes?: boolean
}
/** F-036: one sense of an entry. Plain strings only: the popup draws them as text. */
export interface MeaningSense {
  /** noun, verb, adjective or adverb */
  pos: string
  gloss: string
  example: string | null
}
/** F-036: what `meaning:lookup` resolves to; a refusal rejects. */
export type MeaningResult =
  | { status: 'found'; headword: string; formOf: string | null; senses: MeaningSense[] }
  | { status: 'none' }
  | { status: 'unreadable' }
/** F-035: what `search:open` resolves to; a refusal or a failed open rejects. */
export type SearchOpenResult = 'opened' | 'truncated' | 'too-soon'
/**
 * `session.json` → `lastBook` (F-026, v0.1b saved-data contract): the book that was open last and
 * its page. `page` is a PDF page number (D16), never a spread index or a label. `fingerprint`
 * (PDF.js, may be ''), `pageCount` and `fileSize` together identify the file (§8.1).
 */
export interface LastBook {
  path: string
  page: number
  pageCount: number
  fingerprint: string
  fileSize: number
}
/** The renderer's view of `session.json` (`window` is main-only). */
export interface SessionView {
  lastBook: LastBook | null
}
export interface SavedViews {
  settings: Settings
  session: SessionView
}
export interface SavedResult<V> {
  data: V
  /** F-000 read-only file: changes are kept for this session only. */
  readOnly: boolean
}

/** `saved:patch-sync`'s answer: the patch was applied (its save is queued, not yet on disk), or
 *  refused with the error's name only. */
export type SavedPatchSyncResult = { ok: true } | { ok: false; error: string }

/**
 * The levels a renderer line may have in the log (F-023). 'info' is accepted only for the fixed
 * text FIRST_PAGE_DRAWN (F-018); main drops any other info line.
 */
export type LogLevel = 'info' | 'warn' | 'error'

/** F-018: the renderer's one info line, sent when an opened book's first page is drawn. */
export const FIRST_PAGE_DRAWN = '[render] first page drawn'

/** F-018: where the per-user "Open with" entries point (entry 1's command). */
export type OpenWithState = 'registered' | 'other-location' | 'not-registered'
/** F-018: `available` is false in a non-packaged app outside test mode (no button then). */
export interface OpenWithStatus {
  available: boolean
  state: OpenWithState
}

/** F-017: why a highlights export could not be written. */
export type ExportReason = 'folder-not-writable' | 'file-locked' | 'disk-full' | 'other'
/** F-017: the reader cancelled the dialog, or the file was saved under this name. */
/** ADV-13: `fileId` names the written file for `showExportInFolder`; the page never sees its path. */
export type ExportResult = { saved: false } | { saved: true; fileName: string; fileId: number }
/** F-017: main's answer; the preload turns `ok: false` into a rejection named after the reason (message `reason:fileName` when the reader chose a file). */
export type ExportReply = { ok: true; value: ExportResult } | { ok: false; reason: ExportReason; fileName?: string }

/** F-031: what "Back up…" did. `too-big`: over 2,000 files or 25 MB, nothing written (decision 9). */
export type DataBackupResult =
  | { status: 'saved'; fileName: string; bookCount: number; highlightCount: number; damaged: number; newer: number }
  | { status: 'too-big' }
  | { status: 'canceled' }
/** F-031: main's answer; the preload turns `ok: false` into a rejection like an export's (name = reason, message `reason:fileName`). */
export type DataBackupReply = { ok: true; value: DataBackupResult } | { ok: false; reason: ExportReason; fileName?: string }
/** F-031: why a chosen file isn't a backup Book Reader can restore (AC-3). */
export type BackupInvalidReason =
  | 'not-json'
  | 'unreadable'
  | 'format'
  | 'too-big'
  | 'shape'
  | 'too-many'
  | 'name'
  | 'entry'
  | 'unc-path'
/** F-031: the checked backup ("ok": main keeps it for the confirm), or why it can't be used. */
export type DataRestorePickResult =
  | { status: 'ok'; fileName: string; createdAt: string; bookCount: number; highlightCount: number }
  | { status: 'invalid'; fileName: string; reason: BackupInvalidReason }
  | { status: 'newer'; fileName: string; reason: 'newer' }
  | { status: 'canceled' }

/** A plain message from main shown as a toast, e.g. after a renderer crash (F-023). */
export interface AppNotice {
  message: string
}

/**
 * The identity of an opened book (F-007, D4, §8.1): `path` as opened (main's resolved path, in
 * its original case); `fingerprint` (PDF.js, may be ''), `pageCount` and `fileSize` together
 * tell whether the file is still the one the highlights were made on.
 */
export interface BookIdentity {
  path: string
  fingerprint: string
  pageCount: number
  fileSize: number
}
/**
 * F-030: the answer of `book:relocate`. `done`: the saved data now follows the new path (`page` and
 * `highlightCount` from the old files). The other statuses changed nothing.
 */
export type RelocateResult =
  | { status: 'done'; page: number; highlightCount: number }
  | { status: 'different-book' | 'has-highlights' | 'read-only' }

/** PDF user-space units of the page, unrotated: x1 < x2, y1 < y2 (v0.2 saved-data contract). */
export type HighlightRect = [x1: number, y1: number, x2: number, y2: number]
/** What the page sends to `highlights:add`; main assigns `id` and `createdAt`. An area highlight
 *  never has a `text` (`text?: never` lets code read `h.text` as `string | undefined`). */
type NewHighlightShape =
  | { kind: 'text'; page: number; rects: HighlightRect[]; text: string }
  | { kind: 'area'; page: number; rects: HighlightRect[]; text?: never }
/** F-016: the five highlight colors; Sunny is the default. */
export const HIGHLIGHT_COLORS = ['sunny', 'mint', 'sky', 'pink', 'lavender'] as const
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number]
export type NewHighlight = NewHighlightShape & { color?: HighlightColor }
/** A saved highlight: `id` is a lowercase UUID v4, `createdAt` ISO 8601 UTC. `color` and `note` are
 * as stored (F-016): the renderer narrows them with `displayColor` and `displayNote`. `groupId`
 * (F-029) is as stored too: only main's pair add writes one, and `isLinkedPair`
 * (`shared/highlight-pairs.ts`) decides whether it links two items. */
export type Highlight = NewHighlightShape & {
  id: string
  createdAt: string
  color?: string
  note?: unknown
  groupId?: unknown
}
/**
 * The reply of `highlights:add`, `remove`, `restore` and `update`: main answers a refusal as a value
 * (Electron logs a rejected handler to the console as an error, once per refusal) and the preload
 * turns it back into a rejection of the same message, so the page still sees a rejected promise.
 */
export type HighlightReply<T> = { ok: true; value: T } | { ok: false; name: string; message: string }
/** The reply of `highlights:update-sync`: a refusal is a value (the page is blocked until it gets one). */
export type HighlightSyncResult = { ok: true } | { ok: false; name: string; message: string }
/** What `highlights:update` changes (F-016): `note: null` removes the note. */
export interface HighlightChanges {
  color?: HighlightColor
  note?: string | null
}
/** `highlights:load`'s result. On 'changed' the old highlights are hidden: `highlights` is empty
 *  and `hiddenCount` says how many there are. */
export interface HighlightsLoadResult {
  bookKey: string
  status: 'ok' | 'changed'
  highlights: Highlight[]
  hiddenCount: number
  readOnly: boolean
}

/** `books\<key>.json` fields (F-012; F-021 adds `direction`). */
export interface BookState {
  book: BookIdentity | null
  page: number
  direction: BookDirection | null
  /** F-040: the book's page number offset, 0..999. */
  pageOffset: number
  /** F-039: by page, at most one valid item per page. */
  bookmarks: Bookmark[]
}
/** F-039: one bookmarked page. */
export interface Bookmark {
  /** PDF page number, 1 to the book's page count (D16). */
  page: number
  /** ISO 8601, set by main. */
  createdAt: string
}
/** `book-state:set-bookmarks`'s result; `readOnly`: nothing was written. */
export interface BookmarksResult {
  bookmarks: Bookmark[]
  readOnly: boolean
}
export type BookDirection = 'ltr' | 'rtl'
/** `book-state:set-direction`'s result; `readOnly`: the file is newer than this app, so nothing was written. */
export interface BookDirectionResult {
  direction: BookDirection
  readOnly: boolean
}
/** `book-state:set-page-offset`'s result; `readOnly`: nothing was written, the offset holds for this session. */
export interface BookPageOffsetResult {
  pageOffset: number
  readOnly: boolean
}
/** `book-state:load`'s result. `changed`: the file isn't the one the page was saved for, so `page` is 1. */
export interface BookStateLoadResult {
  bookKey: string
  status: 'ok' | 'changed'
  page: number
  /** The reader's saved direction (F-021); null when never set or the book is `changed`. */
  direction: BookDirection | null
  /** The saved page number offset (F-040); 0 when never set or the book is `changed`. */
  pageOffset: number
  /**
   * The saved bookmarks (F-039); [] when the book is `changed`. Main always sends it; optional only
   * so book-opener.test.ts and start-reopen.test.ts (not changed by F-039's tester) still build.
   */
  bookmarks?: Bookmark[]
  readOnly: boolean
}
/** F-027: a book's PDF title as main has it cached; `read` with `null` means the PDF has none. */
export type BookTitle = { state: 'unread' } | { state: 'read'; title: string | null }
/** A book in the library's Recent section (F-012); `pageCount` is 0 when no position is stored. */
export interface RecentBook {
  path: string
  fileName: string
  /** Main always sets both. */
  page?: number
  pageCount?: number
  exists: boolean
  /** F-027: main sets it in every scan; absent means unread. */
  title?: BookTitle
  /** F-070: the reading direction saved for the book (F-021); absent when none is. */
  direction?: 'ltr' | 'rtl'
  /** F-057: the shelves the book is on; absent when none. */
  shelfIds?: string[]
}

/**
 * `link:open-external`'s answer (F-028): the link question is shown, or nothing is shown (a URL
 * main doesn't open, another sender, or a question already open). The page never learns the
 * reader's answer: only main and the question's own view do.
 */
export type OpenExternalResult = 'shown' | 'rejected'

/** F-028: the reader's answer in the link question's view. */
export type LinkChoice = 'open' | 'cancel'

/** F-028: what the link question's view draws; main holds it, the main page never sends it. */
export interface LinkQuestionData {
  url: string
  theme: Theme
  look: Look
}

/** F-028: the API the link question's own preload exposes as `window.linkQuestion` (that view only). */
export interface LinkQuestionApi {
  /** The address and theme to show; null when no question is open. */
  getLinkQuestion(): Promise<LinkQuestionData | null>
  /** True when main accepted the answer (the view then closes); false when it was ignored. */
  answerLinkQuestion(choice: LinkChoice): Promise<boolean>
}

/** A library folder (F-011): `unreachable` when it is missing or its drive isn't connected. */
export interface LibraryFolder {
  path: string
  status: 'ok' | 'unreachable'
}
/** A book the scan found (F-011): `cover` is 'cached' when `covers\<key>.<stamp>.webp` exists. */
export interface LibraryBook {
  path: string
  fileName: string
  cover: 'cached' | 'missing'
  /** F-027 */
  title: BookTitle
  /** F-060: the saved position; both set, or both absent. */
  page?: number
  pageCount?: number
  /** F-070: the reading direction saved for the book (F-021); absent when none is. */
  direction?: 'ltr' | 'rtl'
  /** F-057: the shelves the book is on; absent when none. */
  shelfIds?: string[]
}
/** `library:scan`'s result (F-011). F-012 adds `recent?: RecentBook[]` (release doc). */
export interface LibraryScan {
  folders: LibraryFolder[]
  books: LibraryBook[]
  /** More than 5,000 PDFs: only the first 5,000 are listed. */
  truncated: boolean
  /** F-012: the Recent books, newest first; main always sets it. */
  recent?: RecentBook[]
  /** F-057: the reader's own shelves, in the stored order; absent when there are none. */
  shelves?: Shelf[]
}
/** F-057: a shelf of the reader's own. */
export interface Shelf {
  id: string
  name: string
}
/** F-057: why main changed nothing. */
export type ShelfRefusal = 'not-listed' | 'missing' | 'read-only' | 'save-failed' | 'limit' | 'name-taken' | 'invalid'
export type ShelvesReply = { ok: true; shelves: Shelf[] } | { ok: false; reason: ShelfRefusal }
/** `shelfIds` is absent when a path was given but its book file couldn't be saved: the shelf exists. */
export type CreateShelfReply =
  | { ok: true; id: string; shelves: Shelf[]; shelfIds?: string[] }
  | { ok: false; reason: ShelfRefusal }
export type SetBookShelfReply = { ok: true; shelfIds: string[] } | { ok: false; reason: ShelfRefusal }
/** Why a card shows an error cover (F-011). */
export type CoverFailure = 'damaged' | 'password' | 'not-pdf' | 'unreadable'

/** F-019: the `ocr` setting. */
export type OcrSetting = 'auto' | 'off'
/** F-019: one recognized word: its text (1–100 characters, cleaned), PDF rect and confidence 0–100. */
export interface OcrWord {
  text: string
  rect: HighlightRect
  conf: number
}
/** F-019: one line of words, in the engine's reading order. */
export interface OcrLine {
  words: OcrWord[]
}
/** F-019: the identity an OCR cache file belongs to (§8.1; the path is the folder's key). */
export interface OcrBookIdentity {
  fingerprint: string
  pageCount: number
  fileSize: number
}
/** F-019: `ocr\<key>\page-<n>.json`. Main builds every field but `engine` and `lines`. */
export interface OcrPage {
  format: 1
  lang: 'eng'
  engine: string
  book: OcrBookIdentity
  page: number
  lines: OcrLine[]
  createdAt: string
}
/** F-019: what the page sends to `ocr:save`; main adds the format, language, page, identity and time. */
export interface OcrSaveInput {
  engine: string
  lines: OcrLine[]
}
/**
 * F-019: the answer of `ocr:get` and `ocr:save`; a refusal is a value (as HighlightReply), and the
 * preload turns it back into a rejection with that name and message.
 */
export type OcrReply<T> = { ok: true; value: T } | { ok: false; name: string; message: string }

/** The API the preload exposes as `window.bookReader`: named functions only, never ipcRenderer. */
export interface BookReaderApi {
  /** F-041: asks main to enter or leave fullscreen; answers the window's state. Rejects on a refusal. */
  setFullscreen(flag: boolean): Promise<boolean>
  /** F-041: calls back with the current state, then with every change. */
  onFullscreenChanged(callback: (flag: boolean) => void): () => void
  /** Subscribe ONCE, at app start (app-events.ts). The returned function only removes the page
   *  listener; main stays attached, so a later message would be lost, not queued. */
  onStorageNotice(callback: (notice: StorageNotice) => void): () => void
  /** Registers the listener, then tells main the page is ready. Returns an unsubscribe function. */
  onOpenPath(callback: (path: string) => void): () => void
  openBookDialog(): Promise<string | null>
  readBook(path: string): Promise<ReadBookResult>
  /** The dropped file's path (webUtils.getPathForFile), or '' when it has none. Reports a `.pdf`
   *  path to main, which then allows `readBook` for it. */
  getDroppedFilePath(file: File): string
  /** F-023: the renderer's view of a saved file. */
  getSaved<F extends SavedFileName>(file: F): Promise<SavedResult<SavedViews[F]>>
  /** F-023: changes some fields (never a whole file); rejects if main refuses any of them. */
  patchSaved<F extends SavedFileName>(
    file: F,
    changes: Partial<SavedViews[F]>
  ): Promise<SavedResult<SavedViews[F]>>
  /**
   * F-026: the same checks and change as patchSaved, but synchronous: it returns once main has
   * applied the change (the save is queued, not yet on disk). Blocks the page, so it is only for
   * the final save from `beforeunload`, where an async call may not reach main before the window
   * closes (plan risk R1).
   */
  patchSavedSync<F extends SavedFileName>(file: F, changes: Partial<SavedViews[F]>): SavedPatchSyncResult
  /** F-023: a line for the log file (fire-and-forget; main may drop it). */
  log(level: LogLevel, message: string): void
  /** F-023: subscribe ONCE, at app start (app-events.ts), like onStorageNotice. */
  onAppNotice(callback: (notice: AppNotice) => void): () => void
  /** F-007: the open book's highlights; main checks the path is one the reader chose. */
  loadHighlights(book: BookIdentity): Promise<HighlightsLoadResult>
  /** F-007: resolves with the saved highlight once it is on disk; rejects if refused or not saved. */
  addHighlight(bookKey: string, input: NewHighlight): Promise<Highlight>
  /** F-007: resolves once the file is on disk; an unknown id changes nothing. */
  removeHighlight(bookKey: string, id: string): Promise<Highlight[]>
  /** F-029: a text highlight across pages n and n+1, saved as two items with one new `groupId`, in one save. */
  addHighlightPair(bookKey: string, inputs: readonly [NewHighlight, NewHighlight]): Promise<Highlight[]>
  /** F-007, F-029: puts deleted items back unchanged (Undo; what `removeHighlight` returned); all or none. */
  restoreHighlights(bookKey: string, items: readonly Highlight[]): Promise<Highlight[]>
  /** F-016: recolors or notes a highlight (both parts of a linked pair); resolves with every saved item. */
  updateHighlight(bookKey: string, id: string, changes: HighlightChanges): Promise<Highlight[]>
  /** F-016: `updateHighlight` for `beforeunload`: returns once main has applied it (the save is queued). */
  updateHighlightSync(bookKey: string, id: string, changes: HighlightChanges): HighlightSyncResult
  /** F-012: the book's saved page (main checks the identity and the path); rejects when refused. */
  loadBookState(book: BookIdentity): Promise<BookStateLoadResult>
  /** F-021: saves the reading direction of a loaded book; rejects when refused. */
  setBookDirection(bookKey: string, direction: BookDirection): Promise<BookDirectionResult>
  /** F-040: saves the page number offset (0..999) of a loaded book; rejects when refused. */
  setBookPageOffset(bookKey: string, offset: number): Promise<BookPageOffsetResult>
  /** F-039: adds (`on`) or removes 1 or 2 pages' bookmarks of a loaded book; rejects when refused. */
  setBookmarks(bookKey: string, pages: readonly number[], on: boolean): Promise<BookmarksResult>
  /** F-012: drops a book from Recent (files untouched); resolves with the new list. */
  removeRecent(path: string): Promise<RecentBook[]>
  /** F-030: main's dialog to find a Missing Recent book; the chosen path (allowed for reading), or null. */
  relocateDialog(oldPath: string): Promise<string | null>
  /** F-030: moves the Missing book's saved data to the chosen file; rejects when refused or not saved. */
  relocateBook(oldPath: string, identity: BookIdentity): Promise<RelocateResult>
  /** F-025, F-028: main checks the URL and shows the link question; only its "Open" opens the browser.
   *  `shownTheme` is the theme on the page now (F-043), so the question matches it. */
  openExternal(url: string, shownTheme: Theme): Promise<OpenExternalResult>
  /** F-028: main's `link-dialog:state` (the question opened or closed). Plain listener, no outbox:
   *  a question only follows a click. Returns the function that removes the listener. */
  onLinkQuestion(callback: (open: boolean) => void): () => void
  /** F-011: scans the library folders; the result's paths become the library allow-list. */
  libraryScan(): Promise<LibraryScan>
  /** F-011: main's folder dialog; null when cancelled, else a fresh scan. */
  libraryAddFolder(): Promise<LibraryScan | null>
  /** F-011: removes a listed folder from the library (no file is touched), then scans. */
  libraryRemoveFolder(path: string): Promise<LibraryScan>
  /** ADV-04: Undo of a removal: main puts the folder back (once); rejects a folder it didn't remove. */
  libraryRestoreFolder(path: string): Promise<LibraryScan>
  /** F-011: a listed book's bytes; rejects for an unlisted path, a non-string or a file over 128 MiB. */
  libraryRead(path: string): Promise<ReadBookResult>
  /** F-011: lets F-001's readBook open a listed book; true when allowed. */
  libraryOpen(path: string): Promise<boolean>
  /** F-011: the cached cover's WebP bytes, or null. */
  libraryGetCover(path: string): Promise<Uint8Array | null>
  /** F-011: saves a listed book's cover (WebP, at most 512 KB). */
  librarySaveCover(path: string, bytes: Uint8Array): Promise<void>
  /** F-027: caches a listed (or Recent) book's PDF title (at most 4,000 characters, or null). */
  saveBookTitle(path: string, title: string | null): Promise<void>
  /** F-057: a new shelf; with `path`, that book goes on it. Refusals resolve with their reason. */
  shelvesCreate(name: string, path?: string): Promise<CreateShelfReply>
  shelvesRename(id: string, name: string): Promise<ShelvesReply>
  /** F-057: no book file is touched. */
  shelvesDelete(id: string): Promise<ShelvesReply>
  /** F-057: Undo of a delete of this session. */
  shelvesRestore(id: string): Promise<ShelvesReply>
  /** F-057: puts a listed book on `on` and takes it off `off`, in one write. */
  shelvesSetBook(path: string, change: { on?: string; off?: string }): Promise<SetBookShelfReply>
  /** F-018: whether Book Reader is in Windows' "Open with" list for PDFs. */
  openWithStatus(): Promise<OpenWithStatus>
  /** F-018: writes (or rewrites) the per-user Open with entries; rejects when Windows refused. */
  openWithRegister(): Promise<OpenWithStatus>
  /** F-018: removes exactly the entries it wrote; rejects when Windows refused. */
  openWithUnregister(): Promise<OpenWithStatus>
  /** F-017: main shows its save dialog, then writes the file; rejects with an Error whose `name` is an ExportReason (a refused call: 'other'). */
  exportHighlights(fileName: string, markdown: string): Promise<ExportResult>
  /** ADV-13: Explorer opens with the exported file selected; false when main refused (not a file it saved this session). */
  showExportInFolder(fileId: number): Promise<boolean>
  /** F-019: the pages of a book loaded this session that have a cache file ([] when none). */
  ocrPages(bookKey: string): Promise<number[]>
  /** F-019: a page's cache file when it is valid for the book as loaded, else null; rejects when refused. */
  ocrGet(bookKey: string, page: number): Promise<OcrPage | null>
  /** F-019: saves a page's result; rejects when refused (one log line) or the cache can't be written. */
  ocrSave(bookKey: string, page: number, result: unknown): Promise<void>
  /** F-035: opens the browser on a search for `text` (main builds the https address); rejects when refused. */
  searchWeb(text: string, site: SearchSite): Promise<SearchOpenResult>
  /** F-036: the entries of a word or short phrase (at most 4 words, 80 characters) from the built-in dictionary; rejects when refused. */
  lookupMeaning(text: string): Promise<MeaningResult>
  /** F-031: "Back up…"; rejects with an Error whose `name` is an ExportReason when the file can't be written. */
  dataBackup(): Promise<DataBackupResult>
  /** F-031: "Restore…": main's open dialog, then the checks. */
  dataRestorePick(): Promise<DataRestorePickResult>
  /** F-031: "Restore and restart": main writes restore-pending.json and restarts; rejects with nothing checked. */
  dataRestoreConfirm(): Promise<void>
  /** F-031: the confirm was dismissed: main forgets the checked backup. */
  dataRestoreCancel(): Promise<void>
  /** F-050: every saved highlight of every book, grouped by book (read-only; capped in main). */
  loadNotebook(): Promise<NotebookLoadResult>
  /** F-062: one book's highlight count and latest three, for the book record; rejects when refused. */
  loadBookNotes(path: string): Promise<BookNotesResult>
}

// F-062: the book record.
export interface BookNote {
  color: HighlightColor
  /** Null for an area; cut to 600 characters. */
  text: string | null
  /** 1-based PDF page (D16). */
  page: number
  kind: 'text' | 'area'
}

export type BookNotesResult =
  | { status: 'ok'; count: number; latest: BookNote[]; pageOffset: number }
  | { status: 'unavailable' }

// F-050: the Notebook. One read-only call returns every saved highlight, grouped by book.
export interface NotebookRow {
  id: string
  /** 1-based PDF page (D16). */
  page: number
  /** = `page`, or the second page of a cross-page highlight. */
  lastPage: number
  kind: 'text' | 'area'
  /** Null for an area; cut to 600 characters. */
  text: string | null
  color: HighlightColor
  note: string | null
  createdAt: string
}

export interface NotebookBook {
  /** 32 hex characters: the highlights file's name. */
  key: string
  /** The saved `book.path`. */
  path: string
  fileName: string
  /** F-027's cached sensible title, or null. */
  title: string | null
  place: 'ok' | 'missing' | 'network'
  /** F-040's saved offset, 0 when none. */
  pageOffset: number
  /** The saved identity's page count (the page text rule needs it). */
  pageCount: number
  rows: NotebookRow[]
}

export interface NotebookLoadResult {
  books: NotebookBook[]
  /** Files left out because they couldn't be read. */
  unreadable: number
  /** Files beyond the 2,000-file cap. */
  filesLeftOut: number
  /** Set when a cap cut the list: rows sent and rows that exist. */
  truncated: { shown: number; total: number } | null
}
