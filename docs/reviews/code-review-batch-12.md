# Code review: batch-12 (backlog fast lane, Team C)

## Round 1 — 2026-11-28
Verdict: APPROVED (0 blocking, 3 non-blocking)

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (orchestrator run; only lucide-react "use client" warnings) |
| unit | pass (137 files, 1104 tests; orchestrator run) |
| e2e window-state + quiet-window | pass (7 of 7; orchestrator run) |
| check-pins | pass (orchestrator run) |
| Reviewer walk: ADV-24 done-criterion (kit arms 'open', clicks the web link in links.pdf) | pass: records `https://example.com/`, question closes |
| Reviewer walk: ADV-22 maximized window, 3 restarts at 125% and 150% | pass: restore size stays 802 x 702, un-maximize gives 802 x 702 |

The two reviewer walks were temporary files in the git-ignored `.advisor/walks/`, removed after the run.

### Item coverage
| Item | Done | Test / evidence | Notes |
|---|---|---|---|
| ADV-22 window width grows at each start | yes | e2e `ADV22_sizeStaysTheSameAfterThreeRestarts_at_125%/150%` (committed first in edce179, failed 802 vs 807); unit `ADV22_notMaximized_savesOuterBoundsNotNormalBounds`, `ADV22_maximized_savesNormalBounds` | Saves outer bounds when not maximized (`window-state.ts:117-121`) and restores outer bounds with a rounding correction (`window.ts:61`, `setOuterBounds`). Position untouched, as the item says. |
| ADV-23 packaged exe company and copyright | yes | `scripts/after-pack.mjs:23-24` sets CompanyName and LegalCopyright via rcedit (electron-builder stamping is off, so nothing overwrites them) | No packaged build checked in this review; the change is a two-key addition to the existing rcedit call. |
| ADV-24 advisor kit link answer 'open' | yes | Reviewer walk above | Mirrors `e2e/link-dialog.spec.ts:263-267`: wait until drawn, then 400 ms past OPEN_GUARD_MS (300 ms from ready). |

### Findings
1. **`setOuterBounds` has no unit test** (non-blocking)
   - Where: `src/main/window.ts:96-106`
   - Problem: the correction loop (converges, gives up after 4 tries) is only covered through the e2e. A fake with `setBounds`/`getBounds` that adds 1 px would pin its behaviour cheaply.
   - Suggested fix: add a small unit test with a fake window (backlog).
2. **A window closed while minimized still saves normal bounds** (non-blocking)
   - Where: `src/main/window-state.ts:120-121`
   - Problem: the comment says normal bounds round differently under scaling; closing from the taskbar while minimized may still add a few px once per such close. Not part of the item's scenario; not measured.
   - Suggested fix: check with a minimized close at 125% and, if it grows, save the last known outer bounds instead (backlog).
3. **ADV-23 backlog line: "(done in batch-12)" is not at the start** (non-blocking)
   - Where: `docs/backlog.md:172`
   - Problem: the lane rule says to prefix the item's text; here it sits after the date and tag, so a triager scanning line starts could take it as still open.
   - Suggested fix: move the marker to the front when merging.
