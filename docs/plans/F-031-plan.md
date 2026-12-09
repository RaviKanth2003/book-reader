# Plan: F-031 Backup and restore

2026-11-28 · planner (Team B) · spec `docs/features/F-031-backup-restore.md` (ready) · release v0.5, row 4

## Spec problems

None blocks the build. Clarifications the plan makes (the main session may change them):

- **P1 "a fourth group".** The Settings dialog already has four radio groups and the Windows section
  (F-018, F-019). "Your data" goes last: below Windows, above the version line and Close.
- **P2 AC-5 "read-only folder".** Windows ignores the read-only attribute on folders, so a folder
  with it can still be written. The e2e test chooses a path in a folder that doesn't exist (same
  `folder-not-writable` branch, as F-017's `F017_AC3_disabledCancelFailure` does). No ACL changes.
- **P3 Texts the spec leaves open** (fixed here, in `lib/data-messages.ts` and `main/data/restore.ts`):
  - AC-3 `<reason>`: `not-json` "it isn't a JSON file" · `unreadable` "it couldn't be read" ·
    `format` "its format isn't 1" · `too-big` "it is over 25 MB" · `shape` "its date, version or
    file list is missing" · `too-many` "it holds over 2,000 files" · `name` "it holds a file Book
    Reader doesn't save" · `entry` "a file in it has no schemaVersion" · `unc-path` "a book path in it
    isn't on a drive of this PC"
  - AC-4 `<reason>` (from the error code): EBUSY/EPERM "a file was in use by another program" ·
    ENOSPC "the disk is full" · anything else "a file couldn't be written"
  - AC-5 `<reason>`: F-017's four `ExportReason` codes, as phrases: "the folder can't be written to",
    "another program is using the file", "the disk is full", "something on this PC stopped the file
    from being written"
  - AC-2 `<date, time>`: local time, `28 November 2026, 14:05` (English month names, 24 h, built by
    hand: no locale dependence). The confirm's count line: `2 books, 5 highlights` (singular forms)
- **P4 "25 MB"** = 25 × 1024 × 1024 bytes (S1; was 100), checked with the file's size before it is read.
- **P5 Crash during a rollback** ("finished by the next start's restore"): `restore-pending.json`
  is removed last, so the next start runs the restore *forward* again; with no failure it ends
  restored, every original in the one `<setAside>\`. U5 tests exactly that.
- **P6 Two branches without a text** (rollback itself fails; damaged `restore-pending.json`): see
  learner decision LD1.
- **P7 UNC library folders.** AC-3 checks only `session.json` paths (the ones main reads at start
  without asking: `lastBook` is allowed for reading, Recent stats every `recentBooks` path). A UNC
  `libraryFolders` entry is a value the reader chose through the dialog; it is restored as is
  (F-011 already shows an unreachable folder). Kept as written.
- **P8 Out list.** Only "Automatic backups" is in `docs/backlog.md`; the spec says the other Out
  items go there once it is `ready` (merge/one-book restore, encryption, drag-and-drop/command-line
  restore). Main session: add them or drop that sentence. No backlog item is tagged `→ F-031`. The
  parked F-030 finding 5 line ("F-031 must not lose unknown fields") is met by design: the backup
  holds each whole parsed file and the restore writes each entry whole.

**LD1: DECIDED (Fable for the learner, 2026-11-28).** The spec now holds the behaviour and texts
(AC-4, "Data and interfaces": `restore-pending.json` and "The rollback itself fails", decision 8).
Build from the spec, not from the proposal below. Changes to the proposal:
- (a) accepted with a limit: `failedStarts?: number` in `restore-pending.json` (missing = 0), +1
  after each failed rollback. Below 3 → the proposal's log line and "try again" toast. At 3, or
  when the count can't be written → rename to `restore-pending.failed-<stamp>.json` (remove if the
  rename fails), nothing deleted, log `[data] restore: gave up (<n> files)`, toast `Couldn't
  restore from "<file name>": <reason>. Book Reader has stopped trying. Some of your earlier data
  is in the folder "<setAside>".`
- (b) accepted as proposed; stamp `<YYYYMMDD-HHmmss>`; removed if it can't be renamed; log
  `[data] restore: pending unreadable (0 files)`.
- Tests to add under AC-4 in `restore.test.ts` (next to U5): rollback fails once then a clean
  start ends restored; fails three times → `.failed-`, no fourth try; count can't be written →
  stop at once. `<reason>` for both (a) toasts: P3's AC-4 table, from the rollback's error.

**S1: DECIDED (Fable for the learner, 2026-11-28).** Spec decision 9; build from the spec. Spike:
realistic 100 MiB backup peaks at 615 MiB, each step under 1 s; a hand-made one froze main for 19 s
at 2.4 GiB; a restore of 10,000 entries left about 42 s with no window.
- (a) `MAX_BACKUP_BYTES = 25 * 1024 * 1024` (hand-made worst case about 5 s and 600 MiB). No
  node/array budget in `checkBackup`.
- (b) `MAX_BACKUP_ENTRIES = 2_000` (about 8 s with no window at the limit, worked out from the
  measure). No start-up notice, no new window.
- (c) New, AC-5: `data:backup` never writes a backup over either limit. In `data-ipc.ts`, right
  after `collectBackup`: more than `MAX_BACKUP_ENTRIES` entries, or
  `Buffer.byteLength(text) > MAX_BACKUP_BYTES` for the text that would be written → answer
  `{ status: 'too-big' }`, write nothing, log `[data] backup: too big (<n> files)`. The page shows
  `Your data is too big for one backup file (over 2,000 files or 25 MB). No backup was written.`
  with the `--danger` icon (`backupTooBigMessage()` in `data-messages.ts`; `DataBackupResult`
  gains `| { status: 'too-big' }`).
- Tests that change: U4 (2,001 entries, not 10,001); U2 (the `too-big` sentence; `too-big` and
  `too-many` reasons say 25 MB and 2,000 files). Tests to add: U9, U10 (section 5). E1–E6 unchanged.
- Main session: the spec's Out list has a new line (backups over the limits); add its backlog line
  with the others (P8). Only the spec and this plan were changed for S1.

Original proposal: (a) the rollback itself fails → keep `restore-pending.json`, start with
what is on disk, log `[data] restore: rollback failed (<n> files)`, toast `Couldn't restore from
"<file name>": <reason>. Book Reader will try again at the next start.`; (b) `restore-pending.json`
damaged or failing the checks → kept aside as `.corrupt-`, toast `A restore that was waiting
couldn't be read, so it didn't run. Your data is as it was.`

## 1. Summary

Settings gets a "Your data" section. "Back up…" flushes every saved file and writes one JSON file
(`format: 1`) where the reader chooses. "Restore…" checks a chosen backup, asks, writes
`restore-pending.json`, freezes saving, and restarts; at the next start main sets the current files
aside in `before-restore-<stamp>\` and writes the backup's, before any saved file is loaded, rolling
back on failure. Each restore step skips work already done, so a crash anywhere is finished by the
next start.

## 2. Files

| File | New/changed | Purpose |
|---|---|---|
| `src/main/storage/atomic-write.ts` | new | `writeFileAtomic`: tmp + fsync + rename with F-000's retry; throws the raw error after removing the tmp (moved out of `writeExportFile`) |
| `src/main/export/write-export-file.ts` | changed | Calls `writeFileAtomic`, maps the error to `ExportWriteError` (behaviour unchanged) |
| `src/main/data/backup-rules.ts` | new | Pure: allowed names, known versions, `checkBackup`, counts, file and folder names |
| `src/main/data/backup-rules.test.ts` | new | U4 |
| `src/main/data/data-fs.ts` | new | `DataFs` port (StorageFs + `readdir`, `rmdir`, `size`), `nodeDataFs`, `createFreezableFs` |
| `src/main/data/data-fs.test.ts` | new | U8 |
| `src/main/data/backup.ts` | new | `listOriginals`, `collectBackup` |
| `src/main/data/backup.test.ts` | new | U1 |
| `src/main/data/restore.ts` | new | `checkRestorePending`, `writeRestorePending`, `restoreAtStart` (steps 1–4 and rollback), `restoreFailWrite`, the toast texts |
| `src/main/data/restore.test.ts` | new | U3, U5, U7 |
| `src/main/ipc/data-ipc.ts` | new | The three handlers: sender, no-argument and state checks; busy guard; the one checked backup |
| `src/main/ipc/data-ipc.test.ts` | new | U6 (mocks `electron` like `saved-ipc-register.test.ts`) |
| `src/main/app-storage.ts` | changed | `savedDataFs = createFreezableFs(nodeStorageFs)`; `getAppStorage` uses `savedDataFs.fs` |
| `src/main/highlights/index.ts`, `src/main/book-state/index.ts` | changed | Optional `fs?: StorageFs` dep passed to `createStorage` |
| `src/main/index.ts` | changed | `restoreAtStart` first in `whenReady`; `flushEverything()` shared by will-quit, backup and confirm; one test-mode save-dialog stub shared by export and backup; the frozen fs for all four saved-data storages; `registerDataIpc` |
| `src/shared/ipc.ts` | changed | Three channels, result types, three `BookReaderApi` functions |
| `src/preload/index.ts` | changed | `dataBackup` (an `ok: false` reply becomes a rejection, as `exportHighlights`), `dataRestorePick`, `dataRestoreConfirm`; none passes arguments |
| `src/renderer/src/lib/data-messages.ts` | new | Pure: every Settings-side text of the feature |
| `src/renderer/src/lib/data-messages.test.ts` | new | U2 |
| `src/renderer/src/features/settings/data-section.tsx` | new | Section, two buttons with spinner, result line, confirm `<dialog>` |
| `src/renderer/src/features/settings/settings-dialog.tsx` | changed | Renders `<DataSection />` after the Windows section; clears its result on close (mount only while open, like `WindowsSection`) |
| `e2e/helpers/launch.ts` | changed | `launchApp({ env })`: extra environment values (AC-4's fail hook) |
| `e2e/helpers/backup.ts` | new | `snapshotSaved(userDataDir)` (allowed names → bytes), `setAsideFolders`, `readBackup`, `writeBackupFile`, `waitQuit(app)` |
| `e2e/backup-restore.spec.ts` | new | E1–E6 |

## 3. Interfaces

```ts
// src/main/storage/atomic-write.ts
export function writeFileAtomic(path: string, text: string, fs?: StorageFs, sleep?: (ms: number) => Promise<void>): Promise<void>

// src/main/data/backup-rules.ts
export const BACKUP_FORMAT = 1
export const MAX_BACKUP_BYTES = 25 * 1024 * 1024   // S1
export const MAX_BACKUP_ENTRIES = 2_000            // S1
export type FileKind = 'settings' | 'session' | 'titles' | 'highlights' | 'books'
/** /^(settings\.json|session\.json|titles\/titles\.json|(highlights|books)\/[0-9a-f]{32}\.json)$/ */
export function kindOf(name: string): FileKind | null
/** settings 1, session 1, titles 1, highlights HIGHLIGHTS_FILE.currentVersion, books BOOK_STATE_FILE.currentVersion */
export const KNOWN_VERSIONS: Record<FileKind, number>
export interface Backup { format: 1; createdAt: string; appVersion: string; files: Record<string, StoredObject> }
export type InvalidReason = 'not-json' | 'unreadable' | 'format' | 'too-big' | 'shape' | 'too-many' | 'name' | 'entry' | 'unc-path'
export type BackupCheck =
  | { ok: true; backup: Backup; bookCount: number; highlightCount: number }
  | { ok: false; status: 'invalid'; reason: InvalidReason }
  | { ok: false; status: 'newer' }
/** Order: format, shape (createdAt ISO string, appVersion string ≤ 50, files plain object), too-many,
 *  name, entry (plain object, integer schemaVersion ≥ 1), newer (any entry above KNOWN_VERSIONS),
 *  unc-path (session.json `lastBook.path`, each `recentBooks[].path` that is a string: /^[A-Za-z]:[\\/]/). */
export function checkBackup(value: unknown): BackupCheck
export function checkBackupText(text: string): BackupCheck          // 'not-json', then checkBackup
export function countBackup(files: Record<string, StoredObject>): { bookCount: number; highlightCount: number }
export function backupFileName(now: Date): string                    // `Book Reader backup YYYY-MM-DD.json`, local date
export const SET_ASIDE_PATTERN: RegExp                               // /^before-restore-\d{8}-\d{6}(-\d+)?$/
export function setAsideName(now: Date, n: number): string           // formatLocalTimestamp; `-n` for n ≥ 2
export function diskPath(dir: string, name: string): string          // join(dir, ...name.split('/'))

// src/main/data/data-fs.ts
export interface DataFs extends StorageFs {
  readdir(path: string): Promise<string[]>   // [] on ENOENT
  rmdir(path: string): Promise<void>         // empty folder only
  size(path: string): Promise<number | null> // null: missing or not a file
}
export const nodeDataFs: DataFs
/** While frozen: writeFileDurable, rename, copyFile, unlink and mkdir resolve without touching the disk; reads pass through. */
export function createFreezableFs(base: StorageFs): { fs: StorageFs; freeze(): void; isFrozen(): boolean }

// src/main/data/backup.ts
/** The allowed names on disk now, sorted. Ignores .tmp, .corrupt-/.changed-/… files, covers, ocr, logs, before-restore-*, restore-pending*. */
export function listOriginals(dir: string, fs: DataFs): Promise<string[]>
export interface CollectedBackup { backup: Backup; bookCount: number; highlightCount: number; damaged: number; newer: number }
/** Reads each original; damaged (unparseable, unreadable) or newer than KNOWN_VERSIONS → left out and counted. */
export function collectBackup(deps: { dir: string; fs: DataFs; now(): Date; appVersion: string }): Promise<CollectedBackup>

// src/main/data/restore.ts
export const RESTORE_PENDING = 'restore-pending.json'
export interface RestorePending { schemaVersion: 1; fileName: string; setAside: string; originals: string[]; backup: Backup }
/** null unless: JSON object, schemaVersion 1, fileName 1–255 chars without \ / or NUL, setAside matches
 *  SET_ASIDE_PATTERN, originals unique allowed names (≤ MAX_BACKUP_ENTRIES), checkBackup(backup).ok. Size cap 2 × MAX_BACKUP_BYTES. */
export function checkRestorePending(text: string): RestorePending | null
/** Picks a free setAside name, lists originals, writes compact JSON with writeFileAtomic. */
export function writeRestorePending(deps: { dir: string; fs: DataFs; now(): Date }, fileName: string, backup: Backup): Promise<RestorePending>
export type RestoreOutcome = 'none' | 'restored' | 'rolled-back' | 'rollback-failed' | 'corrupt'
export interface RestoreDeps {
  dir: string; fs: DataFs; now(): Date
  log: Pick<Log, 'info' | 'warn'>
  notify(message: string): void            // appNotices.push({ message })
  failOnWrite?: number                     // test mode only: the n-th step-3 write throws (code 'EIO')
  sleep?(ms: number): Promise<void>
}
export function restoreAtStart(deps: RestoreDeps): Promise<RestoreOutcome>
/** BOOK_READER_E2E_RESTORE_FAIL as a positive integer, only when testMode; else undefined. */
export function restoreFailWrite(env: NodeJS.ProcessEnv, testMode: boolean): number | undefined
export function restoreFailedMessage(fileName: string, error: unknown): string

// src/shared/ipc.ts
dataBackup: 'data:backup', dataRestorePick: 'data:restore-pick', dataRestoreConfirm: 'data:restore-confirm'
export type DataBackupResult =
  | { status: 'saved'; fileName: string; bookCount: number; highlightCount: number; damaged: number; newer: number }
  | { status: 'too-big' }                              // S1 (c): over MAX_BACKUP_ENTRIES or MAX_BACKUP_BYTES; nothing written
  | { status: 'canceled' }
export type DataBackupReply = { ok: true; value: DataBackupResult } | { ok: false; reason: ExportReason; fileName: string }
export type BackupInvalidReason = InvalidReason   // re-exported type
export type DataRestorePickResult =
  | { status: 'ok'; fileName: string; createdAt: string; bookCount: number; highlightCount: number }
  | { status: 'invalid'; fileName: string; reason: BackupInvalidReason }
  | { status: 'newer'; fileName: string; reason: 'newer' }
  | { status: 'canceled' }
// BookReaderApi
dataBackup(): Promise<DataBackupResult>             // rejects: Error name = reason, message = `reason:fileName` (parseExportError)
dataRestorePick(): Promise<DataRestorePickResult>
dataRestoreConfirm(): Promise<void>

// src/main/ipc/data-ipc.ts
export interface DataIpcDeps {
  dir: string; fs: DataFs; log: Pick<Log, 'info' | 'warn'>; now(): Date; appVersion: string; documentsPath: string
  showSaveDialog(win: BrowserWindow, options: SaveDialogOptions): Promise<{ canceled: boolean; filePath?: string }>
  showOpenDialog(win: BrowserWindow, options: OpenDialogOptions): Promise<{ canceled: boolean; filePaths: string[] }>
  flushAll(): Promise<void>     // allSettled of flushEverything()
  freezeSaves(): void           // savedDataFs.freeze
  restart(): void               // normal: releaseSingleInstanceLock, relaunch, quit; test mode: quit
}
export function registerDataIpc(win: BrowserWindow, deps: DataIpcDeps): () => void

// src/renderer/src/lib/data-messages.ts
export function backupSavedMessage(r: { fileName: string; bookCount: number; highlightCount: number; damaged: number; newer: number }): string
export function backupFailedMessage(fileName: string, reason: ExportReason): string
export function backupTooBigMessage(): string                       // S1 (c), AC-5's sentence
export function invalidBackupMessage(fileName: string, reason: BackupInvalidReason): string
export function newerBackupMessage(fileName: string): string
export function backupDateLabel(createdAt: string): string          // P3 format, local time
export function restoreConfirmText(createdAt: string): string       // AC-2's sentence
export function backupCountsText(bookCount: number, highlightCount: number): string
```

Handler rules (`data-ipc.ts`): every handler first checks `fromPage(sender)` and `args.length === 0`;
a refusal throws and logs `[data] refused: <channel> (<reason>)` (reasons `sender`, `argument`,
`nothing checked`). A busy guard answers a second backup or pick while one runs with `canceled`.
`data:restore-pick` keeps `{ fileName, backup }` only on `ok`; any other answer clears it. Confirm:
take and clear the checked backup → `await flushAll()` → `freezeSaves()` → `writeRestorePending`
(unfrozen `nodeDataFs`) → log `[data] restore: confirmed (<n> files)` → `restart()`. If writing the
pending file fails: the handler logs `[data] restore: failed (<n> files)` and rejects; the page shows
AC-4's sentence (`Couldn't restore from "<file name>": <reason>. Your data is as it was before.`,
reason "a file couldn't be written"); saves stay frozen until the app closes (risk R3).

## 4. Steps

| # | Do | ACs | Check |
|---|---|---|---|
| 1 | `atomic-write.ts`; `writeExportFile` uses it | AC-5 | `write-export-file.test.ts`, `export-ipc.test.ts` pass unchanged |
| 2 | `backup-rules.ts` + U4 | AC-1, AC-3 | U4 |
| 3 | `data-fs.ts` + U8; `savedDataFs` in `app-storage.ts`; `fs` dep in the two factories; titles storage gets it in `index.ts` | AC-2 | U8; `npm test` |
| 4 | `backup.ts` + U1 | AC-1, AC-5 | U1 |
| 5 | `restore.ts` + U3, U5, U7 | AC-2, AC-4, AC-6 | U3, U5, U7 |
| 6 | `shared/ipc.ts`, preload, `data-ipc.ts` + U6 | AC-1, AC-3, AC-6 | U6; `typecheck` |
| 7 | `index.ts`: `restoreAtStart` before `createAppSavedFiles` (with `restoreFailWrite(process.env, testMode)`), `flushEverything()`, shared save-dialog stub, `registerDataIpc` | all | `npm run build`; F-017, F-022, F-023, F-026 e2e specs still pass |
| 8 | `data-messages.ts` + U2; `data-section.tsx`; `settings-dialog.tsx` | AC-1–AC-5 | U2; ui-design check (three themes, focus ring, reduced motion) |
| 9 | `launch.ts` `env` option; `e2e/helpers/backup.ts`; E1–E6 | all | `npm run test:e2e -- e2e/backup-restore.spec.ts --reporter=dot`; `npm run check-ac -- F-031` |

## 5. Tests

Unit (Vitest, injected `DataFs` over an in-memory folder; no Electron):

| Id | Test name | File | Asserts |
|---|---|---|---|
| U1 | `F031_AC1_collectsAllowedFilesAndCounts` | `src/main/data/backup.test.ts` | Folder with settings, session, titles, 2 books, 2 highlights (5 items), plus `covers\`, `ocr\`, `logs\`, a `.corrupt-` and a `.tmp` file, `before-restore-*\`, `restore-pending.json`: `files` has exactly the 7 allowed names, each the parsed file (unknown fields kept); `format` 1, `createdAt` = `now()` ISO, `appVersion`; counts 2 and 5 |
| U2 | `F031_AC1_messageWording` | `src/renderer/src/lib/data-messages.test.ts` | AC-1 sentence with 2/5 and 1/1 (singular); AC-5 additions 1 and 2 (damaged, newer, both); AC-3 invalid and newer sentences; AC-5 failure sentence; `backupDateLabel` for a fixed local date |
| U3 | `F031_AC2_restoreFinishesAfterAnyCrash` | `src/main/data/restore.test.ts` | Clean run first; then `it.each` crash points (fs throws a "crash" and the run is abandoned): after step 1, mid step 2, after step 2, mid step 3, after step 3 before step 4. A second `restoreAtStart` ends `restored`: every original byte-identical in the one `<setAside>\` (same names), every backup entry in place equal to the entry, an original not in the backup is only in `<setAside>\`, no `restore-pending.json`, outcome logged without a path |
| U4 | `F031_AC3_checkRefusesBadBackups` | `src/main/data/backup-rules.test.ts` | Table: not JSON, `format` 2, missing `createdAt`, 2,001 entries (S1), `../x.json`, `highlights/../settings.json`, `covers/a.webp`, `HIGHLIGHTS/<hex>.json`, entry not an object, `schemaVersion` "1" or 1.5, `lastBook.path` and a `recentBooks` path `\\server\share\a.pdf` → `invalid` with its reason; an entry at `schemaVersion` 999 → `newer`; a good backup → ok with counts |
| U5 | `F031_AC4_failedRestoreRollsBackByteIdentical` | `restore.test.ts` | `it.each`: the 2nd move of step 2 fails; `failOnWrite: 3`. Each: every original byte-identical in place, no file outside `originals` left, no `<setAside>\`, no `restore-pending.json`, outcome `rolled-back`, AC-4 toast text. Then a crash in the middle of the rollback: a second start (no failure) ends `restored` (P5) |
| U6 | `F031_AC6_refusesArgumentsAndUncheckedConfirm` | `src/main/ipc/data-ipc.test.ts` | Each channel with one argument, and from another sender: rejects; `data:restore-confirm` before a pick, and after an `invalid` pick: rejects, no `restore-pending.json`, `flushAll`/`restart` not called; one log line each with channel and reason, no path |
| U7 | `F031_AC6_badPendingFileIsKeptAside` | `restore.test.ts` | `restore-pending.json` damaged; `schemaVersion` 2; `setAside` `..\x` and `before-restore-1\..\..`; an `originals` name `../a.json`; a backup with a UNC `lastBook`: each → renamed `restore-pending.corrupt-<stamp>.json`, no other file moved or written (folder snapshot equal apart from that rename, nothing outside `dir` touched), outcome `corrupt`, LD1(b) toast |
| U8 | `F031_AC2_savesAfterFreezeAreDropped` | `src/main/data/data-fs.test.ts` | A `createStorage` over the freezable fs: save works; after `freeze()`, `save` resolves and the file's bytes are unchanged, no `.tmp` file; reads still work |
| U9 | `F031_AC3_fileOverTheCapIsRefusedUnread` | `src/main/ipc/data-ipc.test.ts` | S1. `data:restore-pick` with a `DataFs` whose `size` answers 25 × 1024 × 1024 + 1: `invalid`, reason `too-big`, `readFile` never called, no checked backup kept (a confirm after it rejects); at exactly 25 × 1024 × 1024 the file is read |
| U10 | `F031_AC5_tooBigDataWritesNoBackup` | `src/main/ipc/data-ipc.test.ts` | S1 (c). In-memory folder with 2,001 allowed files; and one with a single `highlights` file whose note makes the text over 25 MB: `data:backup` answers `too-big`, no write, rename or `.tmp` in the chosen folder, one `[data] backup: too big` log line without a path. 2,000 files → `saved` |

e2e (`e2e/backup-restore.spec.ts`; quiet windows; saved files written before launch where the
"given" allows it, with `writeHighlightsFile`, `writeBookState`, `writeSettingsFile`):

| Id | Test name | Asserts |
|---|---|---|
| E1 | `F031_AC1_backsUpEverything` | `two-pages.pdf` (3 highlights, one with a note) and `highlight-text.pdf` (2) opened via the test hook, theme Sepia, one library folder; back on the Library, `setNextSavePath(<temp>\<name>)`, Settings, "Back up…": `lastSaveDialog().defaultPath` ends `Book Reader backup <today>.json`; file has `format` 1, `createdAt`, `appVersion` 0.4.x, `files` keys = `snapshotSaved` names and each value = the parsed disk file; result line is AC-1's exact text with the check icon; `expectBlocked(app, 0)` |
| E2 | `F031_AC2_restoreReplacesDataAfterRestart` | From E1's state: backup; delete a highlight, theme Dark, open `one-page.pdf`, back to Library, wait until `snapshotSaved` is stable. "Restore…" (`stubOpenDialog` = backup): confirm shows AC-2's text and counts, "Cancel" focused; `Escape` closes it, nothing written; "Restore…" again, "Restore and restart" → app quits (`waitQuit`). Relaunch same folder: theme Sepia, the highlight back, `one-page.pdf` not in Recent, each restored file parsed equals its entry, the one `before-restore-*\` holds the pre-click snapshot (names and bytes), no `restore-pending.json` |
| E3 | `F031_AC3_invalidAndNewerBackupsChangeNothing` | Pick a text file named `.json` that isn't JSON: exact invalid message, no confirm `<dialog>`; pick a backup with a `schemaVersion` 999 entry: exact newer message; `snapshotSaved` byte-identical before and after; the app keeps running |
| E4 | `F031_AC4_failedRestoreKeepsData` | Backup (≥ 4 entries), confirm, quit; relaunch with `env: { BOOK_READER_E2E_RESTORE_FAIL: '3' }`, `reload: false`: AC-4 toast exact; every saved file byte-identical to the pre-click snapshot (R4); no `before-restore-*\`, no `restore-pending.json`; log has `[data] restore: rolled-back` and no path |
| E5 | `F031_AC5_cancelUnwritableDamagedNewer` | `setNextSavePath(null)`: no file in the folder, no result line. Path in a missing folder: exact failure text, folder listing of the parent unchanged (no `.tmp`). A `books\<hex>.json` holding `not json` and a `highlights\<hex>.json` at `schemaVersion` 999 written before launch: the backup lacks both, message ends `1 damaged file was left out. 1 file from a newer version was left out.`, both files' bytes unchanged |
| E6 | `F031_AC6_refusedConfirmLogsNoPath` | `callBridge(window, 'dataRestoreConfirm', [])` with nothing picked: rejected; `snapshotSaved` unchanged, no `restore-pending.json`; exactly one `[data] refused: data:restore-confirm` log line, holding no `:\` and no file name |

Manual (release gate, packaged build, visible window: warn the learner first): **M1**
`F031_AC2_packagedRelaunch` in `docs/click-through.md`: restore in `release\win-unpacked\Book
Reader.exe`; the app comes back by itself with the restored data.

Owned e2e spec: `e2e/backup-restore.spec.ts`. Also run: `e2e/settings.spec.ts` (F-022),
`e2e/saved-files.spec.ts` (F-023), `e2e/reopen.spec.ts` (F-026), `e2e/highlights-export.spec.ts`
(F-017: `writeExportFile` and the shared save-dialog stub).

## 6. Dependencies

None.

## 7. Risks and unknowns

- **R1 Memory of a backup at the limit** in main (parse + compact stringify for
  `restore-pending.json` + the stored copy). Spike S1 measured it; decided (S1 above, spec
  decision 9): 25 MB and 2,000 entries. Left as accepted: a hand-made 25 MB file can freeze main
  for about 5 s at the pick, and a 2,000-entry restore shows no window for about 8 s.
- **R2 Saves racing the freeze.** A page save that starts during the confirm's flush may land after
  it, or leave a stray `.tmp` (both harmless: `.tmp` is outside the set; the move happens at the next
  start, so the set-aside copy has the newest bytes). E2 snapshots only after the files are stable.
- **R3 `writeRestorePending` fails** (disk full) after the freeze: the confirm rejects, nothing on
  disk changed, saves stay dropped until the app closes. The page shows AC-4's sentence. Rare; a
  reader restarts anyway. Not tested beyond U6's no-write path.
- **R4 Start-up writes vs byte-identity** (E2, E4). If the tester finds main rewrites `session.json`
  at start (window state), compare that file parsed, without `window`, and say so in the report;
  every other file stays a byte compare. Do not loosen more than that.
- **R5 Relaunch through D11's lock** can only be seen in the packaged build (test mode only quits):
  M1 at the release gate.
- **R6 Nested native `<dialog>`**: the confirm opens over the modal Settings dialog; `Escape` must
  close only the confirm. Its `onClose` must not call Settings' close. Checked in E2.
- **R7** `restoreAtStart` now runs in every start: with no `restore-pending.json` it is one
  `exists` call. Every e2e start passes through it (see Shared surfaces).

## 8. Shared surfaces

| Surface | Change | Existing tests that rely on it |
|---|---|---|
| Main start order (`index.ts`) | `restoreAtStart` before `createAppSavedFiles`; no file → no change | every e2e start; `saved-files.spec.ts` F023 tests (damaged-file toasts must still come after) |
| Storage fs of settings/session, highlights, books, titles | Injected freezable fs (pass-through unless frozen) | `storage.test.ts`, `storage-safety.test.ts`, `highlights.test.ts`, `book-state.test.ts` (build their own storage: unchanged) |
| Quit flush | `flushEverything()` builds the same record as today | `quit-after-flush.test.ts`; `reopen.spec.ts`, `book-state.spec.ts`, `highlights-data.spec.ts` |
| `writeExportFile` | Body moved to `writeFileAtomic` | `write-export-file.test.ts`, `export-ipc.test.ts`, `highlights-export.spec.ts` `F017_AC1_exportFile`, `F017_AC3_disabledCancelFailure` |
| Main test hook `setNextSavePath` / `lastSaveDialog` | Shared by export and backup (one-shot answer, consumed by the next save dialog) | `highlights-export.spec.ts` (all F017 tests) |
| `e2e/helpers/launch.ts` | Optional `env` | every spec (default unchanged) |
| Settings dialog | New last section with two buttons and a nested `<dialog>` | `settings.spec.ts` `F022_AC1_panelOpensClosesAndBlocksKeys` (first radio focused, `settingsClose` exact "Close"), `open-with.spec.ts`, `ocr.spec.ts` (open the dialog) |
| `BookReaderApi` / preload | Three functions | `e2e/helpers/library.ts` `callBridge`: `CallName` gains `dataRestoreConfirm` |
| `appNotices` outbox | Restore toasts queued before the page subscribes | `notices.spec.ts` (unchanged) |
