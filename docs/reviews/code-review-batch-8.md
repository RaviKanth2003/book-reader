# Code review: backlog batch-8 (Team C fast lane)

## Round 2 — 2026-11-27
Verdict: APPROVED (0 blocking, 4 non-blocking)

Diff reviewed: `git diff main...HEAD`; the round 2 change is commit `35c6d78`
(`e2e/highlight-notes.spec.ts` only).

### Checks
Taken from the verify stage after the last change (not re-run; no doubt needed a re-run).

| Check | Result |
|---|---|
| build | pass (only "use client" directive warnings) |
| typecheck | pass |
| lint | pass |
| unit | pass (135 files, 1082 tests) |
| e2e (8 highlight specs) | pass (89 tests, 4.4 min; one more than round 1 = the new rtl badge test) |
| check-pins | pass |

### Items
Unchanged from round 1, except: the note badge test (ADV-11) now runs in both reading directions
(`F016_ADV11_badgeClearOfHighlightText_ltr` / `_rtl`). `openBookAt` switches the direction before
going to page 2, so the rtl run really lays the spread out right to left. The test body and its
assertion (zero overlap between the badge and every highlight rect) are unchanged.

### Findings
No new findings. Round 1 non-blocking findings 2–5 stay open for the backlog / merge step.

### Fixed since the previous round
- 1. Badge test covers only one reading direction (blocking): fixed in `35c6d78`.
- 2. F008_AC1 flake stays open (non-blocking): still open, correctly left open in the backlog.
- 3. Specs still describe the old positions (non-blocking): still open (main session at merge).
- 4. Log line re-implements the pair rule (non-blocking): still open.
- 5. Test name and placement (non-blocking): still open.

## Round 1 — 2026-11-27
Verdict: CHANGES REQUESTED (1 blocking, 4 non-blocking)

Diff reviewed: `git diff main...HEAD` (6 commits, 13 files: `src/`, `e2e/`, `docs/backlog.md`).
The two-dot diff also shows doc changes that landed on `main` after the branch started; they are
not part of this batch.

### Checks
Taken from the verify stage (not re-run; no doubt needed a re-run).

| Check | Result |
|---|---|
| build | pass (only lucide-react "use client" warnings) |
| typecheck | pass |
| lint | pass |
| unit | pass (135 files, 1082 tests) |
| e2e (8 highlight specs) | pass (88 tests, 4.5 min) |
| check-pins | pass |

### Items
| Item | Done | Test(s) | Notes |
|---|---|---|---|
| Highlight pill above the first selected line (text and area) | yes | `ADV02_pillIsAboveTheFirstSelectedLineAndCoversNoText`; `F008_AC1_*` and the area pill test updated to "8 px above" | New test would fail on the old code (pill was below). Falls back to below only when there is no room above |
| Flaky `F008_AC1_dragAndHighlightButton_ltr` | not fixed, left open | none | Not reproduced (12/12 under load); cause and a possible fix written into the backlog line, which stays open. Honest, see finding 2 |
| Note badge clear of the text (ADV-11) | yes | `F016_ADV11_badgeClearOfHighlightText` | Badge now sits just above the line end (below when no room). Test runs in one direction only, see finding 1 |
| Bigger aligned colour dots (ADV-15) | yes | `ADV15_colourDotIsBigAndCentredOnFirstLine` | 12 px dot, centre at 16 px = label line centre. Old 8 px dot fails the test |
| Export: escape line starts after leading spaces | yes | 4 new rows in `TEXT_CASES` | Applied per note line (`noteOf` splits lines first); spacing kept as the learner decided |
| Restore log line in page order | yes | `F029_restoreLogLinePrintsPagesInPageOrder` | Old code printed "pages 3–2" and "a pair" for unlinked items: test fails on it |
| Flaky `F007_AC5_limitCountsValidItemsOnly` | yes | same test, timeout 5 s → 60 s | Vitest's default 5 s timeout was the timing dependency; no assertion changed |
| E2e: pair with different colours per half | yes | `F029_AC3_halvesWithDifferentcoloursDrawnInFirstPartColour` | Mint/pink halves, both pages read `mint` |

No assertion was weakened: the changed pill assertions move from "below" to "above" as the
learner decided, with the same 2 px tolerance.

### Findings
1. **Badge test covers only one reading direction** (blocking)
   - Where: `e2e/highlight-notes.spec.ts:132` (`F016_ADV11_badgeClearOfHighlightText`)
   - Problem: the backlog item asks for "badge box doesn't intersect the highlight's text boxes,
     in both directions", and CLAUDE.md says layout tests run in both reading directions. The test
     opens the book once with the default direction.
   - Suggested fix: loop the test over `DIRECTIONS` (as `F008_AC1_*` does) and pass `direction`
     to `openBookAt`.

2. **F008_AC1 flake stays open** (non-blocking)
   - Where: `docs/backlog.md:120`
   - Problem: the commit subject names the flake, but it was not fixed (not reproducible). The
     backlog line correctly stays open with the analysis.
   - Suggested fix: none in this batch; the main session should not count it as done.

3. **Specs still describe the old positions** (non-blocking)
   - Where: `docs/features/F-008-text-highlighter.md:140` ("8 px below the selection's last
     line"), `docs/features/F-009-area-highlighter.md:80` ("8 px below its bottom edge"),
     `docs/features/F-016-highlight-colors-notes.md:142` ("an 8 px dot") and its badge wording
   - Problem: code and spec now disagree (the learner decided the change, ADV-02/11/15).
   - Suggested fix: the main session updates the wording at merge.

4. **Log line re-implements the pair rule** (non-blocking)
   - Where: `src/main/highlights/highlights.ts:305-306`
   - Problem: `what` checks "same `groupId`" with casts (`groupId` is already `unknown` on
     `Highlight`) instead of the shared `isLinkedPair`, so two items with the same non-UUID
     `groupId` would log "a pair". Log wording only.
   - Suggested fix: use `isLinkedPair(items)` from `shared/highlight-pairs`.

5. **Test name and placement** (non-blocking)
   - Where: `e2e/cross-page-highlights.spec.ts:268`
   - Problem: "Differentcolours" casing; the AC-3 test sits under the "AC-4" heading comment.
   - Suggested fix: `...WithDifferentColours...`, move it above the AC-4 heading.
