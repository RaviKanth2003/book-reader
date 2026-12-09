# Plan: F-018 Packaging

Date: 2026-11-22 · Spec: `docs/features/F-018-packaging.md` (ready) · Release: `docs/releases/v0.4.md`
· Tier: hard · Team B

## Spec problems

Resolved in this plan without a learner decision (recorded so the reviewer sees the choice):

1. **Start line format vs F-023's test.** `e2e/logs.spec.ts` (F023_AC5) expects exactly one line
   containing `started`, and that it contains `Book Reader <v> started (Electron <e>)`. A second
   `[app] started …` line would break it. Plan: keep one line and append F-018's fields:
   `Book Reader 0.4.0 started (Electron 45.4.1), packaged, test mode off`. AC-1 (`packaged, test
   mode off`) and AC-4 (`test mode off`) match it; F-023's test stays unchanged.
2. **`status()` by `reg query` can't read non-ANSI paths.** `reg.exe` writes its query output in
   the console's OEM code page, so a Hebrew folder name comes back as `?` and would read as
   "other-location". Plan: `status()` runs `reg export <entry 1 command key> <temp>.reg /y`, reads
   the file as UTF-16LE and parses the default value (`parseExportedCommand`). Same entries, same
   states, any Unicode path. The temp file lives in `app.getPath('temp')` and is deleted after.
3. **`FriendlyAppName` location.** The spec lists it with entry 3 without naming the key. Plan:
   a value on `<root>\Applications\<exe file name>` (where Windows' "Applications subkey" docs put
   it); `unregister` deletes that whole key anyway.
4. **AC-2's "launch path wins" needs no new renderer logic.** F-026's `bookOpener.reopen` already
   yields to any earlier request, and a later `open` supersedes a running reopen (latest wins).
   Main pushes the launch path into the `openPaths` outbox before the page subscribes, so either
   order ends with the launch book. The plan adds a unit test for both orders instead of new code.
   e2e launches with a PDF argument must pass `reload: false` to `launchApp` (a reload after the
   outbox was flushed would drop the launch path and reopen `lastBook`).
5. **Production `dependencies`** (left to the plan). Main requires only `electron-log` at run time
   (`out/main/index.js`); the preload only `electron`; the renderer is fully bundled by Vite. Plan:
   `dependencies` keeps only `electron-log`; `react`, `react-dom`, `pdfjs-dist`, `zustand`,
   `lucide-react`, `@fontsource-variable/nunito` move to `devDependencies` (same exact versions).
   electron-builder then copies only `electron-log` (no dependencies of its own) into the asar, and
   `@napi-rs/canvas` (pdfjs-dist's optional dependency) is out of the production tree; the
   `!**/node_modules/@napi-rs/**` exclude stays as a second guard. AC-4 checks the result.
6. **Asar integrity on Windows: off → backlog.** electron-builder writes the Windows integrity
   resource in its executable-editing step, which `signAndEditExecutable: false` turns off; with the
   fuse on and no resource the exe would refuse to start. Spike S1 confirms; if 26.18.0 does write it
   with these settings, turn the fuse on.
7. **Two `→ F-018` backlog items are missing from the release doc's list** (F-023 follow-ups;
   non-test-mode e2e windows). Handled or deferred in "Backlog items" below.
8. **The packaged smoke test opens visible windows.** The shipped app has no test mode, so C-005's
   quiet window can't apply. It runs only at the release gate; the main session warns the learner
   before that run.

For the learner (see learnerDecisions): `electron-builder` 26.18.0 is in the stack table but not
in `package.json`, and `rcedit` is new. Installing them changes the `node_modules` junction that
Team A shares, which team agents may not touch.

## 1. Summary

After F-018, `npm run package` builds `release\win-unpacked\Book Reader.exe` with no download:
an asar-only folder with the app icon, version info stamped by `rcedit`, and fuses that stop the
exe from running as Node or being debugged from outside. Test mode needs an unpacked app. A PDF
passed on the first launch opens instead of the last book. Settings gets a "Windows" section that
adds or removes per-user "Open with" entries (no admin rights) and shows "Book Reader 0.4.0". A
packaged smoke test (`@package`) proves the shipped folder works, at the release gate.

## 2. Files

| File | New/changed | Purpose |
|---|---|---|
| `package.json` | changed | `productName: "Book Reader"`, `version: "0.4.0"`; scripts `package`, `icon`; `electron-builder`, `rcedit` devDependencies; renderer-only packages moved to devDependencies (problem 5) |
| `electron-builder.yml` | new | Build config exactly as the spec's "Build config" (asar integrity off, problem 6) |
| `scripts/after-pack.mjs` | new | afterPack hook: `rcedit` stamps icon and version info into `Book Reader.exe` |
| `scripts/make-icon.mjs` | new | Renders `build/icon.svg` with `@napi-rs/canvas` at six sizes, writes `build/icon.ico` |
| `scripts/lib/ico.mjs` (+ `ico.test.mjs`) | new | Pure `icoFromPngs`, `readIcoEntries` |
| `scripts/lib/packaged-checks.mjs` (+ `.test.mjs`) | new | Pure `readFuseWire`, `asarFileList`, `parseLogTime` for the smoke test |
| `build/icon.svg`, `build/icon.ico` | new | The icon source and its output, both committed |
| `src/main/test-mode.ts` (+ test) | changed | `isTestMode(env, isPackaged)`; `appTestMode()` |
| `src/main/app-paths.ts` (+ new `app-paths.test.ts`) | changed | Uses `appTestMode()` |
| `src/main/index.ts` | changed | Start line, `[window] ready-to-show`, first-launch argv, window icon, open-with IPC, `[net]` line at exit, electron-log IPC removal |
| `src/main/window.ts` | changed | Optional `icon` option |
| `src/main/log.ts` (+ test) | changed | `log:write` gate accepts `info` only for `FIRST_PAGE_DRAWN` |
| `src/main/request-log.ts` (+ test) | changed | `blockedCount()` (total, not capped at 500) |
| `src/main/single-instance.test.ts` | changed | First-launch argv shapes |
| `src/main/open-with.ts` (+ `open-with.test.ts`) | new | Commands, runner, register/unregister/status |
| `src/main/ipc/open-with-ipc.ts` | new | `open-with:*` handlers (sender check, no args, one at a time) |
| `src/shared/ipc.ts`, `src/preload/index.ts` | changed | Channels, `OpenWithStatus`, `LogLevel` + `info`, `FIRST_PAGE_DRAWN`, three API functions |
| `src/shared/e2e.ts` | changed | `MainTestHook.setRegFailure`, `regRoot` |
| `src/renderer/src/features/page-canvas/first-draw.ts` (+ test), `page-canvas.tsx` | new/changed | Sends `[render] first page drawn` once per opened document |
| `src/renderer/src/lib/open-with-view.ts` (+ test) | new | Status → sentence and button |
| `src/renderer/src/features/settings/windows-section.tsx`, `settings-dialog.tsx` | new/changed | "Windows" section, version line |
| `src/renderer/src/env.d.ts`, `electron.vite.config.ts` | changed | `__APP_VERSION__` define from `package.json` |
| `src/renderer/src/features/open-book/book-opener.test.ts` | changed | Launch path wins over reopen (both orders) |
| `e2e/launch-args.spec.ts` | new | AC-2, AC-3 (unpacked) |
| `e2e/open-with.spec.ts` | new | AC-5 |
| `e2e/packaged.spec.ts` | new | `@package` smoke: AC-1–AC-4 |
| `e2e/helpers/launch.ts` | changed | `launchApp({ cwd })` |
| `e2e/helpers/packaged.ts`, `e2e/helpers/registry.ts` | new | spawn/close the exe; reg query/delete under the test root |
| `e2e/quiet-window.spec.ts` | changed | Identifies its own window by process id (backlog) |
| `playwright.config.ts` | changed | `@package` filtered out unless the exe exists |
| `CLAUDE.md`, `docs/backlog.md`, `docs/click-through.md` | changed | Commands, stack row, backlog, click-through items |

## 3. Interfaces

```ts
// src/main/test-mode.ts: pure function; the flag is read lazily (log.test.ts loads app-paths,
// where `app` is undefined under Vitest, so nothing may touch app.isPackaged at import time)
export function isTestMode(env: NodeJS.ProcessEnv, isPackaged: boolean): boolean // '1' && !isPackaged
export function appTestMode(): boolean // memoized isTestMode(process.env, app.isPackaged)
// index.ts: const testMode = appTestMode() at its top; app-paths.ts calls it inside appStorageDir()

// src/shared/ipc.ts
export type LogLevel = 'info' | 'warn' | 'error'
export const FIRST_PAGE_DRAWN = '[render] first page drawn'
export type OpenWithState = 'registered' | 'other-location' | 'not-registered'
export interface OpenWithStatus { available: boolean; state: OpenWithState }
IpcChannel.openWithStatus = 'open-with:status'       // invoke () → OpenWithStatus
IpcChannel.openWithRegister = 'open-with:register'   // invoke () → OpenWithStatus; rejects on failure
IpcChannel.openWithUnregister = 'open-with:unregister'
// BookReaderApi gains:
openWithStatus(): Promise<OpenWithStatus>
openWithRegister(): Promise<OpenWithStatus>
openWithUnregister(): Promise<OpenWithStatus>

// src/main/log.ts: createRendererLogGate: 'info' accepted only when message === FIRST_PAGE_DRAWN
// (still rate-limited); 'warn'/'error' unchanged. registerLogIpc writes `[renderer] <message>`.

// src/main/request-log.ts
interface RequestLog { /* … */ blockedCount(): number }

// src/main/window.ts
interface MainWindowOptions { /* … */ icon?: string } // index.ts: !app.isPackaged →
//   join(app.getAppPath(), 'build', 'icon.ico'); packaged → undefined (the exe's resource)

// src/main/open-with.ts
export const REAL_ROOT = 'HKCU\\Software\\Classes'
export const TEST_ROOT = 'HKCU\\Software\\BookReaderTest\\Classes'
export const PROG_ID = 'BookReader.pdf'
export type RegAction = 'register' | 'unregister'
/** reg.exe argument lists, in order. register: 7 `add … /f` lists (values /t REG_SZ, the
 *  OpenWithProgids value /t REG_NONE); unregister: `delete <key> /f` for BookReader.pdf and
 *  Applications\<exe name>, `delete <root>\.pdf\OpenWithProgids /v BookReader.pdf /f`. */
export function openWithCommands(exe: string, root: string, action: RegAction): string[][]
export interface RegResult { code: number; stdout: string }
export type RegRunner = (args: readonly string[]) => Promise<RegResult>
export function regExePath(env: NodeJS.ProcessEnv): string // join(SystemRoot, 'System32', 'reg.exe'); throws without SystemRoot
export function createRegRunner(deps: { execFile: typeof import('node:child_process').execFile; env: NodeJS.ProcessEnv }): RegRunner
//   execFile(regExePath(env), args, { shell: false, windowsHide: true, encoding: 'utf8' }); never rejects: exit code in `code`
/** The default value in a `reg export` file (UTF-16LE text, BOM stripped); null if absent. */
export function parseExportedCommand(text: string): string | null
export function commandFor(exe: string): string // `"${exe}" "%1"`
export interface OpenWith {
  status(): Promise<OpenWithStatus>
  register(): Promise<OpenWithStatus>   // a non-zero step → unregister (ignoring its failures) → reject
  unregister(): Promise<OpenWithStatus> // `reg delete` of a missing key/value is not a failure
}
export function createOpenWith(deps: {
  exe: string; root: string; available: boolean; run: RegRunner
  exportKey(key: string): Promise<string | null> // reg export to a temp file → its text; null if exit ≠ 0
  log: Log // lines: `[open-with] register: ok` / `register: failed (step 3)`; never paths or values
}): OpenWith
// index.ts: exe = testMode ? join(app.getPath('userData'), 'Book Reader.exe') : process.execPath;
//   root = testMode ? TEST_ROOT : REAL_ROOT; available = app.isPackaged || testMode

// src/shared/e2e.ts: MainTestHook gains
setRegFailure(step: number | null): void // that reg.exe call (1-based, counted from the next
//   register/unregister) returns code 1 without running; the others run for real
regRoot(): string                        // TEST_ROOT

// src/renderer/src/features/page-canvas/first-draw.ts
export function createFirstDrawReporter(send: (message: string) => void): (doc: object) => void
//   sends FIRST_PAGE_DRAWN the first time it sees each document object (WeakSet); page-canvas
//   calls it when a render ends 'rendered'; the app wires send = (m) => window.bookReader.log('info', m)

// src/renderer/src/lib/open-with-view.ts
export interface OpenWithView { text: string; button: { label: string; action: 'register' | 'unregister' } | null }
export function openWithView(status: OpenWithStatus): OpenWithView
export const OPEN_WITH_ERROR = "Couldn't change the Open with list. Windows refused the change."

// scripts/lib/ico.mjs
export function icoFromPngs(entries: { size: number; png: Buffer }[]): Buffer // 256 stored as 0
export function readIcoEntries(buffer: Buffer): { size: number; isPng: boolean }[]
// scripts/lib/packaged-checks.mjs
export function readFuseWire(exe: Buffer): Record<'runAsNode' | 'enableNodeOptionsEnvironmentVariable' | 'enableNodeCliInspectArguments' | 'enableEmbeddedAsarIntegrityValidation' | 'onlyLoadAppFromAsar', boolean>
//   after the sentinel `dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX`: version byte, length byte, one byte per
//   fuse ('1' on, '0' off); order 0 RunAsNode, 2 NodeOptions, 3 NodeCliInspect, 4 AsarIntegrity, 5 OnlyLoadAppFromAsar
export function asarFileList(asar: Buffer): string[] // header JSON at offset 16, length UInt32LE at 12; '/'-joined paths
export function parseLogTime(line: string): number   // electron-log `[YYYY-MM-DD HH:mm:ss.SSS]` → epoch ms
```

**Registry entries** (`root` = `REAL_ROOT` or `TEST_ROOT`, `exe` quoted, every value REG_SZ except
the ProgID value):
`<root>\BookReader.pdf` @=`PDF book` · `…\DefaultIcon` @=`"<exe>",0` · `…\shell\open\command`
@=`"<exe>" "%1"` · `<root>\.pdf\OpenWithProgids` `BookReader.pdf`=REG_NONE (empty) ·
`<root>\Applications\<exe name>\shell\open\command` @=`"<exe>" "%1"` ·
`<root>\Applications\<exe name>` `FriendlyAppName`=`Book Reader` ·
`<root>\Applications\<exe name>\SupportedTypes` `.pdf`=`` (REG_SZ).

**Build config** (`electron-builder.yml`): as the spec, plus `asar: true`, `npmRebuild: false`,
`electronDist: node_modules/electron/dist`, `win.signAndEditExecutable: false`, `win.target: dir`,
`afterPack: scripts/after-pack.mjs`, `electronFuses` with the four fuses and
`enableEmbeddedAsarIntegrityValidation: false` (problem 6). `after-pack.mjs` calls
`rcedit(<appOutDir>\Book Reader.exe, { icon: 'build/icon.ico', 'product-version': '0.4.0',
'file-version': '0.4.0', 'version-string': { ProductName: 'Book Reader', FileDescription: 'Book
Reader', InternalName: 'Book Reader', OriginalFilename: 'Book Reader.exe' } })` with the version read
from `package.json`.

## 4. Steps

Each step leaves `npm run typecheck`, `npm run lint` and `npm test` passing.

1. **No-download check (spike S1, the spec's first step).** After the learner decision on
   installing: `electron-builder@26.18.0` and `rcedit@<pin>` as exact devDependencies, a minimal
   `electron-builder.yml`, `npm run package` with the network off (or watching
   `%LOCALAPPDATA%\electron-builder\Cache`). If something downloads → `@electron/packager` fallback
   (same ACs). Also check asar integrity (problem 6). *Check:* the exe exists; the cache folder has
   no new entry. ACs: 1.
2. **package.json.** `productName`, `version: 0.4.0`, dependencies move (problem 5), scripts
   `"package": "electron-vite build && electron-builder --win --x64"`, `"icon": "node
   scripts/make-icon.mjs"`. *Check:* `npm run check-pins`, `npm run build`, existing e2e
   `settings.spec.ts` still pass. ACs: 3.
3. **Test mode and log lines.** `isTestMode(env, isPackaged)`, `appTestMode()` at both call sites;
   the start line (problem 1); `[window] ready-to-show` logged from index.ts's `ready-to-show`; after
   `getLog()` is first created, `ipcMain.removeAllListeners('__ELECTRON_LOG__')` (backlog). ACs: 3, 4.
4. **Icon.** `build/icon.svg` (`--accent` rounded square, white open book, `--coral` ribbon; hexes
   from the ui-design tokens), `scripts/lib/ico.mjs`, `scripts/make-icon.mjs`, run once, commit both;
   window `icon` when unpacked. ACs: 1.
5. **Build config and after-pack.** Full `electron-builder.yml` and `scripts/after-pack.mjs`.
   *Check:* `npm run package`; `(Get-Item 'release\win-unpacked\Book Reader.exe').VersionInfo`
   shows the three properties. ACs: 1, 4.
6. **First launch.** In index.ts, inside the lock branch: `const launchPath =
   pdfPathFromArgv(process.argv, process.cwd())`; if not null, `allowingOutbox(openPaths,
   bookAccess).push(launchPath)` (before `whenReady`'s window; the outbox holds it). No renderer
   change (problem 4). ACs: 2.
7. **First-page signal and blocked count.** Gate change in `log.ts`; `blockedCount()`;
   `first-draw.ts` wired in `page-canvas.tsx`; in `will-quit` (first pass, before
   `quitAfterFlush`) `log.info(`[net] blocked requests: ${requestLog.blockedCount()}`)`. ACs: 1.
8. **Open with (main).** `open-with.ts`, `open-with-ipc.ts` (sender check like the other modules;
   any argument → reject; calls chained so one runs at a time), preload, shared types, test hooks
   (`setRegFailure` wraps the real runner). ACs: 5.
9. **Settings "Windows" section.** `open-with-view.ts`; `windows-section.tsx` as the last section
   (heading, status sentence, secondary `Button`, the default-app hint, spinner + disabled after
   300 ms while a change runs, F-001's error toast with `OPEN_WITH_ERROR` then a fresh status);
   "Book Reader {__APP_VERSION__}" at the bottom of the dialog. Follow the ui-design skill. ACs: 5.
10. **Smoke test support.** `scripts/lib/packaged-checks.mjs`; `playwright.config.ts`: add
    `@package` to `grepInvert` unless `release/win-unpacked/Book Reader.exe` exists (filtered, never
    skipped in the test, so `check-ac` counts it, like `@slow`). ACs: 1–4.
11. **quiet-window by process id** (backlog, test-only). The test renames its own window through
    `app.evaluate` to `Book Reader e2e <pid>` (`app.process().pid`) and counts only taskbar buttons
    whose name contains that title; the `BOOK_READER_E2E_SHOW=1` test stays the positive control.
12. **Docs.** `CLAUDE.md` Commands: `npm run package` (and `npm run icon`), the limits of `npm run
    shortcut` (`%VAR%` expanded, ANSI names only; a developer tool now), the shared-lock note from
    the spec's edge cases; stack table: electron-builder row drops "(v0.4)", new `rcedit` row.
    `docs/backlog.md`: the spec's Out lines, the deferred items below, remove the handled `→ F-018`
    lines. `docs/click-through.md`: icon in Explorer/taskbar (three themes), Explorer → Open with →
    Book Reader, `npm start` open + Open with → same window, criterion 1 with `javabook.pdf` in the
    packaged app, "First run on Windows" steps.

## 5. Tests

Fixtures: `test-fixtures/generated/one-page.pdf`, `two-pages.pdf`, always as copies in a temp folder
(`copyToTemp` in `e2e/helpers/reopen.ts`). Every e2e test that launches in test mode ends with 0
blocked requests.

### Unit

| Test | File | Asserts |
|---|---|---|
| `F018_AC1_iconHasSixPngSizes` | `scripts/lib/ico.test.mjs` | `readIcoEntries(build/icon.ico)` → sizes 16, 24, 32, 48, 64, 256, all PNG; `icoFromPngs` round-trips (256 stored as 0) |
| `F018_AC1_logGateAcceptsOnlyFirstPageInfo` | `src/main/log.test.ts` | `info` + `FIRST_PAGE_DRAWN` accepted; `info` + any other text, or the text with extra characters, dropped; `warn` unchanged |
| `F018_AC1_blockedCountNotCapped` | `src/main/request-log.test.ts` | 600 blocked with limit 500 → `blockedCount()` 600 |
| `F018_AC1_firstPageDrawnOncePerDocument` | `src/renderer/src/features/page-canvas/first-draw.test.ts` | two renders of doc A → one send; doc B → a second send |
| `F018_AC2_firstLaunchArgvShapes` | `src/main/single-instance.test.ts` | packaged `['C:\\x\\Book Reader.exe', 'C:\\b\\a.pdf']` → that path; unpacked `['electron.exe', 'C:\\app', '--user-data-dir=x', 'a.pdf']` with cwd → resolved; `notes.txt` → null; last `.pdf` wins |
| `F018_AC2_launchPathWinsOverReopen` | `src/renderer/src/features/open-book/book-opener.test.ts` | `open(A)` then `reopen(B)` → B never read, store = A; `reopen(B)` then `open(A)` → store = A; `open(missing)` then `reopen(B)` → failure toast, store empty |
| `F018_AC3_storageDirAndProductName` | `src/main/app-paths.test.ts` | `storageDir({appData, userData}, false, false)` → `<appData>\BookReader`; `package.json` `productName` "Book Reader", `version` "0.4.0" |
| `F018_AC4_isTestModeOnlyUnpacked` | `src/main/test-mode.test.ts` | table: `'1'`+unpacked → true; `'1'`+packaged, `'0'`, missing → false. The existing test passes `false` as the new argument (signature change, not weakened) |
| `F018_AC4_fuseWireParser` | `scripts/lib/packaged-checks.test.mjs` | synthetic buffer with sentinel → the five flags; no sentinel → throws |
| `F018_AC4_asarListingParser` | `scripts/lib/packaged-checks.test.mjs` | synthetic header with nested folders → full `/` paths |
| `F018_AC5_registerCommands` | `src/main/open-with.test.ts` | 7 lists for exe paths with spaces, `%PATH%` and Hebrew, both roots: exact keys, `/t REG_SZ` or `REG_NONE` only (never `REG_EXPAND_SZ`), data `"<exe>" "%1"` and `"<exe>",0`, `/f` on each |
| `F018_AC5_unregisterCommands` | same | deletes `BookReader.pdf` and `Applications\<exe name>` keys; for `.pdf\OpenWithProgids` only `/v BookReader.pdf`; nothing names `UserChoice` |
| `F018_AC5_failedRegisterRollsBack` | same | fake runner fails step 4 → the unregister lists run, `register` rejects; a failing delete during the rollback doesn't stop the others |
| `F018_AC5_statusFromExport` | same | `parseExportedCommand` on a sample export (escaped `\"`, `\\`, Hebrew); same exe → registered, other → other-location, `null` → not-registered; `available: false` → no reg call |
| `F018_AC5_runnerUsesAbsoluteRegExe` | same | `createRegRunner` with a fake `execFile`: first argument `C:\Windows\System32\reg.exe` for `SystemRoot=C:\Windows`, `shell: false`; no `SystemRoot` → throws |
| `F018_AC5_viewPerState` | `src/renderer/src/lib/open-with-view.test.ts` | the four sentences and buttons, including "Open with is available in the packaged app." with no button |

### e2e (owned): `e2e/launch-args.spec.ts`

All launch with `reload: false`. `lastBook` = copy of `two-pages.pdf` at page 2 (written to
`session.json` before launch).

| Test | Asserts |
|---|---|
| `F018_AC2_launchPdfOpensInsteadOfLastBook` | absolute path of a `one-page.pdf` copy as argument → open book is it, page 1; `session.json` `lastBook.path` becomes it |
| `F018_AC2_relativeLaunchPath` | `launchApp({ cwd: <copy folder>, args: ['one-page.pdf'] })` → that copy opens |
| `F018_AC2_nonPdfArgumentReopensLastBook` | argument `notes.txt` → `two-pages.pdf` at page 2 |
| `F018_AC2_missingPdfShowsMessage` | missing `gone.pdf` → toast `"gone.pdf" couldn't be read. It may have been moved, deleted or opened by another program.`; no book open; `lastBook` unchanged after 1 s |
| `F018_AC2_secondLaunchOpensPdf` | running app; `secondLaunch` with a `one-page.pdf` copy → it opens; the second process exits 0 within 10 s |
| `F018_AC3_appNameAndStartLine` | `app.getName()` "Book Reader", `app.getVersion()` "0.4.0"; start line contains `unpacked, test mode on`; one `[window] ready-to-show` line |

### e2e (owned): `e2e/open-with.spec.ts`

Test mode, root `HKCU\Software\BookReaderTest\Classes`, fake exe `<user-data-dir>\Book Reader.exe`;
`afterEach` runs `reg delete HKCU\Software\BookReaderTest /f`.

| Test | Asserts |
|---|---|
| `F018_AC5_addThenRemove` | Settings → "Windows": "Book Reader isn't in the Open with list yet." + "Add to Open with" → click → `reg query` shows the seven values exactly; text "PDFs can be opened with Book Reader.", button "Remove from Open with"; the test adds `OtherApp.pdf` under `.pdf\OpenWithProgids`; Remove → our keys and value gone, `OtherApp.pdf` still there; "Book Reader 0.4.0" shown; `main.log` contains neither the user-data path, `%1`, nor `PDF book` |
| `F018_AC5_otherLocationOffersUpdate` | the test writes entry 1's command with another exe → "Book Reader was added from another folder." + "Update location" → click → registered |
| `F018_AC5_failedChangeRollsBack` | `setRegFailure(4)` → click Add → toast `Couldn't change the Open with list. Windows refused the change.`; no `BookReader.pdf` key, no ProgID value, no `Applications` key under the test root; still "isn't in the Open with list yet." |

### e2e (owned): `e2e/packaged.spec.ts` (tag `@package`, release gate only)

Uses `child_process.spawn` on `release\win-unpacked\Book Reader.exe` with a temp `--user-data-dir`;
closes it with `taskkill /PID <pid>` (no `/F`, so `will-quit` runs) and waits up to 10 s for exit;
never touches `%APPDATA%\BookReader` or `HKCU\Software\Classes`.

| Test | Asserts |
|---|---|
| `F018_AC1_packagedOpensAndDrawsBook @package` | PowerShell `VersionInfo`: ProductName and FileDescription "Book Reader", ProductVersion "0.4.0"; started with a `one-page.pdf` copy → within 10 s `lastBook.path` equals it; start line contains `packaged, test mode off`; `[render] first page drawn` appears; after close, `[net] blocked requests: 0` |
| `F018_AC2_packagedLaunchAndSecondLaunch @package` | `lastBook` = `two-pages.pdf` copy; start with a `one-page.pdf` copy → `lastBook` becomes it; a second spawn with another copy (same user-data dir) exits within 10 s and `lastBook` becomes that copy |
| `F018_AC3_packagedStartUnder3s @package` | `parseLogTime([window] ready-to-show line)` minus the time just before spawn < 3000 ms |
| `F018_AC4_packagedContentsAndHardening @package` | `asarFileList(app.asar)` has no path under `node_modules/@napi-rs`, `src/`, `e2e/`, `docs/`, `scripts/`, `test-fixtures/`, no `.test.`; no `@napi-rs` anywhere under `win-unpacked`; `readFuseWire`: runAsNode, NodeOptions, NodeCliInspect off, OnlyLoadAppFromAsar on; `ELECTRON_RUN_AS_NODE=1` with `-e "console.log('node-ran')" --user-data-dir=<temp>` never prints `node-ran` (close the app it starts); `BOOK_READER_E2E=1` start line contains `test mode off` |

### Changed, not owned

`e2e/quiet-window.spec.ts` (step 11; same two test names).

### Commands

Builder and reviewer run: `npm run typecheck`, `npm run lint`, `npm test -- --reporter=dot`,
`npm run check-ac -- F-018`, and
`npm run test:e2e -- e2e/launch-args.spec.ts e2e/open-with.spec.ts e2e/settings.spec.ts e2e/logs.spec.ts e2e/test-mode-off.spec.ts e2e/reopen.spec.ts e2e/open-second-launch.spec.ts e2e/single-instance.spec.ts e2e/quiet-window.spec.ts --reporter=dot`.
`e2e/packaged.spec.ts` runs after `npm run package` at the release gate (visible windows; warn the
learner first).

## 6. Dependencies

| Package | Version | License | Why |
|---|---|---|---|
| `electron-builder` | 26.18.0 (stack table pin; published 2026-10-20) | MIT | Builds the `dir` folder, flips fuses (through its own `@electron/fuses`) |
| `rcedit` | 4.0.1 expected (CommonJS `rcedit(exe, options)`, ships `bin/rcedit-x64.exe`); the builder confirms with `npm view rcedit time` that it is at least two weeks old and pins it exactly | MIT | Stamps icon and version info without electron-builder's `winCodeSign` download |
| Fallback only, if S1 finds a download: `@electron/packager` + `@electron/fuses` | newest releases at least two weeks old, pinned exactly | BSD-2 / MIT | Same folder, same fuses and after-pack stamping |

Both are devDependencies. Nothing new at run time. `@napi-rs/canvas` (already pinned) draws the icon.

## 7. Risks and unknowns

- **R1 (S1): a hidden download** (`winCodeSign`, `nsis`, Electron zip) or electron-builder failing
  on the `node_modules` junction. Measured first; fallback named in the spec.
- **R2 (S2): start time.** AC-3 needs ready-to-show under 3 s from asar with Defender scanning;
  the first start after a build can be slower (Defender's first scan, "First run on Windows").
  Measured in S1's build; the smoke test measures the second start, not the first.
- **R3: graceful close.** `taskkill /PID` (no `/F`) sends WM_CLOSE; if Electron doesn't quit on it,
  the `[net]` line is never written. Check by hand in S1 (exit within 10 s, line present). Fallback:
  write the same `[net] blocked requests: <n>` line also when the window closes.
- **R4: asar paths.** PDF.js worker, cMaps, fonts and WASM load from `app.asar` through `file:`
  URLs; the request policy decodes them correctly (`fileURLToPath`). AC-1's smoke test is the proof;
  if WASM fails, `asarUnpack` for `out/renderer/**/*.wasm` and add that folder to the policy.
- **R5: `reg.exe` argument parsing.** Node quotes `"` inside an argument as `\"`; `reg.exe` should
  parse it back. e2e AC-5 reads the stored value back; a mismatch shows there first.
- **R6: afterPack as ESM.** electron-builder 26 loads `.mjs` hooks; if not, rename to `.cjs`.
- **R7: shared registry root.** Both teams' e2e runs on this PC would share `BookReaderTest`;
  only F-018's spec writes it, and F-016/F-017 don't, so no clash in v0.4.
- **R8: productName moves `npm start`'s Chromium folder** from `%APPDATA%\book-reader` to
  `%APPDATA%\Book Reader` (caches only; the reader's data stays in `%APPDATA%\BookReader`). Spec
  edge case, no action.

### Backlog items tagged → F-018

| Item | Handling |
|---|---|
| `@napi-rs/canvas` in the production tree | **Handled**: dependencies move + exclude, AC-4 |
| Test mode in an installed copy (+ F-001 finding 7) | **Handled**: `isTestMode(env, isPackaged)`, AC-4 |
| Launcher shortcut limits | **Handled**: `CLAUDE.md` Commands note (step 12); Open with uses REG_SZ argument arrays |
| `quiet-window.spec.ts` by English names | **Handled**: step 11 |
| F-023 follow-up (1): electron-log's `__ELECTRON_LOG__` IPC listener | **Handled**: removed in step 3 (one line, defence in depth). No AC; the reviewer checks it |
| F-023 follow-up (2): maximized → minimized → closed comes back un-maximized | **Deferred** → backlog (unassigned): window state, not packaging |
| Two non-test-mode e2e launches show windows | **Deferred** → backlog (unassigned): needs a window-only switch that must not exist in the shipped app; the packaged smoke test adds visible windows too, release gate only |
| gap report v0.1b: `book:allow-dropped` + `lastBook` re-allowed every start | **Deferred** → backlog (unassigned): unchanged scope, same `.pdf`-only rule as F-001 |

## Decision D1 (main session, 2026-11-22)
The main session installed `electron-builder@26.18.0` (stack table pin) and `rcedit@5.0.2` (the newest release at least two weeks old, 2025-11-24; ESM, Node >= 22.12; MIT) as exact devDependencies in the team-b worktree. Not 4.0.1: 5.0.2 is newer and old enough. `electron-winstaller`'s install script was blocked by npm's allowScripts; it belongs to the Squirrel target, which F-018 does not use. The renderer-only dependency move (problem 5) is still the builder's step 2.
