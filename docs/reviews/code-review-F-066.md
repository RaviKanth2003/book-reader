# Code review: F-066 Write in the margin

## Round 1 — 2026-12-26
Verdict: APPROVED (0 blocking, 0 non-blocking)

### Checks
Run by the pipeline after the last change; not re-run here (the diff raised no doubt).

| Check | Result |
|---|---|
| build / typecheck / lint | pass |
| unit | pass (219 files, 1534 tests) |
| e2e | pass: listed specs 88 passed with 3 test problems, fixed by the tester (`2e5689e`, e2e file only); `margin-notes` then 13/13; the F-066 tests 18/18 with `--repeat-each=3` |
| regression | 115/115 (5.2 min, over the 5-minute goal) |
| check-pins / check-ac | pass / 6 of 6 |

Builder's commits (`e48a272`, `52d068c`) change no test file (source and the spec's `status` line only). No
broken-code check ran (speed first). No broken version tried: every path that could lose typed text has a test
that fails when it breaks (see below).

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F066_AC1_slipBecomesTheEditor` | click, `N`, `Add note`, place, focus, caret, `Enter` selects only |
| AC-2 | yes | `F066_AC2_looksAndGrows`, `F066_AC2_pinnedEditorKeepsItsTop` | sizes, growth, foot of page, slips as before |
| AC-3 | yes | `F066_AC3_typedTextIsSaved` | each way out read back from the file, restart included |
| AC-4 | yes | `F066_AC4_marginsGoFailedSaveReadOnly` | closed not moved, failed save keeps editor and file, read-only |
| AC-5 | yes | `F066_AC5_emptyNoteDeleteUndo` | no `note` key, toast box, Undo brings the note |
| AC-6 | yes | `F066_AC6_tabDirectionLooksPictures` | pictures still to be compared by ui-designer at Gate 2 |

### Saved data and security, checked in the code
- One draft per open editor: keyed by the highlight, its place only changes `top`; rows and folds keep their
  DOM order, so the box is not moved or remade by placing or by its own save.
- A change of form draws neither editor until the old one has closed (`use-note-form.ts`); AC-4 fails if the
  other form opens by itself.
- `openNote` opens the next editor only after the open one has saved; AC-4's click on another slip during a
  failing save covers it. AC-3 (a) covers the pointer-down exception for slips, (d) the `beforeunload` save.
- A late close answer cannot close a newer editor (`draftRef.current === draft`).
- `note-draft.ts`, stores, main, preload and IPC are unchanged; no new saved field, package or log line.
- The F-065 tests the tester changed swap a slip click for focus + `Enter`, as the spec requires; no
  assertion is weaker except the editor's place for the area note, now "in page 3's margin" (AC-1).

### Findings
None. Two test gaps added to the plan's "Gaps for the QA team". The losses the spec and the plan already
accept (a failed save and then a forced close or a badge click) are unchanged.

For the merge: add AC-3's test to the regression suite (spec, "Test plan"); it is not in
`e2e/regression.json` yet.
