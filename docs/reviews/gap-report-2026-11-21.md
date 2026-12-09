# Gap report: 2026-11-21
Scope: end of release v0.1a. Focus: what stands between v0.1a and an app the learner can read with every day, what v0.1b should settle first, gaps between specs, code and tests, and risks in the agent workflow
Read: `ROADMAP.md`, `docs/product-spec.md`, `docs/process.md`, `docs/releases/v0.1a.md`, `docs/features/F-000` to `F-004`, `CLAUDE.md`, `.claude/agents/*.md` (gap-analyst, tester and planner in full; builder, code-reviewer and spec-reviewer searched), `.claude/` folder listing, `docs/backlog.md`, `docs/agent-log.md`, `docs/reports/session-2026-11-21.md`, `docs/reviews/gap-report-2026-11-20.md`, `docs/reviews/code-review-F-004.md` (parts), `test-fixtures/FIXTURES.md`, `package.json`, `.gitignore`, `eslint.config.mjs`, `src/main/index.ts`, `window.ts`, `app-storage.ts`, `storage/storage.ts` (load and save), `src/renderer/src/pdf/pdf-api.ts`, `features/book-spread/book-view.tsx`, `features/navigation/use-navigation-input.ts`, and searches over `src/` and `e2e/` (AC ids, timing tests, storage callers, PDF.js cleanup, zoom handling)  ·  Skipped (missing): `docs/features/INDEX.md`, `.claude/settings.json` and hooks, `docs/releases/v0.1b.md` and v0.1b specs (expected: they come after v0.1a ships). The PDFs in `test-fixtures/books/` were not opened.

## Summary
v0.1a works as specified and is well tested (322 unit tests, 75 e2e, check-ac 7/7 for every feature). It is still a viewer you start from a terminal, though, and it forgets the book and the page every time it closes.
The biggest risk for v0.1b: four features (F-023, F-005, F-006, F-022) are about to save data on top of a storage layer that nothing in the app calls yet, with no rule for sharing one settings file and no checks on the fields inside it.
Most valuable next action: write `docs/releases/v0.1b.md` first. Give it a settings and session contract (finding 1), a "reopen where I stopped" slice (finding 2), a criterion-to-AC map (finding 5) and a build order that puts daily-use value first (finding 10). Add a one-command launcher before any of that (finding 3).

## Findings
### 1. Four v0.1b features will save data, but nothing defines how they share it
- Severity: blocker
- Category: Spec and code drift
- Evidence: `src/main/app-storage.ts:26` (`getAppStorage`) has no caller outside tests (searched `src/` for `getAppStorage`, `.load(` and `storage.save`), so F-000 has never run in the real app. `src/main/storage/storage.ts:201-202` returns stored fields unchecked ("each feature narrows its own fields"). `storage.ts:272-283` replaces the whole file on every save. `ROADMAP.md:79`, `:81-83`: F-023 (window state), F-005 (theme remembered), F-006 (default zoom) and F-022 (theme, default direction, default zoom) all save something, and F-005 and F-022 store the same setting. No IPC channel lets the renderer read or write settings (`src/shared/ipc.ts`). Product spec criterion 14 (`docs/product-spec.md:177-178`) assumes a `settings.json` that no spec owns.
- Why it matters: if each feature loads and saves `settings.json` on its own, one feature's save overwrites the fields another feature saved a moment earlier. That is silent data loss, and it is exactly what F-000 exists to prevent. A hand-edited or older file with `"theme": 42`, or a field added in a later version, reaches the UI unchecked, because storage only checks `schemaVersion`. Each feature would also invent its own IPC. Changing this after three features have shipped means rework and a migration.
- Suggestion: in the v0.1b release doc, list the files and their owners (for example `settings.json` for preferences, `session.json` for window state and last book). The first feature that saves (F-023) builds one main-side module per file with: per-field validation that falls back to that field's default (and logs it); merging stored data over the defaults, so that adding a field with a default needs no `schemaVersion` bump while renaming or removing one does (write this rule into `CLAUDE.md` Conventions); a `patch` (read, merge, save) operation in the main process, so features send changes, not whole files; and one typed IPC pair. Add an AC: "two features save different fields within 10 ms; both survive a restart."
- Effort: M

### 2. The app forgets the book and the page on every launch
- Severity: should
- Category: UX gaps
- Evidence: `docs/features/F-001-open-a-book.md:27` (reopening the last book is out of scope, F-012); `docs/features/F-004-navigation.md:24` (saving the reading position is out of scope, F-012); `ROADMAP.md:96` (F-012 is in v0.3, after highlights); product spec user (`docs/product-spec.md:31-32`: 100 to 1,300+ page books, long evening sessions).
- Why it matters: every reading session starts from the empty state. The learner must find the file in the dialog again, remember the page number and type it into go-to. For a daily reader this is the biggest friction left, bigger than any missing v0.1b feature, and it makes the app feel worse than the browser it is meant to replace. D16 (the position is stored as a page number) and §8.1 (identity and fingerprint) already settle how to store it.
- Suggestion (scope change, learner decides): move a thin slice of F-012 into v0.1b: "on start, reopen the last book at its last page." Store path (normalized per §8.1), page and fingerprint in `session.json`, next to F-023's window state, through the module from finding 1. If the file is missing or its fingerprint has changed, start at the empty state with a notice. The recent-books list and per-book progress stay in v0.3 F-012. Possible ACs: kill the app on page 120 and restart, and page 120 is shown; move the file away and restart, and the empty state plus a message naming the file are shown.
- Effort: M

### 3. The only way to start the app is `npm run dev` in a terminal
- Severity: should
- Category: UX gaps
- Evidence: `package.json` scripts have `dev`, `build` and `test:e2e`, but no `start` or `preview`. Packaging (portable exe, "Open with") is F-018 in v0.4 (`ROADMAP.md:103`). `src/main/index.ts:24`: under `npm run dev` the request policy also allows the Vite dev server, so daily use runs a looser network policy than the one the tests prove.
- Why it matters: v0.1a's exit is "I can open any book and page through it". Daily use still needs a terminal in the project folder and a running dev server. That alone stops the app from replacing the browser, and every reading session also runs the dev-only network allowance.
- Suggestion: add a small chore before v0.1b features: `npm start` = `electron-vite build` then `electron .` (production policy, no dev server), plus a desktop shortcut or `.cmd` file documented in `CLAUDE.md` Commands. Keep F-018 for the real exe. No new dependency is needed.
- Effort: S

### 4. F-024's description doesn't match the code: memory is at risk in PDF.js caches, and page turns have no prefetch
- Severity: should
- Category: Non-functional gaps
- Evidence: only the visible spread is mounted (`src/renderer/src/features/book-spread/book-view.tsx:80-82`, one `PageCanvas` per shown page, keyed per page), so canvas memory is already bounded. But every page turn mounts new canvases and shows the placeholder until the render finishes. `src/renderer/src/pdf/pdf-api.ts:73-76`: `getPageSizes` calls `getPage` for every page (1,313 for `javabook.pdf`). No `page.cleanup()` or `doc.cleanup()` exists anywhere in `src/` (searched), so pages and decoded images stay cached in PDF.js until the book is closed. `docs/backlog.md:26`: `useWasm: false` slows down JPX and JBIG2 scan images. `test-fixtures/FIXTURES.md:69`: none of the real books is scanned, and the synthetic scans are JPEG, so neither cost can be measured. `ROADMAP.md:78` describes F-024 as "render only the visible spread ± 2".
- Why it matters: a spec written from the roadmap line would cap canvases, which is already done, and miss the two things a reader notices: a blank flash on every page turn, and memory that grows as they page through a long book. Product spec criterion 2 (1 s to page 1200, under 1 GB) depends on both.
- Suggestion: frame F-024 with these ACs: (a) after a turn at normal reading pace, the new spread is already painted (neighbours are rendered in advance, ±2 spreads); (b) after paging through 300 spreads of `javabook.pdf`, memory is within a stated margin of the value after 10 spreads (pages that leave the window are cleaned up); (c) criterion 2 as a timed test; (d) the `useWasm` decision is measured on a scanned case. Ask the learner to add one real scanned book of their own to `FIXTURES.md` (with a checksum, never committed).
- Effort: M

### 5. Release exit criteria have no owning tests; v0.1a's "page every book first to last" was never automated
- Severity: should
- Category: Test gaps
- Evidence: `docs/releases/v0.1a.md:27-28` (every book opens and pages from first to last spread, in both directions). The slow run `F002_AC1_allBooksRender` (`e2e/render-pages.spec.ts:53-59`) renders page 1 and a middle page through the harness. It never opens a book through the app and never navigates. `v0.1a.md:4` still says `status: draft` and its exit boxes (`:26-30`) are unticked. For v0.1b (`ROADMAP.md:85`): criterion 1 (any book's cover painted within 3 s, including the 61 MB alla-prima PDF) has no timing test (searched `e2e/` for timing assertions: only the F-004 rate limit and F-002 page sizes). Criterion 12 ("any use") is checked only inside individual specs. Criterion 14 needs a `settings.json` that no spec owns yet (finding 1).
- Why it matters: "the gate passed" says less than it seems to. A book that crashes on its last spread, or a criterion that falls between two features, would only be found by the learner while reading.
- Suggestion: put a table in `docs/releases/v0.1b.md` mapping each exit criterion (1–7, 11, 12, 14, 15) to one feature AC or one release-level test. Add one release-level e2e to the slow run: for every book, open it through the hook, press `End` then `Home` in both directions, and check that the last spread's pages are painted and the request log shows 0 blocked requests. Then mark v0.1a's exit boxes, with the learner.
- Effort: S

### 6. Gate rules described as enforced have no enforcement; Gate 2 asks for files that don't exist
- Severity: should
- Category: Rules without enforcement
- Evidence: still open since 2026-11-20 (finding 9; `.npmrc` and `check-pins` were done, the hooks were not). `docs/process.md:53`, `:56` ("a hook blocks agents from setting it"), `:149` ("the AC-coverage check (a script run by a hook)"). `ROADMAP.md:62` (step 11 unticked). There is no `.claude/settings.json` (`.claude/` holds only `agents/` and `skills/`) and no custom git hook (`.git/hooks` has only samples). The main session committed "F-004: done (Gate 2)" itself (`e5b7e4f`). Gate 2 also requires `docs/features/INDEX.md` (`process.md:146`, metrics at `:217-223`), which doesn't exist; the metrics live in `docs/agent-log.md` instead. The `CLAUDE.md` rules "only `pdf/` imports `pdfjs-dist`" and "every saved file goes through `main/storage`" have no lint rule (`eslint.config.mjs` has no `no-restricted-imports`).
- Why it matters: the process documents promise checks that never run, so a reader (the learner, or a new agent) trusts gates that are only conventions. With fully automatic orchestration, `status: done` is set on the learner's word in chat, and nothing would catch a mistake. Each Gate 2 so far has been passed with one box (INDEX.md) silently unmet.
- Suggestion: pick one and make the docs match it. (a) Build step 11: a PreToolUse hook that blocks Edit and Write calls that change `status:` to `ready` or `done`, so the permission prompt becomes the learner's explicit approval. Add a pre-commit hook that runs `check-pins`, `check-ac` for any feature `in-review`, and rejects staged paths under `test-fixtures/books/`. Add two `no-restricted-imports` lint rules. Or (b) rewrite `process.md` §2 and §5 to describe today's practice, and drop INDEX.md until `spec-keeper` exists. (a) is about an hour of work.
- Effort: S

### 7. Lessons in the agent log and backlog don't reach the agents that need them
- Severity: should
- Category: Agent-system gaps
- Evidence: `docs/agent-log.md:69-70` and `:91-92`: "test every error branch" and "show each new test fails on the old code" are marked "Not applied yet" twice; `.claude/agents/tester.md` contains neither rule. `docs/process.md:168` says the planner reads the backlog, but `.claude/agents/planner.md` ("Read first", items 1–6) doesn't list it. Backlog items aimed at v0.1b features carry no target: blocked-request logging belongs to F-023 (`docs/backlog.md:21`), the `web-contents-created` and permission hardening belongs before F-025 opens external links (`:22`), `useWasm` belongs to F-024 (`:26`), and the outdated `CLAUDE.md` PDF.js wording is at `:27-28`. Four technical lines bundle 3–4 sub-items each (`:17-20`). A test gap found by mutation is waiting there too: with the focus filter removed, every e2e still passes (`docs/reviews/code-review-F-004.md:43`), so a regression that makes `Home`, `End` or `Space` typed in the go-to box turn pages would ship unnoticed.
- Why it matters: the backlog is small (16 items) but has no index, and it is growing about 3 items per feature under the pace rule. Without a "target feature" tag, the planner for F-023 or F-025 won't see the items written for it, and the security hardening could miss the feature that needs it most. Lessons that stay in the log repeat.
- Suggestion: add `Target: F-XXX | release | any` to every backlog line and split bundled lines. Add "backlog items targeting this feature" to the reading lists of `planner.md` and `spec-reviewer.md`. Apply the two `tester.md` rules (or decline them in the log). Add the focus-filter e2e (pressing `Home`, `End` or `Space` in the go-to input leaves the page alone) when F-006 touches the input map.
- Effort: S

### 8. One wheel event turns one spread: touchpads and free-spinning wheels flip several spreads per second
- Severity: should
- Category: UX gaps
- Evidence: `src/renderer/src/features/navigation/use-navigation-input.ts:64-75` and `src/renderer/src/lib/navigation.ts:73-74`: any event with `deltaY ≠ 0` is a page turn, limited to one per 200 ms. `deltaY` 2 from a touchpad counts the same as a 100 from a wheel notch. The same handler returns early while no book is open (`:66`) before the Ctrl check (`:67`), so Ctrl+wheel in the empty or loading state reaches Chromium's own page zoom. `ROADMAP.md:82` already plans to disable Electron's zoom in F-006.
- Why it matters: on a precision touchpad a light two-finger scroll turns about 5 spreads a second, and the reader loses their place. If the learner reads on a laptop, they will hit this in the first minute. A stray Ctrl+wheel on the start screen zooms the whole interface with no way back, because there is no menu and no reset key.
- Suggestion: in F-006's update of the input map (it redefines the wheel for panning anyway), add up `|deltaY|` and turn the page only when the total passes a threshold (for example 100), resetting after a pause. Prevent Ctrl+wheel in every state and disable Electron zoom (`setVisualZoomLevelLimits(1, 1)` plus zoom factor 1 on load). Add an AC with 50 events of `deltaY` 2 within 500 ms.
- Effort: S

### 9. F-005 and F-022 both own the theme, and reading direction resets at every launch
- Severity: should
- Category: Requirement gaps
- Evidence: `ROADMAP.md:81` (F-005: theme "remembered"), `:83` (F-022: theme, default direction and default zoom in one place). `docs/features/F-003-book-spread.md:25-26` (direction is a session setting that starts as left-to-right at every launch). `docs/backlog.md:13` (the PDF's own `/Direction` hint).
- Why it matters: two specs writing the same field invite the drift and overwriting described in finding 1. An RTL reader re-toggles the direction every session until F-022, and per book only from v0.3 (F-021).
- Suggestion: F-005 owns the theme field and its toolbar control. F-022 is only a screen over fields that other features own (theme from F-005, zoom from F-006, default direction its own). State this in both specs. Consider taking the `/ViewerPreferences /Direction` hint from the backlog into F-022 as the default for books that declare it. This is cheap: PDF.js exposes it, and `rtl.pdf` already has it.
- Effort: S

### 10. v0.1b's roadmap order puts links before themes; daily value suggests a different order
- Severity: nice
- Category: Improvement ideas
- Evidence: `ROADMAP.md:78-83` (F-024, F-023, F-025, F-005, F-006, F-022). Problem statement (`docs/product-spec.md:17`: bright white pages tire the eyes at night) and user (`:32`: reads in the evening). Links (F-025) serve technical books' cross-references, which go-to-page already covers roughly.
- Why it matters: with about 5 hours a week, the order decides what the learner can use soonest. Themes answer a stated pain; links are a convenience.
- Suggestion: launcher chore (finding 3), then F-023 with the settings and session module and the reopen slice (findings 1 and 2), then F-024, F-005, F-006, F-022 and F-025. F-025 last also gives time for the security hardening in `docs/backlog.md:22`.
- Effort: S

## Also noticed
- Status of the 2026-11-20 findings: 1–5, 7, 8 and 10 were resolved (D4 with §8.1, F-000, D16/D17, the F-001/F-023 and F-002/F-024 splits, criteria rewritten, input map, page labels, agent team table and planner). Finding 6 was resolved for specs (D15, F-025, the CLAUDE.md security baseline), but its hardening is still in the backlog (finding 7). Finding 9 is partly open (finding 6).
- Phase A steps 1, 2, 4 and 5 (product spec, process, `CLAUDE.md`, ui-design) are still unticked "drafts" that every agent treats as the source of truth (`ROADMAP.md:49-53`)
- No `render-process-gone` or `unresponsive` handling: a renderer crash leaves a blank window with no message (searched `src/main/`); F-023's logging is the natural home
- Agent run times weren't logged for F-001 to F-004, so agent time can't be reported (`docs/reports/session-2026-11-21.md`); the agent-log's "Result on the next run" for the last gap-analyst run is unfilled (`docs/agent-log.md:209-210`)
- Test mode is enabled by `BOOK_READER_E2E=1` alone, also in a packaged build (`docs/backlog.md:20`); decide before F-018, or before the launcher in finding 3 if it is shared
- `readBook` reads the whole file into memory and copies it over IPC (512 MiB cap, F-001 UI notes); fine for now, worth measuring with criterion 1 on the 61 MB book

## Decisions (learner, 2026-11-21)
1. Accepted. `docs/releases/v0.1b.md` defines the saved files, their owners and the
   settings/session module; F-023 builds it.
2. Accepted (scope change): F-026 "Reopen the last book at the last page" moves into v0.1b (D20).
3. Accepted: chore C-003, `npm start` plus a desktop shortcut, before v0.1b's features.
4. Accepted: F-024 is redefined around prefetch, PDF.js cleanup, memory, the cover timing and a
   scanned case. The learner may add one real scanned book to `test-fixtures/books/`.
5. Accepted: the v0.1b release doc maps each exit criterion to an owning AC; the slow
   page-every-book test goes to F-024.
6. Accepted, docs route: `docs/process.md` now describes what really happens (no hooks; no
   `INDEX.md`).
7. Accepted: backlog items tagged `→ F-XXX`; planner and spec-reviewer read the backlog and
   release doc; the two tester rules applied.
8. Accepted: F-006 adds accumulated-delta wheel paging and blocks Ctrl+wheel in every state.
9. Accepted: F-005 owns the theme; F-022 is a screen over other features' fields; the PDF's
   `/Direction` hint is tagged for F-022.
10. Accepted: v0.1b order C-003, F-023, F-026, F-024, F-005, F-006, F-022, F-025 (`ROADMAP.md`).

Also done now: the two CLAUDE.md wording items (PDF.js options, the render harness hook).

