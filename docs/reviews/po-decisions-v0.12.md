# Product-owner decisions: v0.12 Beyond the app (F-055, F-056, F-057)

Date: 2026-12-25. Specs: `docs/features/F-055-export-annotated-copy.md`,
`F-056-reading-status.md`, `F-057-shelves.md`. Advice asked and taken before the review: planner,
code-reviewer, advisor (each a read-only Sonnet agent following its brief; answers came back as
messages, not files). Review: one independent spec review (Sonnet, following
`.claude/agents/spec-reviewer.md`, without the product owner's opinion; findings returned as a
message, listed below). Nothing was built, run or installed.

## Learner decisions
| # | Question | Decision (learner's words) |
|---|---|---|
| 0 | What is in v0.12? | Annotated PDF export, shelves and reading status: "Actually I am good with Annoted PDF Export, Shelves and reading status." OCR languages (drafts F-053, F-054) and printing are parked |
| 1 | May `@cantoo/pdf-lib` 2.11.1 (MIT) run inside the app? | Yes ("yes to all") |
| 2 | Product spec §6 | One line added: highlights and notes may go into an exported copy only; the book file is never written |
| 3 | Protected books | The export is refused with a friendly message |
| 4 | Should Finished set itself? | No. Reading sets itself; Finished only by hand |
| 5 | Shelf limits | At most 30 shelves, names up to 40 characters, delete with Undo |

## Advice and what was done with it
| # | From | Advice | Decision | Reason |
|---|---|---|---|---|
| A1 | code-reviewer, planner | Run the PDF work in a utility process, with a time limit and an input cap | Accept (F-055 decision 5, spike S6) | A second PDF parser on any file must not be able to freeze or crash the window that holds unsaved notes |
| A2 | code-reviewer | pdf-lib's plain strings are written unescaped: a note could inject PDF objects | Accept: hex strings for every text value; control characters removed | A real injection path into a file the reader shares |
| A3 | code-reviewer | "Same file" by path spelling misses hard links and other spellings; the dialog could also replace another library book; a planted `.tmp` could be written through | Accept: file-id compare, any known book refused, exclusive temporary file | "A book is never written" must hold for every book, not only the open one |
| A4 | code-reviewer, planner | Main has no "current book"; `snapshot` has no status; a size check misses same-size swaps | Accept: "a key loaded in this session"; snapshot gains the status; page count compared too; a same-size, same-page-count swap is an accepted edge case | Says what the code can know |
| A5 | planner | Books open up to 512 MiB; the 128 MiB export cap needs its own message; several numbers can only come from the spike | Accept: `too-large` message; spike table has a threshold and an "if it fails" for each step | No guessed numbers in the plan |
| A6 | planner | Spike gaps: page box not at 0,0, signed and form files, tolerated damage, copy size, a file near the cap, process wiring | Accept: S2, S4, S5, S6 extended; harness-made files, thrown away | No fixture has these |
| A7 | code-reviewer, planner | "A book file exists → Reading" is wrong: unmarking or shelving a never-opened book would show it as Reading | Accept: Reading = the file holds a `book` identity | The serious one; it contradicted F-057 AC-2 |
| A8 | planner | Read statuses from the book files with `peek`, not an index file; settings.json + book files for shelves, not `shelves.json` | Accept | Backup and relocate then need no change; one truth |
| A9 | code-reviewer, planner | One invalid shelf item would reset the whole settings field | Accept: lenient field, items checked one by one, bad items kept in the file | A restored or hand-edited file must not empty the list |
| A10 | code-reviewer | Setters must check read-only themselves; refuse a vanished file; serialize shelf changes; strip control and bidi characters from names | Accept | Each closes a silent failure |
| A11 | planner | F-056 and F-057 collide with F-042 and F-044 (`book-state.ts`) and F-051 (Library) | Accept: F-056 builds after all three | Those specs say "never in parallel" |
| A12 | advisor | A menu is better than two buttons; call the item "PDF copy with highlights"; spinner on the icon button; say "All 5 highlights" | Accept | A reader need not know the word "annotation" |
| A13 | advisor | Put More top-right and the check top-left; quieter filter row; hide it until there is something to filter | Accept | A new Library looks as it does today |
| A14 | advisor | One "Shelf" menu instead of a second row of pills with a button each; "New shelf…" in the card menu | Accept (F-057 decision 3) | The smaller, calmer option; same three actions |
| A15 | advisor | Clearer messages: name the file and the reason | Accept: every toast in the three specs reworded | CLAUDE.md convention |
| A16 | advisor | "Mark as not started"; right-click and `Shift+F10` on a card; the Finished mark on Recent cards | Not now: listed under Out and in the backlog | New scope the learner didn't ask for; none blocks the story |

## Review findings
| # | Spec | Finding | Decision | Reason |
|---|---|---|---|---|
| 1 | F-055 | Blocking: arrow keys in the open menu could also turn the page (input map) | Accept: key capture rule, an F-004 input-map row, AC-1 clause | Gate 1 input-map box |
| 2 | F-055 | `snapshot()` returns no status | Accept: it gains the status; `highlights.ts` in the Files list | Matches the code |
| 3 | F-055 | An exclusive `<name>.tmp` would delete or be blocked by a file the reader owns | Accept, with a better fix: a random temporary name for this export; never touches a file main didn't create; a leftover never blocks | Removes the case instead of handling it |
| 4 | F-055 | `isKnownPath` compares exact strings | Accept: normalized compare; `src/main/library/` listed | A path in another letter case is the same book |
| 5 | F-055 | Toast count for pairs; singular | Accept: the panel's count; "1 highlight" | Same number the reader sees in the panel |
| 6 | F-056, F-057 | Blocking: a `changed` book's old data is kept aside on open, not on a page turn | Accept: reworded in AC-4 and both Edge lists; AC-1 no longer needs "go to page 4" | F-012's real behaviour |
| 7 | F-056 | Blocking: a damaged book file is recovered by F-000 and is then writable; "unreadable … refused" was wrong | Accept: only read-only files are refused; a damaged one follows F-000's recovery, then the mark saves | Product spec §8.1 |
| 8 | F-056 | Blocking: the hidden filter row could leave a filter set with an empty grid | Accept: a hidden row means `All`; AC-3 clause | No dead end |
| 9 | F-056 | `All (3)` in the AC, `All 17` in the drawing | Accept: `All (17)` everywhere | One form |
| 10 | F-056 | The reply can't tell the refusal reasons apart; does a failed save roll back? | Accept: reply with `reason`; `rejectOnSaveFailure`; a save-failed toast | Each toast needs its reason |
| 11 | F-057 | Blocking: depends on a draft | Cleared: F-056 is `ready` | - |
| 12 | F-057 | Undo loses a book whose shelves changed after the delete | Accept: ids of shelves deleted this session are kept | Undo must be exact |
| 13 | F-057 | Undo could make a 31st shelf or a duplicate name | Accept: refused with a message | The limits hold on every route |
| 14 | F-057 | Undo toast duration not given | Accept: the same as F-011's folder Undo toast (ADV-04) | One pattern in the app |
| 15 | F-057 | Create-with-a-book writes two files | Accept: both checked writable first; settings first | No half result without a message |
| 16 | F-057 | Do shelf counts follow the status filter? | Decided: no, a shelf's count is all its listed books | The count says what is on the shelf |
| 17 | all | Two parallel specs would both build the menu component | Accept: F-055 owns it and lists its needs; F-056 builds after F-055. **v0.12 is one lane: F-055 → F-056 → F-057** | F-056 waits for F-051, F-042 and F-044 anyway, so nothing is lost |

Not reviewed by the reviewer (its own list): the pdf-lib claims (checked by the product owner in
`node_modules` and by the code-reviewer), F-048's header text (checked by the planner), F-031's
handling of settings fields on restore (planner: whole files are carried).

## Gate 1
| Spec | Checklist | Status |
|---|---|---|
| F-055 | Passes. The need is product spec §6's new line and the learner's scope; six Given/When/Then ACs with numbers; states, edge cases and Out listed; nothing saved by the app (no storage change); input-map row added; every AC has a test type and fixture; depends on `ready`/done specs; no open question. Numbers that only the spike can give are spike thresholds with a stated consequence | `ready` |
| F-056 | Passes. Saved data goes through the book file (`FIELDS`, default, no version bump, damaged and newer files covered); page numbers not touched; both directions noted; depends on `ready`/done specs | `ready` |
| F-057 | Passes, same points; settings field main-only | `ready` |

The "names a need from `docs/product-spec.md`" box for F-056 and F-057 rests on the learner's
recorded scope (ROADMAP v0.12, 2026-12-20 and 2026-12-25); the product spec's §5 feature list
doesn't name the Library filters. No product-spec change is needed for them.

## Open for the learner
None. One proposal, not built into any spec: "Mark as not started" for a book opened by accident
(advisor); it is in the backlog. Recommended: wait until the status has been used for a while.

## Still to verify (in the F-055 spike, not guessed)
- pdf-lib copies the real books without loss, and by which save method (S1)
- time, memory, copy size and the size cap (S2)
- which readers show the highlights; the learner's by-hand look in Edge and on a phone, a visible
  window, announced first (S3)
- page boxes and rotation (S4); protected, damaged, form and signed files (S5); the helper
  process in the build and the packaged app (S6)

## F-070: PO answers during the build (2026-12-25)
| Question (from) | Decision | Reason |
|---|---|---|
| AC-2 says "no partner (the last page of an odd count)". Without a shift page 7 of 7 pairs with 6; the lone last page is that of an even count (8 of 8). Which is right? (tester) | The tester and the plan's partner rule are right; the bracket in AC-2 was wrong. AC-2 now reads: the last page of an even count is alone (8 of 8); with a shift it is the last page of an odd count (7 of 7), and page 2, whose partner would be page 1. The rule itself is unchanged: page 1 alone, an even page with the next, an odd page with the one before, the other way round with a shift | The bracket contradicted the same AC's own rule (odd page with the one before) and the book's real spreads (1, 2-3, 4-5, 6-7, 8). A wording slip, not a change of behaviour: nothing built or tested changes, the tests already follow the plan's rule |

## Extra features for v0.12 before F-067? (product owner, 2026-12-26)

Asked by the learner: at most two more features, size S or M, "if it is recommended"; F-051 and
F-056 preferred. v0.12 today: the Margin migration (F-058 to F-070), own shelves (F-057); the
learner wants it out as quickly as possible. **This is a recommendation only: nothing is added
to the ROADMAP until the learner says yes.**

| Feature | Recommendation | Size | Reason |
|---|---|---|---|
| F-051 Notebook: filter box, a row opens its book at the highlight | **Add, on one condition** | M (7 ACs; one small Margin revision of the spec first) | In Margin the Notebook is a screen of its own on the rail, and F-062's record already says `All 14 highlights in the Notebook`: a list where no row can be clicked reads as broken there. It needs only F-064. It costs the release no time: Team C is free after F-057 and it shares no file with F-065 or F-066 (Team B) beyond `styles.css` and perhaps one line in `lib/input-map.ts`. **Condition:** if it has not merged when F-066 merges, it goes back to v0.13 and F-067 does not wait |
| F-056 Reading status | **Do not add** | L, not S or M | Its spec was written for cards with a "More" menu; in Margin it becomes status tabs with counts, a Finished spine, a status button in the record and a title search, fitted to F-057's shelves as built: a rewrite, then a build in the same Library files as F-057, so it can only follow F-057 on the same team and would hold F-067. It writes saved data, where no gaps are accepted. Nothing in v0.12 looks unfinished without it |
| Anything else from v0.13 | None | | Each is L, needs a spike (F-055), or changes `book-view.tsx` beside F-065 (F-042, F-044) |

If the learner says no, v0.12 stays as it is and nothing is lost: F-051 is first in v0.13.

## The learner's answer (2026-12-26)
Relayed by the main session, in the learner's words: **"yes to all three, go with your
recommendations"**.

| # | Question | Answer | Applied |
|---|---|---|---|
| 1 | Add F-051 to v0.12, on the condition above? | Yes | ROADMAP (version table, schedule steps 8 to 10, v0.12 and v0.13 sections), `plan.md` (feature, order table); F-051 revised for Margin, `release: v0.12` |
| 2 | F-056 in v0.12? | No, it stays in v0.13 | Nothing changes |
| 3 | F-065: margins stay on every spread while Margin notes is on? | Yes | F-065 decision 1, `plan.md`, `po-decisions-margin.md` |

## F-051: Margin revision and Gate 1 (product owner, 2026-12-26)
What the feature does is unchanged (rules, allow rule, ACs 1, 3, 5, 6 as decided on 2026-12-20,
`po-decisions-v0.11.md`). No spec-review round and no new advice: the allow rule was reviewed
then and is not touched.

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | Which looks? | Margin only; Classic and Japanese keep F-050's Notebook | They leave at F-067 and F-068; one new Margin spec file, no Classic test edited |
| 2 | How do I come back to my filter and row? | The rail's `Notebook`; `Ctrl+L` stays the Library. No remembered tab | In Margin the Notebook is its own screen; `show()` and `hide()` reset the tab on `main` |
| 3 | The row's look | F-064 AC-2's values; the whole row becomes a button | The mounted-rows bound and the drawing hold |
| 4 | The filter box | In F-064's column under the count line: 36 px, control border, icon and X (`DetailNotebook`) | The drawing wins for sizes |
| 5 | The record's `All 14 highlights in the Notebook` | Unchanged: the whole Notebook (backlog idea: open at that book) | A title filter would also show other books' rows holding the word |
| 6 | Order | Team C, after F-057 and after F-064 (and so F-063) merge; beside F-065 or F-066 | It is built into F-064's `notebook-view.tsx`; `src/main/library/` with F-057; with F-065 only own lines in `app-events.ts` and `styles.css` |

| Spec | Checklist | Status |
|---|---|---|
| F-051 | Passes: seven Given/When/Then ACs with numbers; states and edge cases; nothing saved; the `Ctrl+F` row checked against the input map; every AC has a test type and fixture; open questions empty. Dependencies `done`, except F-063 (building) and F-064 (`ready`): "Check again before the build" covers what they and F-057 change | `ready` |

## F-051: decisions on the plan (product owner, 2026-12-26)
The planner's "Spec problems" (`docs/plans/F-051-plan.md`, 39a5e15) and the Notebook's heading
line. No advice asked: each point was checked in the specs, the code and the drawing. The plan
already follows every decision, so it is not changed; the spec is.

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | AC-5 expects "F-001's password flow" for a `password.pdf` row. Is there one? | No. The row answers as its Library card does: the toast `"password.pdf" is password-protected. Password-protected PDFs aren't supported yet.`, no book opens, an open book stays, the Notebook stays, no second toast. AC-5, Scope Out and the test table corrected | Checked: F-001 Scope Out has "Entering a password to open a protected PDF", its message table has only this sentence, and `src/renderer/src/lib/open-messages.ts` is the only place that answers a password PDF. The AC was my mistake of 2026-12-20. Password entry is new scope and stays with the learner |
| 2 | The filter box: under the count line (AC-7) or above it (`DetailNotebook`)? | Under, as AC-7 | F-064 built and tested heading and count line together, and its backlog line already says so. A difference from the drawing, accepted |
| 3 | Counts while filtering | Count line `2 of 3 highlights` (AC-1, without the drawing's `, in 3 books`). Each group's count reads `<shown> of <all> highlights` while a filter is applied (the drawing); AC-1 now names `1 of 2 highlights` and `1 of 1 highlight` | The reader sees how much of each book is hidden; with an empty box nothing changes from F-050 |
| 4 | The target in `book-opener.ts` (spec) or in `features/notebook/open-row.ts` (plan)? | The planner's choice; the spec no longer names the file | How, not what |
| 5 | Take `Add folder` and `Open a file` off the Margin Notebook's heading line in F-051? | Yes: only `Back to <title>` stays there (AC-7). `Ctrl+O`, a drop and the rail's `Library` still open a file. The backlog line of 2026-12-26 is retagged `→ F-051` | My own backlog line said "before F-051 or in it"; F-064 decision 11 kept the buttons only because F-057 was changing the header, and F-057 is merged. Both features change the same screen, so one build and one set of pictures |
| 6 | Which merged tests may change? | Three, by the tester only: `F064_AC1` (no textbox; `Open a file` on the Notebook), `F064_AC2` (rows are not buttons), `F061_AC5` (its click on `Open a file` on the Notebook becomes `Ctrl+O`). None is made weaker: `F061_AC5` still proves a file opens from the Notebook of an empty Library | The rule they held has changed on purpose; F-064 and F-061 are updated at Gate 2 |

**Status:** F-051 stays `ready`; open questions none. The tester can start.

**Proposal for the learner (not in any spec):** a password box for protected PDFs. Nothing in
the app or the ROADMAP has it today; say so if you want it and it becomes a spec of its own.

## F-051: answers during the build (product owner, 2026-12-26)
Asked by the tester (failing tests 591f02f). No advice asked: both points were checked in the
code and in F-061. Wording only: nothing built and no committed test changes.

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | AC-6 says the rows of a relative, non-`.pdf`, too long or NUL `book.path` answer with a toast. Do such rows exist? | No. AC-6 corrected: only a network share has rows to click, and they answer with AC-5's `Network drive` toast. The other four never reach the list and show no rows; the list's own check of them (Security rule 2) stays, proven by the unit test alone | Checked: `checkBookIdentity` (`src/main/highlights/highlight-rules.ts`) refuses exactly those four, and `notebook.ts` counts such a file as unreadable and lists nothing from it. The check is kept as a second guard: it costs a few lines and the list must not depend on another module staying strict |
| 2 | AC-4 "`Ctrl+L` shows the Library's books": on the Notebook over a book, `Ctrl+L` returns to the book (F-061 AC-5). Which holds? | F-061 AC-5, unchanged. AC-4 now says: from the book `Ctrl+L` shows the Library's books; on the Notebook or the books over a book it returns to the book. The test's press from the book is right. The test table's "`Ctrl+L` back to the Notebook" (left from the tabs version) and Margin decision 2 are corrected with it | The calmer answer: one key keeps one rule on every screen, and a merged regression test (`F061_AC5_libraryAndNotebook`) holds it. The way back to the filter and row is the rail's `Notebook`, which AC-4 already proves |

**Status:** F-051 stays `ready`; open questions none.

## F-051 Gate 2 (product acceptance, 2026-12-26)

**Accept; merged a022707.** Decided on the feature branch (`785ab9b`). The unit
tests, the related app tests and the regression suite are running; the main session judges them,
and the merge happens only if they pass. Docs only; no test was run here. No advice asked: every
point was checked in the spec, the plan, the review and the pictures.

| Checked | Result |
|---|---|
| User story (type a few words, see only the highlights and notes that hold them, click one and be on its page; the page I was reading one `Back` away) | Met: AC-1 to AC-7 each have a test (`check-ac`, 7 of 7): the filter over text, notes and titles; no match and the three ways to clear; a row opens its book at the highlight with `Back to page 1`; the open book is not opened again and the rail's `Notebook` brings back the filter and row; missing, changed, network and password books say why; only paths main handed out; look and keyboard |
| The look (AC-7) | Eleven real pictures (the whole list, the filter with a hovered row, a focused row, each in Light, Sepia and Dark; no match; the opened row) beside `DetailNotebook`. I looked at six of them. The box, its icon and X, the `2 of 3 highlights` group counts, the soft fill, the stitched ring and the heading line with no `Add folder` or `Open a file` are as the AC says. No fault beyond item 1 |
| Code review | `code-review-F-051.md`: approved in round 1, 0 blocking, 1 non-blocking (an unused ref: backlog, fast lane). The allow rule was read by the reviewer: the Notebook's paths are a set of their own, used only by `library.open`; no new channel, no new log line, no saved data |
| Tests (pipeline) | build, typecheck, lint, `check-pins`, `check-ac` pass; unit 1516 of 1516; related app tests 62 of 62; regression 107 of 107, then three F-051 cases added (AC-3, AC-5, AC-6); the final run is the main session's |

| # | Item | Decision | Reason |
|---|---|---|---|
| 1 | Differences from the drawing: the box under the count line; the count line without `, in 3 books`; `Page 4` for a bare number | **Accepted as built** | Decisions 2 and 3 on the plan; `Page 4` is F-040's form, as accepted for F-064 |
| 2 | The plan's 11 accepted gaps | 10 accepted (three lines of `docs/accepted-gaps.md`). **To the QA team:** a double click or held `Enter` on a row | The ten are rare, lose nothing (the feature saves nothing) and are put right by showing the Notebook again. The failed-load gap touches the allow rule, so I checked it: the paths left over were main's own from the answer before, nothing new can open. A double click is a Windows habit and the Library opens a book that way, so a reader meets it in normal use: it gets a test, and does not hold the merge |
| 3 | The plan's 4 gaps for the QA team | All in `docs/backlog.md` as `→ QA team` (five lines with item 2's) | They never hold a merge (learner, 2026-12-25) |
| 4 | Backlog lines this feature resolves | The Notebook heading-line buttons (2026-12-26, tagged `→ F-051`): done, removed. The Recent share-path line stays in the fast lane (it is about Recent, not the Notebook) | The pictures and `F051_AC7` show only `Back to <title>` |
| 5 | Review finding 1, the unused `inputRef` in `filter-box.tsx` | Backlog, fast lane, "when the file is next changed" | No behaviour; not worth a run of its own |
| 6 | The record's `All <n> highlights in the Notebook` and F-062's Out line that pointed here | Unchanged (Margin decision 4); one backlog line, unassigned; F-062 corrected | F-062 said F-051 would open the Notebook at that book; it does not, so the spec must not promise it |
| 7 | The condition of its place in v0.12 (merged before F-066 merges) | Met once the final run passes: F-066 has not merged | ROADMAP step 9 |

**Older specs brought up to date:** F-064 (Out, AC-1, AC-2, decision 11, "As built"), F-050, F-061
(AC-5), F-011 (`library:open`, AC-3), F-014, F-037, F-062 (a "Changed by F-051" part each), F-063
(one edge case), `docs/releases/v0.3.md` (the `Ctrl+F` row of the input map) and
`docs/releases/v0.2.md` (the `Escape` order). `CLAUDE.md`'s security baseline is not changed: the
reviewer did not ask for it, and "every IPC handler accepts only the main window" still covers it.
ROADMAP: F-051's own two lines.

**For the learner:** nothing to decide. (The proposal of a password box for protected PDFs, made
on the plan, still stands as a proposal only.)

## F-065 Gate 2 (product acceptance, 2026-12-26)

**Accept; merged c9ccda1.** Decided on the feature branch (`2d46cc3`, `main`
with F-051 merged in). The unit tests, the related app tests and the regression suite are running;
the main session judges them, and the merge happens only if they pass. Docs only; no test was run
here. No advice asked: every point was checked in the spec, the plan, the review and the pictures.

| Checked | Result |
|---|---|
| User story (what I kept stands in the margin beside its line, read with the text and not in a popup or a list) | Met: AC-1 to AC-7 each have a test (`check-ac`, 7 of 7): the button, `M` and the saved choice; one page size on every spread (404 px at 1280 x 800); a slip level with each highlight's first line in its page's outer margin; slip and highlight point at each other; crowded slips fold into `+n`; the badge where margins cannot show; right-to-left, pairs, the cover, Classic untouched |
| The look (AC-7) | Eleven real pictures in `.advisor/f065-pictures` (at rest, a long note selected, the `+n` list, each in Light, Sepia and Dark; a narrow window). I looked at seven and read the sizes and colours written in `DetailNotes` and `DetailNotesDark` (the 36 px `+3` with its 2 px ink frame, the hairline box, Dark without a box). No ui-designer walk was run (speed first); the builder's list of differences is items 5 to 9. Slips are boxed in Light and Sepia and bare, muted text in Dark; the selected slip has its ring and scrolls; the narrow window shows the badges and the hint `Margin notes show in a wider window`. No fault found |
| Code review | `code-review-F-065.md`: approved in round 1, 0 blocking, 1 non-blocking (item 12). Heights are read in one observer callback (no freeze loop); no new channel, preload or log line; `marginNotes` is validated in main |
| Tests (pipeline) | build, typecheck, lint, `check-pins`, `check-ac` pass; unit 1519; `margin-notes` e2e 21 of 21 (three runs); listed e2e 112 of 114, the two `saved-files` failures (exact settings without `marginNotes`) fixed by the tester, 3 of 3; regression cases added; the final run is the main session's |

| # | Item | Decision | Reason |
|---|---|---|---|
| 1 | Plan, spec problem 1: the 180 px stand next to the pages' outer edges (slip 10 px from the page); the size still comes from the area less 180 px a side | **Accepted** | The story is "beside the line it belongs to": at the window's edge a slip on a wide screen would be far from its line. The drawing puts them against the pages |
| 2 | Plan, spec problem 2: a crowded slip may also move up, at most 48 px, at the foot of a page | **Accepted** | Without it the last lines of a page could show no slip at all; the same limit keeps a slip near its line |
| 3 | Plan, spec problem 3: choosing a row of the `+n` list selects the highlight, closes the list and focuses its slip | **Accepted** | The same as a click on a slip (AC-4), and the selected slip is never folded, so the reader sees what they chose |
| 4 | Plan, spec problem 4: while margins show, the selection buttons and the note editor stay between the pages' outer edges | **Accepted** | The spec's UI part already says "never in a margin"; they would cover the notes |
| 5 | Built: the selected ring and the `+n` frame use `--focus-ring` | **Accepted** | In Margin that token is the ink colour in all three themes, so the AC's "2 px ink" holds, and one token keeps rings alike |
| 6 | Built: when a cluster's `+n` button has no place, a slip of another cluster may be folded | **Accepted** | Only when the margin is too full after the own cluster gave up its slips; the other choice is a button over a slip or outside the page. Every folded note is still one click away, and the selected slip is never folded |
| 7 | Built: the open `+n` button keeps the name `3 more notes` (not `Hide 3 more notes`) | **Accepted** | Spec decision 9's rule for the rail button: one name; `aria-expanded` says it is open |
| 8 | Built: the selected highlight on the page keeps today's outline | **Accepted** | AC-4 asks for the 2 px ink outline only for a pointed or focused slip; selection already has its mark on the page, and two outlines on one box would be noise |
| 9 | Built: the `+n` list opens above its button when there is more room there | **Accepted** | A list near the foot of the page would otherwise be a few pixels high. AC-5 is reworded |
| 10 | The plan's 12 accepted gaps | **All 12 accepted** (three lines of `docs/accepted-gaps.md`) | None can lose data: the feature saves one boolean, and notes are written by F-016's editor as before. None is met in normal use: rare page shapes, read-only files, odd key combinations, looks. The long note read by keys has `N` today and F-066 next |
| 11 | The plan's 3 gaps for the QA team | All in `docs/backlog.md` as `→ QA team` | They never hold a merge (learner, 2026-12-25) |
| 12 | Review finding 1: a text drag past the page's outer edge selects on to the next page and takes slip words along | Backlog, fast lane, a failing test first; not beside F-066 | An older fault (without slips the same drag is already wrong). The wrong selection is visible before `H`, the saved highlight holds page text only, and Undo removes it. Slip words in a copy are the reader's own notes on their own PC |
| 13 | The F-063 rail hover tip line (fast lane) | Note added: free once F-065 has merged | It changes `rail.tsx` and `rail-button.tsx`, which F-065 held |

**Spec brought in line:** F-065 AC-3 (10 px from the page), AC-5 (push up or down, the list above
or under, choosing a row) and a new "As built" part. **Older specs brought up to date:** F-003,
F-006, F-008, F-009, F-016, F-029, F-047, F-061 (a "Changed by F-065" part each), F-004's input map
(`M`, and `Escape` with a `+n` list open) and `docs/releases/v0.2.md` (the `Escape` order, an `M`
row). ROADMAP: F-065's own two lines. F-066 is not touched (its spec is being written on `main`).

**For the learner:** nothing to decide.
