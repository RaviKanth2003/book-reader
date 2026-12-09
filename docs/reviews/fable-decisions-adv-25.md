# Fable decision: ADV-25 (N right after H)

2026-11-28. Decided in the learner's place (learner, 2026-11-28: "if I need to review something, let
Fable handle it"; `docs/orchestration.md`). Sources: `docs/reviews/advice-2026-11-28-v04-gate.md`
(ADV-25), `docs/backlog.md` line 174, F-008 AC-1 and AC-4, F-016 AC-1 to AC-3, F-029 AC-3,
F-004's input map note and `docs/releases/v0.2.md` "Input map additions".

No ROADMAP decision is changed. Specs and the backlog are not edited here; the main session applies
this decision.

## Decision

**A: after a highlight is made, the new highlight stays selected.** This holds for every way of
making one: `H`, the "Highlight" button, a swatch, a digit key; text and area; a cross-page pair is
selected as a group (F-029).

**Reason:** it is the same state a click on a highlight gives, so `N`, the colour keys and `Delete`
act on the highlight just made, and a note typed after `H`, `N` lands in the note editor instead of
being lost.

Why not the others:
- B (nothing selected, today's rule): `N` does nothing by spec, so "highlight this and note why"
  needs the mouse in between and the typed keys go nowhere.
- C (selected only after a colour key): two different end states for one action; the reader can't
  predict whether `N` will work.

## The test that must fail first

e2e on `highlight-text.pdf` showing [2, 3], no mouse after the drag:

1. Drag across S1, press `H`.
2. Press `N`.
3. Type "why this matters".

Expect: the note editor is open beside the new highlight with focus in its text box and holds
"why this matters"; after 1 s the saved item has `note: "why this matters"`; the highlight has the
`--highlight-selected` outline. Today step 2 opens nothing, so the test fails.

Add the same three steps once for an area highlight on `scanned.pdf` page 2 and once for S3 across
pages 2 and 3 (the note is on the pair), since all three go through F-008's one action.

## Checked against the specs: no contradiction, three wording changes

- `docs/releases/v0.2.md` line 210, "Selections: one at a time": holds. The text or area selection
  is cleared and the selected highlight takes its place.
- F-016 AC-3, "Given a selected highlight with no note ... press `N`": unchanged; A only makes the
  "given" true after `H`.
- F-004's input map: no key changes meaning; line 51 only points to v0.2.

Lines to reword when the fix is specified:

| Where | Today | Becomes |
|---|---|---|
| F-008 AC-1 (line 42) | "the selection is cleared and the button is gone" | the text selection is cleared, the "Highlight" button is gone, and the new highlight is selected (outline and its pill, as in AC-4) |
| `docs/releases/v0.2.md` line 183, `H` row | "Highlights the current text or area selection" | add "and leaves the new highlight selected" |
| F-016 "Making a highlight" (line 111) | takes an optional color | add: the action selects the highlight it made (F-029: the group) |

## What changes for the reader besides N (accepted)

- `Delete` or `Backspace` right after `H` deletes the new highlight; the Undo toast (10 s) covers a
  slip.
- A digit right after `H` recolours the new highlight and leaves `highlightColor` as it is (F-016
  AC-2), the same as after a click.
- `Escape` after `H` now has one step to do: deselect the highlight (v0.2 line 186, same order).
- A page change still deselects it (F-008 AC-4), and the note editor's save-on-close still applies.

## Notes for the main session

- This changes F-008 AC-1, so it is a spec change with a dated note "(changed by ADV-25,
  2026-11-28; was: nothing selected)", then a fast-lane item of size S.
- e2e tests that assert no highlight is selected or no pill shows after `H` follow the new AC-1;
  updating them is following the spec, not weakening a test. Tests that only assert the "Highlight"
  button is gone stay as they are.
- The advisor saw this once and under today's rule `N` after `H` should always do nothing. If the
  failing test shows `N` sometimes opened the editor before the fix, report that as a separate
  finding (a highlight left selected by an earlier click).
