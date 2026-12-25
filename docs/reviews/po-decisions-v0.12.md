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
