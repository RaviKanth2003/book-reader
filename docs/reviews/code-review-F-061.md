# Code review: F-061 Rail and View menu

## Round 1 — 2026-12-25
Verdict: APPROVED (0 blocking, 1 non-blocking)

The merge still waits for the main session's e2e run of the feature specs and the regression suite
on 22ae462. This review did not run them and does not count them as passed.

### Checks
Run by the pipeline on 22ae462; not re-run here.

| Check | Result |
|---|---|
| typecheck / lint / check-pins | pass |
| unit | pass (1465/1465) |
| check-ac F-061 | pass (7 of 7) |
| e2e | running in the main session, result not seen. Before the merge of main: 361 of 362, the one failure (`F061_AC3`, white frame in Dark) fixed in dcc0a43 |

- The builder's commit (c7adb32) and the frame fix (dcc0a43) change no test file. Test changes are
  in the tester's commits (1541c46, c5a6067). No sign of a broken-code check.
- No broken versions tried: the feature adds no saved data, IPC or `src/main` change. The two saved
  choices reachable from the menu (theme, direction) use the toolbar's own functions, and
  `F061_AC3` asserts both saved files.
- Test changes for existing specs are limited to Margin; `F058_AC7_nothingMoves` still compares
  Classic's boxes before and after.

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F061_AC1_rail` | |
| AC-2 | yes | `F061_AC2_railButtons` (regression case) | |
| AC-3 | yes | `F061_AC3_viewMenu`, `F061_AC3_menuKeysAndFocusReturn` | see finding 1 |
| AC-4 | yes | `F061_AC4_titleOnBar` | |
| AC-5 | yes | `F061_AC5_libraryAndNotebook`, `F061_AC5_tabResetsOnShowAndHide` | |
| AC-6 | yes | `F061_AC6_leftZoneInMargin`, `F061_AC6_fullscreenRail` | |
| AC-7 | yes | `F061_AC7_classicToolbarBack` | |

### Findings
1. **An old Margin toolbar rule narrows the View menu's group gaps** (non-blocking)
   - Where: `src/renderer/src/styles.css`, the `@media (width < 1180px)` block of F-058
     (`[data-overlay='toolbar'] > div { gap: 6px }`)
   - Problem: the rail now carries `data-overlay="toolbar"` and the menu panel is its direct child
     `div`, so the rule beats `.view-menu`'s 12 px gap. Under 1180 px the groups sit 6 px apart.
     Cosmetic; every control works. The rail itself is not affected (its own rule is more specific).
   - Suggested fix: drop the F-058 toolbar-only rules for Margin (no toolbar is drawn there any
     more), or limit them to `header`.
