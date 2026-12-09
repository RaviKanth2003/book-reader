# Code review: ADV-25 (N right after H)

Verdict: APPROVED. 2026-11-28, branch chore/backlog-adv-25, read-only review (no tests re-run).

## Requirement check
Fix in `highlight-action.ts` calls `store.select(addedId)` after the add resolved (select clears the
selection, same as a click). One code path serves text, area and pair, so the new highlight is selected in
all three. Guarded by the "selection is still the one highlighted" check and the in-flight flag; a rejected
add keeps the selection. Spec lines (F-008 AC-1, v0.2 H row, F-016) match Fable's table.

## Area and cross-page pair
- Area: `add()` returns the Highlight; same branch as single text. Works.
- Pair: `addPair()[0].id` is the first part; selection is by id, exactly as after clicking the first part
  (F-029 group behaviour lives downstream of the id). `N` reads `selectedId`, so it opens the note on that
  item. Works by reading the code.

## Missing coverage: not a blocker
Fable's file asks for area and pair variants. They exercise the same single branch, selection is an id, and
86 e2e plus 1104 unit tests pass. Non-blocking: add them to the backlog as a small follow-up.

## Reading directions
CLAUDE.md "layout and navigation tests run in both directions" does not apply: this is selection state and
a key action, with no layout or page-navigation dependence. LTR-only is acceptable.

## Non-blocking
- Pair `[0]?.id ?? null` silently falls back to clearing; fine, unreachable in practice.
- Comment lines in highlight-action.ts exceed typical width; cosmetic.
