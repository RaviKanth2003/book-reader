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
