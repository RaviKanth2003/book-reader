# Product-owner decisions: v0.11 "Study" (Gate 1)

2026-12-20, product-owner agent (Fable), in the learner's place. Inputs: the five draft specs
(F-047 to F-051, commit 12366a9), their round-1 spec reviews (`spec-review-F-047.md` to
`-F-051.md`, commit 9d22d9e), the planner's, the advisor's and the code-reviewer's advice (asked
for in the draft report, relayed by the main session), and the learner's words of 2026-12-20:
"yes draft v0.11 specs too", with v0.11 placed and ordered in `ROADMAP.md`.

No decision here changes a ROADMAP decision (D1-D20), a hard rule or product-spec §6, and none
adds scope the learner did not ask for. Ideas beyond the request are backlog lines or proposals.

## Result

| Spec | Review verdict | Gate 1 | Status |
|---|---|---|---|
| F-047 Next and previous highlight keys | READY (2 should, 3 nice) | passes, all five findings applied | `ready` |
| F-048 Highlights panel by chapter and colour | NEEDS CHANGES (1 blocker) | passes after the changes below | `ready` |
| F-049 Search result list with snippets | NEEDS CHANGES (1 blocker) | passes after the changes below | `ready` |
| F-050 Notebook, step 1 | READY (6 should) | passes after the changes below | `ready` |
| F-051 Notebook, step 2 | NEEDS CHANGES (2 blockers) | passes after the changes below | `ready` |

Every blocker was a text contradiction or an AC that could not be set up; each is fixed in the
spec by a decision below, so no second review round was needed to decide them. The spec-reviewer
may read the five again before the first build; a new blocker puts that spec back to `draft`.

Gate 1 checklist (`docs/process.md` §4), re-checked on the changed texts: user story, Given/When/
Then with observable results, no vague words, states, edge cases, both directions, storage rules
(nothing is saved by any of the five; F-050 reads read-only), keys against the Input map (`J`,
`K`, `Ctrl+F` on the Notebook tab, `Escape` steps), D16 page numbers, Out lists, test tables,
dependencies (`ready` or `done`; inside v0.11 the chain F-047 → F-048, F-050 → F-051), open
questions empty.

## Questions answered by the learner

| # | Question | Recommended | Holds the build? |
|---|---|---|---|
| L1 | D5's trade-off cell says "No queries across books (not needed yet)". The Notebook you asked for reads every book's highlights file each time it is shown (read-only, no index, no database). May that cell gain: "The Notebook (F-050) reads every highlights file read-only when shown; still no index"? | Yes | No. **Answered 2026-12-20: "ok".** The line is in D5's trade-off cell in `ROADMAP.md`; F-050 Decisions 1 and its Open questions are closed. |

Proposals, not built (say so if you want one): next/previous **bookmark** keys; bookmarks as rows
in the Notebook; "Export highlights of all books at once" as a Notebook button.

## Advice taken

| From | Advice | Decision | Why |
|---|---|---|---|
| planner | Each feature fits one run; F-050 is the tightest | Kept the five as they are; F-050 trimmed to 7 ACs | No further split needed |
| planner | `lib/panel-window.ts` is touched by F-048, F-049, F-050 | Each adds its own function; `visibleRange` is never edited | Lets Team B's F-050 run beside Team A |
| planner | F-050 can start right after F-040 merges, on a second team | Accepted; in the ROADMAP build order | Its shared files are new blocks only |
| planner | Caps are sensible; they apply after parsing, so file size bounds memory | Kept 20,000 rows / 600 characters / 5,000,000 characters; added "a file over 16 MB is not parsed" | Closes the one unbounded part |
| planner | Cut snippets in the runner while the page text and `map` are in memory; `getText` must change | F-049: `normalizeText` gains `display`; `getText` returns `{ text, display }` | One extraction per page, the page's own letter case |
| advisor | Notebook on the Library is right; tabs replace the heading and stay pinned | Accepted in F-050 | The tabs are the heading; always reachable while scrolling |
| advisor | A quiet "All books' notes" link in the highlights panel | Backlog, fast lane after F-048 and F-050 merge | It is a Team B change in Team A's panel file; not asked for by the learner, small enough for the fast lane |
| advisor | Result list in the dock is right; coming back shows the same row with the current match marked | Accepted in F-049 AC-6 | A study loop between Highlights and results |
| advisor | Show the match count on the list button | In the button's name and tooltip, no badge | The box shows the count right beside the button; a second number is noise (calm) |
| code-reviewer | Allow rule points 1-6 (exact strings, latest answer only, path checks, allow-only open, `fromPage`, no-argument load, caps before sending, logs without text) | All six written into F-051 "The allow rule" and F-050 AC-4 | Safe as drafted only with them stated |
| code-reviewer | `isAbsoluteBookPath` accepts network share paths; recommend skipping them | F-050/F-051: a share path is never checked or opened from the Notebook unless the Library scan or Recent already holds that string; badge `Network drive` | Browsing notes must not contact a network host (D1); a reader with books on a share still opens them the usual way |
| code-reviewer | Recent has the same risk today | Backlog line "needs a decision" | Outside v0.11's scope; no hard-rule wording changes, so no learner question now |

## F-047

| # | Question or finding | Decision | Reason |
|---|---|---|---|
| Q1 | Which keys | `J` next, `K` previous | Single letters like the other highlight keys, side by side, free |
| Q2 | Does a walk fill Back | Yes, one entry per change of spread | F-037's one rule for every jump |
| Q3 | Buttons too | No; F-048 shows the keys in the panel | The indicator row is full after v0.9 |
| Q4 | Follow the colour filter | No | A hidden filter would make the keys look broken |
| Q5 | Toast texts | As drafted | Plain and friendly |
| R1 | A pair selected by its second part | Any part of a row counts as that row; unit line and AC-4 case added | Else the step could go backwards |
| R2 | Order with the panel closed | One always-on row source; geometries known at the press, unrotated otherwise | Same rule as the panel's first paint; the planner does not have to choose |
| R3 | Toast stacking | The three toasts share one notice group (ADV-01's rule) | An existing mechanism |
| R4 | "Any keyboard layout" is wrong | Reworded: same layout limit as the other letter keys | True statement; no behaviour change |
| R5 | `enabled` can't tell loading from none | Context gains `highlightStatus` | AC-7 needs both |

## F-048

| # | Question or finding | Decision | Reason |
|---|---|---|---|
| Q1 | Grouping always on | Yes | No setting to find |
| Q2 | Sticky or collapsible headers | Neither in v0.11 (backlog) | Costly over a windowed list; rows show their page |
| Q3 | Remember the filter | While the book is open only | A forgotten filter hides highlights |
| Q4 | Group by colour too | No, filter only | The filter gives "my pink ones, by chapter" |
| Q5 | Rows before the first chapter | No header | They are the front pages |
| Q6 | Several colours at once | Yes | Costs nothing, real study need |
| R1 (blocker) | Keys hint "line or tooltip", two spellings | One visible line under the colour row: `J / K: next / previous highlight`; same text in F-047 | Testable, and findable by a reader |
| R2 | Recolour focus not observable | AC-4 says where the focus is in both cases | Testable |
| R3 | AC-1 offset sentence asserts nothing | Removed (labels are covered by the row text in AC-1) | `outline.pdf` has labels, so F-040's offset does not apply to it |
| R4 | Tab order | export, close, colours, list | F-010's order as built |
| R5 | Header in the no-match state | `Highlights (0 of 5)` | Stated |
| R6 | Heading semantics | `role="heading"`, `aria-level="3"`, not arrow-key stops | Stated |

## F-049

| # | Question or finding | Decision | Reason |
|---|---|---|---|
| Q1 | Where the list lives | The dock | Does not cover the page the matches are on (advisor agreed) |
| Q2 | A key | None | Fewer keys |
| Q3 / R1 (blocker) | Is the list remembered | Yes, for the session: `listOpen` is not reset by the box or a new book; never opens on a first search; AC-3 tests both ways | Readers who like the list keep it; the others never see it |
| Q4 | Snippet size | 30 before, 60 after, 180 in all, `…` inside the cut side | Two lines in the panel |
| Q5 | Row per match or per page | Per match | The list's count equals the box's |
| R2 | AC-1 row count | Exactly 1 row, `Search results (1)`, `1 of 1` | A real number |
| R3 | Sampling may miss the running state | All five samples while the spinner shows, two different counts | Else the test proves nothing |
| R4 | Original text for snippets | See planner advice | Settled before the build |
| R5 | Panel keys, `Home`/`End` | Added to AC-6 | Stated |
| R6 | Where `…` lives | Inside `before`/`after`, counted | Stated |
| R7 | "Refits once" | `renderedPages()` unchanged | Observable |
| R8 | Memory sample | `@slow`, runs alone | The one-full-e2e rule |

## F-050

| # | Question or finding | Decision | Reason |
|---|---|---|---|
| Q1 | D5 wording | Learner: "ok" (2026-12-20); the line is in D5 | Only the learner changes a decision row |
| Q2 | Where the Notebook lives | Tabs on the Library, in the heading's place, pinned; no key | Advisor |
| Q3 | Order inside a book | Page order | Reads like study notes |
| Q4 | Page numbers | PDF numbers with F-040's offset | No PDF is opened to draw the list |
| Q5 | Missing books | Listed with `Missing` | They are the reader's notes (D4) |
| Q6 | Changing data | Read-only | Editing without the book open needs its own rules |
| Q7 | Caps | As advised by the planner | See above |
| R1 | Eight ACs | Seven: IPC part into AC-4, look and logs into AC-6 | The template's limit |
| R2 | `schemaVersion` 0 | In the rules: a lower version counts as unreadable; singular and plural line | The rule and the AC now agree |
| R3 | Where the title comes from | Main reads `titles.json` with `peek`; AC-1 says no title is cached | Stated |
| R4 | 2,000-file cap | Newest 2,000 by modification time, `filesLeftOut`, `Some books were left out.`, unit test | One rule |
| R5 | `exists` can stall | 8 checks at a time, 1 s each; share paths never checked | Bounded |
| R6 | "Advice needed" references | Replaced by the answers | Settled |
| R7 | D5 | L1 | |
| R8 | "Always starts on Books" | "After an app start" | Agrees with F-051 |
| R9 | A pair with an offset | AC-2: `ii–1 · pages 2–3` | F-040's rule gives roman front pages, not `0` |
| R10 | Row heights | Header 48 px, row 76 px | Unit-testable window |

## F-051

| # | Question or finding | Decision | Reason |
|---|---|---|---|
| Q1 | Keep the page I was reading | Yes, as a Back entry | Looking up a note must not cost my place |
| Q2 | `Ctrl+F` on the Notebook | Focuses the filter box | The key for "find" |
| Q3 | Remember tab and filter | For the session | Study is a loop |
| Q4 | Mark matched words | Not in v0.11 | The match may sit outside the two lines shown |
| Q5 | Title match keeps all rows | Yes | Typing a book's name shows its notes |
| Q6 | A Missing row | Toast pointing to "Relocate book…" | F-030 decision 1 |
| R1 (blocker) | "Default 200%" does not exist | Zoom clause removed; the reveal is F-010's, proven by F-010 AC-2 | A book opens at `defaultZoom` |
| R2 (blocker) | Deleted-highlight case contradicts the reload | The test removes the highlight from the file while the Notebook is shown, then clicks | Can be set up |
| R3 | `Ctrl+F` changes F-011 AC-3 | Books tab: opens nothing, as today; Notebook tab: the filter box; F-011 AC-3 in the Gate 2 list | Stated in AC-2 |
| R4 | `Escape` in the filter box | Non-empty: clears; empty: the Library's `Escape` | Keeps F-011's way back to the book |
| R5 | Unnamed word | Taken from `HIGHLIGHT_TEXT.S4`; exactly 1 row | Named |
| R6 | Share paths | See code-reviewer advice | D1 |
| R7 | "Same document object" | The opener's open count in the test hook | Observable |
| R8 | `.pdf` matches every row | File name is matched without `.pdf` | Stated, with a test line |

## Build order

| Team | Order | Why |
|---|---|---|
| B | F-050 right after F-040 merges; F-051 when F-050, all of v0.9 and F-041 are in `main` | F-050 adds only new blocks; F-051 needs F-037 and shares `lib/input-map.ts` |
| A | F-047 → F-048 → F-049, after v0.9 and Team A's v0.10 features | Shared `lib/highlight-order.ts`, the panel, the dock |

## Backlog lines added
- Recent books on a network share: the stat when the Library draws (needs a decision).
- "All books' notes" link in the highlights panel (fast lane after F-048 and F-050).

## F-050 Gate 2 (product acceptance, 2026-12-21)

**Accept.** Merged as `2bf39ac`. One proof is still owed (AC-7's slow e2e, below).

| Checked | Result |
|---|---|
| User story (one place that lists every book's highlights and notes, grouped by book, without opening each book) | Met: AC-1 to AC-6 each have a passing e2e and unit tests (`check-ac F-050` 7/7). The list is read-only, fresh on every visit, lists Missing books, and looking changes no file (AC-4 hashes the data folder) |
| Code review | `code-review-F-050.md` round 2: APPROVED, 0 blocking, 1 non-blocking (AC-1 wording: decided below). Round 1's three blockers are fixed: two wrong tests, and a real one, a `//nas/…` share path was checked |
| Tests | Unit 1337/1337; 72/72 e2e over notebook, library, recent, library-open, highlights-data, page-offset and back-after-jump |
| Not run | **AC-7's `@slow` e2e, `e2e/notebook-many.spec.ts`**, in neither review round: the time, mounted-count, memory and 25,000-row claims rest on the unit caps tests alone. **The full e2e**: skipped by the learner at this merge; a stopped partial run showed 2 failures in its first ~55 tests, names not recorded, so it is not known whether F-050 caused them. Both run on `main` next session, one at a time (backlog) |
| Click-through | Not walked yet. Two F-050 lines added to `docs/click-through.md` (v0.11); not a condition of this acceptance, as for earlier features |
| Rules kept | D1 (no share is contacted because the reader looked at the Notebook, in every slash form), D4 (orphaned highlights are listed, never deleted), D5 (files read each time, no index; nothing saved), D10 (the log holds counts only), IPC baseline (`notebook:load` takes no argument and checks `fromPage`) |

Why Accept with a proof owed: what the reader asked for is built and proven for ordinary data
(real highlight files are kilobytes). AC-7 is about 15,000 rows and more; its caps are unit-proven
and its measuring test must run alone, which the learner's skipped run did not allow today. If it
fails, F-050 is reopened as a fix before F-051 starts (F-051 AC-7 uses the same 15,000 rows).

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | Review round 2, finding 1: AC-1 said "no title is cached for either, so the names are the file names"; the tests expect `Outline`, `Highlight text` | **Fix the spec, no code change** (Decision 13): AC-1's group names follow the Book title rule; file names only for a book the Library never showed | The wording was mine at Gate 1 (R3) and wrong about the test world: any book in the grid gets its title cached by F-027. The reader should see the same name in the Notebook as on the card. Not a rule changed by accident: the Book title rule was already in the spec |
| 2 | Plan Spec problem 1: `NotebookBook.pageCount` | Accepted; in the interface (Decision 10) | F-040's page text cannot be built without it |
| 3 | Plan Spec problems 2 and 3: unreadable or empty | Accepted as proposed (Decision 11): no valid highlight → skipped silently, whatever its `book`; valid highlights with no valid `book`, or a file that can't be read → unreadable | "Couldn't be read" should mean "notes of yours are not shown". A file with nothing in it loses the reader nothing; counting it would be a false alarm |
| 4 | Plan Spec problem 4: a book whose rows were all cut by a cap | Left out of `books`; `truncated` reports it (Decision 12) | An empty group would look like a fault |
| 5 | Plan Spec problem 5: test switches in the renderer only | Accepted (Decision 14) | Main gets no test code; the handler's checks are unit-tested |
| 6 | Plan Spec problem 6 and the pinned row: the `Library` heading kept, visually hidden; the whole header row pinned | Accepted (Decision 16) | Focus over a book and F-011's tests stay as they were; screen readers still get a heading. The buttons staying in view with the tabs is calmer than a row that splits on scroll |
| 7 | No `highlights\` folder | The empty list (Decision 15) | A fresh install has no folder; "No highlights yet" is the truth, an error is not |
| 8 | Review findings 5 (main imports renderer `lib/`) and 6 (a cut-off check keeps running) | Backlog: fast lane after F-048, and unassigned low | Neither changes what the reader sees |

**Older specs brought up to date (job 6).** No rule changed by accident; each note says "changed by F-050, 2026-12-21".

| Spec | What now reads true |
|---|---|
| F-011 Library | The heading is the `Books \| Notebook` tab list, pinned with the header buttons; `Rescan` hidden on Notebook; the hidden `Library` heading kept; `Books` after every start |
| F-007 Highlight data | One more reader of `highlights\`, read-only (`peek`, or the open book's loaded entry); damaged-file handling unchanged |
| F-012 Reading progress | `books\<key>.json` read read-only for `pageOffset`; the `Missing` badge and path check reused |
| F-027 Book titles | `titles.json` read read-only by main for the group names; same sensible-title rule |
| F-023 | The three files are read with `storage.peek`, as `recentOne` does; the log line holds counts |
| F-031 Backup and restore | Nothing to back up; the exact-name rule is shared |
| F-001 Open a book | The test hook list names the four Notebook entries |
| F-051 Notebook, step 2 (ready, not built) | Allow rule 3 uses F-050's share test (any mix of `\` and `/`); AC group titles follow the Book title rule; hook names as built |
| F-040, F-030, F-048, F-049 | Checked, nothing to change: F-040's offset form is used as written; relocate keeps the old key's file aside and the book is listed once (AC-3); `visibleRange` and F-048's function are untouched |

**For the learner (nothing to decide):** `CLAUDE.md` Architecture can name `src/main/notebook/`
(the spec's Gate 2 list; only you edit that file). Next session: the full e2e on `main`, then
`notebook-many.spec.ts` alone.

## F-047 Gate 2 (product acceptance, 2026-12-25)

**Accept.** Merged as `9a9b8bf`, built in `main`. No condition is open. The full e2e suite has not
run on this code, and that is not a condition of this acceptance: since 2026-12-25 the learner says
when the full suite runs, after several features have merged (`CLAUDE.md`, Commands), and before
it the suite must already hold the tests of every new feature. F-047's tests are in the suites:
`e2e/highlight-keys.spec.ts` (9 tests) and the unit tables. A failure in that later run that names
the highlight keys, the row order or the highlights panel is a bug to fix then.

| Checked | Result |
|---|---|
| User story (one key to the next highlight, one to the previous, each left selected, in reading order, without opening the panel) | Met: AC-1 to AC-7 each have a passing test (`check-ac F-047`, 7 of 7). AC-1 and AC-2 walk the book both ways with the end toasts; AC-4 proves the selection is usable at once (`3`, `N`, `Delete`) and a cross-page pair is one stop; AC-6 Back after a step, the reveal at 200% and the panel closed; AC-5 page order right to left |
| Code review | `code-review-F-047.md`: approved in round 2, 0 blocking, 2 non-blocking (rows 2 and 3). Round 1's two blockers were missing tests, both added; no fault found in the app code. `broken-code-F-047.md`: 63 broken versions, each caught (4 after a test was strengthened) |
| Tests | On the merged code: unit 1,371, typecheck, lint, `check-pins`; related e2e 93 of 93 (all highlight specs, `back-after-jump`, bookmarks). Full e2e: not run, not a condition (above) |
| Older tests | Two older unit files gained cases (`lib/highlight-keys.test.ts`, `lib/highlight-order.test.ts`); the only lines changed are an import and the shared context, which gained the new `highlightStatus` field. No assertion loosened; the builder's commit changes no test file |
| Click-through | Not walked. Two F-047 lines added to `docs/click-through.md` (v0.11); not a condition, as for earlier features |
| Rules kept | No IPC, no saved data, no token, no button (a read-only highlights file is byte-identical after stepping, AC-6); D10 (no highlight text, note or title in the log, AC-7); D16 (page order by page number, not mirrored) |

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | After a failed highlights load the status is `none`, so `J`/`K` say `This book has no highlights yet.` (review note; planner's spec problem 3) | **Accepted as built** (spec, Decision 8). **Backlog, unassigned, low:** a true message for a failed load | The keys say what the reader already sees: the page shows no highlights and the panel is empty. The untrue part is F-007's silent failed load (its "Data" step 3: one log line, status `none`), which F-047 did not change; a fix belongs there, for the page, the panel and the keys together. It is rare (the IPC call itself fails; unreadable files have their own notices) and nothing is lost or written |
| 2 | No test asserts the panel's order on a rotated page that is not drawn yet (review finding 1) | **Agreed; backlog, fast lane, tests only** | The code is right today and no AC states it, so it does not hold acceptance. But the spec's promise is that the panel and the keys "can never disagree", and F-048 changes the panel's rows next: the assertion should exist before or with F-048 |
| 3 | The book-loading guard in `step-highlight.ts:27` can be removed with every test passing (review finding 2) | **Agreed; backlog, fast lane, tests only** (same line as row 2) | AC-7's "highlights still loading" is tested; this second guard (a book still opening) is one unit case |
| 4 | Planner's spec problems 1 and 2: no `docs/releases/v0.11.md`; ROADMAP named Team A and Team B for F-047 | **No release doc now** (it is written at the release gate, as for earlier releases); **ROADMAP fixed**: Team B built F-047, and F-048 and F-049 follow on Team B as the schedule table says. F-048's and F-049's build-order lines say the same | The schedule table (learner, 2026-12-25) is the newer word; the checklist lines and the paragraph under v0.11 were older |

**Older specs brought up to date (job 6).** No rule changed by accident. Each note says "changed by
F-047, 2026-12-25".

| Spec | What now reads true |
|---|---|
| F-047 | `done (review)`; Gate 2 line; Decision 8; the Gate 2 list marked done |
| F-004 Navigation | Input map: the `J` and `K` rows |
| `docs/releases/v0.2.md` | "Input map additions": the `J` and `K` rows |
| F-010 Highlights panel | The panel's order is also the order of `J`/`K`; one always-on row source reads the geometries from the highlights load on |
| F-039 Bookmarks | Out line "Next/previous bookmark keys" points at the backlog line; its acceptance's full-e2e condition now waits for the learner's next full run (also in `po-decisions-v0.9.md` and ROADMAP) |
| F-048, F-049 | Build-order line: Team B |
| F-008, F-016, F-029, F-037 | Checked, nothing to change: the keys reuse selection, colours, the pair rule and the `'highlight'` jump source as written |

**Backlog lines added:** the two tests of rows 2 and 3 (one fast-lane line) and the failed-load
message (row 1). The spec's Out items were already a line (2026-12-20).

**For the learner (nothing to decide).** Before your next full e2e run: `e2e/highlight-keys.spec.ts`
is in the suite; the fast-lane line above adds one more assertion to it.

## F-048 questions during the build (2026-12-25)

| # | Question (from) | Decision | Reason |
|---|---|---|---|
| 1 | AC-2 says `java precisely.pdf` has 1 outline entry and so no chapter level; F-038 and the file say it has chapters from page 4, on the level below. Should the wording be corrected? (tester) | **Yes, corrected; no rule changed.** AC-2 now says the book has chapters by F-038's rule (first on page 4) and that its two highlights, on pages 2 and 3, show without a header because they are before the first chapter (F-048 Decisions 5). Test-plan row and a new Decision 9 say the same | F-048 has no chapter rule of its own: it calls F-038's `chapterList`, and F-038 Decision 10 already settled that this book has chapters (the same wrong reading was once in F-038's AC-1). The committed test `F048_AC2_noChaptersLateOrFailedOutline` already puts the highlights on pages 2 and 3 and expects no header, so it stays as it is. "No chapter level at all" is still covered by `highlight-text.pdf` (e2e) and the unit test |

**Does it change the build?** No: the code and the committed tests are as the corrected wording says.

## F-049 plan decisions (2026-12-25, before the tests)

The learner's words that decide rows 5 and 6: "I want to relax with test cases which are very rare or those
gaps which are fine for me" and "honestly these are taking way too much time" (2026-12-25;
`docs/accepted-gaps.md`). No advice was asked: every point is a product choice inside the spec.

| # | Point (from the plan) | Decision | Reason |
|---|---|---|---|
| 1 | AC-6 says the search box stays open when another panel opens; below 900 px ADV-07 closes it | **Planner's default accepted.** AC-6 holds from 900 px up. Below it the old rule stays; the result list is the one panel that may be open beside the box | ADV-07 is a rule readers already have and tests already hold (`contents-panel.spec.ts`); a narrow window has no room for a box, a list and a third tool. The list must be exempt or it could never show with its own box |
| 2 | Does `Escape` in the list count as "I closed it"? | **Planner's default accepted.** `Escape` hides the list and keeps the memory; only the list button and the panel's close button change it | `Escape` is the step-back key. A reader who presses it twice from a row and one who presses it once in the box both "put search away"; the list should come back the same way for both |
| 3 | `snippetOf` needs the page's own letters | **Accepted:** `snippetOf(text, start, end, display)` | The three-argument form in AC-5 could not show the page's letter case |
| 4 | What `searchRows()` returns | **Accepted:** every match's row data while the panel is open, `[]` while closed | AC-3 compares it with the count; only 40 rows are ever drawn |
| 5 | AC-3: five samples 200 ms apart, all while the spinner shows | **Overruled (simplified).** One sample, read in the page in one step at the first moment a row exists: spinner shown, rows = count, page order. A unit test with fake progress proves the same after every progress step. The cap check (1,000 rows, count 1,000, the cap line) stays | The reader's benefit is "rows come while it searches and the list never disagrees with the count". Five timed samples prove no more than one, and they fail when the PC is fast or busy. This replaces Gate 1 row R3 |
| 6 | AC-7: memory within 20 MB of the panel-closed search; 640 × 480 in three themes | **Overruled (simplified).** No memory comparison; the 640 × 480 positions are checked in Light only. Kept: at most 40 rows mounted at top, middle and end, 76 px rows, no query or snippet in any log, box and panel don't cover each other | The list's memory is bounded by rule (1,000 snippets of at most 180 characters, under 0.5 MB) and the snippets are in memory whether or not the panel is open, so F-014 AC-4's existing memory test already runs with them. A 20 MB comparison would measure noise. Positions don't depend on the theme, and the panel adds no colour (F-014 tests the mark colour per theme). This replaces Gate 1 row R8 |
| 7 | Proposed gap "current match on the spread's other page" | **Not a gap: one assertion.** AC-2's "row whose page is already shown" click uses page 7 while [6, 7] is shown | A reader meets this on every two-page spread, so it is normal use; it costs no extra test |

**Spike checks.** Both are removed: spike 1 (does `the` run long enough for five samples) by row 5, spike 2
(working-set noise above 20 MB) by row 6. None remains. The AC-7 `@slow` test no longer has to run alone.

**The other proposed accepted gaps: all rare and harmless, none touches saved data.** They are confirmed in
`docs/accepted-gaps.md` at Gate 2, not now.

| Proposed gap | Why it may stay untested |
|---|---|
| Two panel slides at once, or reopening inside the 200 ms slide-out | A flicker; gone at the next press |
| Long page label cut with an ellipsis | Looks only; the snippet and its mark are not cut |
| Back after a row click keeps the list and the current row | The spec's stated behaviour; the next step corrects the view |
| Turned page (F-044); row order in a right-to-left book | Rows are plain text in page order; rare for this reader |
| Japanese look or fullscreen at 640 px | A slight overlap in a very small window; widening it helps |
| List under the toolbar in fullscreen | It uses F-041's shared `[data-reading] aside` rule, which F-041 tests for the other panels; AC-6 still opens the list in fullscreen |
| "Stopped" sentence and scanned-only sentence in the panel | The box shows the same sentence; the panel would only be blank |
| Cut points beside emoji or combining marks | One odd character at a snippet's edge |
| Library shown over the book | A panel left beside the library until closed |

**Files changed:** `docs/features/F-049-search-result-list.md` (AC-2, AC-3, AC-5, AC-6, AC-7, Data and
interfaces, test plan, Decisions 8-11), `docs/plans/F-049-plan.md` (spec problems, tests table, risks,
accepted gaps). The spec stays `ready`.

**For the learner:** nothing to decide.

## F-048 Gate 2 (product acceptance, 2026-12-25)

**Accept.** Merged as `052bead`. No condition is open. The full e2e suite has not run on this code,
and that is not a condition (as for F-047): the learner says when it runs. F-048's tests are in the
suites: `e2e/highlights-chapters.spec.ts` (9 tests), the unit tables, and 3 regression cases
(`F048_AC1_chapterHeadersAndJump`, `F048_AC4_listStaysTrue`, `F048_AC5_filterLifetime`).

| Checked | Result |
|---|---|
| User story (highlights under their chapters; only the colours I pick; the long flat list reads like study notes) | Met: AC-1 to AC-7 each have a passing test (`check-ac F-048`, 7 of 7). AC-1 the headers with counts and the jump from a row; AC-3 one colour, two colours, none, and the "no match" state with `Show all`; AC-4 the list stays true while highlights are recoloured, added, deleted and restored, and the page, the export, the scrubber dots and `J`/`K` still use every highlight; AC-5 the filter lasts while the book is open and saves nothing; AC-6 5,000 highlights; AC-2 books without chapters and a late or failed outline |
| Code review | `code-review-F-048.md`: approved in round 2, 0 blocking, 4 non-blocking (below). Round 1's two blockers are fixed with proof: the empty state no longer reads `Highlights (0 of 0)` with a filter on, and the swatch colours are asserted. `broken-code-F-048.md`: each rule broken once, all caught, some after a test was strengthened |
| Tests | On the merged branch: unit 1,421, F-048's own and the highlights-panel specs, regression suite 76 of 76. Full e2e: not run, not a condition (above) |
| Older tests | The builder's commits change no test file (review, both rounds) |
| Click-through | Not walked. Two F-048 lines added to `docs/click-through.md` (v0.11); not a condition, as for earlier features |
| Rules kept | No IPC, no saved data, no key, no CSS token; data folder byte-identical with a filter on (AC-5); D10 (no chapter title or highlight text in the log, AC-7); chapters are F-038's rule, colours F-016's, labels F-040's: no second rule |

**The review's non-blocking notes.** F-048's plan was written before plans had an "Accepted gaps"
section, so the notes are judged here by the rule in `docs/accepted-gaps.md` (learner, 2026-12-25:
"I want to relax with test cases which are very rare or those gaps which are fine for me").

| # | Note | Decision | Reason |
|---|---|---|---|
| 1 | No test filters an area highlight (round 2, finding 1) | **Accepted gap** | The filter takes only the colour and has no branch for the kind; a fault would need a special case written on purpose. Worst result: a wrong row in the panel; no data touched |
| 2 | "Kept while the book stays open" is tested only through `Ctrl+Shift+H` (round 2, finding 2) | **Gets a test: backlog, fast lane, tests only** | Not rare: a reader opens Contents or the Library between two looks at the highlights. F-049 changes `stores/panel-store.ts` next, the place where such a fault would come from. The code is right today, so it does not hold acceptance |
| 3 | A failed outline can leave a stale focus note (round 2, finding 3; read in the code, not reproduced) | **Accepted gap, not a backlog fix** | It is a possible small fault, not a broken rule. It needs two things at once: the outline read fails (rare; AC-2 covers what the reader sees then) and a panel row holds the focus at that moment. Worst result: on the next colour press the focus goes back to that row once; the filter is still applied, nothing is saved or lost, and the next press is normal. A fix costs a builder and a review round for a glitch the reader will most likely never meet. The list's own rule holds: if the learner meets it, it becomes a fix (the line names the fix) |
| 4 | The broken-code table has no row for the two round-1 rules (round 2, finding 4) | **Nothing to do** | Both rules have tests, and the review's "Fixed since the previous round" records that each fails on the broken version. The table is the tester's record of one run, not a rule |
| 5 | The refocus for late headers in a long list has no test (round 1, finding 3; unchanged in round 2) | **Accepted gap** | AC-2's own case is tested. The untested case needs a long list, a slow outline and the focus on a row far down, in the first moment after a book opens; worst result: the focus is lost once |

Advice: none asked for. The notes are small, the review gives the cause and the worst case of each, and
the learner's rule decides them.

**Older specs brought up to date (job 6).** No rule changed by accident. Each note says "changed by
F-048, 2026-12-25".

| Spec | What now reads true |
|---|---|
| F-048 | `done (review)`; Gate 2 line; Decision 10; the Gate 2 list marked done; built in the Team C worktree, order F-047 → F-048 kept |
| F-010 Highlights panel | Out line (grouping by chapter and a colour filter are built); a "Chapter headers and colour filter" rule block; long lists have two item heights and at most 40 mounted, headers included; `panelRows` returns the rows after the filter, `panelHeaders` is new |
| F-016 Colours and notes | Out line: filtering by colour is built; grouping by colour stays out |
| F-038 Page scrubber | `chapterList` and `chapterAt` have a second caller; one outline request per book still |
| ROADMAP | F-048 ticked with `052bead`; schedule step 2 |
| F-047, F-029, F-040, F-013, F-017 | Checked, nothing to change: `J`/`K`, the pair rule, the labels, the outline load and the export are used as written and are not filtered |

**Backlog:** one new fast-lane line (row 2). Three lines that waited for F-048 are marked free: the
"All books' notes" link, the move of shared `lib/` modules to `src/shared/`, and the 2026-11-22
panel line. The spec's Out items were already a line (2026-12-20). **Accepted gaps:** three lines
(rows 1, 3, 5), the first in that file.

**For the learner (nothing to decide).** Before your next full e2e run:
`e2e/highlights-chapters.spec.ts` is in the suite. You can move any accepted-gap line off the list
and it gets a test.

## F-049 Gate 2 (product acceptance, 2026-12-25)

**Accept.** Decided on the feature branch with `main` (F-041 included) merged in, before the merge.
The merge is the main session's and happens only if F-049's app specs and the regression suite pass
on the merged branch; this acceptance does not claim those two results. The full e2e is not a
condition: the learner approved it for right after this merge ("after 49 you can do the e2e").

| Checked | Result |
|---|---|
| User story (every match in one list, with its page and the words around it; jump to the one I mean) | Met: AC-1 to AC-7 each have a test (`check-ac`, 7 of 7). AC-1 the list shows what the count counts, the match marked in the page's own spelling; AC-2 a row click or `Enter` is one jump with Back, and the list follows `F3`; AC-3 rows arrive while the search runs, the cap line, a new query, the box and another book; AC-4 skipped, OCR and failed pages; AC-5 the snippet rule; AC-6 one dock panel, arrow keys, `Escape` back to the box; AC-7 at most 40 rows drawn, 640 × 480, nothing in the logs |
| Code review | `code-review-F-049.md`: approved in round 1, 0 blocking, 1 non-blocking (below) |
| Broken-code check | `broken-code-F-049.md`: a short run, kept short on the learner's word ("skip breaking feature. it's fine for me"). The security and data rules were broken on purpose: page text drawn as HTML had no test, one was added and catches it; the query in a log, lowercased cached text, rows of the old book, the jump, the row kept in view and the box closing the panel were all caught |
| Tests reported on the merged branch | typecheck, lint, check-pins, check-suites (82 cases), check-ac pass; unit 1,444 of 1,444. App specs and regression suite: running at the time of this decision, the main session's merge condition |
| Older tests | The builder's commits change no test file (review) |
| Click-through | Not walked. Two F-049 lines added to `docs/click-through.md` (v0.11); not a condition |
| Rules kept | No IPC, no saved data, no key, no CSS token; snippets in memory only and never in a log (D10); page text is drawn as text, never as HTML; one jump point (F-037); labels are F-040's; the dock is F-010's |

**The plan's "Accepted gaps"** (16 lines: 10 planner, 3 tester, 3 code review), judged by the rule
in `docs/accepted-gaps.md`.

| # | Case | Decision | Reason |
|---|---|---|---|
| 1 | Two slides at once; reopening during the slide-out | Accepted | A flicker that the next press ends |
| 2 | Long page label; theme change, reduced motion, accent bar and mark colour of a row | Accepted | Look only; the tokens are the shared ones other panels test |
| 3 | **Back after a row click keeps the list and the current row** | **Gets a test: backlog, fast lane, tests only** | Not rare: "jump, look, come back" is what the list is for, and AC-6 names `Alt+Left` beside the list. One more step in the AC-2 test. The code is right as reviewed, so it does not hold acceptance |
| 4 | Rows of a right-to-left book and of a turned page | Accepted | Rows are plain text in page order with `dir="auto"` (AC-5 covers Hebrew); a wrong look at worst |
| 5 | 640 px in the Japanese look or in fullscreen; the list's header under the toolbar in fullscreen | Accepted, with a click-through line | A 640 px window is rare for this reader. The fullscreen header would be met in normal use if it were wrong, but it is one look, costs a visible window to prove, and the list also closes with `Escape` and the box's button; the learner looks once |
| 6 | "Stopped" and scanned-only sentences in the panel | Accepted | The box beside the panel shows them; AC-4 tests the two common notes |
| 7 | Cut points beside emoji or combining marks | Accepted | An odd character at a snippet's edge |
| 8 | The Library over the book hides the panel | Accepted | A leftover panel that closes with one press |
| 9 | Wheel, `Ctrl+G`, `J`/`K` beside the list | Accepted | The panel has no modal rule and a page key and `F3` are tested; a single dead key would need a special case. `Alt+Left` is row 3's test |
| 10 | "Empty at once" in the running app | Accepted | The store test proves the clearing; at worst 300 ms of old rows |
| 11 | Below 900 px, `Ctrl+F` with the list remembered | Accepted | A narrow window and one extra press |
| 12 | Greek final sigma; an accent in its own text item (review finding 1) | **Accepted gap now, and a backlog fix** | The spec says the matches are F-014's, unchanged, so this is a rule changed by accident: it is not written into F-014. It is rare (Greek capitals; PDFs that store accents apart), saves nothing, and the reader can search part of the word, so it does not hold acceptance or need a test today |

Advice: none asked for. The review and the plan give the worst case of each line.

**Older specs brought up to date (job 6).** Each note says "changed by F-049, 2026-12-25".

| Spec | What now reads true |
|---|---|
| F-049 | `done (review)`; Gate 2 line; Decisions 12 and 13; the Gate 2 list marked done |
| F-014 Search | Out line (the list is built); the list button in the box and where the box sits; `Escape` in the list; `getPageText` returns `{ text, display }` and matches carry a snippet |
| `docs/releases/v0.2.md` | The `Escape` row: with focus in the results list, closes the list and returns to the box |
| F-010, F-013 | `sidePanel` has a fifth value, `'search'` |
| ROADMAP | F-049 ticked; schedule step 3; the full e2e approved for right after the merge, then F-058 |
| F-004 input map, F-037, F-039, F-040, F-041, F-020 | Checked, nothing to change: F-049 adds no key; the jump, the labels, the fullscreen rule for an open panel and the OCR words are used as written |

**Backlog:** two new lines (row 3's test, fast lane; row 12's fix, unassigned). The spec's Out items
were already a line (2026-12-20); the F-014 line now says the list is built. **Accepted gaps:**
eleven lines.

**For the learner (nothing to decide).** The full e2e runs after this merge, as you said. In the
next click-through, look once at the list in fullscreen. You can move any accepted-gap line off the
list and it gets a test.
