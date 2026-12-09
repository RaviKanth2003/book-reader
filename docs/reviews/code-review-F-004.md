# Code review: F-004 Navigation

## Round 2 — 2026-11-21
Verdict: APPROVED (0 blocking, 3 non-blocking)

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass / pass / pass, no warnings |
| unit (`npm test`) | pass, 322/322 |
| e2e (navigation, book-spread, open-ui, open-book) | pass, 36/36 |
| 8b49e42 changed no test file | confirmed: only `components/ui/button.tsx` and `features/navigation/page-indicator.tsx` |

### Fixed since the previous round
- 1 (indicator was a restyled plain `<button>`): **fixed.** `page-indicator.tsx` renders
  `<Button variant="raised" size="sm" shape="pill">` and keeps `data-testid`, `title`,
  `aria-keyshortcuts`, `tabular-nums` and the ref (the focus target after go-to closes). The new
  `raised` variant uses tokens only. One padding class per button (the `PADDING` table) avoids
  a Tailwind class-order conflict.
- Other `Button` users are unchanged: with the default `shape="rounded"`, each gets the same
  set of classes as before (`rounded-md` plus the old `px-3`/`px-4`/`px-6` for sm/md/lg), only
  in a different order, which doesn't matter because none of them conflict. Checked for the
  toolbar "Open" button (secondary sm), the direction toggle (ghost/selected sm), the empty
  state (primary lg), the go-to "Go" button (primary md) and the toast dismiss button (ghost sm).
  The new `light.png` screenshot shows the indicator pill as it looked in round 1.
- 2–4: still open. Non-blocking; the learner decides (backlog by default).

## Round 1 — 2026-11-21
Verdict: CHANGES REQUESTED (1 blocking, 3 non-blocking)

### Checks
| Check | Result |
|---|---|
| build | pass (only the lucide `"use client"` bundler notice, there since F-002) |
| typecheck | pass |
| lint | pass, no warnings |
| unit (`npm test`) | pass, 322/322 (37 files) |
| e2e (navigation, book-spread, open-book, open-ui, open-errors, app) | pass, 42/42 |
| check-ac F-004 / F-001 | pass, 7/7 and 7/7 |
| check-pins | pass |
| 8f25ec2 changed no test file | confirmed (`git diff --stat 8f25ec2~1 8f25ec2`) |
| Flake fix `bookView_refitsOnResize` | not weakened: same bounds and `large > small` assertions, now made once after two equal samples 100 ms apart |
| Mutation spot-checks (temp copy outside the repo) | labels-first off → `F004_AC6_goToLabels` fails ("1" → 1, not 22). Focus hand-over off → `F004_AC7_keyboardOnlyAndFocus` fails (focus `null`). Repeat-key limit off → `F004_AC4_wheelAndRepeatRateLimit` fails. Focus filter off, or inputs treated as `'other'` → **every e2e still passes** (finding 2) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F004_AC1_keysLtr`, `F004_AC1_nextAndPreviousPage`, `F004_AC1_keysTurnSpreadsLtr` | Modifiers per plan N2 |
| AC-2 | yes | `F004_AC2_keysRtl`, `F004_AC2_rtlKeysAndButtons` | Arrow sides and icons follow direction |
| AC-3 | yes | `F004_AC3_endsUnchanged`, `F004_AC3_endsAndHomeEnd_bothDirections`, `F004_AC3_noBookOrLoadingDoesNothing` | Listeners exist only while `Navigation` is mounted; disabled while loading |
| AC-4 | yes | `F004_AC4_rateLimitFakeClock`, `F004_AC4_wheelToAction`, `F004_AC4_wheelAndRepeatRateLimit_bothDirections` | Non-passive wheel; Ctrl+wheel prevented |
| AC-5 | yes | `F004_AC5_goToNumberNoLabels`, `F004_AC5_goToPageByNumber_bothDirections` | |
| AC-6 | yes | `F004_AC6_goToLabels`, `F004_AC6_indicatorForms`, `F004_AC6_goToLabelsAndIndicator_bothDirections`, `F004_AC6_labelEdgeCases` | D19 labels first; EJ values match FIXTURES.md (page 12 "xi", 13 "xii", 22 "1") |
| AC-7 | yes | `F004_AC7_focusedControlsKeepTheirKeys`, `F004_AC7_indicatorFollowsEveryRoute_bothDirections`, `F004_AC7_keyboardOnlyAndFocus_bothDirections` | See finding 2 |

Also checked, no findings: `currentPage` changes only through the store's `setCurrentPage`
(`navigation.tsx:25`, `:100`), read at event time; next/previous use the first page of the
neighbouring spread from `computeSpreads` (D17) and keep page numbers (D16); go-to sets the exact
page (13 for "xii"). Both listeners are removed in the effect cleanup, and `BookView` remounts
`Navigation` per document (`key={current.view}`), so a new book gets new listeners, labels and
limiter. Ctrl+O works in the go-to input (app-events has no focus filter) and opens one dialog.
AltGr (Ctrl+Alt) gives no action. No network, IPC or dependency changes.

### Findings
1. **The page indicator is a restyled plain `<button>`** (blocking)
   - Where: `src/renderer/src/features/navigation/page-indicator.tsx:14-22`
   - Problem: the spec's UI section says "Follows the `ui-design` skill", and the skill says
     "Reuse these; don't restyle a plain `<button>` in a feature" (checklist: "Reuses
     `components/ui/`; no one-off restyled native controls"). The pill duplicates `Button`'s
     cursor, hover fade and focus behavior by hand, so a later change to `Button` (disabled
     look, focus, motion) won't reach it. The builder flagged it; the reason given (Button is
     always `rounded-md`) is a gap in `Button`, not a reason to bypass it.
   - Suggested fix: give `components/ui/button.tsx` a pill shape (a `shape` prop or a `pill`
     variant using `rounded-pill bg-surface-raised`) and render the indicator through it, keeping
     `data-testid`, `title`, `aria-keyshortcuts` and `tabular-nums`.

2. **No test proves the focus rules' wiring; breaking it passes every e2e** (non-blocking)
   - Where: `use-navigation-input.ts:26-31` (`focusKindOf`) and `:52`; tests
     `e2e/navigation.spec.ts:545-548` and the go-to tests (which type with `fill`).
   - Problem: the code is right (Space, arrows, Home/End in the go-to box don't page; a focused
     button keeps Space and Enter). But with the `isGlobalKey` check removed, or with inputs
     treated as `'other'`, all navigation e2e tests still pass: `fill` sends no keydown, and
     Space is only pressed on "Next spread", where the global "next" and the button's click give
     the same result. Only the pure `isGlobalKey` table is tested.
   - Suggested fix (tester): in AC-7, press Space on a focused "Previous spread" (must go back);
     in AC-5, with go-to open, press `ArrowLeft`, `Home` and type `1 2` with the keyboard, then
     assert `currentPage` is unchanged. Cheap to fold into the fix round for finding 1.

3. **Holding Enter on a focused arrow isn't rate-limited** (non-blocking)
   - Where: `page-arrows.tsx:73`, `:88` (`onClick`), with `isGlobalKey` leaving Enter to the
     button.
   - Problem: Chromium fires a click for every repeated Enter keydown on a focused button, so a
     held Enter on "Next spread" turns about 30 spreads a second, past the Input map's "held-down
     (repeat) key events share one limit". Reasoned from Chromium's behavior, not reproduced
     (synthetic repeats don't trigger default actions).
   - Suggested fix: backlog; e.g. on an arrow, handle a repeated Enter keydown by
     `preventDefault` plus the shared limiter.

4. **Go-to-page has UI the spec doesn't list** (non-blocking)
   - Where: `go-to-page.tsx:55-57` (visible "Go to page" label), `:67` (placeholder), `:72-74`
     (primary "Go" button), `:83` (danger icon).
   - Problem: the spec says "a small input with its message below it". The extras are
     reasonable (mouse submit, ui-design's icon-with-errors rule) and the screenshots look
     right in all three themes, but the spec should say what was built (Definition of Done).
   - Suggested fix: the learner accepts or drops them; if accepted, add one line to the spec's
     UI section.

UI checklist (screenshots `test-results/f004-ui/{light,sepia,dark}.png`): tokens only; arrows
56 px in the side strips, semi-transparent, over no page; indicator pill below the spread with
tabular numbers; go-to panel readable in all three themes; focus outline checked by the AC-7
test; `Escape` closes go-to; arrows have `aria-label` plus a tooltip with the shortcut. Only
finding 1 fails the checklist.

Test nit, no finding number: the "shared limit" step (`navigation.spec.ts:327-334`) sends the
wheel and the key in two `evaluate` calls with a 50 ms wait between them. The real gap isn't
measured, so a slow machine (gap ≥ 200 ms) fails with a misleading [6, 7]. Backlog.

### Fixed since the previous round
- (first round)

### Learner's decision (Gate 2, 2026-11-21)
F-004 is `done`. Finding 4: keep the extra go-to UI; added to the spec. Findings 2 and 3 and the AC-4 timing note go to `docs/backlog.md`.
