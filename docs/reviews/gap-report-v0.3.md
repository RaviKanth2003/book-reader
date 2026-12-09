# Gap report: v0.3 "Library" (2026-11-22)
Scope: end of release v0.3 (F-011, F-012, F-013, F-014, F-021). Checked: exit criteria 1, 2, 5, 12 and E1–E6 against specs, code and tests; whether v0.3 (and F-018 and backlog batches 1–3, merged in the same period) broke a v0.1b or v0.2 promise; the release doc's "Earlier specs these features change" list; backlog lines for v0.3.
Read: `docs/releases/v0.3.md`, `docs/releases/v0.2.md` (gate and known limit), specs F-011, F-012, F-013, F-014, F-021 and the changed parts of F-001, F-003, F-004, F-010, F-022; code reviews F-014 and batch-3 in full, F-011, F-012, F-013 and F-021 for checks and open items; `docs/plans/F-013-plan.md` and `F-014-plan.md` (searched); `docs/backlog.md`, `docs/click-through.md`, `docs/agent-log.md`, `gap-report-v0.2.md`; `src/main/library/library.ts`, `ipc/library-ipc.ts`, `ipc/book-state-ipc.ts`, `book-state/book-state.ts`, `highlights/book-key.ts`, `book-access.ts`, `saved/library-folders.ts`, `storage/storage.ts` (recovery), `renderer/src/app-events.ts`, `features/library/library-card.tsx`; e2e `settings.spec.ts` (F022_AC4), `search.spec.ts` (AC-3 toolbar, request log), `contents-panel.spec.ts` (hooks and imports), `helpers/launch.ts`, `helpers/saved.ts`. I mapped every F-011/012/013/014/021 AC id to tests in `src/` and `e2e/`, and searched for request-log checks, log calls in v0.3 code, skipped/`fixme`/`.only` tests (none). No tests or app were run. The PDFs in `test-fixtures/books/` were not opened.  ·  Skipped (missing): none.

## Summary
v0.3 is built as specified: every AC of the five features has a named test, the library allow-list, cover cache, per-book files and search follow the release doc, logs hold no paths, titles or queries, and no v0.1b/v0.2 promise is visibly broken.
Two release-blocking gaps, both S: two book-state channels use a page-supplied string before validating it (security baseline), and `contents-panel.spec.ts` never checks the request log, so criterion 12 is unproven for F-013 (including its web-link path).
Most valuable next action: one backlog fast-lane batch for findings 1 and 2 (failing tests first), then the release gate on current `main`: full e2e, `BOOK_READER_FULL=1` (F-014's `@slow` test has never run) with the v0.2 known limit carried over.

## Findings

### 1. `recent:remove` and `book-state:set-direction` use the page's string before checking it
- Severity: blocker (**release-blocking** under the gate rule "a security rule is broken", unless the learner accepts it as with the `book:allow-dropped` risk, `docs/backlog.md:36`)
- Category: Non-functional gaps (security)
- Evidence:
  - `src/main/book-state/book-state.ts:275-278`: `remove(path)` checks only `typeof path === 'string'`, then `dropRecent` calls `keyOf(path)` → `bookKey` → `realpathSync.native(win32.resolve(path))` (`src/main/highlights/book-key.ts:19-27`). Any string reaches the file system synchronously in main. A UNC path (`\\host\share\x.pdf`) makes Windows open an SMB connection: a network request from main that `session.webRequest` doesn't see, and a slow share blocks main (the window freezes).
  - `book-state.ts:234-243` with `:110-121`: `setDirection` type-checks `bookKey`, then calls `enqueue(bookKey, …)`, which stores the string in the `chains` map before the `not-loaded` refusal. The map is never pruned, so each unknown key of any length stays in main's memory until quit. F-021 AC-3 says "nothing changes".
  - `CLAUDE.md` baseline: "Main validates every IPC argument (type, path, size) before using it". The other v0.3 channels do this first: `library.ts:112-116` (allow-list lookup, no disk access), `:204-210` (`folderKey` has no realpath), `book-state.ts:155-165` (`checkBookIdentity` and `access.isAllowed` before `keyOf`).
  - Tests: `F021_AC3_setDirectionCheckTable` (`book-state.test.ts:517`) only uses 32-character keys; `F012_AC4_badCallsRejectNothingChanges` (`e2e/book-state.spec.ts:306`) only sends a number to `removeRecent`.
- Why it matters: a compromised page could make main contact a remote host (which also leaks the Windows login hash over SMB) or freeze it, and could grow main's memory with no limit. The renderer must be compromised first, so the risk is low. It is the same class of gap as v0.2's blocker (size not checked), and a page-reachable path into the file system that the library deliberately avoids.
- Suggestion: one fast-lane item, failing unit tests first. `remove` accepts only a string exactly equal to a `recentBooks` path (the renderer sends back paths it got from `recent`), otherwise it rejects as `"path" (not-listed)` before any key is computed. `setDirection` checks `/^[0-9a-f]{32}$/` and `entries.has(bookKey)` before `enqueue`. Add a UNC path row and a 100,000-character key row to the two tests, and assert that the `realpath` spy isn't called and `chains` doesn't grow.
- Effort: S

### 2. `contents-panel.spec.ts` never checks the request log (criterion 12 unproven for F-013)
- Severity: blocker (**release-blocking**: the exit criterion's own test is missing for one feature)
- Category: Test gaps
- Evidence: `docs/releases/v0.3.md:201-202` ("every v0.3 e2e spec ends by checking the request log shows 0 blocked requests") and `:236` (criterion 12, "every v0.3 e2e spec"). `e2e/contents-panel.spec.ts` imports neither `requests` nor `expectBlocked` (`:1-39`) and has no request-log call. `helpers/launch.ts:119-123` `close()` doesn't check it either. Every other v0.3 spec does: `library*.spec.ts`, `book-state`, `recent`, `direction-per-book` (`expectBlocked`), and `search.spec.ts:485`. `code-review-F-013.md` and `F-013-plan.md` don't mention it.
- Why it matters: F-013 is the v0.3 feature that handles a web address (the "Website" outline entry through F-025's confirmation, AC-4). That is the one place a v0.3 change could cause a network request. Its spec is the only one that doesn't prove there was none.
- Suggestion: test-only fast-lane item. Add `await expectBlocked(launched.app)` at the end of each `contents-panel` test, or once in its `afterEach` before `close()`. At least `F013_AC4_brokenEntryDisabledAndWebEntryAsksFirst` must have it. Optional: make `check-ac`, or a small script, fail on a v0.3+ e2e spec with no request-log call.
- Effort: S

### 3. E2 and E6 are unproven on current `main`: F-014's slow test has never run, and the 30 s estimate was never measured
- Severity: should (becomes release-blocking if the gate's slow run fails E2)
- Category: Non-functional gaps (memory, performance)
- Evidence:
  - The spec's test plan asks the planner to measure one full search of `javabook.pdf` first (`docs/features/F-014-search.md:142-143`). `docs/plans/F-014-plan.md` has no spike or measurement: I searched it for "spike", "measured", "30 s" and "MB", and the only hit is an unrelated decision at `:9`.
  - `F014_AC4_javabookFullCountMemoryAndSecondSearch @slow` (`e2e/search.spec.ts:489`) "runs at the release gate" (`code-review-F-014.md`, round 1 AC table). The v0.2 gate (commit 897529a) ran before F-014 and batch-3 merged.
  - F-014 changed the page-kind cache that F-008/F-009 depend on (`pdf-api.ts:375-382`) and added a layer between the highlight and text layers. Its review ran `search`, `text-highlighter`, `contents-panel` and `smooth-paging`, but not `area-highlighter`, `highlight-geometry` or `highlight-themes`.
  - E6 ("v0.1b and v0.2 still pass") can't be fully met while `highlight-memory.spec.ts` is an accepted known limit (`docs/releases/v0.2.md:291-301`). `v0.3.md` doesn't mention it.
- Why it matters: E2 (under 1 GB while searching javabook, with spreads pre-rendered) shares the ~60–100 MB headroom that criterion 2 left at v0.1b. A failure found only at the gate means a learner decision then, not now.
- Suggestion: at the gate, run the full suite, then `BOOK_READER_FULL=1` (with `F014_AC4_*@slow`, `F011_AC2_workingSetBelow1GB…`, `F024_AC3/AC4`), one team at a time. Record the search peak and time in `docs/releases/v0.3.md`. Add one line to `v0.3.md` saying that E6 carries v0.2's known limit (`highlight-memory.spec.ts` is expected to fail).
- Effort: S

### 4. Earlier specs that v0.3 changed weren't updated at Gate 2 (spec drift)
- Severity: should
- Category: Spec and code drift
- Evidence: `docs/releases/v0.3.md:263-273` lists the changes. The code and tests follow them, but some spec text doesn't:
  - `docs/features/F-022-settings-screen.md:43-46`: AC-4 still says "opening `rtl.pdf` again gives right to left". The test now expects left to right (`e2e/settings.spec.ts:258-262`, as F-021 AC-2 requires).
  - `F-022:63` still says `directionForBook(hint, defaultDirection)`. The code has three arguments (`lib/direction.ts:4`).
  - `docs/features/F-010-highlights-panel.md:89` still says `open: boolean`. F-013 replaced it with `sidePanel`.
  - F-001 AC-6 (`:53`) and F-004 (`:122`) were updated.
  - Also `app-events.test.ts:346` is named `F014_AC5_…`, and F-014 has no AC-5 (in the backlog, `:67`).
- Why it matters: the spec is the source of truth (`CLAUDE.md`). A later planner reading F-022 AC-4 would "fix" the code back, or report a false conflict.
- Suggestion: the main session updates the three passages, quoting the release doc as the reason. No decision is needed, because the learner accepted these changes at Gate 1.
- Effort: S

### 5. The Out items of F-011, F-012, F-013 and F-021 never reached the backlog (F-008/F-009's are still missing: still open since 2026-11-22)
- Severity: should
- Category: Requirement gaps
- Evidence:
  - `docs/releases/v0.3.md:203` ("each spec's Out items go to `docs/backlog.md` when the spec is `ready`"). I searched `docs/backlog.md` for "watch", "metadata", "sort", "zoom", "outline", "forget", "keyboard" and "Alt". Only F-014's Out items (`:28-30`) and F-010's line (`:25`) are there.
  - Missing:
    - F-011 `:26-27`: live folder watching; sorting, filtering or searching the library; PDF metadata titles; progress on "All books" cards; deleting or renaming files.
    - F-012 `:26`: per-book zoom; reading-time or "last read" display. The release doc calls per-book zoom "Deferred … stays in the backlog" (`v0.3.md:254-255`), but no such line exists.
    - F-013 `:25-26`: contents for books without an outline; remembering the panel state.
    - F-021 `:25`, `:27`: a "forget saved direction" control; setting a direction from the library.
  - v0.2's finding 4 (keyboard-only highlighting and the other F-008/F-009 Out items) is still not in the backlog.
- Why it matters: v0.4/v0.5 planning and the learner's "what next" choices read the backlog. Per-book zoom and library sorting are the next things a daily reader will ask for, and they exist only inside finished specs.
- Suggestion: add about 12 untagged lines under Features, with the spec as source. Add one step to the main session's "done (review)" routine: "copy the spec's Out items to the backlog if missing".
- Effort: S

### 6. Showing the library recovers a damaged Recent book's state file, so its toast appears at an unrelated moment
- Severity: should
- Category: UX gaps
- Evidence: `book-state.ts:253-262`: `recentOne` → `entryOf` → `file.load()` for every Recent book on each `library:scan`. F-000's load keeps a damaged file aside and notifies `recovered` (`storage/storage.ts:238-244`). F-012's toast text is "…It was kept aside and the book opens at the first page." (`F-012:96`). F-012 AC-4 specifies this only "when its book opens", and its e2e (`F012_AC4_damagedFileKeptAsideToastPageOne`) opens the book directly.
- Why it matters: a reader who starts the app (library shown) sees a toast about a book they didn't open. No data is lost: the file is kept aside, never deleted.
- Suggestion: either read Recent positions without the recovering load (a read-only peek that returns page 1 for an unreadable file), or accept the behaviour and add it to F-012's edge cases. Learner decision at the click-through.
- Effort: S

## Also noticed
- No single E1 test. The pieces are covered (`F012_AC1_everyRouteOpensAtTheSavedPage` via the Library button and cards, `F011_AC1_libraryReturnsAfterRestart`), but the flow `Ctrl+L` → card → page 120 after a relaunch isn't one test.
- F-014's review leftovers are open (`backlog.md:67`). The flaky `F014_AC2_marksMatchTextRangeAndScrollAndThemes` (1 in 18) may fail the gate run. Closing the search box drops focus to `body`. The "stopped" state hides the count.
- The highlights panel's load-failure state was set "fast lane after F-013 merges" (`backlog.md:58`). F-013 has merged, and the item is still open.
- Backlog lines tagged to finished features and still open, but already answered: `:38` and `:39` (measured at the v0.2 gate, `v0.2.md:291-301`), and `:53` (covers out of view: `library-card.tsx:63-70` now drops the image). Mark them done or delete them. (Still open since 2026-11-22, in part.)
- `backlog.md:62` ("every rescan drops covers … can shimmer forever", v0.3 polish) is still open. Check it at the click-through.
- Spec front matter: F-011 says `status: done` (set in commit f021d55 with the review), while F-012, F-013, F-014 and F-021 say `done (review)`. Still open since 2026-11-21.
- `docs/releases/v0.3.md:4` still says `status: draft`, its exit boxes (`:244-246`) are unticked, and `docs/agent-log.md` has no v0.3 entry. Do these at the gate.
- The batch-3 review notes (chevron colour, `outline.test.ts` comments; `backlog.md:66`) are open.

## Cross-feature check (v0.3 against v0.1b and v0.2)
No breakage found in code or tests:
- **Open flow:** F-026's reopen keeps its page rule and also applies the saved direction (`F012_AC1_reopenRouteKeepsLastBookPageButStillLoadsBookState`, `F022_AC4` relaunch part, `F021_AC1_relaunchReopensRtl`). F-001 AC-6's changed wording matches `book-opener` tests.
- **Library over a book:** `Ctrl+Shift+H`, `Ctrl+Shift+C`, `Ctrl+F` and `F3` return early (`app-events.ts:85-116`). `Escape` closes the library only when nothing else used the press (`:117-128`). `Ctrl+O` still works (`:129-134`).
- **Saving:** per-book files ride on F-026's accepted `lastBook` patches only (`src/main/index.ts:231-237`, path-checked by `lastBookPathCheck`). `libraryFolders` and `recentBooks` aren't renderer-writable (`F011_AC5_libraryFoldersNotWritableByThePage`, `F012_AC1_recentBooksIsNotWritableOrVisible`). Covers are written atomically, under names main builds.
- **Logs (E5, D10):** every v0.3 log call in `src/main/library`, `book-state`, `pdf/`, `features/{library,search,contents-panel,open-book,book-spread}` holds counts, error names, page numbers, 8-character keys or file names only.
- **Toolbar at 640 × 480:** checked with the library (`F011_AC3_toolbarOneRowAt640x480`), the contents panel (`F013_AC1_…WithPanel`) and search (`F014_AC3_boxFitsAt640x480`).

## Exit criteria → tests (to be confirmed by the release-gate run on current `main`)

| # | Criterion | Proven by | Status |
|---|---|---|---|
| 1 | Cover painted within 3 s, also from a card | `F011_AC3_clickAndEnterOpenABookFromTheLibrary` (3000 ms waits, `library-open.spec.ts:37-66`), F-024 AC-5 | test exists |
| 2 | javabook page 1200 < 1 s, < 1 GB | `F024_AC4` (`@slow`) | pending gate run |
| 5 | RTL `←` forward, also when saved RTL | `F021_AC1_toggleSavesFileReopenByDialogAndCard` (`direction-per-book.spec.ts:69-73`) | test exists |
| 12 | No network requests | All v0.3 specs **except `contents-panel.spec.ts`** | **gap (finding 2)** |
| E1 | Daily flow with relaunch | `F011_AC1_*`, `F011_AC3_*`, `F012_AC1_everyRouteOpensAtTheSavedPage` | test exists (in pieces) |
| E2 | Covers and search < 1 GB, paging pre-rendered | `F011_AC2_workingSetBelow1GBWhileAllCoversAreMade @slow` (passed in the v0.2 slow run), `F014_AC4_javabookSmoothAndCancels`, `F014_AC4_…MemoryAndSecondSearch @slow` | **pending**: F-014's slow test has never run (finding 3) |
| E3 | Renderer reads only chosen PDFs | `F011_AC5_*` (unit table, junction, bad calls) | test exists; see finding 1 for book-state channels |
| E4 | Damaged per-book file costs only its position | `F012_AC4_damagedFileKeptAsideToastPageOne`, `_newerVersionUsesPageNeverWrites` | test exists |
| E5 | No text, titles, queries or paths in logs | `F011_AC5_mainLogHoldsNoFolderOrBookPath`, `F013_AC4_mainLogHasNoOutlineTitles`, `F014_AC3_noMatchScannedNoBookLimitsAndLogs` | test exists |
| E6 | v0.1b and v0.2 still pass | full suite + `BOOK_READER_FULL=1` | **pending**; carries v0.2's known limit (finding 3) |

## Decisions (recommendations; the learner decides)

| # | Finding | Release-blocking? | Recommendation |
|---|---|---|---|
| 1 | Book-state channels use page strings before checking them | **Yes** (security rule) | Fast lane now (failing tests first), or the learner accepts it in writing like `book:allow-dropped` |
| 2 | `contents-panel.spec.ts` has no request-log check | **Yes** (criterion 12's test) | Fast lane now, test-only |
| 3 | F-014 slow test and 30 s never measured; E6 known limit | No (yes if the slow run fails) | Run at the gate, record numbers, note the known limit in `v0.3.md` |
| 4 | F-022 AC-4, F-022 `directionForBook`, F-010 `open` not updated | No | Main session edits the three passages |
| 5 | v0.3 (and v0.2) Out items missing from the backlog | No | Add the lines; add a "copy Out items" step at done (review) |
| 6 | Library show recovers damaged Recent files (toast) | No | Decide at the click-through |

Release verdict: **ready to close once findings 1 and 2 are fixed (or 1 is explicitly accepted), and the full suite plus the slow run pass on current `main` with v0.2's known limit.** Findings 3–6 are measurement, docs and polish.
