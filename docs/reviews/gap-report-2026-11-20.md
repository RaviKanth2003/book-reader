# Gap report: 2026-11-20
Scope: whole project (pre-code; foundation documents only)
Read: `ROADMAP.md`, `docs/product-spec.md` (draft), `docs/process.md` (draft), `test-fixtures/FIXTURES.md`, `.claude/agents/gap-analyst.md`  ·  Skipped (missing): `docs/releases/*.md`, `docs/features/*.md`, `CLAUDE.md`, `.claude/skills/`, `.claude/settings*.json` and hooks, `docs/backlog.md`, `docs/agent-log.md`, earlier reports in `docs/reviews/` (this is the first), source code, tests. The PDFs in `test-fixtures/books/` were not opened; `FIXTURES.md` was used as their description.

## Summary
The product spec and process are clear and well structured, but several of their foundations are still undecided, and the v0.1 feature specs (Step 3) are about to be written on top of them.
The biggest risk is data identity and persistence: D4 (book = file path) breaks Principle 3 ("a highlight is never lost"), and the shared storage layer (D5/D9) is used in v0.1 but has no feature that owns it.
Most valuable next action: before writing F-001 to F-006, add a short "Storage and identity" section to the product spec (or an F-000 spec) that answers findings 1 and 2, and define the spread model (finding 3) in F-003.

## Findings
### 1. D4 (book identity = file path) conflicts with "a highlight is never lost"; the open question is unanswered
- Severity: blocker
- Category: Edge cases
- Evidence: `ROADMAP.md:13` (D4: moving or renaming a PDF disconnects its highlights); `docs/product-spec.md:41` (Principle 3: never lost); `docs/product-spec.md:183-184` (open question left for this report); `ROADMAP.md:56`, `:64`, `:66` (F-007 highlights, F-012 progress, F-021 per-book direction all keyed by this identity).
- Why it matters: (a) Rename or move: highlights, progress and direction are silently orphaned. (b) Same file, different path string: `D:\Books\x.pdf` vs `d:\books\X.pdf`, a mapped drive vs a UNC path, or an 8.3 short name from "Open with" gives two identities and splits the highlights. (c) Same path, different file: if the PDF is replaced by another edition or re-download, the old highlights are drawn at PDF coordinates on the wrong pages. That is worse than losing them. (d) Deleted file: is its highlight JSON kept or cleaned up? The storage key is designed in F-007, so changing it after v0.2 ships needs a D9 migration of real user data.
- Suggestion: Keep D4 but add mitigations to the product spec now: (1) normalize the path before using it as a key (full path, case-folded, short names expanded); (2) store a fingerprint next to the path (PDF.js document fingerprint, page count, file size) and, when it doesn't match, warn instead of drawing the highlights; (3) never delete orphaned highlight files automatically; (4) add a backlog item "Relocate book…" to re-link orphaned data. Add F-007 ACs for each of cases (a) to (d).
- Effort: M

### 2. The shared storage layer (atomic write, schemaVersion, migration, recovery) is used in v0.1 but has no owner
- Severity: blocker
- Category: Requirement gaps
- Evidence: `ROADMAP.md:14` (D5 atomic JSON), `:18` (D9 schemaVersion and migration); v0.1 already saves data: `:47` (F-001 window size and position), `:51` (F-005 theme remembered), `:53` (F-022 `settings.json`). But "atomic JSON writes" is first assigned to F-007 in v0.2 (`ROADMAP.md:56`). Looked in the product spec §8 (`docs/product-spec.md:164-165`) and the process DoR (`docs/process.md:106`): neither defines load or failure behavior.
- Why it matters: The builder will write a storage helper in v0.1 without rules, and v0.2 will either reuse a weak helper or rewrite it. Missing rules that lead to data loss: (a) the JSON file is corrupt or empty on load, and the app falls back to defaults and then saves, wiping the old data; (b) the `schemaVersion` is newer than the app knows (after a downgrade), and the app overwrites it; (c) on Windows the temp-file-then-rename step can fail with EPERM/EBUSY when antivirus or the search indexer holds the file; (d) two app instances (double-click, and later "Open with" from F-018, `ROADMAP.md:71`) write the same file and the last one wins, even though D11 (`ROADMAP.md:20`) says one book at a time. Success criterion 10 (`docs/product-spec.md:148-149`) depends on all of this.
- Suggestion: Create a small v0.1 spec (for example F-000 "Local storage") or add it to F-001's scope, with ACs for: atomic write with retry on rename failure; a corrupt file is moved to `*.corrupt-<date>.json` and never overwritten; a newer `schemaVersion` opens read-only with a message; a migration keeps a `.bak` copy first; a single-instance lock (`app.requestSingleInstanceLock()`) that passes a second launch's file to the first window. F-007 then reuses this layer.
- Effort: M

### 3. Spread model is undefined for landscape and mixed pages, and for what "position" means
- Severity: blocker
- Category: Edge cases
- Evidence: `ROADMAP.md:49` and `docs/product-spec.md:60-62` ("laid out sensibly"); criteria 3 and 4 (`docs/product-spec.md:132-135`); fixtures `test-fixtures/FIXTURES.md:15` (2 landscape pages among 237 portrait), `:27` (alla-prima: all landscape, 20 page sizes); `ROADMAP.md:64` (F-012 "reopen at last spread").
- Why it matters: The spread function is the base for F-004 navigation and its page indicator, F-010 jump-to-highlight, F-012 progress and F-015 flip. Unanswered: Is a landscape page shown alone? If so, does the pairing after it shift (does 2–3 / 4–5 parity restart)? Are two landscape pages placed side by side? On a 16:9 screen each would get under half the width. What if page 1 is not a cover, or the PDF already contains 2-up scanned spreads? If F-012 saves a spread index, any later rule change moves every saved position.
- Suggestion: In F-003, define the spread as a pure function `(pageSizes[], direction, mode) → spreads[]` with explicit rules: wide pages (width > height) are always shown alone, pairing restarts after a solo page, and the cover is alone. Add ACs that use buffalo-nationalism and alla-prima in both directions. Add one rule to the product spec: a reading position is always saved as a page number, never as a spread index.
- Effort: M

### 4. F-001 and F-002 are too large for the 3–7 AC rule
- Severity: should
- Category: Acceptance criteria quality
- Evidence: `ROADMAP.md:47` (F-001 has 6+ distinct behaviors: dialog, drag-and-drop without navigation, corrupt error, password error, window state, logging); `ROADMAP.md:48` (F-002 has 7: HiDPI, visible ±2, text/scan detection, bundled worker + cMaps + fonts, scripting off, `isEvalSupported`, timing test); `docs/process.md:74` (more than 7 ACs means split the feature).
- Why it matters: Each listed item plus its error and loading states is at least one AC, so both specs will fail Gate 1 or get squeezed into vague combined ACs. Logging and window state are cross-cutting and don't belong to "open a PDF".
- Suggestion: Split before writing the specs. For example, F-001a Open + errors, F-001b Window state + logging (or move these into the F-000 from finding 2); F-002a Render pipeline + security flags + bundled assets, F-002b Text/scan detection + render window + timing.
- Effort: S

### 5. Success criteria and feature summaries use vague or unmeasurable wording; criterion 6 conflicts with an open question
- Severity: should
- Category: Acceptance criteria quality
- Evidence: Vague words banned by `docs/process.md:101`: "properly" (`docs/product-spec.md:47`), "Large books stay fast" (`:59`), "laid out sensibly" (`:61`), "clear message" (`:56`, `:152-153`). Unmeasurable: criterion 1 (`:128-129`) gives no machine or start event for "3 seconds", and "cover shown alone and page 1 of the spread" is ambiguous because the cover is page 1; criterion 2 (`:130-131`) "memory below 1 GB" doesn't say which Electron process (main, renderer, GPU, or the sum). Conflict: criterion 6 (`:139-140`, "no white page background") versus the risk at `:176` and the open question at `:186` (keep photos natural). A scanned page or a photo with white paper would fail criterion 6 if left natural.
- Why it matters: Feature ACs are copied from these lines. Vague wording reaches Gate 1, and untestable criteria cannot get AC-id tests (Gate 2).
- Suggestion: Rewrite as numbers or observable results: "first page canvas painted ≤ 3 s after the file is chosen, on this PC"; "sum of all app processes' working set < 1 GB"; "clear message" becomes "a message naming the file and the reason, with the previous book still open". For criterion 6, limit it to UI chrome and page backgrounds of text pages, and state explicitly what happens to image regions and scanned pages.
- Effort: S

### 6. PDF links (internal and external) and the Electron security baseline are not specified
- Severity: should
- Category: Non-functional gaps
- Evidence: Searched all docs for "link", "annotation", "contextIsolation", "sandbox": no matches. The security list stops at the PDF.js flags and CSP (`ROADMAP.md:48`, `docs/product-spec.md:178`). Principle 4 and out of scope (`docs/product-spec.md:42-43`, `:120`) forbid any network access.
- Why it matters: Technical books in the fixtures (for example Effective Java and Build Your API with Spring) contain cross-reference links and `http(s)` links. Without a rule, clicking an external link either navigates the Electron window away from the app (the same bug F-001 guards against for drag-and-drop) or opens a network request, which breaks criterion 12. Clicking an internal link should go to the target page, but F-004 doesn't mention it.
- Suggestion: Add to F-002/F-004: internal links jump to the target page and spread; external links are not followed (or need a confirmation and then open in the system browser, if you accept that as "the user leaving the app"; decide in the spec). Add to the CLAUDE.md rules (Step 4): `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, a narrow preload API, `will-navigate` and `setWindowOpenHandler` deny by default, and a `session.webRequest` filter that blocks every non-local URL, which is also an automated test for criterion 12.
- Effort: M

### 7. Input conflicts between navigation and zoom are undefined
- Severity: should
- Category: UX gaps
- Evidence: `ROADMAP.md:50` (F-004 keys and arrows), `:52` (F-006 zoom); `docs/product-spec.md:63-65` ("keys, buttons and the mouse"), `:68`.
- Why it matters: When the page is zoomed past fit, the mouse wheel and arrow keys need to pan the page, but F-004 makes them turn pages. Electron's built-in Ctrl+= / Ctrl+- / Ctrl+wheel zooms the whole UI and fights F-006's page zoom. These are the first frictions a daily reader hits, and two features will each assume they own the same keys.
- Suggestion: Add one shared "input map" table (to the F-004 spec or CLAUDE.md) that both F-004 and F-006 reference. It should cover: wheel = turn the page at fit and pan when zoomed; arrows likewise, following D12; Ctrl+wheel and Ctrl+= / - / 0 = page zoom, with Electron's default zoom disabled (`setVisualZoomLevelLimits`, menu accelerators). Add an AC for "zoomed in, press → or scroll".
- Effort: S

### 8. Printed page labels vs PDF page index are not distinguished
- Severity: should
- Category: Edge cases
- Evidence: `docs/product-spec.md:63-65` ("go to a page number", "Pages 12–13 of 340"); `ROADMAP.md:50`; later uses of page numbers are F-010, F-014 and F-017 (`ROADMAP.md:59`, `:65`, `:70`).
- Why it matters: Most books have roman-numeral front matter, so "page 12" in the book is not PDF page 12. If the user types the printed number into "go to page", they land on the wrong page. Exported highlights (F-017) will also cite page numbers that don't match the paper book.
- Suggestion: Decide in F-004 which number is shown and accepted: PDF index, page label (PDF.js `getPageLabels()`), or both, for example "xii (12 of 340)". Store the PDF index everywhere internally. Add a fixture with page labels (see "Also noticed").
- Effort: S

### 9. Rules that need enforcement before the scaffold have none planned
- Severity: should
- Category: Rules without enforcement
- Evidence: D3 exact pins with no `^` (`ROADMAP.md:12`), but npm and the electron-vite scaffold write `^` by default, and the scaffold is Step 8 (`ROADMAP.md:40`). "Me only" for `ready` and `done` (`docs/process.md:41`, `:44`) has no check. The AC-coverage hook (`docs/process.md:132`) and "no network calls added" (`:127`) are not assigned to any roadmap step except Step 10. `test-fixtures/books/` must never be committed (`docs/process.md:154`, `test-fixtures/FIXTURES.md:4`). No hooks or settings exist yet (`.claude/` contains only `agents/gap-analyst.md`).
- Why it matters: Once the scaffold commits `^` ranges, D3 is broken from the first commit. An agent setting `status: ready` bypasses Gate 1 silently. As `process.md:201-202` itself says, a prompt instruction is only a request.
- Suggestion: In Step 0b/8, add `.npmrc` with `save-exact=true` and a `check-pins` script that fails on `^` or `~` in `package.json`. Add a PreToolUse hook that blocks any agent edit changing `status:` to `ready` or `done`. Add a pre-commit check that rejects files under `test-fixtures/books/`. Add a roadmap line for the network-call check (see finding 6).
- Effort: S

### 10. Agent team is inconsistent between ROADMAP and process
- Severity: should
- Category: Agent-system gaps
- Evidence: `planner` is a role (`docs/process.md:20`) and writes `docs/plans/F-XXX-plan.md`, which builder and tester read (`:141`), but Phase B never creates it (`ROADMAP.md:37-42`, Step 9 goes straight to builder + tester). `triage` exists in `ROADMAP.md:83` and `docs/process.md:144` but is not in the roles table (`docs/process.md:15-25`). `.claude/agents/gap-analyst.md:18` expects an "agent team" section in ROADMAP.md, and none exists.
- Why it matters: At Step 9 the builder will have no plan file to read, so it will either plan on the fly or improvise the handoff. That makes "First-build AC pass rate" (`docs/process.md:198`) hard to interpret. Unlisted roles have no "Never does" boundary.
- Suggestion: Add an "Agent team" table to ROADMAP.md (agent, step created, reads, writes). Either add a planner step before Step 9 or remove the planner from process.md and say the builder plans. Add `triage` to the roles table with its "Never does" limit. Also state whether the tester writes AC tests before or after the builder (before is safer against tests fitted to the code).
- Effort: S

## Also noticed
- F-001 window state: the restored position can be off-screen after a monitor is unplugged or the DPI changes (time edge case)
- Principle 2 "Reading comes first" (`docs/product-spec.md:40`) has no feature: no fullscreen or distraction-free mode, no auto-hiding controls
- Fixture gaps beyond `FIXTURES.md:51-56`: 1-page and 2-page PDFs (spread edge cases), pages with `/Rotate`, a PDF with page labels, an owner-password-only (restrictions) PDF; also record SHA-256 checksums in `FIXTURES.md`, because the books are not committed and a swapped file would go unnoticed
- RTL in v0.1 works only through the global default (F-022); a PDF's own `/ViewerPreferences /Direction` could serve as a hint before F-021
- F-006 has no min/max zoom; a high zoom multiplied by HiDPI can exceed Chromium's canvas size limits and the 1 GB budget
- No backup or export of all `%APPDATA%\BookReader\` data, even though D1 accepts having no remote backup
- Improvement idea: page bookmarks (separate from highlights) are expected in a serious reader and are missing from the roadmap
- Logging (D10): define what must not be logged (for example, highlight text) and the rotation size

## Decisions (2026-11-20, by me)

| # | Decision | Where it went |
|---|---|---|
| 1 | Accepted; D4 kept with mitigations (normalized path, fingerprint check and warning, orphans never auto-deleted) | ROADMAP D4; product spec §8.1, criterion 13; backlog "Relocate book…" |
| 2 | Accepted | New F-000 Local storage in v0.1; ROADMAP D5, D9, D11; product spec §8.1, criterion 14 |
| 3 | Accepted | ROADMAP D16, D17; F-003 description |
| 4 | Accepted | F-001 split into F-001 + F-023; F-002 split into F-002 + F-024 |
| 5 | Accepted | Product spec criteria 1, 2, 6, 11 and feature descriptions rewritten |
| 6 | Accepted; external links: ask, then open in the system browser | ROADMAP D15; new F-025; criterion 15; security baseline goes in CLAUDE.md (Step 4) |
| 7 | Accepted | Shared input map in CLAUDE.md (Step 4); F-004 and F-006 descriptions |
| 8 | Accepted; show both, e.g. "xii (12 of 340)" | ROADMAP D16; F-004 description |
| 9 | Accepted | ROADMAP Step 8 (`.npmrc`, `check-pins`) and Step 11 (hooks); process.md Gate 2 |
| 10 | Accepted; planner kept, tester writes tests before the builder | ROADMAP agent team table and Steps 9–10; process.md roles and build order |
| Also noticed | Accepted: bookmarks, fullscreen mode, backup/restore and PDF direction hint go to the backlog; window position kept on-screen and logging limits go into F-023; zoom limits into F-006; extra fixtures and checksums into FIXTURES.md | `docs/backlog.md`, ROADMAP, `test-fixtures/FIXTURES.md` |
