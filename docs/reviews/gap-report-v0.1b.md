# Gap report: v0.1b "Read comfortably" (2026-11-21)
Scope: end of release v0.1b (C-003, C-004, C-005, F-023, F-026, F-024, F-005, F-006, F-022, F-025): exit criteria vs tests, saved-data contract ownership, spec drift, security baseline, backlog items tagged to v0.1b features, docs.
Read: `ROADMAP.md` (D1–D20, releases), `docs/releases/v0.1b.md`, `docs/product-spec.md` §7, specs F-003, F-004 (Input map, AC-4), F-005, F-006, F-022, F-023, F-024, F-025, F-026, plans F-006, F-022, F-024, F-025 (backlog tables), code reviews F-005, F-006, F-022, F-023, F-024, F-025, F-026, C-003, `docs/reviews/gap-report-2026-11-21.md`, `docs/backlog.md`, `docs/agent-log.md` (v0.1b entries), `docs/process.md` §5, `CLAUDE.md`, `src/main/index.ts`, `window.ts`, `web-guards.ts`, `log.ts`, `ipc/saved-ipc.ts`, `saved/app-files.ts`, `saved/last-book.ts`, `src/preload/index.ts`, `src/renderer/index.html` (CSP), plus searches over `src/` and `e2e/` (AC ids, sender checks, request-log checks, `@slow`, skipped tests). No tests or app were run (the main session is running the full e2e suite). The PDFs in `test-fixtures/books/` were not opened.  ·  Skipped (missing): none.

## Summary
v0.1b is built as specified. Every exit criterion has a named test, the saved-data contract matches the code field by field, and the security baseline holds: CSP as in CLAUDE.md, sandbox, a sender check on every IPC channel, `web-contents-created` guards, permissions denied, `openExternal` only after the D15 dialog.
What's left is paperwork from batching Gate 2. The spec updates that were due "at Gate 2" were never applied: the F-004 Input map still shows the v0.1a wheel and Ctrl+wheel rows. Backlog lines tagged to v0.1b features are either finished but still listed, or deferred but still tagged to a feature that is done, so no planner will pick them up.
Most valuable next action: about 30 minutes of doc and backlog edits (findings 1–3), then the release gate: the full suite **plus** the `BOOK_READER_FULL=1` slow run, and the click-through.

## Findings

### 1. The Gate 2 spec updates were batched and never applied: the Input map still describes v0.1a
- Severity: should
- Category: Spec and code drift
- Evidence: `docs/features/F-004-navigation.md:37-38` still says "Wheel → next / previous spread" and "`Ctrl+Wheel` does nothing in v0.1a (F-006 adds zoom)". It has no zoom keys, no panning, no accumulated wheel, no `Ctrl+,` and no link click. `F-006-zoom-fit.md:24-25` says "When F-006 is done, it replaces the table and its notes in F-004's 'Input map'". `F-022-settings-screen.md:67` and `:71` say F-003's "session setting" text and the `Ctrl+,` row are updated "at this feature's Gate 2". `F-003-book-spread.md:25-26` still says direction is "a session setting that starts as left-to-right at every launch". `src/renderer/src/features/book-spread/direction-toggle.tsx:2` says "A session setting". `docs/backlog.md:36` moved all of this "→ F-011", a v0.3 feature with no reason to edit F-004 or F-003. Code-review-F-025 round 1, finding 2, raised the same thing.
- Why it matters: `CLAUDE.md` ("Input map") makes this table the single place every feature checks before using a key, the wheel or a gesture. F-008 (text selection drag), F-009 (area drag), F-013 and F-014 (`Ctrl+F`) will plan against a table that says the wheel always turns pages and Ctrl+wheel does nothing. That leads to key clashes or re-deriving F-006's rules from code.
- Suggestion: before closing v0.1b, the main session copies F-006's "Input map (after F-006)" table and notes into F-004 and adds two rows: `Ctrl+,` → open settings (any state, also in text inputs), and a click on a link area → follow the link (F-025). It also fixes F-003:25-26 ("direction resets on every open: the book's hint, else `defaultDirection`, F-022") and the `direction-toggle.tsx:2` comment, then deletes `backlog.md:36`. Docs only, no learner decision needed. While editing, also fix `docs/releases/v0.1b.md:138`, row 5: "F-006 AC-4 keeps it when zoomed" overstates. When the spread overflows, `←` scrolls by F-006's own Input map; AC-4 proves criterion 5 at fit spread.
- Effort: S

### 2. Contract and baseline docs lag the code: a third saved-file channel and F-025's hardening aren't written down
- Severity: should
- Category: Spec and code drift
- Evidence: `docs/releases/v0.1b.md:91-96` calls the saved-file IPC "One typed IPC pair" (`saved:get`, `saved:patch`). The code has a third channel, `saved:patch-sync`, used for F-026's final save on unload (`src/main/ipc/saved-ipc.ts:88-107`, `:124-132`; `src/shared/ipc.ts:35`; `src/preload/index.ts:54-55`). It runs the same checks and the same sender check, and `docs/features/F-012-reading-progress.md:81` already depends on it. `CLAUDE.md:194-207` (security baseline) doesn't list three rules the code now follows and later features must keep: the `web-contents-created` guard on every webContents (`src/main/web-guards.ts:13-15`), deny-all permission handlers (`web-guards.ts:22-28`; F-008 may open exactly `clipboard-sanitized-write`, `backlog.md:18`), and "every IPC handler accepts only the main window's `webContents` as sender" (each `register*` in `src/main/ipc/` has `fromPage`). Minor: `src/main/saved/app-files.ts:47` lists only `theme` and `defaultZoom` for settings.
- Why it matters: the release doc is the contract later features build on. F-012 will extend `lastBook` handling through a channel the contract doesn't name. A v0.2 builder adding IPC (F-008 copy, F-010) or a permission learns the sender and permission rules only by reading code, so they can drift.
- Suggestion: add a `saved:patch-sync` row to the release doc's IPC table ("renderer → main (sendSync); the page's last save while unloading; same checks; never throws"). Add three bullets to the CLAUDE.md baseline: the `web-contents-created` guard, deny-all permissions with any exception named in a spec, and the sender check on every handler. Fix the `app-files.ts:47` comment. Docs only.
- Effort: S

### 3. Backlog lines tagged to v0.1b features: four are finished but still listed, three were deferred but still point at a finished feature
- Severity: should
- Category: Agent-system gaps
- Evidence:
  - Done, still listed:
    - `backlog.md:22` (→ F-006, F-004 follow-ups): covered by `F006_AC7_goToKeysAndFocusedArrows` and the changed `F004_AC4_wheelAndRepeatRateLimit_bothDirections`.
    - `:23` (→ F-026, F-001 polish): `e2e/open-ui.spec.ts:108`, `:142`, `:188`, and the `book-files.ts:38` comment.
    - `:25` (→ F-023, blocked requests to the log): `src/main/index.ts:49`.
    - `:27` (→ F-023, F-000 test gaps): `storage-safety.test.ts:617`, `:631`; `storage-fs.test.ts:105`.
  - Deferred, still tagged → F-022:
    - `:20`: the electron-log `__ELECTRON_LOG__` listener (still registered: `src/main/log.ts:7`), and a maximized window minimized then closed comes back un-maximized (`window-state.ts`, still `isMaximized()`).
    - `:30`: two non-test-mode e2e launches show windows.
    - `:32`: the ui-design `SKILL.md` scanned-page line.
  - `docs/plans/F-022-plan.md:261-263` deferred all three and said they'd be "retagged to the next release that touches `main/log.ts` / `window-state.ts`". That never happened.
- Why it matters: the planner reads only the lines tagged with its own feature (gap report 2026-11-21, decision 7). Lines tagged to a finished feature are read by nobody, so the three deferred items are dropped without anyone deciding to drop them. The four finished lines make the backlog look larger and less trustworthy than it is.
- Suggestion: delete the four finished lines. Retag `:20` and `:30` → F-018: it already decides test mode in a packaged build (`:24`), changes `main/` start-up, and is the natural hardening pass. The learner makes the `:32` fix to `SKILL.md` (a one-line change to a learner-owned file) at the release gate.
- Effort: S

### 4. The "Out (goes to docs/backlog.md)" items of four v0.1b specs never reached the backlog
- Severity: should
- Category: Requirement gaps
- Evidence: I searched `docs/backlog.md` for each item (0 hits):
  - F-025:25-28: keyboard access to links, and a "Back to page xii" command after following a link.
  - F-006:31-35: zoom anchored at the pointer, continuous wheel scrolling across spreads, fit page height or a typed zoom.
  - F-005:25-29: following the Windows light/dark setting, custom colors or brightness, per-image treatment in Dark.
  - F-022:23-27: "Open log folder" and "Reset to defaults" buttons.
  - `docs/releases/v0.1b.md:159` itself says keyboard links and continuous scrolling are "(backlog)". Only OffscreenCanvas from F-024 made it (`backlog.md:19`).
- Why it matters: these were scope cuts promised a home. "Back after a link" is the one a technical-book reader hits daily. They follow a cross-reference to page 300 and have to remember or type the page they came from. F-013 (TOC jumps) and F-014 (search hits) create the same need. Keyboard access to links is the only accessibility gap v0.1b knowingly left.
- Suggestion: add these as backlog lines. Tag "Back after a jump (link, TOC, search)" → F-013, the first feature after F-025 that jumps. Leave the others untagged under Features.
- Effort: S

### 5. The high-zoom memory item (~2.3–2.6 GB at 300–400%) is tagged to a release no feature owns, and 200% (criterion 8's zoom) was never measured
- Severity: should
- Category: Non-functional gaps
- Evidence: `backlog.md:33` is tagged "→ v0.4", but `docs/releases/v0.4.md` holds F-016, F-017 and F-018, none of which renders pages. `F-006-zoom-fit.md` AC-8 caps canvases at 16 MP and turns off prefetch above fit spread, and says "up to ~200% nothing changes"; working-set figures exist only for 400% (F-006 builder report). Product spec criterion 8 (`docs/product-spec.md:163-164`) requires F-008 highlights at 50%, 100% and 200%, and F-008 adds a text layer on top of those canvases.
- Why it matters: with "→ v0.4" no planner will ever read the line, so the known open item has no owner. F-008 will be the first feature to make 200% a daily zoom, at a memory level nobody has measured.
- Suggestion: accept the 400% cost for v0.1b (known, recorded). Split the backlog line: (1) → F-008: the plan measures the combined working set on `java precisely.pdf` at 200% with the text layer, and records it next to F-024's numbers; (2) tiled or visible-part rendering at high zoom stays an untagged Technical item until it is scheduled with its own feature id.
- Effort: S

### 6. Criterion 2's margin (15 MB) was measured in Light only, before themes, zoom and links landed
- Severity: should
- Category: Non-functional gaps
- Evidence: `backlog.md:16`: F-024 AC-3 peaked at 1009 MB on `javabook.pdf`, against criterion 2's 1 GB. `e2e/smooth-paging.spec.ts:48-52` and `:303-337` (AC-3, AC-4) use a fresh user-data folder, so they run in Light only. The reader's stated pain is bright pages at night (`docs/product-spec.md:17`), so Dark is the daily theme, and Dark puts a CSS `filter` on every shown canvas (F-005 AC-4), which the compositor draws into extra surfaces. F-005, F-006 and F-025 (link layers) all merged after that measurement.
- Why it matters: the release gate's slow run will prove criterion 2 in a theme the learner rarely uses. With a 15 MB margin, the extra compositing in Dark could push the daily setup over 1 GB, and no test would show it.
- Suggestion: during the release-gate click-through (no code change), open `javabook.pdf` in Dark at 1600 × 900, go to "1200", and read the app's total working set (Task Manager, or `app.getAppMetrics()` through a one-off `app.evaluate`). Under 1 GB: accept and note the figure in the release doc. Over: decision for the learner (render window ±1 → ±0 in Dark, or relax the criterion).
- Effort: S

## Also noticed
- `docs/releases/v0.1a.md:4` and `docs/releases/v0.1b.md:4` are still `status: draft`, and v0.1a's exit boxes (`v0.1a.md:26-30`) are unticked: still open since 2026-11-21 (finding 5). Tick both releases at this gate.
- The spec front matter for F-006, F-022 and F-025 says `status: done`, while the click-through is still pending (ROADMAP says "done (review)"). `CLAUDE.md` says only the learner sets `done`. Either confirm them at the release gate, or use `done (review)` in specs as well.
- `docs/agent-log.md` has no v0.1b release entry for F-005, F-006, F-022, F-025, C-004 and C-005. The "one short entry per release" rule makes it due now.
- A compromised page could send `book:allow-dropped` with any `.pdf` path and then save it as `lastBook`, and main re-allows that path at every start (`src/main/index.ts:89-92`). Before F-026 that grant lasted one session. The scope is the same as F-001's accepted `.pdf`-only rule. Worth a line for F-018's hardening pass.
- No `will-attach-webview` handler. No webview is used, and the `web-contents-created` guard plus the sandbox cover navigation, so this is defence in depth only.
- The release-gate leftover `backlog.md:34` (a stale stretched drawing on page turns above fit spread) needs a look during the click-through, as planned.

## Exit criteria → tests (to be confirmed by the release-gate run)

| # | Criterion | Proven by |
|---|---|---|
| 1 | Any book's cover within 3 s | `F024_AC5_allBooksCoverEndHome_bothDirections @slow` (every book; **only with `BOOK_READER_FULL=1`**); quick run on 2 books: `F024_AC5_quickBooksCoverEndHome_bothDirections`. Timed from the hook's open call, not the file dialog (accepted) |
| 2 | javabook page 1200 within 1 s, under 1 GB | `F024_AC4_goTo1200Within1s` (Light; see finding 6); leak check `F024_AC3_memoryFlatOver300Spreads @slow` |
| 3 | Odd page count: last page correct | `F003_AC1_portraitBooksBothDirections` (unit) + the AC-5 `End`/`Home` run above (every book only in the slow run) |
| 4 | Landscape page fully visible | `F003_AC6_landscapePageFits` (e2e), `F003_AC6_widePageCenteredFits` (unit) |
| 5 | RTL: left arrow moves forward | `F004_AC2_rtlKeysAndButtons`, `F006_AC4_rtlLeftArrowForwardAtFitSpread` (fit spread; see finding 1 on row wording) |
| 6 | Dark: interface and pages dark for 10 spreads | `F005_AC3_darkPagesAndInterface`, `F005_AC3_darkTextContrast` (DeepWork, one-page) |
| 7 | Sepia survives a restart | `F005_AC2_sepiaSurvivesRestart`, `F005_AC2_invalidThemeFallsBackToLight` |
| 11 | Broken, non-PDF, password: message, book stays open | `F001_AC5_*KeepsOpenBook` (4 e2e); reopen: `F026_AC3_missingFileShowsMessageKeepsLastBook` (e2e), `F026_AC3_reopenReadRejectionShowsUnreadableMessage` (unit) |
| 12 | No network requests | Every v0.1b e2e spec checks 0 blocked requests (window-state, saved-files, logs, renderer-crash, reopen, smooth-paging, themes, zoom, zoom-input, settings, links, links-security); `F024_AC5_*` over every book; `F025_AC3_webLinkAsksFirst` (0 blocked, no allowed http(s)) |
| 14 | Damaged `settings.json`: defaults, kept aside, told | `F023_AC4_damagedFilesKeptAsideDefaultsTwoToasts` |
| 15 | Web link asks first, no request | `F025_AC3_webLinkAsksFirst` (e2e, dialog and `openExternal` stubbed), `F025_AC4_badUrlsThroughPreload`, `F025_AC1_*` |

No skipped, `fixme` or `todo` tests in `e2e/` or `src/`. Rows 1 and 3 (every book), and the memory leak check, run only under `BOOK_READER_FULL=1`: the release gate needs that run as well as the normal full suite.

## Decisions (recommendations; the learner decides)

| # | Finding | Recommendation |
|---|---|---|
| 1 | Gate 2 spec updates not applied (Input map, F-003 text, toggle comment, release doc row 5) | **(a) Fix before closing v0.1b.** Docs only, main session, ~15 min |
| 2 | `saved:patch-sync` and F-025's hardening missing from the release doc and CLAUDE.md | **(a) Fix before closing v0.1b.** Docs only, ~10 min |
| 3 | Backlog: 4 finished lines, 3 deferred lines tagged to a finished feature | **(a) Clean up before closing** (delete 4 lines, retag `:20` and `:30` → F-018), **(b) for the items themselves**; learner fixes the `SKILL.md` line |
| 4 | Spec "Out" items never written to the backlog | **(b) Backlog**: "Back after a jump" → F-013; the rest untagged |
| 5 | High-zoom memory tagged to a release with no owner; 200% not measured | **(c) Accept the 400% cost for v0.1b** + **(b)** 200% measurement → F-008; tiling untagged until scheduled |
| 6 | Criterion 2 margin measured only in Light | **(a) Measure once in Dark at the release-gate click-through** (no code). Accept if under 1 GB, otherwise a learner decision |

Release verdict: **ready to close once findings 1–3 are fixed (docs and backlog only, no code), the full suite and the slow run pass on `main`, and the click-through is done.** No code fix is needed for v0.1b.
