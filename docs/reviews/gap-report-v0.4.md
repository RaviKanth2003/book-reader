# Gap report: v0.4 "Polish" (2026-11-27)
Scope: end of release v0.4 (F-016, F-017, F-018, F-027, F-028, F-029) on `main` at 749ab60. Checked: the release doc's exit criteria against specs, code and tests; whether v0.4 and backlog batches 5 and 6 broke a v0.1b, v0.2 or v0.3 promise; and the Electron security baseline after F-028 added a second webContents (the link-question view).
Read: `ROADMAP.md` (D15, D20, v0.2 to v0.5), `docs/releases/v0.4.md` in full, specs F-027, F-028 and F-029 in full, F-016, F-017 and F-018 (ACs and Out sections), the changed parts of F-001, F-006, F-007, F-008, F-010, F-011, F-020, F-022, F-025 and F-026, `docs/backlog.md`, `docs/click-through.md`, `docs/agent-log.md`, `gap-report-v0.3.md`, `code-review-batch-6.md` and `code-review-F-029.md`, `.claude/agents/git-keeper.md` (done-steps). Code: `src/main/index.ts` (startup, session, request block, link question wiring), `link-question/link-question.ts`, `link-question/dialog-view.ts`, `ipc/link-ipc.ts`, `request-policy.ts`, `web-guards.ts`, `quiet-window.ts`, `preload/link-dialog.ts`, `renderer/link-dialog.html`, `renderer/src/link-dialog/main.tsx`, the sender checks in every `src/main/ipc/*.ts`, `highlights/highlights.ts` (pair update, updateSync), `book-state/book-state.ts` (the v0.3 blocker fix), `features/highlights/export.ts`, `app.tsx` and `app-events.ts` (titles), `electron-builder.yml`. Tests: `check-ac` (a read-only script) for F-016, F-017, F-018, F-027, F-028, F-029 and eight earlier features; request-log calls in every e2e spec; `link-dialog-security.spec.ts` and `packaged.spec.ts` outlines. No tests and no app were run, and the PDFs in `test-fixtures/books/` were not opened.  ·  Skipped (missing): none.

## Summary
v0.4 is built as specified. Every AC of the six features has a named test, every v0.4 e2e spec checks the request log, and the security baseline still holds with F-028's second webContents. Nothing release-blocking was found in code or tests, but the full e2e suite, the slow run and the packaged smoke test haven't run on 749ab60 yet (E3, E4 and E6 are pending).
The biggest risk: the release doc's gate never mentions F-027, F-028 or F-029, so a green gate wouldn't prove them. Also, a link-question view that can't answer freezes the window (every key and click blocked, no timeout), and the packaged app, where that is most likely, is never tested with a web link.
Most valuable next action: before the gate run, add exit rows for F-027, F-028 and F-029 to `v0.4.md`, including a manual "click a web link in the packaged exe" step. Then run the gate (full suite, `BOOK_READER_FULL=1`, `npm run package` plus `@package`), and send finding 2's watchdog to the fast lane.

## Findings

### 1. The v0.4 release doc's gate and contract stop at F-018: F-027, F-028 and F-029 are not in them
- Severity: should (fix before the gate run: the gate is defined by this table)
- Category: Requirement gaps
- Evidence:
  - `docs/releases/v0.4.md:150-159`: the exit criteria (10, 12, E1 to E6) cite only F-016, F-017 and F-018 ACs. `:161` says "All five features are `done`", but there are six (`ROADMAP.md:116-121`).
  - The saved-data contract `:48-54` has no row for F-027's `titles\titles.json`, a fourth F-000 storage with `schemaVersion: 1` (`F-027:73-80`, `src/main/index.ts:194-203`). The IPC table `:95-105` has no `library:save-title` and no change to `library:scan`'s `title` field (`F-027:81-87`). The logging rule `:120-122` doesn't list PDF metadata titles, which F-027 treats as book content (`F-027:88-89`).
  - "Earlier specs these features change" (`:196-217`) has no F-027 line: F-001 AC-2, the window-title line, F-011 AC-3 and Out, and F-026 AC-1 (`F-027:97-101`).
  - E6 (`:159`) doesn't carry the 200% memory known limit, which v0.3 recorded. It also doesn't say that `main` now holds v0.5's F-019 (OCR, tesseract), so the v0.4 gate and the v0.4 packaged exe include it.
  - `F-029:22-24` says its changes are recorded in the release doc's "build order and exit criteria". The build order has them, the exit criteria don't.
- Why it matters: the gate closes when "every row above passes". F-028's security promise (only the dialog view can answer: AC-3, AC-6) and F-029's data-safety promise (a pair is never half saved, deleted or restored: AC-1, AC-3, AC-5) are the two v0.4 changes that could hurt the reader. The gate checks neither. A planner of F-020 or a later feature reading the contract won't learn that `titles.json` exists.
- Suggestion: the main session adds rows. E7 F-028: "only the link-question view can answer; a refused address shows nothing" (F-028 AC-3, AC-4, AC-6), plus a manual packaged check (finding 2). E8 F-029: "a cross-page highlight is one highlight and is never half changed, also after a kill" (F-029 AC-1, AC-3, AC-5). E9 F-027: "titles are cached, shown within 1 s after a restart, and never logged" (F-027 AC-5, AC-7). Also: fix "five" to "six", add the `titles.json` row, the two IPC rows and the logging word, add the F-027 line to "Earlier specs", and add one E6 line for the 200% known limit and F-019 being on `main`. No learner decision is needed, except accepting the new rows.
- Effort: S

### 2. A link-question view that can't answer freezes the window, and the packaged app is never tested with a web link
- Severity: should (release-blocking only if the manual packaged check in finding 1 fails)
- Category: Edge cases / Non-functional gaps (robustness)
- Evidence:
  - The dialog page handles a missing question by asking to cancel: `src/renderer/src/link-dialog/main.tsx:26-30`. But `decide` runs the same sender check first and ignores the cancel when it fails: `link-question.ts:189` → `ignore('wrong-sender')`. If the preload is missing (`main.tsx:25`) or `#root` is missing (`:35`), the page does nothing.
  - Until then, `pending` and the view stay. Main drops every key for the main page (`link-ipc.ts:32-34`). The transparent view covers the whole content area for the mouse (`dialog-view.ts:53-57`, `:76-77`). Only a book change, a page reload or crash, or closing the window clears it (`link-question.ts:212-215`, `link-ipc.ts:36-39`). The page can't change the book, because `Ctrl+O` is blocked and the view covers it. The view's failure path (`dialog-view.ts:69-74`) fires only on `did-fail-load` or a crash, not on a page that loads and then never answers. No timeout exists, and F-028's edge cases (`F-028:144-147`) don't cover this case.
  - The sender check compares the frame's URL exactly: `link-question.ts:93` (`frame.url === pageUrl`), with `pageUrl = pathToFileURL(join(rendererRoot, 'link-dialog.html'))` (`dialog-view.ts:24`). For the same folder, the request block compares paths with `path.relative`, which ignores case on Windows (`request-policy.ts:46-49`). So the two checks can disagree about one file, for example on the drive-letter case or on characters that Chromium escapes differently from Node.
  - e2e proves the match only for the unpacked `out\renderer`. The packaged app has no test mode, so `packaged.spec.ts` can't show a question. The release gate's manual list (`v0.4.md:164-165`) and the F-028 click-through line (`docs/click-through.md:93`) don't say "in the packaged exe". `link-question.test.ts` has no row for "the view loaded but never answered".
- Why it matters: if this happens, every web link the reader clicks leaves the window unusable until they close it from the title bar. Notes and highlights are safe (they are flushed on close), but it looks like a hang. The packaged exe from an install folder the reader chooses is exactly the setup no test covers.
- Suggestion: one fast-lane item, failing unit tests first. (a) A watchdog in `link-question.ts`: if no valid `get` arrives within about 3 s of `ready`, run the `failed('load-failed')` path (toast, view removed, nothing opens). (b) Compare the frame URL by path: `fileURLToPath`, then a case-insensitive `path.relative` equal to `''`, the same rule as the request block, and still the view's own main frame. (c) Add "click `https://example.com/` in `links.pdf` in `release\win-unpacked\Book Reader.exe`; Cancel works" to the v0.4 gate's manual list and the F-028 click-through line. Security stays as strict as before: the sender's webContents and frame identity checks don't change.
- Effort: S

### 3. Earlier specs that v0.4 changed were not edited at Gate 2 (still open since 2026-11-22 for v0.3's)
- Severity: should
- Category: Spec and code drift (and Rules without enforcement)
- Evidence: the tests follow the new behaviour, but the specs don't:
  - F-027 → `docs/features/F-001-open-a-book.md:40-41` (AC-2 still expects "Dr_Walpola_Rahula_What_the_Buddha_Taught — Book Reader") and `:93` ("Window title: the file name without `.pdf`"). `F-011-library.md:26` still lists "PDF metadata titles" as Out, with no "(see F-027)". F-027 required these edits (`F-027:97-101`, `:149`). The e2e already expects the new titles (`e2e/helpers/titles.ts:82`, `e2e/book-titles.spec.ts:435-440`).
  - F-028 → `F-025-links.md:41-45` (AC-3: "a message box asks 'Open in your browser?'"), `:46-49`, `:78-84` (`'opened' | 'cancelled' | 'rejected'`, `dialog.showMessageBox`) and `:90-92` ("The confirmation is Electron's native message box"). F-028 said they are "edited at Gate 2" (`F-028:22-29`). `F-006:65` was edited.
  - F-029 → `F-008-text-highlighter.md:56-59` (AC-3: "then two highlights are made"), `F-007-highlight-data.md:123-124`, `:138`, `:141` (`restore(bookKey, highlight)`, one item), and F-010 AC-1 rows. F-029 lists these as changed (`F-029:20-24`).
  - Still open from `gap-report-v0.3.md` finding 4: `F-022-settings-screen.md:43-46` (AC-4 "gives right to left"), `:63` (two-argument `directionForBook`), `F-010-highlights-panel.md:89` (`open: boolean`).
  - Cause: git-keeper's done-steps (`.claude/agents/git-keeper.md:56-62`) set the status, tick the roadmap and add backlog lines. Nothing applies a spec's "Changes"/"Earlier specs" list, and no script checks it.
- Why it matters: the spec is the source of truth (`CLAUDE.md`). F-020, the next feature, builds on F-008. Its planner will read F-008 AC-3 saying a cross-page selection makes two highlights, and either report a false conflict or "fix" F-029 back. A triage of a link bug would test for a native box that no longer exists.
- Suggestion: the main session makes the edits listed above, quoting the release doc as the reason; no decision is needed, since the learner approved them at Gate 1. Add one done-step to git-keeper (or the main session's merge routine): "apply the spec's Changes list to each named spec, and the release doc's 'Earlier specs' lines for this feature". A cheap check: `check-ac` could warn when a spec's AC text names an F-id whose spec says it changes that AC.
- Effort: S (edits) + S (done-step)

### 4. F-020 (next, `ready` since 2026-11-21) predates F-029 and doesn't say what a selection across two pages does
- Severity: should
- Category: Edge cases
- Evidence: `docs/features/F-020-text-on-ocr-pages.md:76-77`: "Making highlights: unchanged F-008 action … nothing new is stored (`kind: 'text'`, no extra key)". Since F-029, F-008's action stores a `groupId` pair when a selection runs onto the next page (`src/main/highlights/highlights.ts:264-276`). F-020's ACs (`:32-60`) select only within one page. Nothing covers a drag from page 2 onto page 3 of `ocr-text.pdf`, or from a real text page onto a recognized scanned page (`mixed-scanned.pdf` showing [2, 3], `:40`). `isLinkedPair` accepts both (kind `text`, consecutive pages). F-020 was approved before F-029 existed and hasn't been reviewed since.
- Why it matters: OCR text is the least precise text in the app, and a pair spanning two recognition results (or PDF text plus OCR) is the case most likely to give an odd joined sentence or a half-drawn pair. Without an AC, the F-020 tester won't write that test.
- Suggestion: before F-020 is planned, one spec-reviewer pass against F-029 (and F-027 for the reading title). Fix `:76-77`. Add one AC row: "S across pages 2–3 of `ocr-text.pdf` (and from text page 2 onto OCR page 3 of `mixed-scanned.pdf`) makes one linked pair, shown as one panel row, in both directions". This is a spec change, so the learner re-approves it.
- Effort: S

### 5. Out items of F-016, F-017, F-027 and F-028 are missing from the backlog (still open since 2026-11-22 for v0.2 and v0.3)
- Severity: should
- Category: Requirement gaps
- Evidence: `docs/releases/v0.4.md:127` ("each spec's Out items go to `docs/backlog.md` when the spec is `ready`"). I searched `docs/backlog.md` for "by colo", "rich", "all books at once", "other formats", "importing", "Copy link", "Author, year" and "by title", and found nothing. Missing:
  - F-016 `:28-32`: filter or group the panel by colour, notes in a hover tooltip, rich-text notes, custom colours.
  - F-017 `:21-24`: export all books, other formats, importing, images of area highlights, remembering the export folder.
  - F-027 `:26-29`: sort or search by title, author and year, editing a title.
  - F-028 `:30-33`: "Copy link", trusted sites.
  - F-018 and F-029 Out items are in the backlog (`:48-51`, `:160-162`).
  - `gap-report-v0.3.md` finding 5 (F-011, F-012, F-013, F-021 and F-008/F-009 Out items) is still not done: no "folder watch", "per-book zoom", "forget saved direction" or "keyboard-only" line.
- Why it matters: the advisor (which skips items already listed) and the learner's "what next" both read the backlog. Per-book zoom, library sorting and filtering highlights by colour are what a daily reader asks for next, and they exist only inside finished specs.
- Suggestion: add the lines, untagged, with the spec as the source (about 20 lines). Add "copy the spec's Out items to the backlog" to the same done-step as finding 3.
- Effort: S

### 6. The link-question view takes keyboard focus without the quiet-window (C-005) guard
- Severity: nice (unproven risk to the learner's focus during test runs)
- Category: Non-functional gaps (test-window quietness)
- Evidence: `src/main/link-question/dialog-view.ts:58-67` calls `contents.focus()` on load and on the window's `focus` and `restore`. For the main page, `index.ts` focuses only `if (!open && win.isFocusable())` (the setModal callback in the link-question wiring), and `quiet-window.ts:41-55` replaces only `win.focus`, `show` and `restore`. `e2e/quiet-window.spec.ts:103` checks the foreground window with no question open. The link-dialog specs open many questions per full run.
- Why it matters: C-005 exists because test windows took the learner's focus. A non-focusable window probably keeps a child view from activating, but no test proves it.
- Suggestion: skip `contents.focus()` when `!win.isFocusable()` (focus is meaningless there anyway, since tests drive the view over DevTools), or add one row to `quiet-window.spec.ts` that opens a link question and checks the foreground process.
- Effort: S

### 7. The export still uses the raw file name while the rest of the app uses F-027's title
- Severity: nice (learner decision)
- Category: Improvement ideas / UX consistency
- Evidence: `src/renderer/src/features/highlights/export.ts:71` (file name) and `:76` (`title: book.fileName.replace(/\.pdf$/i, '')` for the `# heading`). The toolbar, the window title, the cards and "Back to <book>" use `displayTitle` (`app.tsx:53`, `app-events.ts:154`). F-017 AC-3 specifies the file name rule, so the code matches its spec.
- Why it matters: `Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf` exports with the heading `# Dr\_Walpola\_Rahula…` while the app shows "Dr Walpola Rahula What the Buddha Taught".
- Suggestion: learner decides whether the export heading (and possibly the suggested file name) uses `displayTitle`. If yes: one fast-lane item, a spec change to F-017 AC-1 and AC-3, failing test first.
- Effort: S

## Also noticed
- `docs/releases/v0.4.md:4` still says `status: draft`, its exit boxes (`:161-166`) are unticked, and `docs/agent-log.md` has no v0.4 entry. These are gate tasks.
- `docs/product-spec.md:106-111` (§5 v0.4) lists only F-016 to F-018. F-027 to F-029 were added from advisor items.
- The ADV-18 decision (OCR on by default while search and selection on scanned pages wait for F-020, `backlog.md:148`) is still open. Because F-019 is on `main`, it ships in the v0.4 packaged exe the reader uses daily. Decide before `npm run package`.
- Still open since 2026-11-22 (`gap-report-v0.3.md` finding 6): each `library:scan` loads every Recent book's state file with the recovering load (`book-state.ts:291-299`), so a damaged one shows F-012's toast while the reader is only browsing.
- The F-028 click-through line (`click-through.md:93`) doesn't name a theme switch check for Sepia, while AC-1 covers all three themes. That's minor.

## Security baseline after F-028 (second webContents)
No baseline rule is broken:
- **View settings:** `contextIsolation`, `sandbox`, no node, `webSecurity`, spellcheck off (`dialog-view.ts:33-43`). `guardWebContents` is applied directly and also by `web-contents-created` (`:50`, `web-guards.ts:14`). Zoom is locked (`:51`). Its webContents is closed on removal (`:85-93`).
- **CSP:** the page's own CSP is the baseline without `wasm-unsafe-eval` (`renderer/link-dialog.html:5-8`).
- **Session-wide protections:** the view uses the default session, so the request block (`index.ts:146-151`) and the denied permissions (`:131`) cover it. Its requests count in the same request log the e2e reads.
- **Preload:** only `getLinkQuestion` and `answerLinkQuestion` (`preload/link-dialog.ts`). No `ipcRenderer` and no `window.bookReader`.
- **Sender checks:** `link-dialog:get` and `decide` accept only the live view's webContents, main frame and page URL (`link-question.ts:88-94`). Every other handler, in `book`, `book-state`, `export`, `highlights` (including `update-sync`), `library` (including F-027's `save-title`), `log`, `ocr`, `open-with`, `saved`, `subscriptions` and the test channels, accepts only the main window's webContents. So the dialog view can't call them.
- **Opening a link:** `shell.openExternal` is called only from `decide('open')`, at least 300 ms after `ready`, on the address main holds (`link-question.ts:196-208`). URLs are checked by the shared `checkExternalUrl`.
- **Logs:** only the scheme and a reason (`:145`), never the URL.
- **Packaging:** test hooks exist only in test mode (`index.ts`, `linkHooks`), which a packaged app can't enter (F-018 AC-4).
- The only weakness found is robustness, not security (finding 2). The missing unit row for main's `before-input-event` block is already queued (`backlog.md:146`).

## Cross-feature check (v0.4 and batches 5 and 6 against v0.1b, v0.2 and v0.3)
No broken promise found in code or tests, apart from the spec text in finding 3:
- **v0.3 gate blockers stay fixed:** `recent:remove` matches only listed paths before any disk lookup, and `set-direction` checks the key shape and refuses unknown keys before the queue (`book-state.ts:267-277`, `:314-324`). `contents-panel.spec.ts` now checks the request log and drives the in-app question (`:375-426`).
- **D20 (batch-5):** start opens the Library. The five tests that still expected the reopen were updated in batch-6 (a2c33e1). The F-018 AC-2 and F-010 AC-4 wording is queued (`backlog.md:140`).
- **Saving (principle 3):** F-029's pair `update` also goes through `updateSync`'s shared `applyUpdate`, so the note editor's last save on unload changes both halves in one patch (`highlights.ts:349-405`). `restore` of 1 or 2 items is all or none (`:320-341`).
- **Logs (D10):** v0.4 log lines hold counts, pages, colour names, schemes, reasons and exported file names, never paths (`export-ipc.ts:79-80`). F-027 never logs titles (AC-5 searches `main.log`).
- **Criterion 12:** every v0.4 e2e spec checks blocked requests: `book-titles`, `link-dialog`, `link-dialog-security`, `cross-page-highlights`, `highlight-colors`, `highlight-notes`, `highlights-export`, `launch-args`, `open-with`. The packaged app logs `[net] blocked requests: 0` (`packaged.spec.ts:77`).
- **AC → test:** `check-ac` passes for F-016 (7), F-017 (4), F-018 (5), F-027 (9), F-028 (6) and F-029 (6), and for F-001, F-006, F-007, F-008, F-010, F-011, F-025 and F-026.

## Exit criteria → tests (to be confirmed by the gate run on current `main`)

| # | Criterion | Proven by | Status |
|---|---|---|---|
| 10 | Highlight, colour and note survive a kill | `F016_AC7_noteAndColorSurviveKill` (updated to D20 in batch-6) | test exists |
| 12 | No network requests | all v0.4 specs (above), packaged `[net]` line | test exists |
| E1 | Five colours visible in three themes; old = Sunny | F-016 AC-1, AC-4, AC-6 | test exists |
| E2 | Export with order, labels, colours, notes | F-017 AC-1; F-029 AC-4 (pairs) | test exists; note escaping after leading spaces queued (`backlog.md:116`) |
| E3 | Packaged exe starts, draws, shares data, Open with | `@package` F018_AC1..AC3 + manual | **pending gate run** (`npm run package`) |
| E4 | No test mode, no `@napi-rs`, sources or fixtures in the package | `F018_AC4_packagedContentsAndHardening` | **pending gate run** |
| E5 | No highlight text, note text, export path or registry value in logs | F-016 AC-7, F-017 AC-4, F-018 AC-5 (+ F-027 AC-5 for titles) | test exists |
| E6 | Earlier releases still pass | full suite + `BOOK_READER_FULL=1` | **pending**; carries the 200% known limit (finding 1) |
| (none) | F-027, F-028, F-029 | their ACs all have tests | **not in the gate table** (finding 1) |

## Decisions (recommendations; the learner decides)

| # | Finding | Release-blocking? | Recommendation |
|---|---|---|---|
| 1 | Gate table and contract miss F-027 to F-029 | No, but fix before the gate run | Main session adds E7 to E9 and the doc lines |
| 2 | Unanswerable link view freezes the window; packaged link never tested | No (yes if the packaged manual check fails) | Manual packaged check at the gate; watchdog and path comparison through the fast lane |
| 3 | Earlier specs not edited (F-001, F-011, F-025, F-007, F-008, F-010; v0.3's F-022/F-010) | No | Main session edits; add a done-step |
| 4 | F-020 silent on cross-page selections | No (blocks F-020's plan) | Spec-review F-020 against F-029; learner re-approves |
| 5 | Out items missing from backlog | No | Add the lines; same done-step |
| 6 | Dialog view focus under quiet mode | No | Guard or one quiet-window test row |
| 7 | Export heading uses raw file name | No | Learner decides |

Release verdict: **nothing found in code or tests blocks v0.4.** Close it once findings 1 and 2c are added to the gate, and the full suite, the slow run (200% known limit) and `npm run package` with `@package` plus the manual packaged checks pass on current `main`. Findings 2a/2b and 3 to 7 can follow through the fast lane and docs.
