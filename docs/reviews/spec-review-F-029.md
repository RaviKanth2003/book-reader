# Spec review: F-029 Cross-page highlights

## Round 1 — 2026-11-26
Verdict: NEEDS CHANGES (3 blockers, 6 should, 3 nice)

Is option (b) safe for older app versions? Yes for reading and for add, update and restore:
the v0.2 contract "Item rules" says "Unknown keys in a valid item are kept and written back",
F-016 `update` "keeps every other key of the item unchanged", and `restore` keeps unknown keys
(v0.4 contract). So an older build never strips `groupId`, and with no bump it opens the file as
ordinary highlights. The one older-app action that changes a pair is deleting one half, which
leaves a lone half (AC-5 covers that). The real data-loss risk is not the older app; it is the
spec's own `remove`/`update` rule (finding 1).

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | principle 3, ADV-17; backlog line 95 |
| ACs Given/When/Then, observable | pass | AC-1 to AC-5; AC-5 bundles too much (finding 7) |
| No vague words | pass | none found |
| Error, empty, loading states | fail | pair restore and remove failure paths not stated (findings 2, 6) |
| Edge cases listed | pass | Edge cases section; missing: only one half visible (finding 5) |
| Both reading directions | pass | "Right-to-left spread" edge case; AC-1 test plan says both directions but the AC text does not (finding 10) |
| Saved data via F-000, §8.1 | pass | `createSavedFile` patch; no bump justified by CLAUDE.md "Adding a field with a default needs no schemaVersion bump" |
| Input map | pass | `H` only, as F-008 |
| Page numbers 1-based | pass | "Pages 2–3", labels display only (D16) |
| Out of scope listed | pass | Scope, Out |
| Test plan maps every AC | pass | Test plan; `highlight-text.pdf` S3 spans pages 2 and 3 (FIXTURES.md) |
| Dependencies ready/done | pass | F-007, F-008, F-023 done; F-010, F-016, F-017 done (review) |
| Open questions empty | fail | 4 open questions (learner decisions, below) |

### Findings
1. **`remove` and `update` by groupId ignore the pairing rule** (blocker)
   - Where: Data and interfaces, Main: "`remove` and `update` act on the item and every item with
     its `groupId`"; AC-5.
   - Problem: AC-5 says items with a lone, bad or three-way `groupId` are "ordinary single
     highlights". But main would still delete or recolour every item sharing that id: deleting
     one "single" of a three-way group deletes three highlights, and an invalid half ("kept in
     the file unchanged and never shown", F-007 item rules) would be deleted or edited unseen.
     That is silent highlight loss (principle 3).
   - Suggested change: main uses the same pure pair test as the renderer (in `src/shared/`):
     `groupId` is a UUID, exactly two items carry it, both pass `isHighlight`, kind `text`, on
     different pages. Only then are both changed; otherwise only the item itself. Add to AC-5:
     "deleting one item of a three-item group removes exactly that item".
2. **Pair `restore` and `remove` contracts are undefined** (blocker)
   - Where: "`remove` resolves with the removed items and `restore` takes them back (all or
     none)"; the IPC list names only add, update, remove.
   - Problem: F-007 `restore(bookKey, highlight)` takes one item and F-008's Undo calls the
     store's `restore(highlight)`; `remove` resolved with nothing. The new signatures, the F-016
     32,768-character check per item, "id not present" for both, the 5,000 limit for two, and
     what happens when one id is already present are not stated. The builder would invent them.
   - Suggested change: `highlights:restore` takes `(bookKey, items: unknown[])` with 1 or 2
     items: all per-item checks, all ids absent, limit counted for the set, one patch, refused
     whole on any failure; `remove` returns `Highlight[]`; the store's `restore(items)`. Say
     which F-007 and F-008 tests change (single-item calls keep working).
3. **Open questions are not empty** (blocker, Gate 1 item)
   - Needs the learner; recommended answers are under "Decisions".
4. **Pair rule accepts any two pages** (should)
   - Where: Data and interfaces, Shared type: "two valid items on two different pages".
   - Problem: a hand-edited file could join page 2 and page 90 into "Pages 2–90", with a jump
     and selection far apart.
   - Suggested change: require consecutive page numbers (n and n+1), the only thing F-008
     makes; add it to AC-5's table.
5. **Only one half is on screen** (should)
   - Where: UI; F-008 AC-4 (Delete button), F-016 (colour and note controls).
   - Problem: with the spread [3, 4] only the second half is drawn, but "the note badge sits on
     the first part only" is off screen and the floating controls anchor to a part. The note
     would be unreachable from page 3.
   - Suggested change: controls and badge anchor to the first visible part. Add to AC-3: select
     from page 3 only, change colour, add a note.
6. **Pair add on a `changed` or read-only book** (should)
   - Where: Data and interfaces, Main `add`.
   - Problem: F-007's add runs `keepAside` first on a `changed` book and refuses read-only files;
     the two-item add does not say it does this once, before the single patch.
   - Suggested change: add that sentence and one unit test (changed book: one `keepAside`, both
     items in the fresh file; read-only: refused, nothing saved).
7. **AC-5 bundles five behaviours** (should)
   - Where: AC-5.
   - Problem: lone half, invalid half, bad id, three items and the 5,000 limit in one sentence;
     a failure is hard to trace. The spec has 5 ACs, so a split to 6 is allowed.
   - Suggested change: AC-5 "never half" (the four shapes: each an ordinary single, file
     unchanged, deleting it removes only it). AC-6 "limit": Given 4,999 highlights, when I make
     a two-page highlight, then nothing is saved (4,999 items) and F-007's limit toast shows once.
8. **Contract recorded in the wrong place** (should)
   - Where: Scope: "F-007's saved contract (`docs/releases/v0.2.md`)".
   - Problem: `color` and `note` and the IPC table live in `docs/releases/v0.4.md`; the
     `groupId` row and the changed add/restore/remove rows belong there too. F-029 is also
     missing from ROADMAP.md and the v0.4 build order and exit criteria.
   - Suggested change: name both release docs; add F-029 to ROADMAP and v0.4.
9. **Half edited by an older build: colours can differ** (should)
   - Where: Edge cases, last line (covers the note only).
   - Suggested change: add "colours differ: both parts are drawn in the first part's colour, and
     the panel row uses it"; cover in the `groupHighlights` unit test.
10. **AC-1 omits directions and the text split** (nice)
    - Add "in both reading directions" and "the two texts joined with one space equal S3".
11. **Text limit per part** (nice)
    - Each item keeps up to 2,000 characters, so a pair's joined text can be 4,000; say the
      panel and export use the joined text with no new cap.
12. **Scale** (nice)
    - Say `groupHighlights` is one pass with a map by `groupId` (F-010 AC-6: 5,000 highlights).

### Fixed since the previous round
- First round: nothing to compare.

### Decisions (open questions, recommended answers)
1. (a) or (b): choose (b). Unknown keys are kept by every older build; no bump needed.
2. Export heading: the first page's heading, quote unchanged.
3. Note location: on both items (as AC-3), so a half read by an older build keeps it.
4. Old split pairs: stay as two; no merge.
