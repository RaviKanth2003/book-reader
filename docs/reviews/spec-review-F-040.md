# Spec review: F-040 Page number offset

## Round 1 — 2026-12-20
Verdict: READY FOR APPROVAL once the learner answers the open Questions and decides finding 1 (0 blockers, 5 should, 2 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | "see page 212" in the book's own index; idea 3 of the feature ideas |
| Every AC Given/When/Then, observable | pass | AC-1..AC-6 all observable (indicator text, file content, panel row, export heading). AC-6 bundles many behaviors (finding 5) |
| No vague words | pass | none found; numbers and exact messages are used |
| Error, empty, loading states | pass with gap | loading: hook returns `undefined`; errors: AC-3 `zzz`, AC-6 refusals. The panel's own input error (`Enter a whole number from 1 to 12.`) has no AC (finding 4) |
| Edge cases listed | pass | Edge cases section covers labels, partial labels, too-high number, `changed` book, per-key. Missing: a `changed` book on set (finding 3) |
| Both reading directions | pass | AC-3 "Test on both directions" |
| Saved data via F-000, §8.1 | pass | `createSavedFile`/`patch`, default field needs no bump, `schemaVersion` 999 read-only (AC-6), damaged value falls back to 0 |
| Input map | pass | "No new input-map key"; control lives in the `Ctrl+G` panel |
| PDF page indexes; labels display and input only (D16) | pass | Out of scope: "still the PDF page (D16)"; edge case "keeps its PDF page" |
| Out of scope listed | pass | Seven items |
| Test plan maps every AC to type and fixture | pass | `highlight-text.pdf` (4 pages, no labels), `outline.pdf` (labels), `one-page.pdf` all in FIXTURES.md |
| Dependencies ready or done | not checked here | all listed ids are older than F-037; F-021 is used as a pattern but is not in `depends_on` (finding 7) |
| Open questions empty | fail (expected) | five Questions, each with a recommendation; learner answers them |

### Findings
1. **Build order contradicts F-037** (should, needs a decision)
   - Where: "Build order / shared files" in F-040 ("F-040 goes **first**") vs F-037 ("F-037 goes first in v0.9 ... F-038, F-039 and F-040 push onto it") and the ROADMAP list order.
   - Problem: both specs claim to be first. F-037 says F-040 only changes the label text of "Back to page ..."; F-040 says F-037 "must not call `loadPageLabels`" and must use `usePageLabels`. F-037's own spec takes the label from "the F-004 page label" and does not depend on F-040. A builder of F-037 first would have to write a sixth label loader or reuse `navigation.tsx`'s copy, which F-040 then deletes.
   - Suggested change: decide the order (see "Parallel with F-037" below; recommendation: F-040 first), then make both specs say the same, and add F-040 to F-037's `depends_on` (or the reverse).

2. **Export flow has no hook; the spec's wording does not fit the code** (should)
   - Where: "Files F-040 changes": "the export button's call site (labels come from the panel rows' source)".
   - Problem: `features/highlights/export.ts` (`exportHighlightsFlow`) is a plain async function. It calls `loadPageLabels(doc, warn)` itself and reads `openBookStore`; it has no hook and no panel rows. A hook cannot be called there, and "the panel rows' source" is not a thing a function can read. AC-4 (`## 1 · page 3`) fails unless the builder invents a route.
   - Suggested change: name the route. For example: a non-hook `loadLabelsWithOffset(doc, offset)` (loads once, then `applyPageOffset`) that `usePageLabels` and `exportHighlightsFlow` both call, with the offset read from the same store the hook reads. Say that `export.ts` is the fifth caller of `loadPageLabels` (the spec counts four).

3. **Setting an offset on a `changed` book is not defined** (should)
   - Where: "Data and interfaces" (`book-state:load` returns `0` for a `changed` book) and "Edge cases" ("the offset is not applied").
   - Problem: the IPC checks list "`bookKey` loaded in this session" but not the book's status. On a `changed` book the control is shown (no labels), Set succeeds and writes a number that is then ignored. In `book-state.ts` the other setters (line ~239) return early for `changed`.
   - Suggested change: add: "`set-page-offset` on a `changed` book: the control is not offered, and main refuses (reason `changed`), writes nothing." Add the case to AC-6's refusal list.

4. **Panel input errors and the 999 limit have no AC** (should)
   - Where: UI ("An error ... `Enter a whole number from 1 to 12.`"), Edge case "printed number higher than the PDF page".
   - Problem: no AC proves the refusal text or that nothing is saved. Also the UI limit is "1 to the PDF page number", but main refuses an offset over 999: on a 1500-page book, "PDF page 1500 is printed 1" is accepted by the panel and refused by main with an unspecified message.
   - Suggested change: add to AC-1 or a new AC-7: "Given `highlight-text.pdf` on spread 1-2 and the set-row open, when I enter `5` (more than PDF page 1) or `0` or `abc`, then `Enter a whole number from 1 to 1.` shows under the row, the file is unchanged." Add: "A result that would give an offset over 999 shows `Page numbers can start at most 999 pages in.`" (or whatever wording the learner prefers), tested as a unit test of the panel's validation function.

5. **AC-6 holds six behaviors** (should)
   - Where: AC-6.
   - Problem: restart persistence, IPC refusals (five kinds), `schemaVersion` 999 read-only, backup restore and relocate are one AC. A failing test will not say which one broke, and the tester must write one test name for all.
   - Suggested change: the spec has 6 ACs, so split into AC-6 (restart + IPC refusals) and AC-7 (read-only 999, backup restore, relocate). Update the test plan rows.

6. **Where the offset lives in the renderer, and read-only feedback, are not named** (should)
   - Where: "Hook": "reads `pageOffset` from the book store"; AC-6 "the offset changes for this session only ... `readOnly: true`".
   - Problem: "the book store" is not one of the existing stores by name (`openBookStore`?). After `set-page-offset` returns, which store field is updated, so that all five consumers re-render? What the reader sees when `readOnly` is true is not said (F-021 shows a notice; the spec shows nothing).
   - Suggested change: "`openBookStore` gains `pageOffset: number`, set from `book-state:load` and from the `setBookPageOffset` result; `usePageLabels` re-runs `applyPageOffset` when it changes (the PDF's own labels are loaded once)." For read-only, say "the panel shows the same notice F-021 shows for a read-only file" (copy its wording), or "no notice" explicitly.

7. **F-021 is used as a pattern but is not a dependency** (nice)
   - Where: front matter `depends_on`; Data section "as F-021 does", AC-6 "F-021 AC-3 pattern".
   - Suggested change: add F-021 to `depends_on`.

8. **"Lower page of the spread" in single-page mode and RTL** (nice)
   - Where: UI, "PDF page is the lower page number of the spread shown".
   - Problem: correct in both directions (the number is a page number, not a screen side), but a one-line statement and a test in `rtl.pdf` would remove doubt. In single-page mode (F-003) the spread has one page, so it is that page.
   - Suggested change: add "(also in single-page mode and in `rtl`)" to the UI sentence; the AC-3 both-direction test can set the offset in `rtl` too.

### Decisions for the learner
- Finding 1 (build order). The five Questions at the end (recommendations look sound: roman numerals for front matter, refuse printed numbers above the PDF page, hide the control when real labels exist, lower page of the spread, 999 cap). One note on Question 1: the cover then becomes `i`; the spec already says a reader can clear the offset.

### Parallel with F-037
No, do not build F-037 and F-040 in parallel.
- Shared files: `features/navigation/navigation.tsx` (F-037 changes `onGo` at ~line 115; F-040 deletes its `useLabels` and uses `usePageLabels`), `features/navigation/go-to-page.tsx` area, and the bottom bar next to `page-indicator.tsx` (F-037's Back button reads the same labels as the indicator). Both also touch the Input-map text in F-004's table only if F-040 had a key (it has none), so that file is not shared.
- Semantic link: F-037's "Back to page xii" needs the page label, and F-040 owns the one label source (`usePageLabels`). Built in parallel, F-037 would write its own label lookup and F-040 would then have to replace it.
- Recommended order: F-040 first (small, one hook, no UI beyond the `Ctrl+G` panel), then F-037 using `usePageLabels`. This is the opposite of the ROADMAP list order and of F-037's "goes first" sentence, so both specs and the ROADMAP line need one consistent sentence (finding 1). Alternative if the learner prefers F-037 first: F-037 takes its label from `navigation.tsx`'s existing `useLabels` and F-040 later swaps that for the hook; that is cheaper to plan, but it moves the work into F-040's diff and F-040's AC for "Back" would need a line.

### Fixed since the previous round
- First round; nothing to compare.
