# Code review: backlog batch-6 (Team A fast lane)

## Round 2 — 2026-11-27
Verdict: CHANGES REQUESTED (1 blocking, 2 non-blocking)

Diff reviewed: the round-2 commit `91fd0ba` on top of round 1 (`git diff main..HEAD`).

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint / check-pins | pass (verifier, after the last change) |
| unit | pass (123 files, 969 tests; verifier) |
| e2e full suite (verifier) | **fail**: 161 passed, 4 failed |
| e2e, reviewer, one test | `highlights-panel.spec.ts` F010_AC4_noBookButtonDisabledShortcutNothing: **fails again** (Highlights button not found after 5 s). Not timing |
| check-ac | not applicable (no feature) |

### Item coverage (changes since round 1)
| Item | Done | Test(s) | Notes |
|---|---|---|---|
| F-017 leftovers (renderer half of the chosen-name toast) | yes: parse moved to pure `parseExportError` in `lib/export-messages.ts`, only the four reasons accepted | `export-messages.test.ts` F017_exportError_* (incl. an IPC error text never shown as a file name) | |
| F-016 leftovers | yes: `
` comments repaired, the misplaced doc comment in `highlights-ipc.ts` moved to `registerHighlightsIpc`, channel comments say `HighlightReply<...>`, `aria-pressed` on the current swatch in both pills | `swatch-pressed.test.ts` F016_swatch_* | Backlog line marked done |

### Findings
1. **The e2e suite still fails: the same 4 deterministic failures** (blocking)
   - Where: `e2e/highlight-notes.spec.ts:298`, `e2e/highlights-panel.spec.ts:669`,
     `e2e/settings.spec.ts:242` and `:277` (round 1, finding 1). None of these tests changed in
     round 2, and `main` has no fix for them either.
   - Problem: they expect the last book to reopen by itself at start, or the Highlights button
     to be shown with no book; since batch-5 (D20) a start shows the Library. Re-run here:
     F010_AC4 fails in 5 s, so this is not timing. The suite stays red.
   - Suggested fix: as in round 1: after relaunch, open the book from Recent and then check the
     note, direction or zoom; for F010_AC4, check the button where the reading tools are shown,
     or report to the main session if F-010 AC-4's "no book" state can no longer be reached.

2. **Still open from round 1: ADV-10 direction switch hidden under a done line; stale notices
   comment** (non-blocking)
   - Where: `docs/backlog.md:87`; `src/renderer/src/stores/notices-store.ts:84` ("Ids are never
     reused").
   - Suggested fix: as in round 1 (own open backlog line; reword the comment).

3. **`swatchPressed` takes a `mode` it ignores** (non-blocking)
   - Where: `src/renderer/src/lib/swatch-pressed.ts:5`.
   - Suggested fix: drop the parameter (and the helper could be inlined as `color === current`).

### Fixed since the previous round
- 1. e2e suite fails (4 tests): **still open**
- 2. F-016 leftovers only one third done: fixed
- 3. Chosen-file-name toast untested on the renderer side: fixed (pure parser plus unit tests;
  the IPC-error-as-file-name bug is gone)
- 4. ADV-10 direction switch under a done line: still open (non-blocking)
- 5. Stale notices-store comment: still open (non-blocking)

## Round 1 — 2026-11-27
Verdict: CHANGES REQUESTED (3 blocking, 2 non-blocking)

Diff reviewed: `git diff main...HEAD` (6 commits, 590e6e5..be47595). The many doc deletions in a
two-dot diff are `main` moving ahead (F-028/F-029 specs), not this branch.

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint / check-pins | pass (verifier run after the last change) |
| unit | pass (121 files, 962 tests; verifier) |
| e2e full suite (verifier) | **fail**: 161 passed, 4 failed (11.2 min) |
| e2e, reviewer, one test to confirm a doubt | `highlights-panel.spec.ts` F010_AC4_noBookButtonDisabledShortcutNothing: **fails again in 5 s** (Highlights button not found). Not timing |
| check-ac | not applicable (no feature) |

### Item coverage
| Item | Done | Test(s) | Notes |
|---|---|---|---|
| ADV-01 notices pile up | yes: repeat refreshes, max 3, 8 s timeout with hold on hover/focus, cleared on a successful open | `notices-store.test.ts` batch6_*, `open-errors.spec.ts` batch6_repeatedFailureOneToastThatFades | `book-opener.test.ts` now expects one drop message instead of three: the behaviour the item asks for, not a weakened test |
| ADV-02 see-through selection, pill clear | yes (selection at 35 % accent); the pill needed no code change | `text-highlighter.spec.ts` ADV02_* | |
| ADV-08 dark scrollbars, PageUp/PageDown, tooltip | yes; PageUp/PageDown already turned pages at any zoom (`input-map.ts:91`) | `zoom-input.spec.ts` ADV08_* | Input map wording is the main session's job at merge |
| ADV-03 panels by keyboard | yes (Contents and Highlights) | `contents-panel.spec.ts` ADV03_*, `highlights-panel.spec.ts` ADV03_* | |
| ADV-07 small window | yes: overlay under 900 px, closes after a chapter, arrows hidden, one side tool | `contents-panel.spec.ts` ADV07_*, updated F013/F010 width tests | Width assertions changed to the new overlay layout, as the item asks |
| ADV-05 cover placeholder | yes; on-screen covers already go first (cards near the view enqueue) | `library-covers.spec.ts` ADV05_* | |
| ADV-06 Missing Recent card size | already cured by batch-5; guard test added | `recent.spec.ts` ADV06_* | |
| ADV-10 Back to book | Back button yes; direction switch move left open (noted in backlog) | `library-open.spec.ts` F011_backToBookButtonReturnsToTheSamePage | |
| F-017 leftovers (toast names chosen file; trailing `\`) | yes | `export-ipc.test.ts` F017_review_*, `highlights-markdown.test.ts` F017_review_* | Renderer half untested (finding 3) |
| F-016 leftovers (unit tests; stale comments; swatch announcement) | **tests only** | `highlights.test.ts` F016_review_updateSync*, `note-draft.test.ts` F016_review_flushSync* | Finding 2 |

### Findings
1. **The e2e suite fails: 4 deterministic failures, not timing** (blocking)
   - Where: `e2e/highlight-notes.spec.ts:298` F016_AC7_noteAndColorSurviveKill;
     `e2e/highlights-panel.spec.ts:669` F010_AC4_noBookButtonDisabledShortcutNothing;
     `e2e/settings.spec.ts:242` F022_AC4_bookHintBeatsDefaultAndToggleIsPerOpen and `:277`
     F022_AC5_defaultZoomFitWidth (`test-results/*/error-context.md`).
   - Problem: the three relaunch tests wait for the last book to reopen by itself, and F010_AC4
     expects the Highlights button at start. Since batch-5 (D20) a normal start shows the Library
     and hides the book tools, so these can never pass; the snapshots show the Library with the
     book in Recent. They come from batch-5 (already on `main`), not from this batch, but the
     verify step called them timing failures and the suite is red.
   - Suggested fix: update the four tests to D20 the way batch-5 updated `reopen.spec.ts` (after
     relaunch, open the book from Recent and then check the page, direction or zoom; for F010_AC4,
     check the button state where the reading tools are shown). If F-010 AC-4's "no book: button
     disabled" can no longer be reached, report it to the main session instead of guessing.

2. **F-016 leftovers item only one third done, and the backlog does not say so** (blocking)
   - Where: `docs/backlog.md:72`; `src/renderer/src/features/highlights/color-swatches.tsx:35`;
     `src/main/highlights/highlight-rules.ts:22-24`, `:168-171`; `src/main/ipc/highlights-ipc.ts:8-13`;
     `src/shared/ipc.ts` channel comments (`code-review-F-016.md` findings 3-4).
   - Problem: the batch added the two unit tests but not the comment fixes nor the current-colour
     announcement in create mode (`aria-pressed` is still recolor-only). The backlog line is
     unchanged, so it still lists the tests as missing and nothing records what is left.
   - Suggested fix: finish the item (comment text; "(current)" or `aria-pressed` on the current
     swatch in create mode, with a test that fails first), or rewrite the backlog line to name
     only the open parts.

3. **The chosen-file-name toast has no test on the renderer side** (blocking)
   - Where: `src/preload/index.ts:32`, `src/renderer/src/features/highlights/export.ts:64-73`, `:102`.
   - Problem: only main's reply is tested. The part the reader sees (the preload packs
     `reason:fileName` into the message; `chosenNameOf` and `reasonOf` split it back) is new logic
     with no test, and `highlights-export.spec.ts:203` uses the suggested name as the chosen one,
     so it can't tell them apart. The split also takes the text after any colon, so an IPC error
     message such as "Error invoking remote method 'highlights:export': …" would be shown as a
     file name.
   - Suggested fix: move the parse into a pure `lib/` function that accepts only the four
     reasons, with a unit test (chosen name, no name, unknown message), or make the failure
     e2e choose a different file name and expect it in the toast.

4. **ADV-10's direction switch part is hidden under a "done" line** (non-blocking)
   - Where: `docs/backlog.md:87`.
   - Suggested fix: give the open part (direction switch into Settings / a per-book control, F-021
     wording) its own open backlog line, so cleaning up done lines doesn't drop it.

5. **Stale comment in the notices store** (non-blocking)
   - Where: `src/renderer/src/stores/notices-store.ts:84`.
   - Problem: "Ids are never reused" is no longer true: a repeat keeps its id (old timers are
     cleared by `forget`, so the code is right; the comment misleads).
   - Suggested fix: reword the comment.

### Fixed since the previous round
- First round.

## Round 3 — 2026-11-27 (main session decision, after the 2-round limit)
The round-2 blocker (4 e2e tests expecting the pre-D20 reopen) is fixed in a2c33e1, plus
launch-args F018_AC2; each still proves its AC, reached from the Recent card. Main merged into the
branch (572c1c2): typecheck, lint, e2e 108/108 in 11 specs pass; unit 967/968, the one failure
(F007_AC5_limitCountsValidItemsOnly) passes alone 3/3 (load while three teams tested) → backlog.
Accepted by the main session; merged.
