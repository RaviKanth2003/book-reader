# Code review: backlog batch-20 (Team C fast lane)

## Round 1 — 2026-12-26
Verdict: APPROVED (0 blocking, 1 non-blocking)

Diff reviewed: `git diff main...HEAD` (up to 30da4e2). The requirements are the backlog items; there is no spec or plan.

### Checks
The brief held no pipeline results, and another team's final run was using the PC, so only one unit file was run.
The full set still has to pass before the merge.

| Check | Result |
|---|---|
| unit, `cover-queue.test.ts` only | pass (13 of 13) |
| old and new `findAcIds` over every file in `docs/features` | same numbers for every spec; no `- AC-n` line left uncounted except the removed ones |
| typecheck / lint / full unit / build / e2e / check-pins | not run by the reviewer |

### Items
The failing-test commits were read (each records its failure message), not replayed.

| Item | Done | Evidence |
|---|---|---|
| piles-drag-frame | yes | Failing e2e first (16c1632), in Light, Sepia and Dark. The shelf reaches up by at most 34 px (`shelf.tsx` `--raise`) and the frame by 8 px more, so 44 px leaves 2 px. The room is there at rest; the test also checks that no board moves. The 44 px applies under Reading now and between rows; with nothing being read the 20 px under the header is unchanged. The column maths uses only the 24 px column gap, and no code or test uses the old 30 px row gap. F-069 and F-057 give no row distance; the design file does (finding 1) |
| open-pages-limit-after-rescan | yes | Failing unit test first (b6e7fd8). The new queue waits for the old one's `idle()` before it starts anything, so the 15 s start after that wait and two loads can't overlap. A queue cancelled while waiting stays un-idle until the older one settles, so a chain of rescans is safe too. If the old load never settled, the pictures would stay plain and covers would wait, as covers already did; no new wait without an end for them, and the book is no longer remembered as failed. Only a promise is kept, no timer or listener |
| ac-ids-two-line-note | yes | Failing test first (ba3d1de). A note runs on only to an indented line that is not blank and not a `- ` item, and still needs `):`, so an unclosed note can't swallow the next AC. Windows line endings are tested |
| split-shelves-refusal-test | yes | Compared case by case: every refusal is there, each through the unchanged `refused` helper (disk, memory, log). The 28 creates are gone from the limit case, but the restore test still makes shelves up to the 30th through `create`, so a limit of 29 still fails |
| busy-pc-e2e-failures | yes | See below. No assertion removed or changed, no limit made longer |

### The added waits: do they hide something a reader could meet?
| Wait | Verdict |
|---|---|
| F031, all titles saved before the "before" snapshot | No. The late write is the Library's own title cache, not the backup or restore. The comparisons are unchanged, and the counts (3, 4 and 1) are exact |
| F059, the contents panel is gone before measuring | No. The boxes were taken on both sides of the panel's removal: 584 less the panel's 320 is 264, inside the limit of 339. Back and the chapter line move together, so no overlap is drawn |
| F063, one frame after the Settings dialog closes | Harmless. The app does refuse keys until the dialog's `close` event (`settings-dialog.tsx`, the shared `modalOpen` flag), normally one frame. A reader would have to press the next shortcut within that frame, and pressing again works |

### Findings
1. **The design file still says the rows are 30 px apart** (non-blocking)
   - Where: `docs/design/margin/library-piles.md:21`
   - Problem: the app now has 44 px between rows of shelves and under Reading now. A later comparison with the
     drawing would report the new distance as a fault, or someone would set it back.
   - Suggested fix: write 44 px there, with the reason (34 px lift plus the 8 px frame); 30 px stays between the
     boards of one shelf.
