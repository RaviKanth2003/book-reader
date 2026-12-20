# Spec review: F-039 Bookmarks

## Round 1 — 2026-12-20
Verdict: NEEDS CHANGES (2 blockers, 6 should, 3 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | "keep my place in more than one part of a book"; product spec §1 "find them again" |
| Every AC Given / When / Then, observable | pass | AC-1..7 all observable (file contents, `aria-pressed`, rows, toast text). AC-1 and AC-2 bundle many behaviors (finding 8) |
| No vague words | fail (small) | AC-1 "a window narrow enough for F-003's rule" (finding 5); AC-2 "labels ... not `Page 2`" for `two-pages.pdf` (finding 6) |
| Error, empty, loading states | pass | AC-3 (empty, loading, no book), AC-5 (damaged, `changed`, `schemaVersion` 999), UI "States" |
| Edge cases listed | pass | "Edge cases": D17 singles, narrowing, both pages marked, 1313 pages, quick presses, quit after `B` |
| Both reading directions | pass | AC-1 `rtl.pdf` [6, 7]; "Which page a bookmark marks"; AC-4 "Both reading directions behave the same" |
| Saved data via F-000 / §8.1 | pass | `books\<key>.json` through `createSavedFile` and `patch`; default `[]`, no bump; `schemaVersion` 999 and `changed` in AC-5 |
| Keys checked against input map | pass | "Input map" lists checks against F-004, F-006, v0.2 to v0.5, F-035, F-036, F-037; `B` and `Ctrl+Shift+B` free. Gate 2 adds the rows |
| Page numbers PDF page, labels for display | pass | `Bookmark.page` "PDF page number ... (D16)"; labels only via `usePageLabels` |
| Out of scope listed | pass | "Out" list |
| Test plan maps every AC to type and fixture | pass | Table covers AC-1..7; `outline.pdf`, `rtl.pdf`, `scanned.pdf`, `DeepWork.pdf`, `two-pages.pdf`, `links.pdf`, `highlight-text.pdf` all in FIXTURES.md; outline labels match ("Cover", "i", "3" on page 6) |
| Dependencies ready or done | fail (process, not spec text) | F-037 and F-040 are `draft`; F-004, F-010, F-012, F-021, F-023, F-030, F-031 done. Resolves when F-037 and F-040 are set `ready` |
| Open questions empty | fail | "Questions" holds 7 items, each with a recommendation (finding 1) |

### Findings
1. **Open questions not resolved** (blocker)
   - Where: "Questions" 1 to 7
   - Problem: Gate 1 needs the section empty. Each has a recommendation already written into the spec body, so the build would not guess; the decisions just have not been recorded.
   - Suggested change: the learner (or Fable for the learner) decides each: (1) `books\<key>.json`; (2) notice wording change; (3) `B` and `Ctrl+Shift+B`; (4) first page in reading order, any-shown-page counts as bookmarked; (5) no export; (6) no chapter in the row; (7) no undo. Then turn the section into "Decisions" with the date and delete the questions. Decisions 1, 2 and 4 matter most; they change the file contract, existing toast texts and AC-1.

2. **Read-only toast contradicts the notice list** (blocker)
   - Where: AC-5 last sentence vs "Notice wording" third bullet; UI "States" read-only
   - Problem: AC-5 pins the toast `The bookmarks for "two-pages.pdf" were saved by a newer version of Book Reader, so they can't be changed.` The notice section says the existing F-012 `read-only` toast becomes `The reading position and bookmarks for "<name>" were saved by a newer version ... Changes won't be saved.` Two different exact texts for the same file state; a tester can't write both. It is also unclear when the AC-5 toast shows: UI says the ribbon is disabled and delete buttons disabled, so `B` has nothing to trigger it, yet AC-5 says `B` "change[s] nothing" and a toast says so.
   - Suggested change: keep one text. Simplest: drop the AC-5 toast, assert the F-012 toast (new wording) shows once on open, the ribbon and row delete buttons are disabled with the title `Saved by a newer version of Book Reader`, `B` does nothing, file byte-identical. If a toast on `B` is wanted, say it is a second, separate message and give when (once per book per session).

3. **Remove and sort rules leave gaps for invalid and duplicate items** (should)
   - Where: "Saved data" (`isBookmark`, "kept sorted by `page`"), AC-5, IPC `on: false`
   - Problem: AC-5 says invalid items stay in the file after a later save and a duplicate page item is skipped on screen. Not said: (a) where they sit if the array is "kept sorted"; (b) whether `on: false` for page 2 removes the hidden duplicate too (if not, the bookmark reappears after removal); (c) whether `on: true` for a page whose only item is invalid (for example missing `createdAt`) replaces it or adds a second.
   - Suggested change: "`on: false` removes every item whose `page` equals a given page, valid or not. `on: true` adds an item only when no valid item exists for the page. Items that are not valid keep their place; only valid items are sorted among themselves." Add one AC-5 sentence: a file with two items for page 2, `B` removes the bookmark and the file holds none for page 2.

4. **Who adds `'bookmark'` to F-037's source union** (should)
   - Where: "Build order", F-037 bullet vs F-037 "The shared function"
   - Problem: F-039 says "F-037 already names the `'bookmark'` source"; F-037 says "F-039 adds `'bookmark'`". Each assumes the other does it.
   - Suggested change: state that F-039 adds `'bookmark'` to the `source` union in `jump.ts`, or ask F-037 to include it now. Either way make F-037's text and this one agree at Gate 2.

5. **"a window narrow enough" in AC-1** (should)
   - Where: AC-1, single-page case
   - Problem: F-003 AC-7 sets the rule (reading area narrower than 900 CSS px); the AC does not say which size to set, so the test can't be reproduced from the sentence.
   - Suggested change: "Given `outline.pdf` with a reading area of 800 CSS px (single-page mode, F-003 AC-7) showing page 5 ... when I widen the reading area to 1,200 px so [4, 5] shows ...". The same applies to the Edge case "Window narrows".

6. **Row label under an F-040 offset is not exact** (should)
   - Where: AC-2, `two-pages.pdf` with `pageOffset: 1`
   - Problem: "reads F-040's label for page 2, not `Page 2`" names no expected text. `two-pages.pdf` has no labels, so the label is whatever F-040's `applyPageOffset` gives for page 2 with offset 1; the AC should not depend on the builder looking it up.
   - Suggested change: write the row as F-040 defines it, for example `1 · page 2` (check F-040 AC-1/AC-4 for the exact string), or use `outline.pdf` with `pageOffset: 3` and give its row text.

7. **Loading state is missing from AC-4's key rules** (should)
   - Where: AC-4 vs "Input map" row for `B`
   - Problem: the input map says `B` does nothing "while loading", AC-3 disables the ribbon while loading, but no AC states `B` and `Ctrl+Shift+B` during loading. A pending press could also be lost or queued.
   - Suggested change: add to AC-3: "while loading, `B` does nothing and is not queued; after the load, `B` works".

8. **AC-1 and AC-2 each carry many behaviors** (should)
   - Where: AC-1 (add, remove, click, RTL, single-page, widen, restart, no side effects, scanned), AC-2 (panel, open/close, labels, jump plus Back, DeepWork, offset, delete, focus, live update, 640 × 480)
   - Problem: hard to trace; a failure doesn't say which behavior. The spec is already at 7 ACs, so splitting is not possible without merging others.
   - Suggested change: leave the ACs, but require the test plan to name one test per sentence group (for example `F039_AC1_rtlFirstPage`, `F039_AC2_deleteMovesFocus`), and tell the tester so at Gate 2. Move the 640 × 480 toolbar check to AC-3 only if it stays one sentence.

9. **Backlog item not tagged** (nice)
   - Where: `docs/backlog.md` line "[2026-11-20] Bookmarks: mark pages without highlighting ..."
   - Problem: no `→ F-039` tag, so the backlog and spec do not link.
   - Suggested change: tag it at Gate 2.

10. **Notice wording leaves out the page offset** (nice)
    - Where: "Notice wording"
    - Problem: the file now also holds `pageOffset` (F-040) and `direction`; "reading position and bookmarks" is again incomplete. Not wrong for this spec.
    - Suggested change: consider "reading position, page numbers and bookmarks", or "saved data for", decided once with F-040 so the four texts change only once.

11. **Quick double `B` and held `B` wording** (nice)
    - Where: AC-4 "a held `B` (repeat) toggles once per press" and Edge "Two quick `B` presses"
    - Problem: the AC does not say what the test does: send `keydown` with `repeat: true`. A tester will guess.
    - Suggested change: "a `keydown` of `B` with `repeat: true` is ignored".

### Parallel answer
F-039 cannot run in parallel with any of the three.
- **F-037 and F-040:** `depends_on` both and needs both merged first (jump function and `usePageLabels`). F-040 also edits `book-state.ts`, `ipc.ts` and the preload, which F-039 edits too; F-037 and F-040 both change `navigation.tsx`.
- **F-038:** reads F-039's `bookmarkPages` and changes the same indicator row in `navigation.tsx`. The spec recommends F-039 first. Both would also change the toolbar and `panel-store` area if F-038 adds a control. F-038's spec has no file yet (`docs/features/` has none), so a final answer is open; a safe order is F-040, F-037, F-039, F-038.

Fixed since the previous round: first round.
