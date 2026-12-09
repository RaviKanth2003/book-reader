# Gap report: v0.2 "Highlight" (2026-11-22)
Scope: end of release v0.2 (F-007, F-008, F-009, F-010). Checked: exit criteria 8, 9, 10, 12 and 13, E1–E3 against specs, code and tests; whether F-011, F-012, F-021 (v0.3) and F-018 (v0.4), all merged since v0.1b, broke a v0.2 promise; backlog lines tagged to v0.2 features.
Read: `ROADMAP.md`, `docs/releases/v0.2.md`, `docs/product-spec.md` §7, specs F-007, F-008, F-009, F-010, F-004 (Input map), F-011, F-012 and F-016 (only the parts that touch highlights), code reviews F-007, F-008, F-009, F-010, F-011, F-012, F-018 and F-021, `docs/backlog.md`, `docs/click-through.md`, `docs/agent-log.md`, `gap-report-v0.1b.md`, `src/main/index.ts`, `app-paths.ts`, `highlights/highlights.ts`, `highlights/highlight-rules.ts`, `ipc/highlights-ipc.ts`, `saved/saved-file.ts`, and in the renderer `stores/highlights-store.ts`, `features/highlights/{app-highlights,load-on-open,use-highlight-input}.ts`, `features/library/index.ts`, `library-screen.tsx`, `app-events.ts`. I also searched `src/` and `e2e/` for AC ids, request-log checks, skipped tests, `@slow` and log calls. No tests or app were run. The PDFs in `test-fixtures/books/` were not opened.  ·  Skipped (missing): none.

## Summary
v0.2 is built as specified. Every AC of F-007 to F-010 has a named test, every v0.2 e2e spec ends with the 0-blocked-requests check, and the four later merges kept every v0.2 promise (see "Cross-feature check"). There are no skipped, `fixme` or `.only` tests.
The one release-blocking gap is a known one. `highlights:restore` stores unknown keys of any size, which breaks the security baseline's "main checks the size of every IPC argument". It has been open since 2026-11-21. F-016 already specifies the fix, but that is in v0.4.
Most valuable next action: either pull F-016's restore size cap forward into the backlog fast lane (S), or have the learner accept the gap until v0.4. Then run the release gate on current `main`: the full suite plus `BOOK_READER_FULL=1`. The highlight specs haven't run on `main` since F-011, F-012, F-018 and F-021 merged.

## Findings

### 1. `highlights:restore` keeps unknown keys of any size, so the IPC size rule is broken (still open since 2026-11-21)
- Severity: blocker (**release-blocking** under the gate rule "a security rule is broken", unless the learner accepts it until F-016)
- Category: Non-functional gaps (security)
- Evidence:
  - `src/main/highlights/highlight-rules.ts:134-141`: `checkHighlight` checks the known keys, then returns `structuredClone(item)` of the whole object. Nothing limits unknown keys.
  - `src/main/highlights/highlights.ts:243-262`: `restore` appends that copy to the file.
  - The `CLAUDE.md` baseline says "Main validates every IPC argument (type, path, size)".
  - The issue was raised in `docs/reviews/code-review-F-007.md:111-118` and parked at `docs/backlog.md:40` (→ F-016). `docs/features/F-016-highlight-colors-notes.md:23`, `:66` and `:103-105` define the fix: a 32,768-character cap (`withinSizeCap`) on `restore`.
  - `add` is tight: exactly the kind's keys, text at most 2,000 characters, at most 100 rects (`highlight-rules.ts:90-107`).
- Why it matters: a compromised page could restore up to 5,000 items, each with a very large extra key. Every later add then clones and rewrites the whole file (`saved/saved-file.ts:119-121`). That book's highlight saves get slower and its file grows without limit, on the one file principle 3 says must never be lost. A sandboxed renderer has to be compromised first, so the risk is low, but this is the only open hole in the v0.2 IPC.
- Suggestion: a fast-lane item before closing v0.2. Add `withinSizeCap` (serialized item at most 32,768 characters, refused with `"input" (too-large)`) to `restore` now, starting with a failing unit test in `highlights.test.ts`. F-016 then reuses it unchanged. The other option is a learner decision to accept the gap until v0.4, recorded in the release doc.
- Effort: S

### 2. Criterion 2's memory margin was never re-checked with v0.2's text layers, and the backlog item for it was skipped
- Severity: should (not blocking unless the release-gate slow run fails; then E3 is not met)
- Category: Non-functional gaps (memory)
- Evidence:
  - `docs/backlog.md:36` (→ F-007: record the working set per process and find what holds it before v0.2 adds memory) never reached F-007's plan. I searched `docs/plans/F-007-plan.md` for "1009", "memory margin" and "per process": no hits.
  - The v0.1b gate measured javabook's peak at 923 MB in Light and 943 MB in Dark (`docs/agent-log.md:282`), against a 1 GB limit.
  - Since then, F-008 adds a PDF.js text layer to every shown text page, and F-011 keeps covers in the renderer (`backlog.md:50`).
  - The only v0.2 memory test is `e2e/highlight-memory.spec.ts:23` (`@slow`, `java precisely.pdf` at 200%). Criterion 2 itself (`F024_AC3`, `F024_AC4`) is re-checked only in the slow run. The 200% number was meant to be recorded "next to F-024's 1009 MB" (`docs/plans/F-008-plan.md:365`, `backlog.md:35`). That hasn't happened.
- Why it matters: E3 says v0.1b still passes. With roughly 60–80 MB of headroom, the text layer could push the daily setup (Dark, javabook) over 1 GB without any quick-run test showing it.
- Suggestion: at the release gate, run `BOOK_READER_FULL=1` with `highlight-memory`, `F024_AC3` and `F024_AC4`. Record the peak from `test-results/f008/memory.json` and the javabook figure in `docs/releases/v0.2.md`, and run `F024_AC4` in Dark once, as at v0.1b. If everything stays under 1 GB, delete `backlog.md:35` and `:36`. If anything goes over, the learner decides (render window ±1 → ±0 at high zoom, or relax the criterion).
- Effort: S

### 3. Backlog lines tagged to finished features again: 7 done or obsolete but still listed, 3 open lines tagged to a finished feature
- Severity: should
- Category: Agent-system gaps (a repeat of gap-report-v0.1b finding 3)
- Evidence:
  - Done or obsolete, still listed:
    - `backlog.md:37` (→ F-008, kind-request counter): done, `src/renderer/src/pdf/pdf-api.test.ts:798`.
    - `:47` (→ F-008, `readPage` counted): done, caught by the mutation check in `code-review-F-008.md:31`.
    - `:48` (→ F-008, the `fake-engine` cast): done, no `as unknown as EngineDocument` left in `src/`.
    - `:51` (→ F-012, cover `onError`): done, `features/library/library-card.tsx:163`.
    - `:52` (→ F-021, "Open a file"): done, `library-view.tsx:101`.
    - `:57` (→ F-021, Recent row with no folders): done, `library-screen.tsx:26-27`.
    - `:38` (→ F-008, `clipboard-sanitized-write`): obsolete, because `Ctrl+C` uses Chromium's own copy and asks for no permission. The comment at `src/main/web-guards.ts:19-20` still points to this line.
  - Still open, tagged to a finished feature: `:35`, `:36` (finding 2) and `:50` (→ F-012, cover bytes kept for cards out of view).
  - `:49`, `:53` and `:54` say "(done in …)" but are still listed.
- Why it matters: planners read only the lines tagged with their own feature, so lines tagged to finished features are read by nobody. The v0.1b report found the same thing, and nothing in the workflow changed, so it will happen again at v0.3.
- Suggestion: (a) delete the 7 lines and the 3 "(done in …)" lines; retag `:50` to "(unassigned, v0.3 polish)"; and drop the backlog pointer from the `web-guards.ts:19-20` comment. (b) Add one step to the main session's "done (review)" routine in `CLAUDE.md`'s Orchestration section: "delete the backlog lines this feature finished and retag the rest". The code-reviewer's report could list "backlog lines tagged → F-XXX: done / open" to feed that step.
- Effort: S

### 4. The "Out (goes to docs/backlog.md)" items of F-008 and F-009 never reached the backlog, including v0.2's only accessibility gap
- Severity: should
- Category: Requirement gaps
- Evidence: I searched `docs/backlog.md` for "keyboard", "Alt", "diagram", "resiz", "moving" and "formatting". Only the F-025 link line matched (`:18`). The missing items:
  - Keyboard-only text selection: `F-008-text-highlighter.md:34`, and `docs/releases/v0.2.md:255` calls it "(backlog)".
  - Copying with formatting, and actions on a selection: `F-008:36-37`.
  - Area highlights on text pages (`Alt` + drag): `F-009-area-highlighter.md:23-24`.
  - Drawing an area with the keyboard: `F-009:25`.
  - Resizing or moving an area highlight: `F-009:26`.
  - F-010's Out items did make it (`backlog.md:25-27`).
- Why it matters: in v0.2 a highlight can be made only with the mouse. The panel gives keyboard access to jumping and deleting, but not to creating. Area highlights on text pages (a diagram in a technical book) are the next thing a daily reader will ask for.
- Suggestion: add the five lines under Features, untagged. Mark keyboard-only highlighting as "accessibility, like `:18`".
- Effort: S

## Also noticed
- A failed `highlights:load` is silent. Learner decision 3 (F-007) logs one line, and `H` then does nothing with no toast. `backlog.md:55` covers only the blank panel and is tagged "(unassigned, v0.2 polish)". Decide at this gate: a fast-lane item covering both, or leave it.
- Spec front matter: F-007 and F-008 say `status: done`, while F-009 and F-010 say `done (review)` (`CLAUDE.md`: only the learner sets `done`). Still open since 2026-11-21.
- `docs/releases/v0.2.md:4` is still `status: draft`, and its exit boxes (`:248-250`) are unticked. Tick them at this gate.
- `docs/agent-log.md` has no v0.2 release entry yet.
- `docs/click-through.md` lacks F-008's and F-009's hand checks: the 150 ms fade-in, with none under reduced motion (`F-008:149`, `F-009:81`), and text selection on `rtl.pdf` in RTL.
- E1 has no single test that makes a highlight in the app, restarts, and finds it in the panel. F-010 AC-1 lists a file the test writes. The risk is low (one store), but such a test would close the loop.
- A replaced file shows two toasts, F-007's for highlights and F-012's for the reading position. This was accepted in `F-012-reading-progress.md:135-136`. Worth a look at the click-through.

## Cross-feature check (F-011, F-012, F-021, F-018 against v0.2)
No breakage found:
- **Every open route loads highlights.** `features/highlights/load-on-open.ts:8-15` reacts to any new document. Library and Recent cards go through main's allow step and then F-001's open flow (`features/library/index.ts:134-142`, `src/main/library/library.ts:229`). F-018's launch path goes through the allowing outbox (`src/main/index.ts:101-102`).
- **The library over a book holds `modalOpen('library')`** (`features/library/index.ts:177-179`). Because of that, `H`, `Delete` and `Backspace` can't act on a hidden highlight (`use-highlight-input.ts:109`, `lib/highlight-keys.ts:30`). A panel jump closes the library first (`features/highlights-panel/index.ts:38-40`).
- **Saving is unchanged.**
  - `highlights\` stays under `%APPDATA%\BookReader` in the packaged app (`app-paths.ts:17`).
  - The quit flush includes highlights next to F-012's files (`index.ts:326-334`).
  - Every IPC module's cleanup runs from one `closed` listener (`index.ts:190-197`), so the F-007 leak warning can't come back.
  - Test hooks stay out of the packaged app (F-018 AC-4).
- **The E2 log rule holds.** No main or renderer log call adds a path or highlight text (searched `log.*(`, `warn(` in `src/main`, `features/highlights*` and `pdf/`).

## Exit criteria → tests (to be confirmed by the release-gate run on current `main`)

| # | Criterion | Proven by | Status |
|---|---|---|---|
| 8 | Sentence covered at 50/100/200% | `F008_AC2_coversInkAtThreeZooms`, `_fitWidthAndSinglePage`, `_rotatedPageS4`, `_storedRectMatchesFixture` | test exists |
| 9 | Scanned page: area tool without choosing | `F009_AC2_cursorAndToolPerPage`, `_dragOnScannedPageDrawsAreaNotText` | test exists |
| 10 | Survives a kill 1 s later | `F008_AC6_survivesKill1sAfter` (UI), `F007_AC2_addUnder500msSurvivesKill` | test exists |
| 12 | No network requests | All 9 v0.2 e2e specs end with `blocked` = `[]` | test exists |
| 13 | Different PDF at the same path: warned, not drawn | `F007_AC4_replacedFileWarnsPutBackReturnsAddStartsFresh`, `F010_AC4_*` (changed panel) | test exists |
| E1 | Back after restart, in place and listed | `F008_AC1_keyHAndRestart`, `F009_AC1_highlightButtonAddsAndSurvivesRestart`, `F010_AC1_*` | test exists (see Also noticed) |
| E2 | No highlight or page text in logs | `F007_AC7_invalidItemKeptAndLogClean` | test exists |
| E3 | v0.1b still passes | Full suite + `BOOK_READER_FULL=1` (now also `highlight-memory @slow`, F-011's memory `@slow`) | **pending**: `highlights-data` and `highlights-errors` last ran in F-007's review, `highlight-kill`, `-geometry` and `-themes` in F-008's; none ran in the F-011, F-012, F-018 or F-021 reviews |

`check-ac` passed for all four features in their reviews. `@package` runs only after `npm run package` (visible windows: warn the learner first).

## Decisions (recommendations; the learner decides)

| # | Finding | Release-blocking? | Recommendation |
|---|---|---|---|
| 1 | `restore` keeps unknown keys of any size | **Yes** (security rule) | **Fast lane now**: F-016's `withinSizeCap` on `restore`, failing test first. Or the learner accepts it until v0.4 in writing |
| 2 | Memory margin not re-checked with text layers | No (yes if the slow run fails) | Measure at the gate run, record the numbers, close `backlog.md:35-36` |
| 3 | Backlog lines tagged to finished features | No | Clean up now. Add a "prune backlog at done (review)" step to `CLAUDE.md` |
| 4 | F-008/F-009 Out items missing from the backlog | No | Add 5 untagged lines (backlog candidates) |

Release verdict: **ready to close once finding 1 is fixed or explicitly accepted, and the full suite plus the slow run pass on current `main`.** Findings 2–4 are docs, backlog and measurement only.
