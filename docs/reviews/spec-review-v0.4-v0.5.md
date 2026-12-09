# Spec review: v0.4 and v0.5 (F-016, F-017, F-018, F-019, F-020)

Round 1, 2026-11-21. One pass, per the "Build first" pace rule. Read: both release docs, the five
specs, ROADMAP D1-D20, CLAUDE.md, F-000, F-007 to F-010, F-014, F-022 to F-026, v0.2/v0.3 contracts,
`package.json`, `src/main/window.ts`, `request-policy.ts`, `FIXTURES.md`, `backlog.md`.

**Verdict: NEEDS CHANGES, no blockers.** 0 blockers, 8 should, 7 nice. Everything under "Fixes" is
mechanical and needs no learner choice. One real decision is new (build-time downloads). The specs
are otherwise consistent with D1-D20, the saved-file conventions and the security baseline.

What I checked and found fine: no `schemaVersion` bump is needed (new fields with defaults,
F-023 rule); the OCR cache follows the `covers\` precedent; OCR words go in with `textContent` only
(F-020 AC-4 tests exactly this); `highlights:update` follows F-007's queue, `changed` and read-only
rules; `highlights:export` takes no path from the page and main owns the dialog; the CSP is not
changed (`workerBlobURL: false`, local `workerPath`/`corePath`/`langPath`, `cacheMethod: 'none'`,
`'wasm-unsafe-eval'` already present); every dependency is pinned exactly; F-018's registry code
uses `execFile` with `shell: false`, `REG_SZ` only and HKCU only.

## Fixes (no decision needed)

1. **F-018: `reg.exe` must be called by absolute path** (should; security). Where: Data and
   interfaces, Open with. Change: "`execFile(join(process.env.SystemRoot, 'System32', 'reg.exe'),
   args, { shell: false })`" instead of `execFile('reg.exe', ...)`, so a `reg.exe` earlier on PATH or
   in the working folder can't run. Add a unit test that the runner's first argument is that path.

2. **F-018: the packaged smoke test never proves a book renders** (should). Where: AC-1 and the
   packaged smoke test. This is the first time the app runs from inside `app.asar` with fuses on;
   PDF.js's worker, cMaps, standard fonts, WASM and the request block (`rendererRoot` now inside
   the asar) are all untested there, and AC-1 only checks `session.json` and a log line. A broken
   path would pass every AC and fail on the learner's first real use. Change: add to AC-1 "and
   after opening the copy of `one-page.pdf` the packaged app reaches `first page drawn` with 0
   blocked requests" and say in the spec how the test sees it without test mode. Suggest a fixed
   info line `[render] first page drawn` sent by the renderer through a one-line extension of
   F-023's `log:write` (which today accepts only `warn` and `error`), plus a `[net] blocked
   requests: 0` line at exit. The plan may choose another signal, but the AC must exist.

3. **F-018: `BrowserWindow` `icon` must not point at `build/` in the packaged app** (should). Where:
   Data and interfaces, Icon. `files` ships only `out/**` and `package.json`, so `build/icon.ico`
   isn't in the asar. Change: "set `icon` only when `!app.isPackaged` (the exe's own resource
   supplies the packaged icon)"; the plan may instead copy the icon into `out/`.

4. **F-018: one shared user-data folder and lock is right, but the consequence must be written
   down** (should). See the long answer at the end. Change: add to Edge cases and to `CLAUDE.md`
   Commands: "`npm start` and the packaged app share one single-instance lock. With the packaged app
   open, `npm start` builds, then its window never appears and the running (older) app opens the
   request. Close the packaged app before testing a build." Add that the second instance logs
   `[app] second instance handed over` (F-000 may already; reuse its line).

5. **F-018: name the electron-builder download set and stop it fetching Electron again** (should).
   Where: Build config; release doc "New dependencies". Change: add `electronDist:
   node_modules/electron/dist` (electron is already installed, so no second Electron download), and
   replace "NSIS for the portable target, rcedit for the icon" with the actual set: `nsis`,
   `nsis-resources` (portable target) and `winCodeSign` (rcedit, used for icon and version info even
   by the `dir` target), downloaded once from GitHub release assets of
   `electron-userland/electron-builder-binaries`. This is from my knowledge of electron-builder 26;
   the plan's first step must confirm it on the learner's PC. The outcome depends on decision 1.

6. **v0.5 "New dependencies": the three OCR packages would be packed whole into the asar** (should).
   They are listed as runtime `dependencies`; electron-builder packs production `dependencies` from
   `node_modules` even when `files` is `out/**`, so `tesseract.js-core` (45 MB, six builds) and the
   13.9 MB language package would ship, not "about 9 MB". Change: in v0.5 "New dependencies" and
   F-019 Data and interfaces, say "the three packages are build-time inputs (Vite bundles the worker;
   `ocrAssets` copies the two LSTM cores and `eng.traineddata.gz` into `out/`): list them in
   `devDependencies`, or exclude `!**/node_modules/tesseract.js-core/**`, `!**/node_modules/
   @tesseract.js-data/**` in `electron-builder.yml`". Add to F-019 AC-5 (packaged part): "the asar
   holds exactly one `eng.traineddata.gz` and only the `relaxedsimd-lstm` and `simd-lstm` cores".
   (The same question applies to `pdfjs-dist` and `react` in F-018; the spec already leaves that to
   the plan and AC-4's listing covers it.)

7. **F-019: strip more than control characters from OCR words** (should). Where: `OcrPage.lines`
   rule, `toOcrPage`, `checkOcrPage`, AC-6. OCR text flows into highlight `text`, the panel and the
   F-017 export. Change: "no control characters" becomes "no control characters (category Cc),
   no U+2028/U+2029 and no bidirectional override or isolate characters (U+202A-202E, U+2066-2069)",
   and AC-6's word check gets one case with U+202E. Cheap, and it closes text-direction tricks in
   exported notes.

8. **F-017: fix the escaping rule and the test hook** (should). Three exact changes.
   - Escaping wording: "a backslash before ... a line-start number followed by `.` or `)`" would
     produce `\1.`, which CommonMark reads as a literal backslash. It must read "a backslash before
     the `.` or `)` that follows a line-start number (`1\.`)". Add `~` to the escaped set.
   - Escape the page labels in `## <label> · page <n>` headings with the same function (labels come
     from the PDF and are untrusted), not only `title`.
   - AC-1's two folder assertions (Documents first, last folder second) can't be observed through
     `setNextSavePath`. Add the hook `lastSaveDialog() → { defaultPath }` in test mode.

Nice (do while editing, skip if not):

9. **F-019/F-020: `holdOcr(boolean)` is defined in F-020 but changes F-019's queue.** Move it to
   F-019's test-hook list (same file, `ocr-queue.ts`); F-020 only uses it.
10. **F-016 AC-5 and the cap on `update`:** a `changes` object is validated down to under 4,100
    characters, so the 32,768 cap on `update` can never be the rule that fires; the cap that matters
    is on `restore`. Keep the check, but reword the test as "a note of 40,000 characters is refused".
11. **F-016 Edge cases:** add "an item loaded from a hand-edited file that is over 32,768
    characters can't be restored by Undo; the toast is F-007's save-failure toast". Today Undo of
    such a delete would be refused silently by the new cap.
12. **v0.4 release doc, `restore`/export size:** the Markdown estimate "about 21 million characters"
    ignores escaping; worst case is about 40 million, still under the 50,000,000 cap. Say so.
13. **F-016 tokens:** the release doc says the five colors are "already in tokens.md", but that file
    holds one hex per color. State that per-theme values are chosen by the builder and proven by AC-6.
14. **F-017 notes:** consider a trailing `\` hard break in place of two trailing spaces so editors
    that trim whitespace keep the note on separate lines. Golden test changes only.
15. **v0.5 Exit criteria E4** lists F-019 AC-6 for "no OCR text in the logs", correct, but F-019
    AC-5's packaged check (item 6) should be added to E5's `@package` row.

## Learner decisions

### New: how electron-builder gets its helper tools (needs your call)

Facts: the first `npm run package` downloads helper tools (see fix 5) from GitHub release assets.
Your constraints are "no GitHub use" and "free/open source". These downloads are build-time only
and the app never connects, but they are GitHub traffic, and the `portable` target needs NSIS. (Note
that `npm install electron` already downloads the Electron binary from GitHub, so you have accepted
that once.) The tools are open source; the cost is only the download and Windows extraction quirks
(an archive with symlinks can fail without Developer Mode, which F-018's edge case already notes).

Options:
- **A. Accept one-time build downloads** (as drafted). Keeps both the portable exe and the folder.
- **B. Fully offline: folder only.** Target `dir` only, `electronDist` set,
  `signAndEditExecutable: false`, and a small after-pack script that stamps the icon and version
  with the npm `rcedit` package (MIT, ships its own `rcedit-x64.exe`; pin it as a devDependency).
  Zip the folder with PowerShell `Compress-Archive` if you want to carry it. No NSIS, no
  `BookReader-Portable.exe`, so AC-1/AC-3's portable parts, "SmartScreen: BookReader-Portable.exe"
  and open question 4 go away.

My view: **B**. It honors both constraints literally, it removes the slow "unpacks to temp on every
start" exe, and your own open question 4 already proposes the folder for daily use. If you choose B,
the planner confirms electron-builder's `dir` target really runs with no download, and falls back to
`@electron/packager` (npm only, same fuses package) if it doesn't.

### The drafter's open questions: v0.4

1. **Colors.** Agree: five (Sunny, Mint, Sky, Pink, Lavender), keys `1`-`5`, Sunny default, `H`
   uses the last chosen. Three colors is no simpler to build and the swatches/keys are already specified.
2. **Notes.** Agree: plain text, 2,000 characters, 1 s autosave and save on close. Keep 2,000;
   file size stays small in practice and the full-file write is measured by AC-7.
3. **Export format.** Agree with the proposal, including colors in the file (it is one italic
   line and loses nothing). Apply fix 8 first.
4. **Portable exe vs folder.** The folder, for daily use (see the new decision; with B there is
   no portable exe to choose).
5. **Open with.** Agree with the button in Settings, HKCU only, "Remove" deletes exactly what was
   written. The by-hand alternative still needs the exe at a fixed path and gives no cleanup.
6. **Icon.** Agree with the drawn violet square, white open book and coral ribbon; nothing depends on it, you can swap
   the image later by replacing `build/icon.svg` and re-running the script.

### The drafter's open questions: v0.5

1. **Automatic vs on request.** Agree: automatic for the open book, with the Off setting. The
   cost is bounded (one background worker, yields to paging, ends 30 s after the queue empties) and
   a manual button per book is easy to forget. Keep the spike's thresholds as the safety net.
2. **Languages.** Agree: English only for now; Hebrew is a later setting.
3. **Accuracy data.** Agree: `best_int`; switch only if the spike's S3/S4 thresholds fail.
4. **Select vs draw a box.** Agree: a drag from a word selects, from blank page draws a box. No
   mode and criterion 9 stays true without `Alt`.
5. **Cache vs saved data.** Agree: a rebuildable cache; highlights store their own `rects` and
   `text`, so nothing depends on it.
6. **Only the open book.** Agree: saves CPU and memory (F-024 already sits near 1 GB on
   `javabook.pdf`); library-wide OCR can be a later feature.

## Long answers to the points you asked about

**productName and the shared folder/lock (F-018 AC-3).** Safe for data, a small risk for test
confusion only. Storage is `%APPDATA%\BookReader` in every case (F-000's `storageDir`, which does
not use the Electron app name), so the rename only moves Chromium's own cache folder from
`book-reader` to `Book Reader`; the app keeps nothing in `localStorage` or IndexedDB (I searched
`src/`). Sharing the Electron user-data folder means sharing the single-instance lock, which
protects the data: two builds can never write the same files at once. Data from a newer build in an
older packaged app is handled by F-000 AC-5 (newer `schemaVersion` opens read-only), and the new
`color`/`note` keys are kept by older code (F-007's unknown-key rule). Tests are isolated because
every e2e and smoke launch passes its own `--user-data-dir` (own lock, own storage). The one real
effect is fix 4: with the packaged app open, `npm start` silently hands over to it.

**Fully offline build.** See the new decision. As drafted, no: the first run needs network for
NSIS and `winCodeSign`, and the `dir` target also needs `winCodeSign` for the icon unless
`signAndEditExecutable` is off. Fix 5's `electronDist` removes the Electron re-download.

**F-019 under the CSP and inside the asar.** Consistent: no CSP change, worker from `self` (not
`blob:`), WASM compiled under the existing `'wasm-unsafe-eval'`, no `eval`. Two things the spike
(S1, S2) must actually prove, because nothing in the repo has run from inside an asar yet: the
worker script and `.wasm` load from `app.asar` under `loadFile`, and the request policy (which
allows only paths inside `rendererRoot`) accepts the worker's requests. The spec already stops the
release if either fails; fix 2 makes F-018 check the same ground earlier. Memory: F-024 peaks at
1.05 to 1.14 GB without OCR in its own history and now sits just under 1 GB, so a worker plus a
6 MP canvas has little headroom; S5's "below 1 GB" is the right gate and the spec names the
fallbacks (lower scale, utility process, on request). Keep S5 as a hard stop.

**OCR text in the DOM.** Handled: `textContent` only, tested with real markup (F-020 AC-4), and
main re-validates every word on save and read. Fix 7 closes the remaining gap (direction
characters); fix 8 covers the export, where escaping is the defence.

**`highlights:update` and the 32,768 cap.** Sound on `restore` (the real unbounded path); on
`update` it is redundant but harmless (fix 10). Note lengths are checked after `\r\n` becomes `\n`.

**Export dialog.** Correct as drafted: main shows the dialog, validates `fileName`, writes `.tmp`
then renames, remembers the folder only in memory, and never logs the path. The reader can type any
file name in the native dialog; that is their choice, not a hole.
