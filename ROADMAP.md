# Book Reader — Roadmap

A local Windows desktop PDF reader that reads like a book, built by a team of Claude Code agents.
The learner writes the specs and the agent system; the agents write the app code; the learner reviews it.

## Decisions

| # | Decision | Choice | Trade-off accepted |
|---|---|---|---|
| D1 | Where it runs | Local PC only: no GitHub, no cloud CI; the app itself makes no network calls | No remote backup; quality gates run locally (hooks, pre-commit) |
| D2 | Stack | Electron + electron-vite + React + TypeScript + PDF.js + Tailwind + Zustand | Large app size (~150 MB) in exchange for simplicity |
| D3 | Versions | Exact pins, no `^` (`.npmrc` `save-exact=true` + a pin check); upgrades are a deliberate agent task | Manual upgrades |
| D4 | Book identity | The file path the user selects, normalized (full path, case-folded, short names expanded), plus a fingerprint (PDF.js fingerprint, page count, file size). On a fingerprint mismatch the app warns instead of drawing old highlights. Orphaned book data is never deleted automatically | Moving or renaming a PDF still disconnects its data until "Relocate book…" exists (backlog) |
| D5 | Storage | JSON files in `%APPDATA%\BookReader\`, owned by one storage layer (F-000): atomic writes with retry, corrupt files kept aside, never overwritten | No queries across books (not needed yet). The Notebook (F-050) reads every highlights file read-only when shown; still no index (learner 2026-12-20) |
| D6 | Flip animation | Own CSS 3D implementation, deferred until after v0.5 | No book-turn feel early on |
| D7 | Scanned PDFs | Displayed like any PDF; area highlighter until OCR (v0.5) | No text search or selection on scans until v0.5 |
| D8 | Cost | Everything free and open source; no code signing | Unsigned exe (fine for personal use) |
| D9 | Data format | Every JSON file has `"schemaVersion"`; migrated when loaded, with a `.bak` copy first; a newer version than the app knows opens read-only | A little migration code per format change |
| D10 | Logging | Local log files in `%APPDATA%\BookReader\logs\` (electron-log 5.4.4, MIT), rotated; never logs book content or highlight text; never sent anywhere | Less detail in logs |
| D11 | Books open | One book at a time; a single app instance (a second launch hands its file to the open window) | No tabs or side-by-side books |
| D12 | Reading direction | Left-to-right and right-to-left books; the spread and navigation logic takes a direction from the start | Every spread and navigation test runs in both directions |
| D13 | Settings | A settings screen | One more screen to design and test |
| D14 | Look | Friendly and colorful; UI font Nunito (variable, OFL-1.1, bundled via @fontsource-variable/nunito 5.3.0, works offline) | Bolder look; less "serious tool" feel |
| D15 | External links in PDFs | Ask "Open this link in your browser?" in a dialog shown by the main process in a separate locked-down view the page can't reach; on "Open" the link opens in the system's default browser, from main only. The app never loads it itself (F-028, learner 2026-11-26). In addition, a **user-started web search** (F-035) opens the system's default browser **without** a question: the reader pressed the Search button or key on text they selected. Main builds the URL from its fixed list of https search templates; the app never loads it itself and makes no network call (learner 2026-12-07) | Trust rests on main holding the address, only the dialog view being able to answer, and tests proving it. For a web search: the page sends text and a site id, never a URL; main builds the URL from fixed templates, so the text is only a query value |
| D16 | Reading position | Always stored as a PDF page index, never a spread index; page labels (e.g. "xii") are only for display and input | Converting between labels and indexes |
| D17 | Spread rules | Cover alone; wide pages (width > height) always alone; pairing restarts after a page shown alone. A book with "Shift pages by one" on (F-042) pairs from page 1: its first page is not shown alone as a cover (learner 2026-12-20) | Some spreads show one page. A shifted book has no cover page on its own; after a wide page the pairing restarts the same way with the switch on or off |
| D18 | Commands | A toolbar (Open, reading direction, later settings); no native Windows menu bar, so Electron's default Reload and DevTools menu entries never ship | Shortcuts are handled by the app itself, not by menu accelerators |
| D19 | Go to page | A typed value matches a printed page label first (ignoring case), then a page number | In books with labels, typing "1" goes to the page printed "1", not PDF page 1 |
| D20 | Start screen | **Changed 2026-11-22 (learner; built in batch-5):** a normal start opens the Library instead of reopening the last book; the last book stays first in Recent and opens at its saved page. A PDF passed on the command line (Open with, double-click) still opens that book; a second launch with a PDF is unchanged. `session.json` `lastBook` is still saved, for Recent order and the v0.2 upgrade (at start main copies a v0.2 `lastBook` page into the book's own books file and lists the book first in Recent). While the Library covers the reading area the toolbar hides Search, Contents, Highlights, zoom, reading direction and the book title (F-011 AC-3). Was: reopen the last book at the last page (F-026, v0.1b) | F-012 keeps recent books and per-book positions |

## Agent team

| Agent | Created in step | Reads | Writes |
|---|---|---|---|
| `gap-analyst` | 7 (done) | Everything | `docs/reviews/gap-report-*.md` |
| `spec-reviewer` | 6 | One feature spec, `docs/process.md` | `docs/reviews/spec-review-F-XXX.md` |
| `planner` | 9 | A ready spec, `CLAUDE.md`, code | `docs/plans/F-XXX-plan.md` |
| `tester` | 10 | Spec, plan | Tests named after AC ids (written before the code) |
| `builder` | 10 | Spec, plan, tests | App code |
| `code-reviewer` | 11 | Branch diff, spec, `CLAUDE.md` | `docs/reviews/code-review-F-XXX.md` |
| `triage` | Phase D | `docs/backlog.md`, bug reports, logs | Backlog entries, failing tests for bugs |
| `spec-keeper` | Phase D | Specs, code, tests | `docs/features/INDEX.md`, drift notes |
| `session-analyst` | 2026-11-20 (on demand, not in the workflow) | ROADMAP, git history, agent log, reviews, backlog | `docs/reports/session-*.md` |
| `advisor` | 2026-11-26 (on demand, Fable) | Only the running app (quiet Playwright walkthroughs with its kit `.advisor/kit/`); no code; the feature list, backlog, click-throughs and earlier advice to avoid duplicates | `docs/reviews/advice-*.md`, screenshots in `.advisor/shots/` |
| `git-keeper` | 2026-11-27 (on demand, Opus, medium effort) | Team branches, worktrees, `docs/backlog.md` conflicts | Merges into `main`, worktrees, WIP commits |
| `product-owner` | 2026-12-20 (Fable; learner approved) | Learner requests, product spec, ROADMAP, specs, spec and code reviews, backlog | Specs, `docs/reviews/po-decisions-*.md`, ROADMAP release lines, backlog lines; Gate 1 and Gate 2 product acceptance in the learner's place |

## Phase A: Foundation (learner writes)

- [x] 0a. Real test books copied from `D:\Books` into `test-fixtures/books/`, profiled and checksummed in `test-fixtures/FIXTURES.md`
- [x] 0b. `git init` on `main` with `.gitignore` (excludes `test-fixtures/books/`); first commit 2026-11-20
- [x] 0c. Generate the missing fixtures listed in `FIXTURES.md` (chore C-002: 17 files, 131 verifier checks)
- [ ] 1. `docs/product-spec.md` (drafted 2026-11-20, updated after the first gap report; tick after the learner has reviewed it)
- [ ] 2. `docs/process.md` (drafted 2026-11-20, updated after the first gap report; tick after review)
- [x] 3. `docs/releases/v0.1a.md` + feature specs F-000 to F-004: all `ready` 2026-11-20 after 2 review rounds (v0.1b specs come after v0.1a ships)
- [ ] 4. `CLAUDE.md`: stack, versions, architecture, Electron security baseline, input map, rules for all features (drafted 2026-11-20; tick after review)
- [ ] 5. `.claude/skills/ui-design/` skill (drafted 2026-11-20: violet accent, coral second color, Nunito; tick after review)

## Phase B: First agents

- [x] 6. `spec-reviewer` agent → verified F-000 to F-004 in 2 rounds (Gate 1 passed 2026-11-20)
- [x] 7. `gap-analyst` agent → first gap report (`docs/reviews/gap-report-2026-11-20.md`; it found the D4 test case on its own)
- [x] 8. Scaffold the Electron app: pinned versions, `.npmrc` `save-exact=true`, `check-pins` script (chore brief `docs/chores/C-001-scaffold.md`; planner, tester, builder and code-reviewer agents created 2026-11-20)
- [x] 9. `planner` agent → plan for F-000
- [x] 10. `tester` (tests first) + `builder` agents → build F-000, then F-001
- [ ] 11. `code-reviewer` agent + hooks: AC-coverage check (Gate 2), only the learner sets `ready`/`done`, never commit `test-fixtures/books/`, block network requests in tests
- [ ] 12. `docs/agent-log.md` kept up to date after every agent run

## Releases

### v0.1a Read: open a book and read it as a spread (finished 2026-11-21: release gate passed, gap report `docs/reviews/gap-report-2026-11-21.md`)
- [x] F-000 Local storage layer (atomic write with retry, corrupt file kept as `*.corrupt-<date>.json`, schemaVersion + migration with `.bak`, newer version → read-only, single app instance)
- [x] F-002 Render pipeline (all PDF.js work: loading, page sizes and labels, rendering; bundled worker + cMaps + standard fonts, scripting off, `isEvalSupported: false`, HiDPI)
- [x] F-001 Open a book (toolbar button, `Ctrl+O`, drag-and-drop without navigating the window away, errors for broken, non-PDF and password-protected files)
- [x] F-003 Book spread (D17 rules, mixed page sizes, fit window, single-page mode when narrow, both reading directions)
- [x] F-004 Navigation (shared input map with F-006, keys follow the reading direction, go to page by label or number, indicator like "xii (12 of 340)")

Exit: I can open any book in `test-fixtures/books/` and page through it as a two-page spread, in
both reading directions. Large books may still be slow or memory-hungry until F-024 (v0.1b).

### v0.1b Read comfortably (done 2026-11-21: full e2e 152/152, slow run 3/3, gap report fixed; click-through in docs/click-through.md)
Build order and shared contracts: `docs/releases/v0.1b.md` (gap report 2026-11-21).
- [x] C-003 Launcher chore (`npm start`: build then launch, no dev server; a desktop shortcut)
- [x] C-004 Two-team workflow chore (`.claude/workflows/feature-pipeline.js`; one git worktree per team)
- [x] C-005 Quiet test windows (test mode: no focus, invisible, clicks pass through; learner report 2026-11-21)
- [x] F-023 Window state, logging + the settings/session module (one main-side module per saved file, per-field validation, defaults merged in, `patch`, one typed IPC; size, position, maximized; rotated local logs; renderer-crash message)
- [x] F-026 Reopen the last book at the last page (`session.json`; thin slice moved from F-012, learner decision 2026-11-21)
- [x] F-024 Smooth paging + memory (prefetch the next spread, PDF.js page cleanup, memory after paging 300 spreads, cover within 3 s, a scanned-book case; text vs scanned detection)
- [x] F-005 Themes: Light / Sepia / Dark (UI + pages, remembered; owns the theme field)
- [x] F-006 Zoom + fit (fit spread, fit width, zoom limits, Ctrl + wheel; Electron's own zoom disabled; wheel paging by accumulated delta for touchpads)
- [x] F-022 Settings screen (a screen over fields other features own: theme, default reading direction, default zoom)
- [x] F-025 Links in PDFs (internal links jump to the target page; external links follow D15; security hardening from the backlog first)

Exit: success criteria 1–7, 11, 12, 14 and 15 in `docs/product-spec.md` pass.

### v0.2 Highlight (done 2026-11-22: full e2e 267/268 + 1 timing-only, slow run 4/5, gap blocker fixed; known limit: 200% memory under rapid paging, see docs/releases/v0.2.md; click-through in docs/click-through.md)
Build order, saved-data contract and exit criteria (E1–E3 plus product criteria): `docs/releases/v0.2.md`. Specs `ready` 2026-11-21; building starts after v0.1b (F-008 needs F-005, F-006, F-024, F-025).
- [x] F-007 Highlight data (per book, on top of F-000; identity and fingerprint rules from D4)
- [x] F-008 Text highlighter
- [x] F-009 Area highlighter for scanned pages (picked automatically for each page)
- [x] F-010 Highlights panel (list, jump, delete)

### v0.3 Library (done 2026-11-27: gap blockers fixed in batch-5, D20 test drift fixed in batch-6, memory tests pass on a quiet machine; known limit: 200% memory as in v0.2, see docs/releases/v0.3.md)
Build order, saved-data contract and exit criteria (E1–E6): `docs/releases/v0.3.md`. Specs `ready` 2026-11-21 (Gate 1); building starts after v0.2.
- [x] F-011 Library (folders, cover thumbnails)
- [x] F-012 Reading progress (recent books, per-book positions; the reopen slice moved to F-026)
- [x] F-013 Table of contents sidebar
- [x] F-014 Search in book (text pages)
- [x] F-021 Reading direction per book (LTR / RTL, saved with the book)

### v0.4 Polish (done 2026-11-28: gate passed, Fable for the learner; full e2e 345/345, package v0.4.0; known limits: memory in the slow run and three unchecked F-018 lines, see docs/releases/v0.4.md)
Build order, saved-data contract and exit criteria: release doc `docs/releases/v0.4.md` (offline folder-only build, learner decision). Specs `ready` 2026-11-21 (Gate 1); building starts after the previous release.
- [x] F-016 Highlight colors + notes
- [x] F-017 Export highlights to Markdown
- [x] F-018 Packaging (portable exe, icon, "Open with")
- [x] F-027 Book titles (PDF title or tidy file name; advisor ADV-09)
- [x] F-028 In-app link question
- [x] F-029 Cross-page highlights
  - `groupId` contract: optional UUID written only by main's pair `add`, shared by exactly two items on consecutive pages; main and renderer share one pair test (`isLinkedPair`, `src/shared/`); no `schemaVersion` bump (details in `docs/releases/v0.4.md`)

### v0.5 Improve
Build order, saved-data contract and exit criteria: release doc `docs/releases/v0.5.md` (OCR spike first). Specs `ready` 2026-11-21 (Gate 1); building starts after the previous release.
- [x] F-019 OCR for scanned pages (background, cached)
- [x] F-020 Text highlighting + search on pages that have been through OCR (restored 2026-11-28 by the learner: "complete F-020"; Gate 1 to be redone; OCR default returns to Automatically when it ships)
- [x] F-030 Relocate book (reconnect a moved or renamed PDF to its highlights and progress) (draft 2026-11-28)
- [x] F-031 Backup and restore of all app data in `%APPDATA%\BookReader\` (draft 2026-11-28)

### v0.6 Memory
Retires the memory known limits of v0.2-v0.4 (`docs/releases/v0.4.md` "Known limits"). Starts after F-020 merges (both change page drawing); one team.
- [x] F-032 Tiled rendering above fit: a low-res backdrop plus a sharp detail canvas for the visible part. 400% below 1500 MB (learner set 1100, Fable raised it 2026-11-29; known limit about 1.5-1.6 GB in a long session), 200% with text below 960 MB; fast paging stays a known limit. Worker rendering is Out (no F-033) (done (review), merged 2026-11-29, 9d52d4f)

### v0.7 Looks
The Japanese look: F-033 first (themes and tokens, look switch), then F-034 (reading band, fonts, empty-state art). Draft; spec review and Fable decisions applied (ceb5bd8). Learner placed both here 2026-11-29; F-033 merged 2026-12-08 (3ef47e7).
- [x] F-033 Japanese look: a second look (Japanese) beside Classic, switchable in Settings (done (review), merged 2026-12-08, 3ef47e7)
- [ ] F-034 Japanese look, step 2: reading band, display font, empty-state art and toolbar seal; the app icon stays as today (draft)

### v0.8 Look up
Look up what you read: F-035 first (Search the web from a selection or highlight; D15 amended 2026-12-07), then F-036 (offline meaning popup, WordNet after spike S1). Spec review and Fable decisions applied (a045b13). Learner placed both here 2026-12-07. Build order: after F-033 merges (shared files).

- [x] F-035 Search the web: Search button and `S` key open the default browser on the selected text or highlight (done (review), merged 2026-12-10)
- [x] F-036 Meaning popup: "Meaning" button and `D` key show an offline WordNet meaning popup for a selection of up to 4 words (done (review), merged 2026-12-11)

### v0.9 Find my way
Where am I in the book, and how do I get back? Learner picked and ordered 2026-12-20 from the feature
ideas (docs/reviews/feature-ideas-2026-11-29.md) and the parked backlog; specs drafted, then spec
review and Gate 1 by Fable for the learner.

Gate 1 on 2026-12-20: the learner answered every spec Question with "accept all"; the review
findings were decided by the product-owner agent (docs/reviews/po-decisions-v0.9.md). **Build order,
one team, one after the other: F-040 → F-037 → F-038 → F-039** (all four change
`features/navigation/navigation.tsx` and the indicator row; F-040 owns the page labels the others
read, F-037 the jump function, F-039 adds its marks to F-038's bar). None of the four can run on a
second team.

- [x] F-040 Page number offset: "this page is printed 196" for books without page labels; go-to, indicator and export follow it (done (review), merged 2026-12-20; Gate 2 product acceptance: Accept, product-owner 2026-12-20)
- [x] F-037 Back after a jump: one jump history for links, Contents, search, go-to and highlights-panel rows; "Back to page xii", `Alt+Left` (done (review), merged 2026-12-21 as e177042; Gate 2 product acceptance: Accept, product-owner 2026-12-21; full e2e at the end of the merge wave, on F-050)
- [x] F-038 Page scrubber: a bar along the bottom with chapter and highlight marks, plus chapter progress ("Chapter 4 · 9 pages left") in the indicator (done (review), merged 2026-12-25 as `8f8ca0d`; Gate 2 product acceptance: Accept, product-owner 2026-12-25; full e2e of the merge wave run on this code)
- [ ] F-039 Bookmarks: mark pages without highlighting, list and jump to them; marks on the scrubber (ready; build 4th)

### v0.10 Reading comfort
Reading for hours without the app in the way. Learner placed and ordered the five on 2026-12-20
("Draft the next version also"), from the feature ideas (docs/reviews/feature-ideas-2026-11-29.md,
ideas 2, 6, 9, 10) and the backlog (fullscreen, 2026-11-20). Specs drafted, reviewed and taken
through Gate 1 by the product-owner agent on 2026-12-20 (docs/reviews/po-decisions-v0.10.md).
"Turn a page by hand" was split in two on the planner's advice (F-044, F-046).

Gate 1 result: all six are `ready` (F-042 after the learner's "okay" to the D17 line, 2026-12-20;
F-044 and F-046 after their own review round).

Build order:
- **Team B: F-043 now, while v0.9 builds** (its one shared file with v0.9 is `src/shared/ipc.ts`,
  another block; planner: trivial merge). Then F-045, after v0.9 merges (it needs F-037 and F-040),
  beside F-041 and F-042.
- **Team A, after v0.9 merges, one after the other: F-041 → F-042 → F-044 → F-046.** They share the
  toolbar, `book-state.ts`, `src/shared/ipc.ts`, the preload and `book-view.tsx`.
- **F-044 and F-046 are last and alone:** F-044 starts when F-042 and F-045 are merged (it changes
  how every page is drawn).

- [ ] F-041 Fullscreen reading: `F11` and a toolbar button; in fullscreen the toolbar, indicator row and arrows step back and return at the screen edges (ready; Team A 1st)
- [ ] F-042 Facing-pages shift: a per-book switch that pairs pages 1-2, 3-4 instead of cover alone; D17 has the line since 2026-12-20 (ready; Team A 2nd)
- [x] F-043 Evening theme by the clock: Sepia or Dark between two times of this PC's clock; a manual pick wins until the evening ends (done (review), merged 2026-12-20; Gate 2 product acceptance: Accept, product-owner 2026-12-20)
- [x] F-045 Link peek: rest on a link inside the book, or `Alt` + click, for a small preview of the target page; a click still jumps (done (review), merged 2026-12-23 as `6ec7f56`; Gate 2 product acceptance: Accept, product-owner 2026-12-23; the merge wave's full e2e ran with F-038 on 2026-12-25 and no failure names the peek)
- [ ] F-044 Turn a page, step 1: the app can hold and draw a quarter turn for one page, saved per book; highlights, links, search marks and OCR words follow it; no button yet (ready; Team A 3rd, alone, after F-042 and F-045)
- [ ] F-046 Turn a page, step 2: the `Turn page` button on each page, and a turned scanned page is read again by OCR, and every OCR result records its turn (ready; last, alone)

### v0.11 Study
Going back over what I marked. Learner placed and ordered the four on 2026-12-20 ("yes draft v0.11
specs too"), from the feature ideas (docs/reviews/feature-ideas-2026-11-29.md, ideas 5 and 7,
"Best of the parked list" 3 and 5) and the backlog. Specs drafted, reviewed and taken through
Gate 1 by the product-owner agent on 2026-12-20 (docs/reviews/po-decisions-v0.11.md), with the
planner's, advisor's and code-reviewer's advice. The Notebook is two pipeline runs (F-050 reads
and lists, F-051 filters and opens).

Gate 1 result: **all five are `ready`.** D5's trade-off cell has the Notebook line since
2026-12-20 (learner: "ok").

Build order:
- **Team B: F-050 right after F-040 merges** (after its F-043, and before or after F-045 as the
  teams are free; planner: it fits beside v0.9/v0.10 because it adds its own block to
  `src/shared/ipc.ts` and the preload and its own function to `lib/panel-window.ts`). Then
  **F-051**, when F-050 and all of v0.9 and F-041 are in `main` (it needs F-037's jump, and
  `lib/input-map.ts` is also changed by F-037, F-038 and F-041).
- **Team A, after v0.9 and its v0.10 features merge, one after the other: F-047 → F-048 → F-049.**
  F-047 and F-048 share `lib/highlight-order.ts` and `features/highlights-panel/`; F-048 and F-049
  share `lib/panel-window.ts` (each adds its own function; `visibleRange` stays) and F-049 adds
  `'search'` to `stores/panel-store.ts` after F-039's `'bookmarks'`.
- Team A's three and Team B's two can run side by side: the only file both touch is
  `lib/panel-window.ts`, a new function each.

- [ ] F-047 Next and previous highlight keys: `J` / `K` walk the highlights in page order and select each one; a step to another spread is a jump with Back (ready; Team A 1st)
- [ ] F-048 Highlights panel by chapter and colour: chapter headers from F-038's chapter rule, five colour buttons that filter the list (ready; Team A 2nd)
- [ ] F-049 Search result list with snippets: every match as a row in the right-hand dock, with its page and the words around it; a click jumps (ready; Team A 3rd)
- [x] F-050 Notebook, step 1: a `Books | Notebook` switch on the Library; every book's highlights and notes read read-only and listed by book, Missing books included, network paths never touched (done (review), merged 2026-12-21 as 2bf39ac; Gate 2 product acceptance: Accept, product-owner 2026-12-21; full e2e skipped by the learner, it and AC-7's `@slow` `notebook-many.spec.ts` run on `main` next session)
- [ ] F-051 Notebook, step 2: a filter box over text, notes and titles; a row opens its book at that highlight, with Back to the page I was reading (ready; Team B, after F-050, v0.9 and F-041)

Planned next (learner 2026-12-20, no specs yet): **v0.12 Beyond the app**: OCR in more languages,
export an annotated copy of the PDF, shelves and reading status, printing.

### Later
- [ ] F-015 Page-flip animation (CSS 3D, only during a turn, respects reduced motion)
- Ideas not yet scheduled: see `docs/backlog.md`

## Phase C/D: Improve + maintain (ongoing)

- [ ] `gap-analyst` run at the end of every release; findings decided in the report, accepted ones go to specs or `docs/backlog.md`
- [ ] `triage` agent: bug → failing test → fix; change → spec back to draft
- [ ] `spec-keeper` agent: feature index, spec vs code drift, ACs without tests
