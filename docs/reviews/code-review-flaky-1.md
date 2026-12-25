# Code review: backlog flaky-1 (test-quality batch)

## Round 1 — 2026-12-23
Verdict: APPROVED (0 blocking, 1 non-blocking)

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (run before this review) |
| unit | pass (177 files, 1337 tests; run before this review) |
| e2e web-search, link-dialog, meaning, back-after-jump | pass (37 of 37; run before this review) |
| check-pins | pass (run before this review) |
| check-ac | not applicable (no feature) |

Change: three e2e specs and `docs/backlog.md`; no app code. No assertion removed or weakened.

### Items
| Item | Done | Notes |
|---|---|---|
| web-search fixed waits (2026-12-10, 2026-12-21) | yes | `pastRateLimit` waits for main's "opened" log line (written after `markOpened`), then the rule's own 1,150 ms |
| `F035_AC4_searchSiteSettingPersists` | yes | `closeSettings` waits for focus on the gear button |
| F-028 AC-5 'D does nothing while a dialog is open' | yes | in `F028_AC5_...`, with a positive control |
| `F037_AC4_backKeyRules` | yes | same focus wait after closing Settings |
| `F037_AC5_historyBelongsToOneBook` own-card step | yes | history `[2]`, page and Back button asserted |

### The new D step can fail
Temporary mutations, all reverted and rebuilt (tree clean):
- Only `modalOpen` forced to `false` for the highlight keys: still passes, because the link
  question's capture listener also drops the key (two layers; expected).
- `modalOpen` forced to `false` and `d`/`D` let through that listener: fails with
  "D opened no meaning popup". The step guards the behaviour.

### Findings
1. **`pastRateLimit` assumes every `openExternal` call is a successful search** (non-blocking)
   - Where: `e2e/web-search.spec.ts:68-77`
   - Problem: it compares all recorded URLs with `[search] ... opened (` lines, so a later caller
     that uses it after a rejected open or a web-link open would time out. No current caller fails.
   - Suggested fix: say so in its comment, or count rejected opens too.
