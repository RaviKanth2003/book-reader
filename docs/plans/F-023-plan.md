# Plan: F-023 Window state, logs and the saved-file module

2026-11-21 · spec `docs/features/F-023-window-state-logging.md` (ready) · release `docs/releases/v0.1b.md`

## Spec problems

> **Decided by the learner 2026-11-21:** problem 1 → option (a); problem 2 → shrink the default
> to fit; step 9's CLAUDE.md wording approved (applied by the main session). Both are in the spec.

1. **The test-mode-off e2e run writes the learner's real data.** Outside test mode
   `storageDir()` (`src/main/app-storage.ts`) is `%APPDATA%\BookReader`, whatever
   `--user-data-dir` says. Until now nothing was written at startup. With F-023, every normal-mode
   launch writes `session.json` (the window, on close) and `logs\main.log` there. So
   `e2e/test-mode-off.spec.ts`, and this plan's "test fields absent in a normal run" check, would
   replace the reader's saved window and add test lines to their real log. Options:
   (a) when `--user-data-dir` is on the command line (`app.commandLine.hasSwitch('user-data-dir')`),
   the storage dir is `<userData>\BookReader` in normal mode too. This is a small change to F-000's
   path rule and a harmless switch in production. (b) Accept the overwrite. (c) Stop running a
   normal-mode e2e. Planner's suggestion: (a), with one line added to `storageDir` and its unit
   test. The plan assumes (a) until the learner decides. If the learner picks (b) or (c), drop
   step 3's switch and test row U-SD.
2. **Default window on a small screen (minor).** The spec says "1280 × 800, centered" for a first
   launch and AC-4, but AC-2's shrink rule only covers off-screen saved bounds. On a work area
   smaller than 1280 × 800 (for example a 1366 × 768 laptop) the window would stick out. The plan
   sends `null` through the same rule: 1280 × 800 centered on the primary work area, shrunk to fit,
   never below 640 × 480. The AC-4 e2e asserts that rule, which is exactly 1280 × 800 on a large
   enough screen. Needs the learner's confirmation.

## 1. Summary

After F-023:
- Every saved file goes through `createSavedFile` (`src/main/saved/`) on F-000. It gives
  per-field validation, defaults merged in, unknown fields kept, and `patch` as the only write.
  Two instances exist: `settings` (no fields yet; `testA`/`testB` under e2e only) and `session`
  (`window`). Both load before the window is created.
- The renderer gets `getSaved`/`patchSaved` (`saved:get`/`saved:patch`). It sees only the fields
  it may write.
- The window comes back with its saved bounds and maximized state, moved on-screen if needed.
- `logs\main.log` (electron-log 5.4.4, 1 MiB, one `main.old.log`) gets the start line, storage
  notices, failed opens, blocked requests and renderer warnings.
- If the renderer crashes, the window reloads and a toast says so. A second crash within 60 s
  shows a Reload/Quit message box.

## 2. Files

| File | New/changed | Purpose |
|---|---|---|
| `package.json` | changed | `"electron-log": "5.4.4"` in `dependencies` (main imports it at runtime; electron-vite keeps deps external) |
| `src/shared/ipc.ts` | changed | Channels `saved:get`, `saved:patch`, `log:write`, `app:notice`, `app:notice-subscribe`. Types `SavedFileName`, `Settings`, `SessionView`, `SavedViews`, `SavedResult`, `AppNotice`, `LogLevel`. `BookReaderApi` gets `getSaved`, `patchSaved`, `log`, `onAppNotice` |
| `src/shared/e2e.ts` | changed | `TestSettings` |
| `src/main/log.ts` (+ `.test.ts`) | new | `configureLog`, `getLog`, `createRendererLogGate`, `MAX_LOG_BYTES` |
| `src/main/saved/saved-fields.ts` (+ `.test.ts`) | new | Pure: `FieldSpec`, `mergeStored`, `checkPatch`, `pickFields` |
| `src/main/saved/saved-file.ts` (+ `.test.ts`) | new | `createSavedFile` |
| `src/main/saved/app-files.ts` | new | `Session`, field specs, `createAppSavedFiles` (the `settings` and `session` instances) |
| `src/main/ipc/saved-ipc.ts` (+ `.test.ts`) | new | `savedGet`, `savedPatch` (pure-ish, tested directly), `registerSavedIpc` |
| `src/main/ipc/log-ipc.ts` | new | `registerLogIpc` (`log:write`, sender check, gate) |
| `src/main/window-state.ts` (+ `.test.ts`) | new | `isWindowState`, `placeWindow`, `trackWindowState` |
| `src/main/crash-policy.ts` (+ `.test.ts`) | new | `createCrashPolicy` (pure, injected clock) |
| `src/main/renderer-watch.ts` | new | `watchRenderer`: `render-process-gone` / `unresponsive` handlers, reload, message box |
| `src/main/window.ts` | changed | Options `bounds`, `maximized`, `backgroundColor` (default `DEFAULT_BACKGROUND_COLOR = '#f7f5ff'`, Light `--bg`) |
| `src/main/index.ts` | changed | Startup order, saved files, window tracking, IPC registration, crash watch, `will-quit` flush, start line, request log → log |
| `src/main/app-storage.ts` | changed | Notice sink logs through `getLog().warn`. Exports `storageNoticeSink` and `appNotices` (the `app:notice` outbox). Applies spec problem 1 (a) |
| `src/main/request-log.ts` | changed | Option `onBlocked?(url: string)`, called with the URL already cut to 200 characters |
| `src/main/book-files.ts`, `src/main/ipc/book-ipc.ts` | changed | Main's `warn` → `getLog().warn`. For an allowed path that then fails: `[open] couldn't open <file name>: <code>`. Refused paths keep `[open] couldn't open a book: <code>` (no attacker text in the log) |
| `src/main/ipc/subscriptions.ts` | changed | Also detach on `render-process-gone` (a notice pushed after a crash would go to the dead page) |
| `src/preload/index.ts` | changed | `getSaved`, `patchSaved`, `log`, `onAppNotice` |
| `src/renderer/src/app-log.ts` | new | `warn(message)`: `console.warn` + `window.bookReader.log('warn', …)`, read lazily so importing it in unit tests is safe |
| `book-view.tsx`, `navigation.tsx`, `features/open-book/index.ts`, `pdf/index.ts` | changed | Their `warn` uses `app-log.ts` |
| `src/renderer/src/features/open-book/book-opener.ts` | changed | On a `loadDocument` failure (still the latest request): `warn("[open] couldn't open <file name>: <error name>")` |
| `src/renderer/src/app-events.ts` | changed | `onAppNotice` → `notices.push('storage', message)` |
| `e2e/helpers/launch.ts` | changed (tester) | `launchApp({ userDataDir?, reload? })`: reuse a folder; `reload: false` skips the initial reload so queued startup toasts stay visible. `close({ keepUserData? })`. `logText(launched)` reads `<userDataDir>\BookReader\logs\main.log` |
| `src/main/index.ts` test hook | changed | `pushStorageNotice` goes through `storageNoticeSink`, so it also logs (AC-5) |
| `src/main/book-files.test.ts`, `src/renderer/src/app-events.test.ts` | changed (tester) | Deliberate updates, not weakened: line 242 expects `[open] couldn't open a.pdf: ${code}`; the fake api gains `onAppNotice` |
| `CLAUDE.md` | changed by the main session after the learner approves the wording (step 9) | Conventions rule |

## 3. Interfaces

```ts
// src/shared/ipc.ts
export type SavedFileName = 'settings' | 'session'
export type Settings = Record<never, never>          // F-005/F-006/F-022 turn this into an interface
export type SessionView = Record<never, never>       // F-026 adds lastBook
export interface SavedViews { settings: Settings; session: SessionView }
export interface SavedResult<V> { data: V; readOnly: boolean }
export type LogLevel = 'warn' | 'error'
export interface AppNotice { message: string }
// IpcChannel += savedGet: 'saved:get', savedPatch: 'saved:patch', logWrite: 'log:write',
//               appNotice: 'app:notice', appNoticeSubscribe: 'app:notice-subscribe'
// BookReaderApi +=
getSaved<F extends SavedFileName>(file: F): Promise<SavedResult<SavedViews[F]>>
patchSaved<F extends SavedFileName>(file: F, changes: Partial<SavedViews[F]>): Promise<SavedResult<SavedViews[F]>>
log(level: LogLevel, message: string): void          // send, fire-and-forget
onAppNotice(callback: (notice: AppNotice) => void): () => void   // subscribe once (app-events)

// src/shared/e2e.ts
export interface TestSettings { testA: string; testB: string }

// src/main/saved/saved-fields.ts (pure)
export interface FieldSpec<T> { default: T; isValid(value: unknown): value is T }
export type FieldSpecs<D> = { readonly [K in keyof D]-?: FieldSpec<D[K]> }
export interface MergeResult<D> { data: D; unknown: Record<string, unknown>; invalid: string[] }
/** Defaults, with each valid stored field on top; invalid → default (named in `invalid`);
 *  keys not in `fields` → `unknown`, unchanged. Values are deep-copied. */
export function mergeStored<D extends object>(stored: Record<string, unknown>, fields: FieldSpecs<D>): MergeResult<D>
export type PatchRejection = 'not-an-object' | 'unknown-field' | 'not-writable' | 'invalid-value'
export type PatchCheck =
  | { ok: true; changes: Record<string, unknown> }
  | { ok: false; field: string | null; reason: PatchRejection }
/** Plain object (prototype Object or null); every key in `fields`; in `writable` unless 'all';
 *  every value passes its validator. Stops at the first problem. */
export function checkPatch(changes: unknown, fields: FieldSpecs<object>, writable: readonly string[] | 'all'): PatchCheck
export function pickFields(data: object, keys: readonly string[]): Record<string, unknown>

// src/main/saved/saved-file.ts
export interface SavedFileOptions<D extends object> {
  storage: Pick<Storage, 'load' | 'save'>
  name: string                       // 'settings' → settings.json
  currentVersion: number
  migrations: Migrations
  fields: FieldSpecs<D>
  rendererFields: readonly (keyof D & string)[]   // writable by the renderer = the renderer's view
  log: Pick<Log, 'warn'>
}
export interface SavedFile<D extends object> {
  readonly name: string
  readonly fields: FieldSpecs<D>
  readonly rendererFields: readonly (keyof D & string)[]
  load(): Promise<void>
  /** Throws Error before load(). */
  get(): SavedResult<D>
  /** checkPatch(…, 'all'); invalid → rejects TypeError naming the field, never the value, nothing
   *  changes. Else merges into memory synchronously; read-only → resolves without saving; otherwise
   *  saves { ...unknown, ...data } through F-000 and resolves after it. A failed save resolves too
   *  (memory keeps the change; F-000 sent save-failed; one log line). */
  patch(changes: Partial<D>): Promise<SavedResult<D>>
  /** Resolves when every save started so far has settled (used by will-quit). */
  flush(): Promise<void>
}
export function createSavedFile<D extends object>(options: SavedFileOptions<D>): SavedFile<D>
// load(): storage.load(name, { defaults: {}, currentVersion, migrations }) → mergeStored;
// one log line per invalid field: `[saved] settings.json: "a" isn't valid; the default is used.`

// src/main/saved/app-files.ts
export interface Session { window: WindowState | null }
export interface AppSavedFiles { settings: SavedFile<Settings>; session: SavedFile<Session> }
/** settings: no fields (testMode: testA/testB, '' default, string validator, renderer-writable);
 *  session: window (isWindowState, default null, not renderer-writable). Both schemaVersion 1, no migrations. */
export function createAppSavedFiles(deps: { storage: Storage; log: Log; testMode: boolean }): AppSavedFiles

// src/main/ipc/saved-ipc.ts
export interface SavedIpcDeps {
  files: { settings: SavedFile<object>; session: SavedFile<object> }
  log: Pick<Log, 'warn'>
  /** Extra per-value rule; returns a rejection reason or null. F-026 adds the lastBook path check. */
  checkValue?(file: SavedFileName, field: string, value: unknown): string | null
}
/** Unknown file → throws Error. Returns { data: pickFields(data, rendererFields), readOnly }. */
export function savedGet(deps: SavedIpcDeps, file: unknown): SavedResult<Record<string, unknown>>
/** Rejects (one log line: file, field, reason; never the value) on an unknown file, a non-object,
 *  a field not in rendererFields (window), an unknown field or an invalid value; then patch → view.
 *  An empty object → the current view, no save. */
export function savedPatch(deps: SavedIpcDeps, file: unknown, changes: unknown): Promise<SavedResult<Record<string, unknown>>>
export function registerSavedIpc(win: BrowserWindow, deps: SavedIpcDeps): void  // sender check as book-ipc

// src/main/window-state.ts
export interface Rect { x: number; y: number; width: number; height: number }
export interface WindowState extends Rect { maximized: boolean }
export const DEFAULT_SIZE = { width: 1280, height: 800 }, MIN_SIZE = { width: 640, height: 480 }
/** Exactly the five keys; integers; width ≥ 640, height ≥ 480; maximized boolean. Or null. */
export function isWindowState(value: unknown): value is WindowState | null
/** saved overlaps some work area by ≥ 100 × 100 → as saved. Else (or null → DEFAULT_SIZE):
 *  centered on `primary`, size min(saved, work area), at least MIN_SIZE. maximized kept. */
export function placeWindow(saved: WindowState | null, workAreas: readonly Rect[], primary: Rect): { bounds: Rect; maximized: boolean }
export interface TrackedWindow {
  on(event: 'move' | 'resize' | 'maximize' | 'unmaximize' | 'close', listener: () => void): void
  getNormalBounds(): Rect
  isMaximized(): boolean
}
/** move/resize → save after 500 ms quiet; maximize/unmaximize/close → save now (close also
 *  cancels a pending timer). State = { ...getNormalBounds(), maximized: isMaximized() }. */
export function trackWindowState(win: TrackedWindow, save: (state: WindowState) => void, delayMs?: number): void

// src/main/window.ts — MainWindowOptions +=
bounds?: Rect; maximized?: boolean; backgroundColor?: string
// ready-to-show: if maximized → win.maximize(); win.show()

// src/main/log.ts
export const MAX_LOG_BYTES = 1024 * 1024
export interface Log { info(message: string): void; warn(message: string): void; error(message: string): void }
/** file transport: resolvePathFn → file, maxSize, synchronous writes (the default), default
 *  archive (main.log → main.old.log, replacing it); console transport on; every other transport
 *  (ipc, and remote if it exists) level false. Each call is wrapped in try/catch (disk full). */
export function configureLog(logger: ElectronLogLike, options: { file: string; maxSize?: number }): Log
/** The app's log on electron-log/main: <storage dir>\logs\main.log. Created on first use. */
export function getLog(): Log
/** log:write rules: level 'warn'|'error'; a string of 1–500 characters; control characters
 *  (\r, \n, …) replaced by spaces; at most 50 accepted in any 1000 ms (sliding). */
export function createRendererLogGate(options?: { maxLength?: number; maxPerSecond?: number; now?: () => number }):
  { accept(level: unknown, message: unknown): { level: LogLevel; message: string } | null }

// src/main/crash-policy.ts
/** 'clean-exit' → 'ignore'; otherwise 'reload' unless the previous unexpected exit was < 60 s ago → 'ask'. */
export function createCrashPolicy(options?: { windowMs?: number; now?: () => number }):
  { onGone(reason: string): 'ignore' | 'reload' | 'ask' }

// src/main/renderer-watch.ts
export function watchRenderer(win: BrowserWindow, deps: { log: Log; notices: Outbox<AppNotice>; policy: ReturnType<typeof createCrashPolicy> }): void
```

`ElectronLogLike` is the logger type from electron-log's own `.d.ts`, narrowed to what
`configureLog` uses (`info`, `warn`, `error`, `transports`), so both `electron-log/main` and the
test's `electron-log/node` instance fit.

**Log lines** (no values, paths or book text):
- `Book Reader <app.getVersion()> started (Electron <process.versions.electron>)`
- `[storage] <kind>: <message>` (the existing sink)
- `[open] couldn't open <file name>: <code | error name>`
- `[network] blocked: <url ≤ 200>`
- `[renderer] <message>`
- `[saved] …`
- `[window] renderer gone: <reason> (exit code <n>)`
- `[window] not responding`

**Startup order** (`index.ts`, inside `whenReady`):
1. Start line.
2. Menu and request block.
3. `createAppSavedFiles`.
4. `await Promise.all([settings.load(), session.load()])`.
5. `placeWindow(session.get().data.window, screen.getAllDisplays().map((d) => d.workArea), screen.getPrimaryDisplay().workArea)`.
6. `createMainWindow({ …, bounds, maximized, backgroundColor: DEFAULT_BACKGROUND_COLOR })`.
7. `trackWindowState(win, (s) => void session.patch({ window: s }))`.
8. The existing subscriptions plus `app:notice`.
9. `registerSavedIpc`, `registerLogIpc`, `watchRenderer`.

On `will-quit`, the first time: `preventDefault()`, then `Promise.allSettled([settings.flush(), session.flush()])`,
then `app.quit()` again.

**Second crash message box:** `dialog.showMessageBox(win, { type: 'error', message: "Book Reader's window stopped again.", buttons: ['Reload', 'Quit'], defaultId: 0, cancelId: 0 })`.
It is looked up on `dialog` at call time, so the e2e stub works. The first crash calls
`webContents.reload()`, then `appNotices.push({ message: "Book Reader's window stopped unexpectedly and was reloaded." })`.
The outbox has detached on `render-process-gone`, so the notice waits for the new page.

## 4. Steps

Each step compiles and passes `typecheck`, `lint` and `test`.

1. **Log module.** Add `electron-log` 5.4.4 (exact pin; `npm run check-pins`). Write `log.ts`.
   Then switch the existing log calls to `getLog()`: the storage notice sink, main's `warn` in
   `book-ipc.ts`/`book-files.ts` (with the file-name line), and `request-log.ts` `onBlocked`. Write
   the start line in `index.ts`. Serves AC-5. Check: `npm start` creates
   `%APPDATA%\BookReader\logs\main.log` with the start line (or under `--user-data-dir`, after step 3).
2. **Saved-file core.** Write `saved-fields.ts` and `saved-file.ts` with their unit tests. Nothing
   is wired yet. Serves AC-3. Check: unit tests U-SF*, U-SV*.
3. **App files, IPC, startup.** Write `app-files.ts`, the shared types, `saved-ipc.ts`, the preload
   functions, loading before the window, and the `will-quit` flush. Apply spec problem 1 (a) in
   `storageDir`. Serves AC-3, AC-4. Check: U-IPC*; with `npm start`, `getSaved('settings')` in
   DevTools gives `{ data: {}, readOnly: false }`.
4. **Window state.** Write `window-state.ts` and the new `createMainWindow` options, and wire
   tracking. Serves AC-1, AC-2. Check: U-WS*; move the window, restart, and it is where you left it.
5. **Renderer warnings.** Write `log-ipc.ts`, the preload `log`, `app-log.ts`, the four `warn`
   call sites and the `book-opener` failure line. Serves AC-5.
6. **Crash handling.** First check risk R1 with a throwaway e2e. Then write `crash-policy.ts` and
   `renderer-watch.ts`, the `app:notice` outbox and subscription, the subscriptions detach on
   `render-process-gone`, the preload `onAppNotice` and `app-events`. Serves AC-6.
7. **Test hook and helpers.** `pushStorageNotice` goes through the sink. The tester's
   `launch.ts` options. Serves AC-4, AC-5.
8. **Backlog F-000 tests.** Tests only; no code change is expected. If one fails, report it: it is
   a real F-000 bug.
9. **CLAUDE.md rule** (main session, not the builder). Propose this wording to the learner for
   Conventions, after "Every saved file goes through `main/storage`…":
   "Saved files are read and written only through F-023's `createSavedFile` (`patch`, never a
   whole file). Adding a field with a default needs no `schemaVersion` bump; renaming or removing
   a field, or changing its type, does (with an F-000 migration)."

## 5. Tests

Fixtures are `none` unless stated. Every e2e test ends with the request-log check: 0 blocked,
except F023_AC5_startLineAndOneLinePerEvent, which expects exactly its own 1.

**Unit**

| ID | Test | File | Asserts |
|---|---|---|---|
| U-SF1 | `F023_AC3_mergeFallsBackPerFieldAndKeepsUnknown` | `src/main/saved/saved-fields.test.ts` | Stored `{ a: 5, b: 'ok', z: [1] }` with `a`, `b` string fields: `data = { a: default, b: 'ok' }`, `unknown = { z: [1] }`, `invalid = ['a']`; a missing field gets its default |
| U-SF2 | `F023_AC3_checkPatchRejections` (each) | same | null, array, string → `not-an-object`; `{ z: 1 }` → `unknown-field`; a non-writable field → `not-writable`; `{ a: 5 }` → `invalid-value`; a valid patch → ok |
| U-SV1 | `F023_AC3_twoPatchesWithin10msBothSurviveRestart` | `src/main/saved/saved-file.test.ts` (real `createStorage`, temp folder) | `patch({a:'1'})` and `patch({b:'2'})` without awaiting between; a new instance on the same folder loads both |
| U-SV2 | `F023_AC3_invalidStoredFieldDefaultUnknownKeptLoggedWithoutValue` | same | File `{ schemaVersion: 1, a: 42, b: 'x', z: { q: 1 } }`: `get().data = { a: '', b: 'x' }`; one `log.warn` naming `settings.json`-style file and `a`, not containing `42`; after `patch({ b: 'y' })` the file has `z` deep-equal and unchanged |
| U-SV3 | `F023_AC3_invalidPatchRejectsTypeErrorChangesNothing` | same | `patch({ a: 5 } as never)` rejects `TypeError`; memory and file unchanged |
| U-SV4 | `F023_AC3_readOnlyPatchChangesMemoryOnly` | same | File at schemaVersion 2 (current 1): patch resolves `readOnly: true`, memory changed, file bytes unchanged |
| U-SV5 | `F023_AC3_failedSaveKeepsMemoryAndNextPatchSavesAll` | same (`fs` with a failing `rename` once) | First patch resolves and memory has it; second patch (other field) writes both |
| U-IPC1 | `F023_AC3_ipcRejectsBadInputChangesNothing` (each) | `src/main/ipc/saved-ipc.test.ts` | Unknown file, non-object, `{ window: … }` on session, unknown field, invalid value: each rejects. `get()` and the file are unchanged, `save` is not called, and there is one log line with file and reason, without the value |
| U-IPC2 | `F023_AC3_ipcViewsHideMainOnlyAndUnknownFields` | same | `savedGet(session)` has no `window`; unknown stored fields never appear; a valid patch returns only renderer fields |
| U-WS1 | `F023_AC1_normalBoundsKeptWhileMaximized` | `src/main/window-state.test.ts` (fake window) | While maximized, the saved state is `getNormalBounds()` + `maximized: true` |
| U-WS2 | `F023_AC1_saveDebouncedAndImmediateOnMaximizeClose` | same (`vi.useFakeTimers`) | 3 resizes within 400 ms → 1 save at +500 ms; maximize/unmaximize/close save at once; close cancels the pending timer |
| U-WS3 | `F023_AC2_placeWindow` (each) | same | Off every display (x = 5000) → centered, saved size; 100 × 100 overlap → as saved; 99 px → centered; larger than the work area → shrunk; work area under 640 × 480 → 640 × 480; null → 1280 × 800 centered (spec problem 2) |
| U-WS4 | `F023_AC3_windowFieldValidOnlyAsWhole` | same | `isWindowState`: null ok; missing/extra key, non-integer, width 639, height 479, maximized `'yes'` → false |
| U-LOG1 | `F023_AC5_logRotatesToOldLogAtMaxSize` | `src/main/log.test.ts` (`electron-log/node` `create`, temp folder, `maxSize` 2 KiB) | Past the limit: `main.old.log` holds the old lines, a new `main.log` starts; a second rotation replaces `main.old.log` |
| U-LOG2 | `F023_AC5_rendererLogGateLengthAndRate` | same | `''`, 501 chars, a number, level `'info'` → null; 500 chars ok; `\n` → space; 60 calls at one instant → 50 accepted; +1000 ms → accepted again |
| U-CR1 | `F023_AC6_crashPolicyReloadThenAskWithin60s` | `src/main/crash-policy.test.ts` | `clean-exit` → ignore; first → reload; +59 999 ms → ask; +60 000 ms after the last → reload |
| U-AE1 | `F023_AC6_appNoticeShownAsToast` | `src/renderer/src/app-events.test.ts` | `onAppNotice` callback → one `storage` toast with the message |
| U-SD | `F023_storageDirFollowsUserDataSwitch` | `src/main/app-storage.test.ts` | Spec problem 1 (a): normal mode with the switch → `<userData>\BookReader`; without it → `%APPDATA%\BookReader` |
| U-B1 | `F000_AC2_saveRejectsUncloneableDataWithDataCloneError` | `src/main/storage/storage-safety.test.ts` | `save('settings', { f: () => 0 })` rejects with name `DataCloneError`; no file written |
| U-B2 | `F000_AC4_backupEexistMovesToNextName` | same (fake fs: `exists` false, `copyFile` EEXIST for n = 1) | The backup lands at `settings.v1.bak-2.json`; the migration goes on |
| U-B3 | `F000_AC4_copyFileDeletesTheBackupWhenTheFlushFails` | `src/main/storage/storage-fs.test.ts` (record `unlink`) | Flush fails → `unlink <to>` after the sync |

**e2e** (spec files owned by F-023: `e2e/window-state.spec.ts`, `e2e/saved-files.spec.ts`,
`e2e/logs.spec.ts`, `e2e/renderer-crash.spec.ts`)

| Test | File | Fixture | Asserts |
|---|---|---|---|
| `F023_AC1_boundsRestoredAfterRestart` | `window-state.spec.ts` | none | `setBounds(100, 80, 1000, 700)`; close keeping the folder; relaunch with it: `getBounds()` within 1 px |
| `F023_AC1_maximizedRestoredUnmaximizeReturnsNormalBounds` | same | none | Bounds as above, `maximize()`, close, relaunch: `isMaximized()`; `unmaximize()` → (100, 80, 1000, 700) ± 1 |
| `F023_AC2_offScreenWindowCenteredOnPrimary` | same | none | Test writes `BookReader\session.json` `{schemaVersion:1, window:{x:5000,y:80,width:1000,height:700,maximized:false}}`: bounds = centered on `screen.getPrimaryDisplay().workArea`, size min(1000 × 700, work area) |
| `F023_AC3_twoQuickPatchesSurviveRestart` | `saved-files.spec.ts` | none | From the page: `patchSaved('settings',{testA:'a'})` and `{testB:'b'}` without awaiting between; relaunch: `getSaved('settings').data` is `{ testA: 'a', testB: 'b' }` |
| `F023_AC3_testFieldsAbsentInNormalRun` | same (`testMode: false`) | none | `getSaved('settings').data` is `{}` (after spec problem 1 is decided) |
| `F023_AC4_damagedFilesKeptAsideDefaultsTwoToasts` | same (`reload: false`) | none | Both files `{broken`: the window follows the default rule; `settings.corrupt-<YYYYMMDD-HHmmss>.json` and `session.corrupt-….json` exist; 2 storage toasts with F-000's `recovered` text, one per file |
| `F023_AC5_startLineAndOneLinePerEvent` | `logs.spec.ts` | not-a-pdf.pdf | Polls `main.log`. Start line has `app.getVersion()` and `process.versions.electron`. Open `not-a-pdf.pdf` → one line with `not-a-pdf.pdf` and `not-pdf`. `pushStorageNotice` → one `[storage]` line. `session.defaultSession.fetch('https://example.com/' + 'a'.repeat(300))` → one `[network] blocked:` line whose URL is exactly 200 chars. `bookReader.log('warn','[test] w')` → one `[renderer] [test] w` line |
| `F023_AC5_noBookTextOrFullPathInLog` | same | links.pdf | Open and page through to the end and back: no line contains `Contents`, and no line contains the book's absolute path (either slash) |
| `F023_AC6_firstCrashReloadsWithToast` | `renderer-crash.spec.ts` | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf | Book open; `forcefullyCrashRenderer()` → the page reloads; toast with the exact text; log has `renderer gone` with a reason and exit code |
| `F023_AC6_secondCrashAsksReload` | same | same | `dialog.showMessageBox` stubbed → `{ response: 0 }`; two crashes a few seconds apart: no auto reload after the second; the stub saw the exact message and `['Reload','Quit']`; then the page reloads |
| `F023_AC6_secondCrashQuitButtonQuits` | same | same | Stub → `{ response: 1 }`; two crashes → the app process exits |

**Existing specs to run** (they cover code this feature changes):
- `e2e/app.spec.ts`
- `e2e/notices.spec.ts`
- `e2e/single-instance.spec.ts`
- `e2e/open-second-launch.spec.ts`
- `e2e/open-errors.spec.ts`
- `e2e/render-safety.spec.ts`
- `e2e/test-mode-off.spec.ts`

Count: 21 unit tests, 11 e2e tests.

## 6. Dependencies

| Package | Version | License | Why |
|---|---|---|---|
| electron-log | 5.4.4 (in the `CLAUDE.md` stack table; builder confirms with `npm view electron-log@5.4.4 version` and that it is at least 2 weeks old) | MIT | Rotated local log files (D10). It goes in `dependencies`, because main loads it at runtime |

Nothing else.

## 7. Risks and unknowns

- **R1 Playwright after a renderer crash.** The `Page` may be unusable after `forcefullyCrashRenderer`.
  Check at the start of step 6. Fallback: read the toast through
  `win.webContents.executeJavaScript` from `app.evaluate`, or take `app.windows()` again after
  the reload.
- **R2 Rotation unit test on `electron-log/node`.** It assumes `create({ logId })` and the same file
  transport as `electron-log/main`. Check in step 1. Fallback: an e2e that writes more than
  `maxSize` through a test-only `MainTestHook.logLines(n)` in a small-size test mode. Tell the
  main session before changing the test plan.
- **R3 electron-log side effects.** Importing `electron-log/main` may register its own `ipcMain`
  listener. It can't be reached, because the preload never exposes `ipcRenderer`. Don't call
  `initialize()`. Set every non-file, non-console transport to `level = false`. The e2e request-log
  check proves there is no network.
- **R4 Quit flush.** Playwright's `app.close()` → `app.quit()`. Prove in the AC-1 e2e that
  `session.json` exists after close. If `will-quit` re-entry misbehaves, flush on `before-quit`
  instead.
- **R5 Small test screen.** (100, 80, 1000, 700) needs about a 1100 × 780 work area to be "on screen"
  by AC-2's 100 px rule. It always is in practice, but AC-2/AC-4 assertions compute their expected
  sizes from the work area, never literals.
- **R6 Maximize before show.** `maximize()` on the hidden window, then `show()`. Unmaximize returns
  to the creation bounds, which are the saved normal bounds. The AC-1 e2e checks it.
- **R7 Typing.** `Settings`/`SessionView` are empty for now. The test-mode settings instance is
  `SavedFile<Settings & TestSettings>`, used as `SavedFile<Settings>`. This relies on method
  bivariance, so declare `SavedFile` members with method syntax.
- **Implementation choices the spec leaves open:**
  - The "Reload" button reloads without a toast. The reader just chose it.
  - Esc on the message box means Reload, not Quit.
  - `storage.ts`'s own two `console.warn` lines stay console-only. F-000 takes no log; that can
    move to the backlog if wanted.
- **Out of scope, kept out:** any settings field, `lastBook`, the open-log-folder button,
  fullscreen. `checkValue` exists for F-026 but nothing uses it yet.
