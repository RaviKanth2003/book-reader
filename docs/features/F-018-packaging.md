---
id: F-018
title: Packaging
release: v0.4
status: done (gate v0.4 passed 2026-11-28; Fable for the learner)
depends_on: [F-000, F-001, F-012, F-022, F-023, F-026]
---

## User story
As a reader, I want Book Reader as a program with its own icon that I start like any other app and
that opens a PDF when I choose "Open with Book Reader" in Explorer, without installing anything or
needing admin rights, so that I stop starting it from a project folder (product spec §5 v0.4
F-018; D2, D8: free, no signing; principle 4: the shipped app is as locked down as the tested one).

## Scope
In:
- `npm run package` (electron-builder 26.18.0, already in the stack table): an unpacked folder
  (`dir` target only), Windows x64, `asar` on, no native modules rebuilt, **fully offline** (no
  download at build time; Gate 1 decision). The reader can zip the folder to carry it, with
  PowerShell `Compress-Archive`
- `package.json`: `productName: "Book Reader"`, version `0.4.0`; the window title and Windows'
  file properties use them
- An app icon (`build/icon.svg` → `build/icon.ico` by a script) for the exe, the window and the
  taskbar
- An after-pack script (`scripts/after-pack.mjs`) that stamps the icon and the version info into
  the exe with the npm `rcedit` package (MIT; a devDependency; the planner pins an exact version at
  least two weeks old), because electron-builder's own stamping needs a downloaded tool
- Opening a PDF passed on the first launch's command line (F-026 Out), through F-001's open flow;
  the second launch (F-000) unchanged
- **Hardening of the shipped app:** test mode requires `!app.isPackaged` (backlog → F-018);
  Electron fuses that stop the exe from being used as Node or debugged from outside
- **Package contents:** only the built app; `@napi-rs/canvas` and every devDependency, source,
  test, doc and fixture left out (backlog → F-018)
- **"Open with Book Reader"** for `.pdf` without admin rights: per-user registry entries written
  and removed from a new "Windows" section in F-022's settings screen; the app version shown there
- Backlog items for this feature (release doc "Backlog items"): the quiet-window e2e identifies its
  window by process id; `CLAUDE.md` Commands documents `npm run package` and the limits of
  `npm run shortcut`
- The "First run on Windows" notes (release doc): SmartScreen, Unblock, Smart App Control, the
  default-app steps
- The shared-lock note (edge cases below), which the plan also adds to `CLAUDE.md` Commands
Out (goes to docs/backlog.md):
- An installer, Start-menu entry, uninstaller, auto-update, code signing (product spec §6, D8)
- Making Book Reader the default PDF app automatically (Windows doesn't allow it)
- A portable single-file `.exe`, an NSIS installer or any target that needs a download (Gate 1
  decision: folder only)
- 32-bit or ARM builds; a desktop shortcut created by the app
- Asar integrity validation, if electron-builder 26.18.0 can't turn it on for Windows (the plan
  says which)

## Acceptance criteria
- AC-1: Given a clean `release\` folder, when I run `npm run package`, then it finishes without
  error and makes `release\win-unpacked\Book Reader.exe` with no network access needed (the plan's first
  step confirms that no download happens); the exe has the file properties Product name "Book Reader", File description "Book Reader" and
  Product version "0.4.0", and the app icon (checked by the smoke test reading the exe's version
  resource; the icon by eye at the release gate); `build\icon.ico` holds the sizes 16, 24, 32, 48,
  64 and 256 px; when `Book Reader.exe` is started with `--user-data-dir=<temp>` and the path of a
  copy of `one-page.pdf`, then within 10 s `<temp>\BookReader\session.json` has `lastBook.path`
  equal to that path, and `main.log`'s start line reads `packaged, test mode off`; and the packaged
  app reaches `[render] first page drawn` for that book, with `[net] blocked requests: 0` at exit
  (this proves, from inside `app.asar` with the fuses on, that PDF.js's worker, cMaps, standard
  fonts, WASM and the request block's `rendererRoot` all work). The test sees it without test mode:
  the renderer sends the fixed info line `[render] first page drawn` through a one-line extension of
  F-023's `log:write` (which today accepts only `warn` and `error`; it gains `info` for this one
  fixed text, nothing else), and main writes `[net] blocked requests: <n>` at exit. The plan may
  choose another signal, but this AC must exist.
- AC-2: Given `session.json`'s `lastBook` is `two-pages.pdf` at page 2, when the app is started
  with a PDF path argument (absolute, or relative to the working folder), then that PDF opens
  (at its saved page from F-012, or page 1) and `two-pages.pdf` isn't reopened; with an argument
  that isn't a `.pdf`, the app starts like a normal start (F-026, D20): the Library shows and nothing
  is opened, `two-pages.pdf` included; with a `.pdf` path that doesn't
  exist, F-001's message `"<file name>" couldn't be read. It may have been moved, deleted or opened
  by another program.` is shown, `two-pages.pdf` isn't reopened and `lastBook` is unchanged; when a
  second launch passes another PDF while the app runs, the running window opens it and the second
  process exits within 10 s (F-000 AC-7); tested in e2e (unpacked) and by the packaged smoke test.
- AC-3: Given `package.json`'s `productName`, then `app.getName()` is "Book Reader" both from
  `npm start` and from the packaged exe, so both use the same Electron user-data folder
  (`%APPDATA%\Book Reader`) and the same single-instance lock, and the storage folder without
  `--user-data-dir` is `%APPDATA%\BookReader` in both (F-000's `storageDir`, unit test); the
  smoke test starts `Book Reader.exe` (with its own temp `--user-data-dir`) and measures the time
  from start to the `[window] ready-to-show` log line: under 3 s.
- AC-4: Given the packaged app, then `resources\app.asar` contains no path under
  `node_modules/@napi-rs`, `src/`, `e2e/`, `docs/`, `scripts/` or `test-fixtures/` and no
  `*.test.*` file; `release\win-unpacked\` contains no `@napi-rs` file anywhere; the exe's fuses
  read RunAsNode off, NodeOptions off, NodeCliInspectArguments off and OnlyLoadAppFromAsar on;
  started with `ELECTRON_RUN_AS_NODE=1` and `-e "console.log('node-ran')"` it never prints
  `node-ran`; started with `BOOK_READER_E2E=1` (and a temp `--user-data-dir`), its start line still
  reads `test mode off`; unit: `isTestMode(env, isPackaged)` is true only for
  `BOOK_READER_E2E=1` with `isPackaged` false.
- AC-5: Given the settings screen with no Open-with entries (in e2e: test mode, which uses the
  registry root `HKCU\Software\BookReaderTest\Classes` and a fake exe path instead of the real
  `HKCU\Software\Classes`), then the "Windows" section reads "Book Reader isn't in the Open with
  list yet." with the button "Add to Open with"; when I click it, then the four entries below exist
  with the command `"<exe>" "%1"`, the text reads "PDFs can be opened with Book Reader." and the
  button becomes "Remove from Open with"; when the registered exe path differs from the running one,
  it reads "Book Reader was added from another folder." with "Update location"; "Remove" deletes
  exactly the entries it wrote and leaves another program's value under `.pdf\OpenWithProgids`
  (added by the test) untouched; when `reg.exe` fails (the test's runner returns exit code 1),
  the toast says `Couldn't change the Open with list. Windows refused the change.` and nothing is
  half-written (a failed add removes what it wrote); the section shows "Book Reader 0.4.0"; a unit test checks that the runner's first argument is
  `<SystemRoot>\System32\reg.exe` (absolute path);
  `main.log` contains no exe path or registry value (D10). In a non-packaged app outside test mode
  the section says "Open with is available in the packaged app." and has no button.

## Data and interfaces
- **Build config** (`electron-builder.yml`):
  - `appId: local.book-reader`, `productName: Book Reader`, `directories.output: release`
  - `files`: `out/**` and `package.json` only, plus excludes `!**/node_modules/@napi-rs/**`,
    `!**/*.map` (no source maps in the shipped app); `asar: true`; `npmRebuild: false`
  - `win.target`: `dir` only (the unpacked folder); `electronDist: node_modules/electron/dist`
    (the installed Electron is reused; no second Electron download); `win.icon: build/icon.ico`;
    `win.signAndEditExecutable: false` (so electron-builder never fetches `winCodeSign`); no
    signing settings. No NSIS, no portable target
  - `afterPack: scripts/after-pack.mjs`: stamps `build/icon.ico` and the product name, file
    description and version (`0.4.0`) into `Book Reader.exe` with the npm `rcedit` package (its own
    `rcedit-x64.exe`; no download)
  - **The plan's first step** confirms on the learner's PC that the `dir` target with these settings
    needs no download (run it with the network off or watch `%LOCALAPPDATA%\electron-builder`). If
    it does, fall back to `@electron/packager` (npm only; the same fuses package, the same
    after-pack stamping); the ACs stay the same
  - `electronFuses`: `runAsNode: false`, `enableNodeOptionsEnvironmentVariable: false`,
    `enableNodeCliInspectArguments: false`, `onlyLoadAppFromAsar: true`;
    `enableEmbeddedAsarIntegrityValidation: true` if supported on Windows (else backlog)
  - Whether production `dependencies` must be in the asar at all (electron-vite may bundle them
    into `out/`) is the plan's call; AC-4 checks the result
  - `package.json` script `"package": "electron-vite build && electron-builder --win --x64"`
- **Icon:** `build/icon.svg` (the source, tokens' colors: `--accent` rounded square, white open
  book, `--coral` ribbon) and `scripts/make-icon.mjs`, which renders it with `@napi-rs/canvas`
  (tooling, pinned) at 16, 24, 32, 48, 64 and 256 px and writes an ICO with PNG entries; both files
  committed. The window gets the same icon (`BrowserWindow` `icon`) so `npm start` shows it too:
  set `icon` only when `!app.isPackaged` (`files` ships only `out/**` and `package.json`, so
  `build/icon.ico` isn't in the asar; the exe's own resource supplies the packaged icon). The plan
  may instead copy the icon into `out/`
- **Test mode** (`src/main/test-mode.ts`): `isTestMode(env, isPackaged)`; `testMode` uses
  `app.isPackaged`. Everything behind test mode (F-001's `window.__bookReaderTest`,
  `test:allow-open-path`, `setReadDelay`, `pushStorageNotice`, F-002's render harness, every later
  hook) is therefore never present in a shipped app. The `--user-data-dir` storage rule (F-023)
  stays as it is
- **Start log line** (F-023's log): `[app] started <version>, <packaged|unpacked>, test mode
  <on|off>`; `[window] ready-to-show` when the window is ready (used by AC-3's timing)
- **First launch** (`src/main/index.ts`): F-000's `pdfPathFromArgv(process.argv,
  process.cwd())` (same rules as the second launch: last `.pdf` argument wins, relative paths
  resolved, others ignored; in a packaged app `argv[1…]` are the arguments, unpacked
  `electron . <file>` skips the app path). A found path is added to F-001's book access and held
  in the existing `openPaths` outbox until the page subscribes. The renderer's start logic: a
  launch path wins over F-026's reopen; F-026 runs only when there is none
- **Open with** (`src/main/open-with.ts`):
  - exe path: `process.execPath` (the folder's `Book Reader.exe`)
  - entries under `<root>` = `HKCU\Software\Classes` (test mode: `HKCU\Software\BookReaderTest\
    Classes`):
    1. `<root>\BookReader.pdf` (default `PDF book`), `\DefaultIcon` (default `"<exe>",0`),
       `\shell\open\command` (default `"<exe>" "%1"`)
    2. `<root>\.pdf\OpenWithProgids`, value `BookReader.pdf` (empty `REG_NONE`)
    3. `<root>\Applications\<exe file name>\shell\open\command` (default `"<exe>" "%1"`) and
       `FriendlyAppName` = `Book Reader`
    4. `<root>\Applications\<exe file name>\SupportedTypes`, value `.pdf` (empty `REG_SZ`)
  - pure `openWithCommands(exe, root, action) → string[][]` (the `reg.exe` argument lists,
    unit-tested) run by an injected runner: `execFile(join(process.env.SystemRoot, 'System32', 'reg.exe'), args,
    { shell: false })` (absolute path, so a `reg.exe` earlier on PATH or in the working folder can't
    run; a unit test checks the first argument), one
    after another; every value written as `REG_SZ`/`REG_NONE` (never `REG_EXPAND_SZ`, so `%VAR%`
    in a path is never expanded); a failure during `register` runs `unregister` for what was
    written, then rejects
  - `status()`: `reg query` of entry 1's command → `registered` (same exe), `other-location`, or
    `not-registered`; `available` = `app.isPackaged || testMode`
  - `unregister` deletes entries 1, 3 and 4 entirely and only the `BookReader.pdf` value of entry
    2; it never touches `UserChoice` or other programs' entries
  - IPC `open-with:status`, `open-with:register`, `open-with:unregister` take no arguments; log
    lines say only the action and result
- **Test hooks (test mode):** main's `setRegRunner(fake)` for AC-5's failure case; the fake exe
  path is `<user-data-dir>\Book Reader.exe`
- **Packaged smoke test** (`e2e/packaged.spec.ts`, tag `@package`): skipped unless
  `release\win-unpacked\Book Reader.exe` exists; run at the release gate after `npm run package`.
  It uses `child_process.spawn` (the fuses stop Playwright from attaching), temp user-data
  folders and copies of fixture PDFs; it reads `session.json`, `main.log`, the asar listing and the
  fuses; it never touches `%APPDATA%\BookReader` or the real registry. Without test mode it sees
  the first-page signal through the `[render] first page drawn` and `[net] blocked requests: 0` log
  lines (AC-1)
- Nothing new is saved in `%APPDATA%\BookReader\`

## UI
- **Settings screen (F-022), new last section "Windows":** a heading "Windows"; the status
  sentence (AC-5) in `--text`; the button ("Add to Open with", "Remove from Open with" or "Update
  location"; a secondary Button, not the primary); a hint in `--text-xs` `--text-muted`: "To make
  Book Reader your default PDF app: right-click a PDF, choose Open with › Choose another app ›
  Book Reader, then Always."; at the bottom of the screen "Book Reader 0.4.0" in `--text-xs`
  `--text-muted`
- While a registry change runs (over 300 ms) the button shows a spinner and is disabled
- Error: F-001's toast with the `--danger` icon (AC-5's text)
- The window and taskbar show the icon in all three themes (the icon doesn't change with theme)
- Follows the `ui-design` skill

## Edge cases
- The exe is moved after "Add to Open with": Explorer's entry points to the old path and fails
  there; the settings screen says "added from another folder" and offers "Update location"
- Two copies of the folder both registered: the last one written wins (one ProgID)
- Paths with spaces, `%`, or non-ANSI characters (e.g. Hebrew folder names): quoted, `REG_SZ`,
  passed as argument arrays, so they work (fixes the shortcut script's limits for this route)
- The book passed on the command line is password-protected, broken or not a PDF inside: F-001's
  messages; `lastBook` isn't reopened
- A second launch while the first is still starting: F-000's held path rule (unchanged)
- `npm start` running and a PDF opened with the packaged exe: one instance (same lock, AC-3); the
  running window opens it
- `npm start` and the packaged app share one single-instance lock. With the packaged app open,
  `npm start` builds, then its window never appears and the running (older) app opens the request.
  Close the packaged app before testing a build with `npm start`. The second instance logs
  `[app] second instance handed over` (F-000's line, reused). F-018's plan adds this note to
  `CLAUDE.md` Commands
- The build needs no network (no helper-tool download); if the plan's first step finds that the
  `dir` target still downloads something, the `@electron/packager` fallback applies (Data and
  interfaces)
- Defender or SmartScreen delays or blocks the first start: the "First run on Windows" notes
- Logs and saved data in a packaged app stay in `%APPDATA%\BookReader\` (F-023); the old
  `%APPDATA%\book-reader\` Chromium folder from before `productName` holds only caches and is left
  alone

## Test plan
The packaged parts run only at the release gate (they need a fresh `npm run package`, about a
minute); the rest runs with the feature's own e2e and unit tests.

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`make-icon` writes an ICO with the six sizes) + packaged smoke (artifact exists; version resource; start with a PDF → `lastBook`; start line; `[render] first page drawn` and `[net] blocked requests: 0`) + manual (icon in Explorer and the taskbar) | one-page.pdf copy |
| AC-2 | unit (`pdfPathFromArgv` for first-launch argv: packaged and unpacked shapes; launch path wins over reopen) + e2e (unpacked app launched with a PDF argument, a relative one, a non-PDF one, a missing one; second launch) + packaged smoke (start with a PDF, second launch hands over) | one-page.pdf, two-pages.pdf copies |
| AC-3 | unit (`storageDir` unchanged; app name from `productName`) + packaged smoke (start time of the exe) + manual at the release gate (`npm start` open, Open with from Explorer → same window) | one-page.pdf copy |
| AC-4 | unit (`isTestMode` table) + packaged smoke (asar listing, folder scan for `@napi-rs`, fuses, `ELECTRON_RUN_AS_NODE`, `BOOK_READER_E2E=1` start line) | none |
| AC-5 | unit (`openWithCommands` for register and unregister: quoting, spaces, `%`, Hebrew path, test root; rollback after a failing step; status from `reg query` output; the runner's first argument is the absolute `reg.exe` path) + e2e (test mode: add, query with `reg.exe` under the test root, other-location, remove keeps the other value, failing runner → toast, version line, `main.log` search; the test root is deleted after each test) + manual at the release gate (Explorer → Open with → Book Reader opens the PDF) | one-page.pdf |

## Open questions
(Decided at Gate 1, 2026-11-21: see `docs/releases/v0.4.md` "Open questions for the learner". Must be empty before
`ready`.)
