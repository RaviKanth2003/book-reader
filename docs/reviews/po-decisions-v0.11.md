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
