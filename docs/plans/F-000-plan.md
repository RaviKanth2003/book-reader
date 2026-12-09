# Plan: F-000 Local storage layer

Date: 2026-11-20 · Spec: `docs/features/F-000-local-storage.md` (front matter says `in-progress`;
it passed Gate 1 and the main session set `in-progress` when building started on
`feature/F-000-local-storage`) · Branch: `feature/F-000-local-storage`

## Spec problems

None blocking. One small gap, with the safe behavior this plan uses until the learner decides, is
under Risks (R1).

## 1. Summary

After F-000, the main process has a `storage` module (`createStorage({ dir })`) that loads and
saves versioned JSON files with atomic, retried, queued writes, and that recovers damaged, older
and newer files without ever overwriting user data. Recovery notices go to the console at once and
to the renderer over `storage:notice` once it subscribes. The app runs as a single instance: a
second launch restores and focuses the window and hands its PDF path over `book:open-path`.
No feature stores anything yet; F-005, F-007 and others build on this.

## 2. Files

| File | New/changed | Purpose |
|---|---|---|
| `src/shared/ipc.ts` | changed | Channel names, `StorageNotice` types, preload API `onStorageNotice`, `onOpenPath` |
| `src/preload/index.ts` | changed | Implements the two subscribe functions (see R3) |
| `src/main/storage/errors.ts` | new | `StorageReadOnlyError`, `StorageSaveError`, `InvalidStorageNameError`, `StorageNotLoadedError` |
| `src/main/storage/stored-file.ts` | new | Pure: name check, parsing and validation, local timestamp, `.corrupt-` and `.bak` names |
| `src/main/storage/migrate.ts` | new | Pure: `runMigrations` (N → N+1 chain) |
| `src/main/storage/notices.ts` | new | Pure: `makeNotice` (message table); `createNoticeSink` (console + outbox) |
| `src/main/storage/storage-fs.ts` | new | The small file-system port storage uses, and its `node:fs/promises` implementation |
| `src/main/storage/storage.ts` | new | `createStorage`: load, save, per-file queue, retry |
| `src/main/ipc/outbox.ts` | new | Pure: holds messages for one channel until a target subscribes, then sends in order |
| `src/main/ipc/subscriptions.ts` | new | Electron glue: `ipcMain` subscribe handlers attach/detach an outbox (validates the sender) |
| `src/main/single-instance.ts` | new | `pdfPathFromArgv` (pure) and `handleSecondInstance` |
| `src/main/app-storage.ts` | new | The app's storage folder, lazy `getAppStorage()`, and the `storageNotices` outbox |
| `src/main/index.ts` | changed | Single-instance lock, `second-instance` handler, subscription wiring |
| `src/main/storage/*.test.ts`, `src/main/ipc/outbox.test.ts`, `src/main/single-instance.test.ts` | new | Unit tests (section 5) |
| `e2e/single-instance.spec.ts` | new | AC-7 end to end |

Delete `src/main/storage/.gitkeep` and `src/main/ipc/.gitkeep` once those folders have files.

## 3. Interfaces

```ts
// src/shared/ipc.ts
export const IpcChannel = {
  storageNotice: 'storage:notice',                    // main → renderer, payload StorageNotice
  storageNoticeSubscribe: 'storage:notice-subscribe', // renderer → main, no payload
  bookOpenPath: 'book:open-path',                     // main → renderer, payload: absolute path
  bookOpenPathSubscribe: 'book:open-path-subscribe'   // renderer → main, no payload
} as const
export type StorageNoticeKind = 'recovered' | 'migration-failed' | 'read-only' | 'save-failed'
export interface StorageNotice { kind: StorageNoticeKind; file: string; message: string }
export interface BookReaderApi {
  /** Registers the listener, then sends the subscribe message. Returns an unsubscribe function. */
  onStorageNotice(callback: (notice: StorageNotice) => void): () => void
  onOpenPath(callback: (path: string) => void): () => void
}
```

```ts
// src/main/storage/errors.ts — each sets `name` to its class name
export class StorageReadOnlyError extends Error { readonly file: string }   // save to a read-only file
export class StorageSaveError extends Error { readonly file: string }       // all attempts failed; `cause` = last fs error
export class InvalidStorageNameError extends Error { readonly storageName: unknown }
export class StorageNotLoadedError extends Error { readonly file: string }  // save before load (R2)
```

```ts
// src/main/storage/stored-file.ts (pure)
export type StoredObject = Record<string, unknown>
export const STORAGE_NAME_PATTERN: RegExp                   // /^[a-z0-9-]+$/
export function isValidStorageName(name: unknown): name is string
export type ParsedFile = { ok: true; version: number; data: StoredObject } | { ok: false }
/** ok only for a JSON object whose schemaVersion is an integer ≥ 1. `data` has schemaVersion removed. */
export function parseStoredFile(text: string): ParsedFile
export function formatLocalTimestamp(date: Date): string    // 'YYYYMMDD-HHmmss', local time
/** n = 1 → 'settings.corrupt-20261120-143005.json'; n = 2 → '…-143005-2.json' */
export function corruptFileName(name: string, date: Date, n: number): string
/** n = 1 → 'settings.v1.bak.json'; n = 2 → 'settings.v1.bak-2.json' */
export function backupFileName(name: string, version: number, n: number): string
```

```ts
// src/main/storage/migrate.ts (pure)
export type Migration = (data: StoredObject) => StoredObject   // data without schemaVersion
export type Migrations = Readonly<Record<number, Migration>>   // key N: version N → N+1
export type MigrationResult =
  | { ok: true; data: StoredObject }
  | { ok: false; reason: 'missing-step' | 'threw' | 'not-an-object'; fromVersion: number }
export function runMigrations(data: StoredObject, fromVersion: number, toVersion: number,
  migrations: Migrations): MigrationResult
```

```ts
// src/main/storage/notices.ts
export function makeNotice(kind: 'recovered', file: string, keptAs: string): StorageNotice
export function makeNotice(kind: Exclude<StorageNoticeKind, 'recovered'>, file: string): StorageNotice
/** Returns the `notify` function: writes `[storage] <kind>: <message>` with `log`, then pushes to the outbox. */
export function createNoticeSink(deps: { outbox: Outbox<StorageNotice>; log: (line: string) => void }):
  (notice: StorageNotice) => void
```
`file` is `<name>.json`. Messages are exactly the spec's table. In the app, `log` is `console.warn`
(the C-001 smoke test fails on console errors; a notice is not an app error).

```ts
// src/main/storage/storage-fs.ts
export interface StorageFs {
  readFile(path: string): Promise<string>                     // utf8; rejects with code 'ENOENT' if missing
  writeFileDurable(path: string, text: string): Promise<void> // open 'w', write, FileHandle.sync(), close
  rename(from: string, to: string): Promise<void>
  copyFile(from: string, to: string): Promise<void>
  exists(path: string): Promise<boolean>
  unlink(path: string): Promise<void>
  mkdir(path: string): Promise<void>                          // recursive
}
export const nodeStorageFs: StorageFs
```
A plain object, so tests make fakes with `{ ...nodeStorageFs, rename: … }` over a real temp folder.

```ts
// src/main/storage/storage.ts
export interface LoadOptions<T> { defaults: T; currentVersion: number; migrations: Migrations }
export interface LoadResult<T> { data: T; readOnly: boolean }
export interface Storage {
  load<T extends object>(name: string, options: LoadOptions<T>): Promise<LoadResult<T>>
  save<T extends object>(name: string, data: T): Promise<void>
}
export interface StorageOptions {
  dir: string
  notify?: (notice: StorageNotice) => void   // default: no-op
  fs?: StorageFs                             // default: nodeStorageFs
  sleep?: (ms: number) => Promise<void>      // default: setTimeout; tests record the delays
  now?: () => Date                           // default: () => new Date()
}
export const RENAME_RETRY_DELAYS_MS: readonly [50, 100, 200, 400, 800]
export function createStorage(options: StorageOptions): Storage
```

Behavior (the tester's reference):
- Both `load` and `save` reject with `InvalidStorageNameError` for a bad name, before any file
  access. `load` rejects with `TypeError` if `currentVersion` isn't an integer ≥ 1.
- Loads and saves of one name share one promise chain (a failed operation doesn't block the
  next). Storage remembers `{ currentVersion, readOnly }` per name from `load`.
- **save:** read-only → reject `StorageReadOnlyError` (no notice, no file touched). Not loaded
  → reject `StorageNotLoadedError`. Otherwise `mkdir(dir)`, `writeFileDurable(<name>.json.tmp,
  JSON.stringify({ schemaVersion: currentVersion, ...dataWithoutSchemaVersion }, null, 2))`,
  then `rename(tmp, <name>.json)`. Only `EPERM`/`EBUSY` from `rename` are retried, after
  `sleep(50, 100, 200, 400, 800)`. Any final failure (6th rename, other rename error, write
  error such as `ENOSPC`/`EACCES`): `unlink(tmp)` (errors ignored), `notify(save-failed)`, reject
  `StorageSaveError`.
- **load:** `unlink(<name>.json.tmp)` (ENOENT ignored), then read `<name>.json`:
  - missing → defaults, `readOnly: false`, no notice, nothing created (AC-6)
  - `parseStoredFile` not ok → first free `corruptFileName(n = 1, 2, …)` (checked with
    `exists`), `rename` it there (same EPERM/EBUSY retry), `notify(recovered)`, defaults,
    `readOnly: false` (AC-3)
  - version = current → data, `readOnly: false`
  - version > current → data, `readOnly: true`, `notify(read-only)` (AC-5)
  - version < current → `copyFile` to the first free `backupFileName`; then `runMigrations`;
    failure → defaults, `readOnly: true`, `notify(migration-failed)`, file untouched; success →
    write it through the save path, return migrated data, `readOnly: false` (AC-4). If the
    `.bak` copy fails, treat it as a migration failure (never migrate without a backup).
- `data` returned is the stored object without `schemaVersion`, typed as `T` (storage checks only
  the version; each feature narrows its own fields, R5).

```ts
// src/main/ipc/outbox.ts (pure)
export interface MessageTarget { send(channel: string, payload: unknown): void; isDestroyed(): boolean }
export interface Outbox<T> {
  push(message: T): void   // sends now if attached and not destroyed, otherwise queues
  attach(target: MessageTarget): void   // flushes the queue in order, then sends live
  detach(): void           // later messages queue again
}
export function createOutbox<T>(channel: string): Outbox<T>
```

```ts
// src/main/ipc/subscriptions.ts
/** ipcMain.on(subscribeChannel): ignore unless event.sender === win.webContents, then outbox.attach(sender).
 *  Detaches on the webContents' 'did-start-loading' (reload) and on window 'closed'. */
export function registerOutboxSubscription(win: BrowserWindow, subscribeChannel: string,
  outbox: Pick<Outbox<unknown>, 'attach' | 'detach'>): void
```

```ts
// src/main/single-instance.ts
export interface InstanceWindow { isMinimized(): boolean; restore(): void; focus(): void }
/** Last argument not starting with '-' whose lower case ends in '.pdf', resolved with
 *  path.win32.resolve(workingDirectory, arg); null if none. */
export function pdfPathFromArgv(argv: readonly string[], workingDirectory: string): string | null
/** Restores if minimized, focuses (when a window exists), then pushes the path (if any) to openPaths. */
export function handleSecondInstance(argv: readonly string[], workingDirectory: string,
  deps: { window: InstanceWindow | null; openPaths: Outbox<string> }): void
```

```ts
// src/main/app-storage.ts
export const storageNotices: Outbox<StorageNotice>
/** Normal: join(appData, 'BookReader') = %APPDATA%\BookReader\. Test mode: join(userData, 'BookReader'),
 *  so e2e runs never touch real data. */
export function storageDir(paths: { appData: string; userData: string }, testMode: boolean): string
/** Created on first call, with notify = createNoticeSink({ outbox: storageNotices, log: console.warn }). */
export function getAppStorage(): Storage
```

`index.ts`: `if (!app.requestSingleInstanceLock()) app.quit()` before anything else; otherwise
register `second-instance` (`(_event, argv, workingDirectory) => handleSecondInstance(argv,
workingDirectory, { window: mainWindow, openPaths })`), create the window in `whenReady` as today,
keep it in `mainWindow` (reset to `null` on `closed`), and call `registerOutboxSubscription` for
both outboxes.

## 4. Steps

Each step ends with `npm run typecheck` and `npm run lint` passing.

| # | Do | ACs | Check |
|---|---|---|---|
| 1 | Shared contracts in `src/shared/ipc.ts`; preload implements `onStorageNotice` / `onOpenPath` (`ipcRenderer.on`, then `ipcRenderer.send(subscribe)`; return a function that removes the listener; never expose `ipcRenderer`) | 2–5, 7 | typecheck; `npm run test:e2e` smoke test still passes |
| 2 | `errors.ts`, `stored-file.ts`, `migrate.ts`, `makeNotice` in `notices.ts` | 3, 4, 5, 2 | pure unit tests pass |
| 3 | `storage-fs.ts` | 1, 2 | typecheck |
| 4 | `storage.ts`: `createStorage`, name check, per-name state, `save` (tmp + fsync + rename, retry, cleanup, notice, queue, `mkdir`), `load` for missing and current-version files | 2, 6 | AC-2 and AC-6 unit tests |
| 5 | `load`: leftover `.tmp` removal; damaged file path with unique `.corrupt-` name | 1, 3 | AC-1 and AC-3 unit tests |
| 6 | `load`: newer → read-only; older → `.bak` then migrations then save; failure → read-only defaults | 4, 5 | AC-4 and AC-5 unit tests |
| 7 | `outbox.ts`, `createNoticeSink` | 3, 7 | outbox unit tests |
| 8 | `single-instance.ts` | 7 | AC-7 unit tests |
| 9 | Spike first (R4): launch the built app with `--user-data-dir=<tmp>` and confirm `app.getPath('userData')` is that folder and a second spawned process exits. Then `subscriptions.ts`, `app-storage.ts`, `index.ts` wiring | 7 | `e2e/single-instance.spec.ts` and smoke test pass |
| 10 | Final: `typecheck`, `lint`, `test`, `test:e2e`, `check-pins`, `check-ac -- F-000` | all | all green; check-ac reports 7 of 7 |

## 5. Tests

Unit tests use a fresh real temp folder per test (`mkdtemp` under `os.tmpdir()`, removed after),
`fs` fakes built by spreading `nodeStorageFs`, a recording `sleep` that resolves at once, a fixed
`now` (`new Date(2026, 10, 20, 14, 30, 5)`, local time, so names read `…-20261120-143005…`) and a
recording `notify`. Name used: `settings`. No fixtures except AC-7 e2e.

**`src/main/storage/storage.test.ts`**

| Test | Asserts |
|---|---|
| `F000_AC1_interruptedSaveKeepsOriginal` | Saved `{a:1}`; a `settings.json.tmp` with valid `{"schemaVersion":1,"a":2}` left behind; a new storage instance loads `{a:1}`, `readOnly: false`; `.tmp` no longer exists; no notice |
| `F000_AC1_crashBeforeRenameLeavesOriginal` | Fake `rename` that never settles (the process "dies" there): after the tmp write, `settings.json` bytes are unchanged; a new instance over the same folder (real fs) loads the original and removes the `.tmp` |
| `F000_AC1_tmpNeverReadAsData` | Only `settings.json.tmp` exists → defaults, no notice, `.tmp` removed, no `settings.json` created |
| `F000_AC2_renameFailsFiveTimesThenSucceeds` | `rename` throws `EPERM` 5 times then works → save resolves; file holds the new data; 6 rename calls; sleeps `[50,100,200,400,800]`; no notice |
| `F000_AC2_ebusyIsRetried` | Same with `EBUSY` failing twice → resolves; sleeps `[50,100]` |
| `F000_AC2_renameFailsSixTimesRejects` | `EPERM` every time → rejects `StorageSaveError`; 6 rename calls; sleeps `[50,100,200,400,800]`; original bytes unchanged; no `.tmp`; exactly one notice `{ kind: 'save-failed', file: 'settings.json', message: "Couldn't save settings.json. Your last change may be lost." }` |
| `F000_AC2_diskFullFailsWithoutRetry` | `writeFileDurable` rejects `ENOSPC` → rejects `StorageSaveError`; `rename` never called; no sleeps; no `.tmp`; original unchanged; one `save-failed` notice |
| `F000_AC2_savesOfSameFileRunInOrder` | Fake fs logs operations; first rename held on a deferred promise; `save(A)` and `save(B)` started without awaiting → log is write A, rename A, write B, rename B; file holds B |
| `F000_AC2_failedSaveDoesNotBlockNextSave` | First save fails (6× `EPERM`), second succeeds and its data is on disk |
| `F000_AC2_missingFolderCreatedOnFirstSave` | `dir` = `<tmp>/a/BookReader` (absent): `load` leaves it absent; `save` creates it and `settings.json` |
| `F000_AC2_savedFileHasSchemaVersion` | After load with `currentVersion: 3` and `save({ a: 1, schemaVersion: 99 })`, file parses to `{ schemaVersion: 3, a: 1 }`; the write went through `writeFileDurable` (spy) |
| `F000_AC3_damagedFileKeptAside` (`it.each`) | For each content: `''`, `'   '`, `'{broken'`, `'[]'`, `'null'`, `'42'`, `'"1.5"'`, `'{}'`, `'{"schemaVersion":0}'`, `'{"schemaVersion":-1}'`, `'{"schemaVersion":1.5}'`, `'{"schemaVersion":"1"}'` → defaults, `readOnly: false`; `settings.json` gone; `settings.corrupt-20261120-143005.json` has the exact original bytes; one `recovered` notice |
| `F000_AC3_corruptNameTakenGetsSuffix` | `…-143005.json` and `…-143005-2.json` exist → damaged file kept as `…-143005-3.json`; the two existing files unchanged |
| `F000_AC3_recoveredMessageText` | Notice equals `{ kind: 'recovered', file: 'settings.json', message: "Couldn't read settings.json. It was kept as settings.corrupt-20261120-143005.json and defaults are used." }` |
| `F000_AC3_saveAfterRecoveryKeepsCorruptCopy` | After recovery, `save` writes a new `settings.json`; the `.corrupt-` file's bytes are unchanged |
| `F000_AC3_invalidNameRejected` (`it.each`) | `'..\\x'`, `'../x'`, `'Settings'`, `'a.json'`, `''`, `'a b'` → `load` and `save` reject `InvalidStorageNameError`; temp folder and its parent gain no files |
| `F000_AC4_migratesV1ToV2` | File `{"schemaVersion":1,"a":1}`, current 2, step `1: d => ({ ...d, b: 2 })` → returns `{a:1,b:2}`, `readOnly: false`; file parses to `{schemaVersion:2,a:1,b:2}`; `settings.v1.bak.json` has the exact original bytes; no notice |
| `F000_AC4_stepsRunInOrder` | v1 → current 3 with steps 1 and 2 that record calls: order 1 then 2, step 2 receives step 1's output |
| `F000_AC4_backupWrittenBeforeMigration` | Operation log: `copyFile(→ settings.v1.bak.json)` comes before the migrated `writeFileDurable`; a spy step confirms the `.bak` exists when step 1 runs |
| `F000_AC4_backupNameTakenGetsSuffix` | `settings.v1.bak.json` exists → new copy `settings.v1.bak-2.json`; the old one unchanged |
| `F000_AC4_missingStepFails` | v1 → current 3, only step 2 → original bytes unchanged; defaults, `readOnly: true`; notice `{ kind: 'migration-failed', file: 'settings.json', message: "Couldn't update settings.json to the new format. It was left unchanged; changes to it won't be saved." }`; then `save` rejects `StorageReadOnlyError` |
| `F000_AC4_throwingStepFails` | Step 1 throws → same assertions as above |
| `F000_AC5_newerVersionReadOnly` | `{"schemaVersion":999,"a":1}`, current 1 → `{a:1}`, `readOnly: true`; file bytes unchanged; notice `{ kind: 'read-only', file: 'settings.json', message: "settings.json was made by a newer version of Book Reader. Update the app; changes to it won't be saved." }` |
| `F000_AC5_saveRejectsWithReadOnlyError` | Then `save` rejects with an instance of `StorageReadOnlyError`; bytes unchanged; no `.tmp`; no further notice |
| `F000_AC6_missingFileReturnsDefaults` | Empty temp folder → defaults (same values), `readOnly: false`; folder still empty; no notice |
| `F000_AC6_missingFolderNotCreatedOnLoad` | `dir` doesn't exist → still doesn't after `load` |
| `storage_saveBeforeLoadRejects` | `save` on a never-loaded name rejects `StorageNotLoadedError`; no file created (not an AC test; covers R2) |

**`src/main/storage/stored-file.test.ts`**

| Test | Asserts |
|---|---|
| `F000_AC3_timestampIsLocalTime` | `formatLocalTimestamp(new Date(2026, 0, 2, 3, 4, 5))` = `'20260102-030405'` |
| `F000_AC3_validFileAccepted` | `parseStoredFile('{"schemaVersion":2,"a":1}')` = `{ ok: true, version: 2, data: { a: 1 } }` |

**`src/main/storage/migrate.test.ts`**

| Test | Asserts |
|---|---|
| `F000_AC4_runMigrationsMissingStep` | From 1 to 3 with only step 2 → `{ ok: false, reason: 'missing-step', fromVersion: 1 }` |
| `F000_AC4_runMigrationsNonObjectResult` | A step returning `null` or an array → `{ ok: false, reason: 'not-an-object' }`; a throwing step → `reason: 'threw'` |

**`src/main/storage/notices.test.ts`**

| Test | Asserts |
|---|---|
| `F000_AC3_noticesAlsoWrittenToConsole` | `createNoticeSink` with a recording `log` and a stub outbox: each notice gives one log line `[storage] recovered: <message>` and one `push` |

**`src/main/ipc/outbox.test.ts`**

| Test | Asserts |
|---|---|
| `F000_AC3_noticesQueuedUntilRendererSubscribes` | 3 notices pushed before `attach` → nothing sent; on `attach` the stub target gets all 3 on `storage:notice` in push order; a 4th is sent at once |
| `F000_AC7_outboxQueuesAgainAfterDetach` | After `detach` (reload) a message queues and is sent on the next `attach`; a destroyed target (`isDestroyed() === true`) is never sent to |

**`src/main/single-instance.test.ts`** (stub window records calls; real outbox with a stub target)

| Test | Asserts |
|---|---|
| `F000_AC7_restoresFocusesAndSendsPath` | Minimized window, argv `['electron.exe', '.', 'C:\\Books\\a.pdf']` → `restore`, `focus` called; target receives `('book:open-path', 'C:\\Books\\a.pdf')` |
| `F000_AC7_notMinimizedIsNotRestored` | Not minimized → `restore` not called, `focus` called |
| `F000_AC7_noPdfArgumentOnlyFocuses` | argv without a PDF → focus only, nothing sent |
| `F000_AC7_nonPdfArgumentIgnored` | `'C:\\x\\notes.txt'`, `'--user-data-dir=C:\\t.pdf'` → nothing sent, still focused |
| `F000_AC7_upperCasePdfAccepted` | `'C:\\Books\\B.PDF'` → sent unchanged |
| `F000_AC7_relativePathResolvedAgainstWorkingDirectory` | `'book.pdf'` with `workingDirectory` `'C:\\Users\\me\\Books'` → `'C:\\Users\\me\\Books\\book.pdf'` |
| `F000_AC7_rendererNotReadyHoldsPath` | Outbox not attached → nothing sent; after `attach` the path is sent once |
| `F000_AC7_noWindowYetHoldsPath` | `window: null` → no throw; the path is held and sent on `attach` |

**`e2e/single-instance.spec.ts`** (fixture: `test-fixtures/books/Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf`, path only; the file is never read)

| Test | Asserts |
|---|---|
| `F000_AC7_secondLaunchHandsPathToRunningWindow` | First app: `electron.launch` with `[appDir, --user-data-dir=<new temp dir>]`, `BOOK_READER_E2E=1`. Start (don't await yet) `window.evaluate` that resolves with the first path given to `window.bookReader.onOpenPath`. Install a spy on the window instance's `focus` via `app.evaluate`; `minimize()` and wait for `isMinimized()`. Spawn the second process with `child_process.spawn` (exe = what `require('electron')` returns in Node), args `[appDir, --user-data-dir=<same dir>, <absolute fixture path>]`, same env → it exits with code 0 within 10 s; the first window: `isMinimized() === false`, focus spy called; the evaluate resolves with the absolute fixture path |

Totals: 43 tests (42 named with an AC id, 1 extra), 42 unit + 1 e2e. Every AC has at least one.
Don't skip at runtime (`test.skip()` inside a body still counts for check-ac, per backlog); the
e2e needs no file check because the path is only passed on.

## 6. Dependencies

None. Everything uses Node (`node:fs/promises`, `node:path`, `node:child_process`), Electron,
Vitest and Playwright, already pinned.

## 7. Risks and unknowns

- **R1 Gap: two load failures have no notice kind.** If `settings.json` exists but can't be read
  (for example `EACCES`, or still `EBUSY`), or a damaged file can't be renamed aside after the
  retries, none of the four messages fits. Plan: return defaults marked `readOnly: true` (so the
  file is never overwritten, AC-3's rule), write a console warning, no notice. Ask the learner
  whether a fifth notice kind is wanted; it isn't needed to pass any AC.
- **R2 `save` needs a prior `load`.** `save(name, data)` has no version argument, and read-only
  state comes from `load`, so storage remembers both per name and rejects a save of a name never
  loaded (`StorageNotLoadedError`). `schemaVersion` is added by storage and stripped from `data`.
- **R3 Preload ownership.** F-001's spec lists `onOpenPath` and `onStorageNotice` in its preload
  API. F-000 builds them here because "queue until the renderer subscribes" needs a subscribe
  message, and the AC-7 e2e then observes the real path into the page. F-001 uses them as they
  are and adds UI. If the main session prefers F-001 to own them, the e2e can instead emit the
  subscribe message from main via `app.evaluate` and spy on `webContents.send`.
- **R4 `--user-data-dir` and the lock (check first in step 9).** Electron should honor the
  switch for `app.getPath('userData')`, where `requestSingleInstanceLock` keeps its lock. If it
  doesn't, fall back to an env var read only in test mode that calls `app.setPath('userData', …)`
  before ready. Playwright's `electron.launch` can't drive the second process (it exits before
  Playwright connects), so the second launch uses `spawn`.
- **R5 Shape checks.** Storage only checks `schemaVersion`; `data` is returned typed as `T`.
  Each feature narrows its own fields (no `any`).
- **R6 Focus on Windows.** Windows can refuse focus to a background process, so `isFocused()` may
  be flaky in e2e. The e2e checks that `focus()` was called and the window is not minimized; the
  unit test covers the logic.
- **R7 Migration saved but the write fails.** The migrated data is returned (`readOnly: false`),
  the save path sends `save-failed`, and the next save tries again; the `.bak` already exists.
- **R8 Choices left to the implementation:** `-N` goes just before `.json` for both kinds
  (`settings.v1.bak-2.json`); the last `.pdf` argument wins when argv has several; held open paths
  are all sent in order (F-001's "latest wins" handles several); window reload detaches both
  outboxes until the page subscribes again.
- **Test-mode storage folder:** `storageDir` uses the user-data folder under e2e, so tests never
  write to the real `%APPDATA%\BookReader\`. The C-001 smoke test still uses the default user-data
  folder, so it would fail to get the lock if the learner has the app open in `npm run dev`;
  moving it to a temp `--user-data-dir` is a one-line change, not part of this spec (candidate).
- **Backlog → Technical:** no item names F-000. The `web-contents-created` / permission-handler
  hardening and blocked-request recording are outside this spec; left for F-001 / F-023.
- **For F-001's plan:** main must accept `readBook` only for paths it handed out; F-001 can
  record paths when `openPaths` sends them. Launching the first instance with a PDF argument
  ("Open with") is F-018.
