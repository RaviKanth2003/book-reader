# Code review: F-025 Links in PDFs

## Round 2 — 2026-11-21
Verdict: APPROVED (0 blocking, 2 non-blocking)

The round 1 blocker is fixed in the test file, and no assertion was changed. The `main` (F-022)
merge kept both sides exactly. F-022 and F-025 work together: all checks pass, including F-022's
`settings.spec.ts` on this branch.

### Checks
| Check | Result |
|---|---|
| build | pass |
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass: 76 files, 606 tests (round 1: 74 / 584; the extra tests are F-022's) |
| e2e (links, links-security, settings, app, render-safety, window-state, open-book, saved-files, book-spread, zoom) | pass: 53 / 53 |
| e2e `links.spec.ts --repeat-each=10` (my own repeat, on top of the tester's 30×) | pass: 60 / 60 |
| check-pins | pass |
| check-ac -- F-025 | pass: all 6 ACs have a test |

### What was checked this round
- **Blocker fix (`f0db64d`, `e2e/links.spec.ts:40`).** `launch()` now waits until at least one
  `spread-page` canvas exists and every one is `rendered`. Only then does it read `shownPages` and
  call `waitRendered` with that count. Compared at the syntax-tree level (quotes, semicolons,
  trailing commas and comments ignored), the only change from the round 1 file is that added
  `waitForFunction` call. Every `expect`, poll, timeout and test body is unchanged. Nothing is
  weakened.
- **Merge resolution (`dbc4c03` + `492f11b`), compared at the syntax-tree level:**
  - `pdf-api.test.ts`: F-022's change from the merge base is exactly the
    `describe('getDirectionHint (F-022)')` block (+323 nodes, 0 removed). The step from the F-025
    side to HEAD is the same +323 nodes, with 0 removed. Every test name from both parents is in
    HEAD (42 = F-025's 39 + F-022's 3 new ones), and there are none from neither side. F-025's
    tests are unchanged; only their position moved.
  - `fake-engine.ts`: HEAD = F-025 side + F-022's `viewerPreferences` / `viewerPreferencesError`
    options and the `getViewerPreferences` spread. The fake document has F-025's `getDestination`
    and `getPageIndex` and F-022's `getViewerPreferences`. `engine.ts` declares all three.
- **`src/main/index.ts`.** F-022 doesn't touch it, so nothing in it changed in the merge. Every
  `register*` (book, saved, highlights, log, link, 3 outbox subscriptions, and both test-only
  ones) returns `() => void` and is pushed to `cleanups`. The only `on('closed')` in `src/` is
  `index.ts:140`. F-022's main-side change is a `defaultDirection` field in `app-files.ts`, read
  through the existing `saved:*` IPC: no new channel or listener.
- **Settings dialog vs link box.** The settings panel is a native `<dialog>` opened with
  `showModal()`. That makes the page behind it inert, so link areas can't be clicked while it's
  open (and they take no keyboard focus: keyboard links are out of scope in the spec). The link
  question is `dialog.showMessageBox(win, …)`, a native box modal to the window, so the
  settings button can't be reached while it's open. `registerLinkIpc` also allows only one box
  at a time. Neither feature needs the other to set `modalOpen`.

### Findings
1. **Three files reformatted to a different code style** (non-blocking)
   - Where: `e2e/links.spec.ts`, `src/renderer/src/pdf/pdf-api.test.ts`,
     `src/renderer/src/pdf/test-support/fake-engine.ts`
   - Problem: these were run through Prettier's defaults (double quotes, semicolons, trailing
     commas). The project has no Prettier config or dependency. The other ~224 source files use
     single quotes and no semicolons. Code is unchanged, but the two `pdf/` files were rewritten
     whole (+856 / −694 lines). That hides real changes in `git blame` and makes the next
     `main` merge that touches them (Team A works in `pdf/`) conflict on every line.
   - Suggested fix: before the merge to `main`, put these three files back in the repository's
     style (single quotes, no semicolons, no trailing commas), changing no code. Two of them are
     test files, so the tester or the main session does this, not the builder.
2. **Stale comments in the fake engine** (non-blocking, backlog)
   - Where: `src/renderer/src/pdf/test-support/fake-engine.ts:226-227` and `:236-237`
   - Problem: the comments say `getViewerPreferences`, `getDestination` and `getPageIndex` are
     "extra members until engine.ts declares them", but `engine.ts` declares all three. So
     `as unknown as EngineDocument` is no longer needed, and it turns off type checking of the
     fake against the real interface.
   - Suggested fix: type the fake as `const document: EngineDocument = { … }` (as `main` had) and
     delete the two comments.

### Fixed since the previous round
- Finding 1 (`links.spec.ts` setup race): **fixed** in the test file. No assertion changed;
  passed the tester's 30× repeat (180/180), my 10× repeat (60/60), and the combined e2e run.
- Finding 2 (input map row for link clicks): still open, non-blocking. The main session should
  add the row to `docs/features/F-004-navigation.md` or list it in the backlog.
- Finding 3 (`readPage` doesn't hold off F-024's document cleanup): still open, non-blocking.
  Not yet in `docs/backlog.md`.

## Round 1 — 2026-11-21
Verdict: CHANGES REQUESTED (1 blocking, 2 non-blocking)

The app code meets every AC, and the security baseline holds. The one blocker is a race in the
**tester's** e2e setup (`e2e/links.spec.ts:38`). It makes the required e2e check fail about 1 run
in 25. The app behaves correctly in every failing run. The fix belongs in the test file, so it
goes to the tester, not the builder, and doesn't weaken any assertion.

### Checks
| Check | Result |
|---|---|
| build | pass |
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass: 74 files, 584 tests |
| e2e (links, links-security, app, render-safety, window-state, open-book, saved-files, book-spread, zoom) | **fail**: 45 passed, 1 failed (`F025_AC6_hoverCursorAndTooltip`, in `launch()` setup). Reruns of `links.spec.ts`: 90 more test runs, 3 more failures (AC-3 ×1, AC-6 ×2), all at the same setup line (finding 1). Every other spec passed |
| check-pins | pass |
| check-ac -- F-025 | pass: all 6 ACs have a test |
| Builder changed no test file | pass: commit `f97e1c0` touches only `src/` and docs. Test files changed only in the tester's commit `07932b6`, including the planned one-line edit to `saved-ipc-register.test.ts` |
| Broken-code spot-check (temp copy outside the repo) | pass: 15 unit mutations, each caught by the matching AC test for the right reason (guard not installed, permission granted, credentials allowed, "Open" as default, opens on "Cancel", URL logged, no sender check, 90°/270° swapped, toast text, same-page link moves, named action unclamped, any URL `web`, off-by-one destination, destination name logged, view origin ignored). e2e: with pre-F-025 guards (main window only, no permission handlers), `F025_AC1_windowOpenAndNewWebContentsBlocked` fails (`will-navigate` listeners 0) and `F025_AC1_permissionRequestsDenied` fails (`granted`) |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes: `web-guards.ts`, `index.ts:72,85` | unit `F025_AC1_guardsEveryNewWebContents`, `_guardWebContentsGuardsOneContents`, `_permissionsDenied`; e2e `F025_AC1_windowOpenAndNewWebContentsBlocked`, `_permissionRequestsDenied` | Plan risk R3 settled: `getUserMedia` gives `NotAllowedError` on this PC. Only one `closed` listener is left in `src/main` (backlog item done) |
| AC-2 | yes: `pdf/page-links.ts`, `lib/link-geometry.ts`, `features/links/*`, `book-view.tsx:407` | unit `F025_AC2_resolvesDestinations`, `_resolvesNamedActions`, `_rectRelativeToViewOrigin`, `_linksPdfWithRealPdfjs`, `_linkBoxAllRotations`, `_linkBoxScalesToShownSize`, `_pageTargetSetsCurrentPage`, and others; e2e `F025_AC2_internalLinksFollowed_{ltr,rtl}_{fitSpread,200pct}` | Clicks the computed centre of the PDF rect, in both directions, at fit and at 200% |
| AC-3 | yes: `main/ipc/link-ipc.ts` | unit `F025_AC3_opensOnlyOnOpen`, `_theCanonicalUrlIsShownAndOpened`, `_webTargetCallsOpenExternal`; e2e `F025_AC3_webLinkAsksFirst` | Box options match the spec exactly. `dialog`/`shell` are looked up at call time, so the e2e stubs work (R4) |
| AC-4 | yes: `shared/external-url.ts`, `link-ipc.ts` | unit `F025_AC4_urlRuleTable`, `_rejectedUrlNoDialogOneLogLine`, `_otherSenderRejected`; e2e `F025_AC4_badUrlsThroughPreload` | The log line has the scheme and reason only, never the URL |
| AC-5 | yes: `follow-link.ts`, `page-links.ts` | unit `F025_AC5_otherTargetShowsToast`, `_nonWebTargetsAreOther`, `_unresolvableLeftOutAndLogged` | An unresolvable link is left out when the links are read, with one warn (plan reading). The warn has no destination name (D10) |
| AC-6 | yes: `link-layer.tsx`, `linkTitle` | unit `F025_AC6_linkTitle`; e2e `F025_AC6_hoverCursorAndTooltip` | The layer is `pointer-events-none`; only the link areas take clicks |

Also checked: only `pdf/` imports PDF.js; the preload adds one named function; logs carry no URL
or destination; tokens only (`outline-accent-soft`, `rounded-sm`, `motion-safe:` transition);
the layer is a sibling of the canvas, so the Dark filter doesn't reach it; later links sit on top
(overlap edge case); hidden neighbour pages get no layer.

### Findings
1. **`links.spec.ts` setup races the first layout: the required e2e check fails about 1 run in 25** (blocking, test file: tester)
   - Where: `e2e/links.spec.ts:38` (`launch()`)
   - Problem: `launch()` reads `shownPages(window).length` right after `openPath` returns
     `'opened'`. Sometimes BookView hasn't laid out the spread yet, so the count is 0. Then
     `waitRendered(window, 0)` fails because one page canvas appears (`Expected: 0, Received: 1`,
     `helpers/book-spread.ts:105`). This happened in 4 of 96 runs of the spec's tests (AC-3 once,
     AC-6 three times), always at this line and never in an assertion. It depends on timing but
     isn't caused by load: the order of the reads is wrong. No other spec uses this pattern. It
     makes the release gate's full suite flaky.
   - Suggested fix: in `launch()`, wait for the expected spread first (for example, poll until
     `shownPages` is non-empty, or `expectShown(window, [1])` as other specs do). Then call
     `waitRendered` with that count. No assertion changes. No new failing test is needed: the
     fix is to the test itself. It's a test-file change, so the tester makes it (the builder
     never changes tests).

2. **Input map not updated with the link click** (non-blocking, docs)
   - Where: `docs/features/F-004-navigation.md` "Input map"
   - Problem: `CLAUDE.md` asks a feature that uses a mouse gesture to add it to the table. Plan
     problem 5 left this to the main session, and it isn't done yet.
   - Suggested fix: add the row "Click on a link area: follow the link (F-025)".

3. **`getLinks`/`getPageRotation` reads don't hold off F-024's document cleanup** (non-blocking, backlog)
   - Where: `src/renderer/src/pdf/pdf-api.ts:146-155` (`readPage`)
   - Problem: `getPageKind` counts itself in `kindsRunning`, so `cleanupDocumentWhenIdle` waits
     for it. `readPage` doesn't, so a document cleanup can start while `getAnnotations` is
     running. Worst case: that page's links fail once (logged, not cached), and the layer stays
     empty until the page is shown again. `getPageRotation` is also read again on every mount.
   - Suggested fix: count `readPage` like a kind request (or call the cleanup check when it
     ends), and cache the rotation next to the links.

### Fixed since the previous round
- (first round)
