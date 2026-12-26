---
id: F-023
title: Window state, logs and the saved-file module
release: v0.1b
status: done
depends_on: [F-000, F-001]
---

## User story
As a reader, I want the window to come back where I left it, my saved choices to never overwrite
each other, and a local log plus a clear message when something goes wrong, so that the app feels
dependable every evening and bugs can be diagnosed without losing my data.

## Scope
In:
- The saved-file module from `docs/releases/v0.1b.md` ("Saved-data contract"): `createSavedFile`
  on F-000, the `settings` and `session` instances, startup loading, the `saved:get` /
  `saved:patch` IPC pair and the preload functions. `settings.json` starts with no fields (F-005,
  F-006 and F-022 add theirs); `session.json` gets `window` here (`lastBook` comes with F-026)
- Window size, position and maximized state, restored at start and moved on-screen if needed
- Rotated local log files (D10) with electron-log 5.4.4; renderer warnings forwarded to them
- A message when the window's renderer process crashes, instead of a blank window
- The rule "adding a field with a default needs no `schemaVersion` bump; renaming or removing one
  does" added to `CLAUDE.md` Conventions (learner approves the wording)
- Backlog items for this feature: blocked network requests written to the log; F-000's missing
  tests (`save` rejecting uncloneable data with `DataCloneError`; the backup copy deleted when its
  flush fails; `EEXIST` moving on to the next `-N` name)
Out (goes to docs/backlog.md):
- Any settings field (F-005, F-006, F-022) and the last book (F-026)
- A settings-screen button to open the log folder (backlog)
- Sending logs anywhere (never: D1, D10)
- Fullscreen (backlog)
  (changed by F-041, 2026-12-25: fullscreen is built by F-041 and is never saved. While the window
  is fullscreen `trackWindowState` saves nothing; the normal bounds and maximized state from just
  before entering are what `session.json` keeps, so the next start is the normal window, never
  fullscreen. `WindowState` keeps its five keys.)

## Acceptance criteria
- AC-1: Given the window was moved to (100, 80) and resized to 1000 × 700 (outer bounds) and then
  closed, when the app starts again, then its bounds are (100, 80, 1000, 700) within 1 px; given
  it was maximized when closed, then it starts maximized, and un-maximizing returns it to the last
  normal bounds it had before maximizing.
- AC-2: Given `session.json` holds a window whose bounds overlap no display's work area by at
  least 100 × 100 px (for example x = 5000 after a monitor was removed), when the app starts, then
  the window is centered on the primary display's work area with the saved size, shrunk to fit
  that work area if larger (never below 640 × 480).
- AC-3: Given the saved-file module with two test fields `a` and `b` (in e2e: the test-mode
  fields `testA` and `testB` of `settings`), when two patches change them within 10 ms and the
  app restarts, then both values are loaded; given a stored file
  with `a` invalid (wrong type), `b` valid and an unknown field `z`, when it is loaded, then `a`
  is its default, `b` and `z` are kept (and `z` is written back unchanged on the next save), and
  one log line names the file and `a` but not the value; when `saved:patch` receives an invalid
  value, an unknown file name, a non-object, or `window` from the renderer, then it rejects and
  nothing changes in memory or on disk.
- AC-4: Given a damaged `settings.json` (`{broken`) and a damaged `session.json`, when the app
  starts, then it opens with defaults (window 1280 × 800, centered), each damaged file is kept as
  `<name>.corrupt-<YYYYMMDD-HHmmss>.json`, and one toast per file shows F-000's `recovered`
  message (product spec criterion 14).
- AC-5: Given the app has started, then `logs\main.log` in the app's folder has a start line
  with the app and Electron versions; a storage notice, a book that failed to open (error name
  and file name), a blocked network request (URL cut to 200 characters) and a renderer warning
  each add one line; when `main.log` passes 1 MiB, then it is moved to `main.old.log` (replacing
  any older one) and a new `main.log` starts; after opening and paging `links.pdf`, no log line
  contains the word "Contents" (its page 1 text) or the book's full path.
- AC-6: Given a book is open, when the renderer process ends unexpectedly (`render-process-gone`
  with any reason except `clean-exit`), then the reason and exit code are logged, the window
  reloads, and a toast says "Book Reader's window stopped unexpectedly and was reloaded."; when
  it ends unexpectedly again within 60 s, then it isn't reloaded automatically: a message box
  says "Book Reader's window stopped again." with the buttons "Reload" and "Quit", each doing
  what it says.

## Data and interfaces
- **Saved-file module** (`src/main/saved/`, names may change in the plan):
  - `FieldSpec<T> = { default: T; isValid(value: unknown): value is T }`
  - `createSavedFile<D>({ storage, name, currentVersion, migrations, fields: { [K in keyof D]:
    FieldSpec<D[K]> }, rendererFields: (keyof D)[], log }) → SavedFile<D>`
  - `SavedFile<D> = { load(): Promise<void>; get(): { data: D; readOnly: boolean };
    patch(changes: Partial<D>): Promise<{ data: D; readOnly: boolean }> }`
  - `patch` validates all of `changes` first (invalid → rejects with `TypeError`, nothing
    changes), merges into memory synchronously, then calls F-000 `save` with the whole data plus
    the unknown fields; it resolves after the save (a failed save still keeps the memory change;
    F-000 sends `save-failed`). On a read-only file it only changes memory
  - Merging and validation are pure functions with unit tests
- **IPC and preload:** `saved:get`, `saved:patch`, `getSaved`, `patchSaved` exactly as in the
  release doc. Main-side checks are unit-tested with the handler called directly
- **Test-mode fields** (learner decision 2026-11-21, spec-review-F-023 finding 1): under
  `BOOK_READER_E2E=1` only, `settings` also registers `testA` and `testB` (strings, default `''`,
  renderer-writable), so AC-3's e2e has fields to patch before F-005 adds the first real one. They
  are absent in a normal run. The AC-3 unit tests use their own `createSavedFile` with `a` and `b`
- **Window state** (`session.json` → `window`, main only): saved 500 ms after the last move or
  resize, on maximize and unmaximize, and on close. While maximized, `x`, `y`, `width`, `height`
  keep the last normal bounds (`getNormalBounds()`). Placement is a pure function
  `placeWindow(saved, displays, primary) → { bounds, maximized }` (the AC-2 rule)
- **Window background:** `createMainWindow` takes a `backgroundColor` (default Light `--bg`);
  F-005 passes the saved theme's color
- **Logs:** main module `log` (`src/main/log.ts`) wrapping electron-log 5.4.4, main process only
  (electron-log's renderer preload is not used, so the preload API stays ours):
  - file `<storage dir>\logs\main.log` (`%APPDATA%\BookReader\logs\`; the test user-data folder
    under e2e), `maxSize` 1 MiB, one archive `main.old.log`; also written to the console
  - `log.info / warn / error(message: string)`; F-000's notice sink and the request log call it
  - `log:write` (renderer → main, send): `(level: 'warn' | 'error', message: unknown)`; main drops
    anything that isn't a string of 1–500 characters and keeps at most 50 lines per second
  - preload: `log(level, message)`; the renderer's existing `warn` dependencies (open flow,
    `pdf/`, page sizes, page labels) use it in addition to the console
- **Crash handling:** `render-process-gone` and `unresponsive` handlers in main; `unresponsive`
  only logs. The toast after a reload travels on a new outbox channel `app:notice`
  (`{ message: string }`), shown by F-001's toast stack like a storage notice
- **Startup order:** `whenReady` → load `settings` and `session` in parallel → place and create
  the window → the renderer subscribes to notices (queued notices, including AC-4's, arrive then)

## UI
- No new screens. Toasts reuse F-001's stack; the second-crash message box is Electron's
  `dialog.showMessageBox` (works while the page is dead). Follows the `ui-design` skill

## Edge cases
- (changed by F-050, 2026-12-21) The Notebook reads `highlights\*.json`, `books\<key>.json` and
  `titles.json` with `storage.peek`, the read-only way the Recent row already reads a book's saved
  page (`recentOne`): no `createSavedFile` entry is made, so nothing is written, migrated or kept
  aside by looking. Its log line holds counts only (`[notebook] 3 books, 5 highlights, 0
  unreadable`; D10)
- First launch: no `session.json` → 1280 × 800 centered, no message (F-000 AC-6); on a smaller
  screen the default goes through AC-2's fit rule (shrunk to the primary work area, never below
  640 × 480). Learner decision 2026-11-21 (plan spec problem 2)
- Started with `--user-data-dir` (only tests do this) outside test mode: saved files and logs go
  under `<userData>\BookReader`, never the real `%APPDATA%\BookReader`, so a normal-mode e2e run
  can't touch the learner's data. Learner decision 2026-11-21 (plan spec problem 1, option a)
- A window partly off-screen but overlapping a work area by 100 × 100 px or more: left as saved
- Two monitors with different scale factors: bounds are in Electron's DIP coordinates, as saved
- `session.json` from a newer version (read-only): the window still opens where saved; moves are
  remembered only for this session
- Disk full while writing the log: electron-log's error is swallowed; the app keeps running
- Under e2e tests every launch gets a fresh user-data folder unless a test reuses one, so existing
  tests keep the default window size

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (normal bounds kept while maximized; debounce with a fake clock) + e2e (move, resize, close, relaunch with the same `--user-data-dir`; maximized case) | none |
| AC-2 | unit (`placeWindow`: off every display, partly visible ≥ 100 px, larger than the work area, below the minimum) + e2e (session file written by the test with x = 5000) | none |
| AC-3 | unit (merge, per-field fallback, unknown fields kept, patch ordering, read-only, failed save keeps memory; IPC checks) + e2e (two patches to `testA` and `testB` within 10 ms through `patchSaved` from the page, relaunch) | none |
| AC-4 | e2e (damaged files written by the test before launch; corrupt files exist; two toasts) | none |
| AC-5 | unit (rotation at 1 MiB with a small test size; `log:write` length and rate checks) + e2e (start line; open `not-a-pdf.pdf` → line; push a storage notice; a blocked request from the page; page through `links.pdf`, then search the log) | not-a-pdf.pdf, links.pdf |
| AC-6 | e2e (`webContents.forcefullyCrashRenderer()` once → reload and toast; twice within 60 s → message box stubbed through `dialog.showMessageBox`, both buttons) | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf |
| Backlog | unit: F-000 `DataCloneError`, backup deleted when its flush fails, `EEXIST` → `-N` | none |

## Open questions
(none)

## Changed by F-057 (2026-12-26)
`createSavedFile`: a strict patch (`rejectOnSaveFailure`) whose save fails puts back only its own
fields. Fields patched meanwhile keep their new value and the file is saved once more; `flush` waits
for that second save. Strict patches of one field run one at a time (the callers' queues).
