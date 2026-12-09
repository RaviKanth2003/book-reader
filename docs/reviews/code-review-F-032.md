# Code review: F-032 Tiled rendering above fit (memory budget)

## Round 2 — 2026-11-29
Verdict: APPROVED (0 blocking, 2 non-blocking)

Reviewed `git diff b4852df..HEAD` (round 1 to c6245b6): 71cc2ac (AC-8 fix), dc2f5bb (its test),
ac43356 / 5f073f6 (Fable decisions), e911be7 / 20faf1f (spec, tests, plan, backlog), c6245b6 (AC-5
spec, decision 5). Source changes: only the AC-8 fix (`detail-drawer.ts` +6, `page-canvas.tsx` +10).
Test changes: the new AC-8 e2e test, the AC-1 rename and limit, the AC-4 comment. Nothing else changed.
The builder's 150-turn turn-count change to `e2e/memory-budget.spec.ts` is local and uncommitted
(decision 6, as Fable asked); not reviewed as code. Its results (05faef2, plan only) came in during
this round: see finding 7.

**Merge conditions (not findings of this round):** Fable's answer on decision 6 (the 150-turn run,
05faef2, fits neither branch of its rule: Tab levels at about 490 MB, but the highest total is 1572 MB),
and, after that, one run of the feature's e2e specs (`detail-drawing.spec.ts` and the
specs covering `page-canvas`), since no file records a run of the new AC-8 test after the fix.

### Checks
| Check | Result |
|---|---|
| typecheck / lint | pass (run here, at c6245b6) |
| unit | pass, 152 files / 1202 tests (run here; same count as round 1: no unit test added) |
| e2e (feature specs) | not run (laptop busy with decision 6's measurement, as instructed). Recorded: the AC-4 test twice after the fix (plan, "AC-4 threshold"), the AC-5 tests twice (plan, "AC-5 tolerances"). The fail-first of `F032_AC8_zoomStepCancelsRunningDetailRender` is reported by the main session, not recorded in a file |
| e2e `@slow` memory | pass, 8 of 8 (`memory-budget` + `highlight-memory`, `--repeat-each=2`, quiet laptop; plan, "Memory specs after the round-1 decisions"): AC-1 1363 / 1280 MB (limit 1500), AC-2 841 / 823 MB (limit 960), no allowance used |
| check-ac F-032 / check-pins | pass (8 ACs have a test) / pass |

### AC coverage
Unchanged from round 1 except:
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | Yes | `F032_AC1_zoom400ScrollAndTurnUnder1500 @slow` | Limit 1500 MB by Fable decision 1, after the 40-turn check passed (+21 / +37 MB). Decision 6 (Tab process, 150-turn peak 1572 MB) back to Fable |
| AC-4 | Yes | `F032_AC4_*` | T = 12 in spec and test; plan numbers fit decision 2a's rule (same part ≤ 7.27, shifted ≥ 23.08) |
| AC-5 | Yes | `F032_AC5_*` | Spec now says 1.5 px direct and 1 + 0.5 × k scaled (c6245b6), the test's numbers |
| AC-8 | Yes | `F032_AC8_*` (3 unit/e2e from round 1) + `F032_AC8_zoomStepCancelsRunningDetailRender` | Zoom, resize and dpr change now cancel a running detail render |

### AC-8 fix (finding 3), checked
- `detail-drawer.ts:114` `cancel: cancelPending` only cancels the running handle and clears `pending`;
  `drawn`, the canvas size and `onDrawn` are untouched, so a finished drawing stays (CSS-stretched).
  A render cancelled mid-way already set `drawn = null` and hid the canvas at its start (`:88-90`), and
  its late outcome is ignored (`pending !== mine`, `:102`). The next settle redraws, because
  `needsDetailRedraw` sees a null or old-box `drawn` (`detail-region.ts:125-127`).
- `page-canvas.tsx:400-403` cancels when the settled view is null. It goes null only when the
  trigger changes (`use-settled-view.ts:58`), and the trigger is spread, direction, content size,
  area size and dpr, no scroll position (`book-view.tsx:357-360`). So a zoom, a resize, a dpr change
  or a turn cancels; a plain scroll or pan never does (its redraw at the next settle goes through
  `update`, as before). Effect order is safe: the drawer exists before (created in an earlier effect),
  and `update` never starts a render while `settled` is null.
- The e2e test can fail: the wrong implementation from round 1 keeps drawing in the 25-75 ms window.

### Spec, test and plan edits against Fable's decisions
- Decision 1: spec "Out" bullet, rule intro, limit, allowance (1520), AC-1 and "Decisions" line match
  the given text word for word; test renamed, both limits and the message and comment changed,
  nothing else in the test (20 samples, split, pixel caps unchanged). Done only after the 40-turn
  rule passed (plan). Backlog line matches.
- Decision 2a: plan has the measured table; the rule holds; spec AC-4 and "Targets" match; plan R5
  and the decision note carry "replaced by T = 12"; the test comment points to the plan, `T = 12`
  unchanged.
- Decision 2b / 5: plan table recorded; spec AC-5 wording plus the extra sentence match; test numbers
  (1.5 at `detail-drawing.spec.ts:282`, `1 + 0.5 * k` at `:279`, `:385`, `:389`) unchanged since
  round 1. No test was weakened beyond the decisions.
- Decisions 3 and 4: both backlog lines and the S3 "won't do" (backlog and spec S3 bullet) match.

### Findings
Non-blocking:
6. **`DetailDrawer.cancel()` has no unit test** (non-blocking)
   - Where: `detail-drawer.ts:114`; `detail-drawer.test.ts` (no case for `cancel`)
   - Problem: the e2e test only proves the drawing calls stop. Swapping `cancel` for `release`
     would pass every test, yet free the finished detail on each zoom step (a soft flash until the
     next settle), which is what the fix promises not to do.
   - Suggested fix: one unit case: draw and finish, `cancel()`: canvas size, `drawn()` and `onDrawn`
     unchanged; start a render, `cancel()`: handle cancelled, its outcome ignored, the next `update`
     draws. Backlog, or with the next F-032 change.
7. **The 150-turn measurement can't tell per-turn from per-new-page growth** (non-blocking; for
   Fable, decision 6)
   - Where: plan, "Build measurement, 150 turns" (05faef2, committed while this round was written)
   - Problem: `java precisely.pdf` has 119 pages, so the run turns back at page 119 and every spread
     after turn 58 is a revisit. The Tab level (+2 MB, 81-100 against 131-150) is real for revisits,
     but growth per new page visited (Fable's own candidate, PDF.js data kept per page) stops there by
     construction: at about 1.75 MB per page it would reach GB on the 1,300-page book of the user
     story. The builder records this, and that the highest total was 1572 MB (every turn from 47 on at
     1511 MB or more), so neither branch of decision 6's rule applies.
   - Suggested fix: for Fable: either a run that turns forward on a book with more pages than turns
     (Tab per new page), or accept the 119-page level; and a decision on the 1572 MB peak against the
     1500 MB limit (this launch's GPU process started about 80-90 MB higher than the earlier runs).

### Fixed since the previous round
- 1 (AC-1/AC-2 memory not met): resolved by Fable decision 1 (limit 1500 MB, known limit) and the
  passing runs; decision 6 remains a merge condition.
- 2 (T and AC-5 tolerances without a decision): resolved; spec amended by decisions 2a, 2b and 5.
- 3 (AC-8 cancel on zoom, resize, dpr): fixed (71cc2ac), with a test written first (dc2f5bb).
- 4, 5 (non-blocking): in the backlog (Fable decision 3).

## Round 1 — 2026-11-29
Verdict: CHANGES REQUESTED (3 blocking, 2 non-blocking)

Reviewed `git diff main..HEAD` (merge base = `main` 377415d) against the spec, the plan and
`CLAUDE.md`. Builder commits 74abdb0 and 45dceb7 change no test file (source, plan and spec status
only). The tests come from the tester's commits c146f6f and ea05900.

### Checks
| Check | Result |
|---|---|
| build / typecheck / lint | pass (run by the main session after the last change; not re-run) |
| unit | pass, 152 files / 1202 tests (main session). The F-032 unit files run here on a copy: 4 files / 68 tests pass |
| e2e (full, not `@slow`) | pass, 385 (16.6 min, main session) |
| e2e `@slow` memory (`memory-budget.spec.ts`, `highlight-memory`) | **not passing**: the only run on record (plan, "Build measurement 2026-11-29") fails AC-1 (1422 / 1380 MB, limit 1100) and AC-2 (1290 MB, limit 960, old scenario); no run since the AC-2 test fix |
| check-ac F-032 / check-pins | pass (main session) |
| Mutation spot-check (temp copy outside the repo, unit only) | 8 of 8 mutants caught for the right reason: margin dropped, `needsDetailRedraw` ignoring dpr, snapping by `round`, backdrop uncapped, `release` not cancelling, region shift sign flipped, region validation removed, drawer ignoring `needsDetailRedraw`. e2e mutants not run (needs a build of the copy; another team may be testing) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | Yes (backdrop ≤ 2 MP, one detail ≤ 16 MP) | `F032_AC1_zoom400ScrollAndTurnUnder1100 @slow` | **Memory target not met**: 1422 / 1380 MB (finding 1) |
| AC-2 | Yes | `F032_AC2_zoom200TextLayersUnder960 @slow`, `highlight-memory` | Measured only at dpr 1.5 / 1600 × 900 (1290 MB); never at the spec's scenario (finding 1) |
| AC-3 | Removed (learner) | — | `check-ac` now skips "removed" ACs (ea05900) |
| AC-4 | Yes | `F032_AC4_*` (3 e2e), `detailRegion` / `needsDetailRedraw` / `backdropScale` unit | Threshold T changed 1.0 → 12 against the spec (finding 2) |
| AC-5 | Yes (overlays unchanged; both canvases `pointer-events: none`, below the layers) | `F032_AC5_*` (4 e2e) | Tolerances looser than the spec's 1 CSS px (finding 2) |
| AC-6 | Yes | `F032_AC6_metricsByTypeAddUp`; `byType` in `F024_AC3`, `highlight-memory`, `F019_AC4`, `F011_AC2`, `F014_AC4` | Limits unchanged |
| AC-7 | Yes | `F032_AC7_*` unit; F-002/F-005/F-006/F-024 e2e; amended `F006_AC2`, `F006_AC8`, `waitSharp` as the spec lists | Amendments are as strict as the spec asks |
| AC-8 | Partly | `F032_AC8_detailDrawerCancelsAndFrees`, `F032_AC8_dprChangeNeedsRedraw`, `F032_AC8_closeAndOpenMidRedrawLeaveNoCanvas` | Turn and close cancel and free; zoom, resize and dpr change don't cancel a running detail render (finding 3) |
| AC-9 | Yes | `F032_AC9_brokenPageShowsPlaceholderOnly` | |
| Security | Yes (empty switch list, applied before `ready`; hook test-mode only) | `F032_Security_switchListPinned` | |

### Findings
1. **AC-1 and AC-2 memory targets not shown to be met** (blocking)
   - Where: `docs/plans/F-032-plan.md` "Build measurement 2026-11-29"; `e2e/memory-budget.spec.ts:81`, `:131`
   - Problem: the only measurement of the built code fails AC-1 in both runs (1422 and 1380 MB
     against 1100; GPU 881-929 MB after ~8 turns at 400%) and AC-2 (1290 MB against 960, at dpr
     1.5 / 1600 × 900, not the spec's `highlight-memory` scenario). The tester moved AC-2 to the
     spec's scenario (dpr 1) in ea05900, but no `@slow` run has happened since, and S3 (canvas
     pool) wasn't measured, so its backlog line can't close. The checks listed for this round don't
     include `BOOK_READER_FULL=1`. AC-1 and AC-2 are the feature's purpose. The spec says a failed
     memory check stops the feature for a decision (Fable for the learner).
   - Suggested fix: run `memory-budget.spec.ts` and `highlight-memory.spec.ts` with
     `BOOK_READER_FULL=1 --repeat-each=2`, alone on a quiet laptop (one e2e run at a time). If AC-1
     still fails, take it to Fable/the learner with the builder's per-turn GPU growth analysis
     (the growth happens with the detail never drawn, so it may be outside F-032's canvases).
     Don't loosen the limit in the test. No new test is needed: `F032_AC1`/`F032_AC2` already fail.
2. **Round-1 test fixes loosened two spec numbers without a recorded decision** (blocking)
   - Where: `e2e/detail-drawing.spec.ts:236-239` (T); `:280-295`, `:386-390` (AC-5 tolerances)
   - Problem: the spec fixes AC-4's threshold ("T = 1.0", Decisions/Targets) and AC-5's alignment
     ("within 1 CSS px of each other and of their fit-spread position scaled"). ea05900 sets T = 12
     and replaces 1 px with 1.5 px (overlay vs text layer) and `1 + 0.5 × k` (about 3 px at 400%)
     for the fit position, the OCR layer and the area highlight. The OCR highlight is no longer
     compared to its layer span directly. The comments give reasons (S1 measured T on a blank page;
     fit positions carry rounding), and the shifted-by-10% check still separates (23-30 > 12). But a
     test that no longer asserts the AC as written is a spec question, and changing either quietly
     breaks the "stop and report" rule and hard rule 5. F-032 doesn't change overlay geometry, so
     the extra AC-5 error, if real, comes from F-008/F-020.
   - Suggested fix: take both numbers to Fable (spec questions) with the measured differences. If
     approved, amend the spec's AC-4/AC-5 text (T and the tolerance formula). Otherwise restore
     T = 1.0 and 1 px and report what fails. Test-file only; no failing test needed first.
3. **A running detail render isn't cancelled when the zoom, window size or dpr changes** (blocking)
   - Where: `src/renderer/src/features/page-canvas/page-canvas.tsx:384-393` (update effect),
     `:361-374` (drawer effect); `src/renderer/src/features/book-spread/use-settled-view.ts:58`
   - Problem: AC-8 says a backdrop or detail render running at 400% is cancelled when the zoom
     changes or the window is resized; a dpr change counts as a size change. On a zoom step the
     page box changes, `useSettledView` returns null (trigger changed) and the update effect returns
     early. The drawer effect depends only on `hasDetailCanvas` and `doc`. So nothing calls the
     drawer: the detail render started before the step (up to 16 MP) runs to the end at the old
     zoom, shows stretched, and is cancelled or redrawn only at the next settle, 100 ms after the
     last event. A resize or a dpr change works the same way (the dpr change only moves the backdrop
     to 'loading'). The backdrop not being cancelled on a zoom is fine: the spec says a zoom never
     draws it again. `F032_AC8_closeAndOpenMidRedrawLeaveNoCanvas` checks only the end state after a
     zoom and resize, so it can't see this.
   - Suggested fix: when the page box size or dpr changes (or the settled view goes null) above
     fit, cancel the drawer's pending render and keep the finished drawing stretched. This needs a
     drawer call that cancels without releasing. Write a failing test first: a drawer unit test, or
     an e2e test that starts a detail render, presses `Ctrl+-` and expects its outcome 'cancelled'
     before the next settle.

Non-blocking:
4. **The old detail is hidden as soon as a redraw starts** (`detail-drawer.ts:83-85`,
   `page-canvas.tsx` `placeDetail`). After a zoom settles, the sharp stretched detail gives way to
   the soft backdrop for the length of the render, then sharp again. That is a visible soft flash,
   never blank. A second canvas swapped in on 'rendered' would avoid it. Backlog.
5. **`pageDrawing(n).backdrop.covers` is always the whole box** (`page-drawing.ts:38-40`). It is
   read from the canvas width, not from the drawing, so it can't show a partly drawn backdrop. That
   is fine for today's tests. Backlog, if a later test needs it.

### Fixed since the previous round
- First round.
