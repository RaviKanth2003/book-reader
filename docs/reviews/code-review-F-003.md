# Code review: F-003 Book spread

## Round 1 — 2026-11-20
Verdict: APPROVED (0 blocking, 3 non-blocking)

Reviewed `git diff main..HEAD` (5a1b014 plan, 5d4927e tests, c672514 build). c672514 changes no
test file (`git show c672514 --name-only` has no `*.test.*` and no `e2e/` path).

### Checks
| Check | Result |
|---|---|
| build | pass (only the old lucide-react `"use client"` bundler warning) |
| typecheck / lint | pass / pass |
| unit (`npm test`) | pass, 311/311 in 35 files |
| e2e (book-spread, open-book, open-ui, open-errors, app) | pass, 31/31 in one run |
| check-ac -- F-003 | pass, all 7 ACs have a test |
| check-pins | pass |

**Mutation spot checks** (temp copy outside the repo, deleted afterwards):
| Broken code | Result |
|---|---|
| Cover put on the `first` side (`spreads.ts`) | `F003_AC4_slotSidesBothDirections` fails |
| Partner's wideness ignored, so an unpaired page pairs with a wide one | `F003_AC2_wideEdgeCases` fails |
| `BookView` always computes `ltr` | `F003_AC4_sidesAndDirectionToggle` and `F003_AC7_singlePageWhenNarrow_rtl` fail |
| Single-page threshold moved (`spreadModeFor(area.width + 200)`) | both `F003_AC7_*` fail |
| Lone left/right page scaled like a full-width page, not as half a pair | **nothing fails** (finding 2) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F003_AC1_portraitBooksBothDirections` | 106 and 119 pages, 1 and 2 pages, flattened = 1…n, both directions |
| AC-2 | yes | `F003_AC2_widePagesAloneBothDirections`, `F003_AC2_wideEdgeCases` | All edge cases from the spec, incl. the unpaired page before a wide page and the post-rotation size |
| AC-3 | yes | `F003_AC3_allLandscapeCentered`, `F003_AC3_allLandscapeOneCentered` | e2e checks pages 1 and 2; the unit test covers all 329 |
| AC-4 | yes | `F003_AC4_slotSidesBothDirections`, `F003_AC4_sidesAndDirectionToggle` | Cover right / 106 left / [2,3]; toggle keeps pages and `currentPage`; rtl cover left and 106 right in the unit test |
| AC-5 | yes | `F003_AC5_pairSameHeightCentered`, `F003_AC5_lonePageLikeAPair`, `F003_AC5_mixedHeightsFit` | e2e proves 1600 × 900 and the 1440 × 804 reading area first |
| AC-6 | yes | `F003_AC6_widePageCenteredFits`, `F003_AC6_landscapePageFits` | True ratio read through the harness; both directions |
| AC-7 | yes | `F003_AC7_spreadIndexAndMode`, `F003_AC7_singlePageWhenNarrow_ltr/_rtl` | Threshold on the reading area (plan N1): 1000 px window = 840 single, 1400 = spread |

**Spec rules checked in the code:**
- **D17 pairing:** `spreads.ts:58-79` puts the cover alone (centered if wide). A wide page is alone. A page whose partner is wide, or the last page, is alone. Pairing restarts after it.
- **Sides:** in ltr, pairs go `first`=left; the lone cover goes right; other lone pages go left; wide pages and single mode go center. rtl swaps them; `pages` don't change.
- **Layout:** a lone page is laid out as a pair of two copies of itself and touches the center line (`spread-layout.ts:86-91`). A centered page uses the whole available box. Heights are floored, so both pages are the same height.
- **`PageCanvas` contract:**
  - `loadPageSizes` returns null unless there is exactly one size per page, so every page drawn is in 1…pageCount.
  - Sizes are whole pixels, or 0 × 0 (placeholder) before the first measurement.
  - Keys are `view:page`, so a direction toggle keeps the canvases and a new book never reuses old ones.
- **`currentPage`:** only read. `app.tsx:50` passes it; nothing in `src/renderer/src` writes it except the store.
- **No stale sizes:** a new `doc` resets the sizes to `pending` during render and raises `view`. A late answer is dropped by `active` and by the `previous.doc === doc` check. `doc` and `book` are set in one store `set()`, so the doc and `currentPage` never mismatch.
- **UI:**
  - The new `selected` Button variant is a justified deviation from the plan's `text-accent`. Measured contrast of `--accent-hover` on `--accent-soft`: Light 5.38, Sepia 5.32, Dark 6.09; plain `--accent` would be 4.25, 4.23 and 4.72.
  - Tokens only, `aria-pressed`, `role=group` with a label, native buttons with the global focus ring.
  - The Light and Dark screenshots look right, apart from finding 3.

### Findings
1. **F-001's `bookView_refitsOnResize` is flaky because of a test bug, not product code** (non-blocking; quick tester fix recommended before merge)
   - Where: `e2e/open-book.spec.ts:361-377`
   - Problem: `insideArea()` asserts with `expect` inside the `expect.poll` callback. Playwright 1.65.1 calls the callback outside its retry `try` (`invokePollMatcher`, `await actual()`). So a single measurement taken mid-resize, before the page has re-fitted, throws and fails the test instead of being retried. The builder saw about 2/50 failures before F-003 and 1/56 after, so F-003 doesn't make it worse. It doesn't block F-003. But the full suite runs at the release gate, so a known flake there costs reruns and trust. The fix is a few lines in a test file, which is the tester's job.
   - Suggested fix: the tester makes the poll callback return a plain value (the page height, or a "fits" boolean) without asserting. Then it runs the inside-the-area assertions once, after the poll has settled. This doesn't weaken the test: the same bounds are still asserted.
2. **`F003_AC5_lonePageLikeAPair` can't catch a lone page that is too large** (non-blocking)
   - Where: `src/renderer/src/lib/spread-layout.test.ts:83-98`
   - Problem: the test only uses the 1440 × 804 area, where the height limits both a pair and a lone page. So the "same scale as a full pair" rule is never tested where it matters. A mutation that scaled the lone page against the full width still passed. In a width-limited spread area (for example 900 × 1000), such a bug would push the cover past the reading area's right edge. The code is correct today.
   - Suggested fix: add the same assertions for a width-limited area (for example 900 × 1000 or 1000 × 1200), including that the lone page stays inside the margins.
3. **The Dark theme screenshot catches the toolbar mid-fade** (non-blocking)
   - Where: `e2e/book-spread.spec.ts:237-254` (and `test-results/f003-ui/dark-spread.png`)
   - Problem: the screenshot is taken right after `data-theme` changes, while `transition-colors` on the Open and ghost buttons is still running. In `dark-spread.png`, "Open" and "Right to left" look dimmed and washed out. The screenshot can't be trusted for the ui-design "looks right in Dark" check. (The active button's color check is fine, because `selected` has no transition.)
   - Suggested fix: run the theme loop with `reducedMotion: 'reduce'` emulated (`styles.css`'s reduced-motion rule then limits transitions to `opacity`, so colors switch at once), or wait for the transitions to end before each screenshot.

### Fixed since the previous round
- (first round)

### Learner's decision (Gate 2, 2026-11-21)
Option (a): F-003 is `done`; findings 1-3 go to `docs/backlog.md`.
