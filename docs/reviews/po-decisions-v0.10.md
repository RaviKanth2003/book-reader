# Product-owner decisions: v0.10 "Reading comfort" (Gate 1)

2026-12-20, product-owner agent (Fable), in the learner's place. Inputs: the five draft specs
(F-041 to F-045), their round-1 spec reviews (`spec-review-F-041.md` to `-F-045.md`), the planner's
and the advisor's advice (asked for in the draft report, relayed by the main session), and the
learner's words of 2026-12-20: "Draft the next version also", with v0.10 placed and ordered in
`ROADMAP.md`.

No decision here changes a ROADMAP decision (D1-D20), a hard rule or product-spec §6, and none adds
scope the learner did not ask for. D17 and product-spec §6 were changed only on the learner's word
("okay", 2026-12-20; see "Questions answered by the learner").

## Result

| Spec | Gate 1 | Status |
|---|---|---|
| F-041 Fullscreen reading | passes | `ready` |
| F-043 Evening theme by the clock | passes | `ready` |
| F-045 Link peek | passes | `ready` |
| F-042 Facing-pages shift | passes (re-checked after the learner's answer on D17, below) | `ready` |
| F-044 Turn a page, step 1: the turn in the page pipeline | passes (split at Gate 1; review round 2 applied, below) | `ready` |
| F-046 Turn a page, step 2: the button and reading scans again | passes (new at Gate 1; review round 1 applied, below) | `ready` |

F-044 and F-046 were first left `draft` because their texts were written after the review; the
spec-reviewer has since read both (commit 426c67d) and the findings are decided under "F-044 and
F-046 after the split" below. F-041 is `ready` since commit 8a0d7db (the F-046 review's note that
it was `draft` came from an older copy).

## Build order

| Team | Order | Why |
|---|---|---|
| **Team B** | **F-043 now (while v0.9 builds)**, then F-045 after v0.9 merges | F-043 needs nothing from v0.9; its one shared file is `src/shared/ipc.ts`, another block (planner: trivial merge). F-045 needs F-037's `followLink(target, source)` and F-040's labels |
| **Team A** (after v0.9 merges) | F-041 → F-042 → F-044 → F-046 | They share the toolbar, `book-state.ts`, `ipc.ts`, the preload and `book-view.tsx` |
| Alone | F-044, then F-046 | F-044 starts when F-042 and F-045 are merged: it changes how every page is drawn |

F-045 runs beside F-041 and F-042 (planner: the only shared file is the test-hook file). If the
learner says no to D17, F-042 drops out and Team A goes F-041 → F-044 → F-046.

## Advice taken

| From | Advice | Decision |
|---|---|---|
| planner | F-043 may run during v0.9 on Team B | Taken: Team B starts F-043 now |
| planner | A quiet window never needs `setFullScreen`; test the state through the hook, unit-test main's call with a stubbed window, one real check in the visible click-through | Taken (F-041 Decisions 1). It keeps C-005 as it is and changes no hard rule, so it is mine to decide |
| planner | F-044 is too big for one run: `pdf/` geometry first, then UI and OCR | Taken: F-044 (turn in the pipeline, saved field, everything on the page follows) and F-046 (button, OCR re-read) |
| planner | `ocr.save` already replaces a page's file | Taken: F-046 changes nothing in `src/main/ocr` |
| planner | F-045 is renderer only and can run on a second team; F-044 last and alone | Taken |
| advisor | The corner button at opacity 0 is not findable; show it faintly whenever the pointer is over the page, fully in the corner or on focus; keep it clear of F-041's toolbar | Taken (F-046 AC-2, AC-4, UI) |
| spec-reviewer | See the tables below | - |

## Questions in the specs (decided here unless marked)

| Spec | Question | Decision | Reason |
|---|---|---|---|
| F-041 | 1 Fake the OS part in quiet tests? | Yes | Test windows stay quiet (C-005); the real call has a unit test and one visible click-through line |
| F-041 | 2 Remember fullscreen across restarts? | No | The app starts as it was left in its normal window; one key brings fullscreen back |
| F-041 | 3 Hide the mouse pointer? | No (backlog) | A second timer and rule for a small gain |
| F-041 | 4 Hide controls in a normal window too? | No | One mode is calmer than two |
| F-041 | 5 Product-spec §6 wording | **Learner** (below); F-041 does not depend on it | §6 is the learner's file. The learner scheduled fullscreen and bookmarks themselves, so the line is out of date, not a conflict (F-039 was set `ready` the same way) |
| F-041 | 6 Toast on first entry | Yes, once per session | With the toolbar hidden there is no other hint how to leave |
| F-042 | 1 Add a line to D17 | **Learner** (below) | A ROADMAP decision |
| F-042 | 2 A wide page uses the shift up | Keep (D17 unchanged); named in the learner's question so it is accepted knowingly | Tracking left and right pages through a whole book is a larger, different feature (backlog) |
| F-042 | 3 Toolbar or go-to panel | Toolbar | The result is seen at once; the direction toggle is the same kind of per-book choice |
| F-042 | 4 Shortcut | No | Set once per book |
| F-042 | 5 Usable in single-page mode | Yes | Otherwise it vanishes when a side panel narrows the window |
| F-043 | 1 Manual pick lasts until the evening ends | Yes | The idea's own wording; the daytime theme is not changed by an evening choice |
| F-043 | 2 Pick survives a restart | No | One saved field less; judge in use |
| F-043 | 3 Off by default, 20:00 to 07:00 | Yes | Nobody's theme changes by surprise |
| F-043 | 4 Light as an evening theme | No | Fewer choices |
| F-043 | 5 Toast at the switch | No | Calm |
| F-044 | 1 Corner button or toolbar | Corner button, made findable (advisor) | It never asks "which page" |
| F-044 | 2 Shortcut key | No | A key cannot say which page of a spread |
| F-044 | 3 Split the OCR re-read | Yes: F-046 (with the button) | Planner: too large for one run |
| F-044 | 4 Clockwise only | Yes | One button |
| F-044 | 5 Library cover follows | No (backlog) | Covers are made from the file alone |
| F-045 | 1 Keep link peek although Back ships first | Keep | The learner ordered it into v0.10 on 2026-12-20; dropping asked scope is not mine. It is built last on its team; Gate 2 and use will show whether it earned its place |
| F-045 | 2 Whole page or the linked area | Whole page | Every link has a page, not every link a point |
| F-045 | 3 500 ms | Yes | Moving across a page of links shows nothing |
| F-045 | 4 `Alt` + click | Yes | The instant route |
| F-045 | 5 `Go to page` button | Yes | The pointer is often already there |
| F-045 | 6 A setting to turn it off | No (backlog) | - |

## F-041 Fullscreen reading

| # | Finding | Decision | Reason |
|---|---|---|---|
| 1 | AC-1 asks `isFullScreen() === true`, the quiet route never makes it true (blocker) | AC-1 rewritten: e2e checks the hook, `data-fullscreen` and the button text; the OS call (`setFullScreen` called outside quiet mode, never in it; maximized restored) is a unit test with a fake window. In quiet mode main changes no bounds at all | Planner advice; a quiet window that resized itself to the monitor would not be quiet |
| 2 | Eight ACs (should) | Accepted at 8 | As F-040; each AC is one area a failing test can name |
| 3 | First-time toast has no AC (should) | Added to AC-1 | - |
| 4 | Edge strips against other hover areas (should) | New rule: the edge zones take no clicks; a hidden control has `pointer-events: none` | A link or F-046's button near an edge must still get its click |
| 5 | AC-4 cites the release doc for "closes the library" (nice) | Now cites `app-events.ts` for that step | - |

## F-042 Facing-pages shift

| # | Finding | Decision | Reason |
|---|---|---|---|
| 1 | F-041 (draft) in `depends_on` (blocker) | Removed: F-041 is build order only (shared toolbar file), not behaviour | - |
| 2 | AC-5 holds four behaviours; the 640 × 480 toolbar check has no AC (should) | AC-5 is bookmarks and ribbon; AC-6 is indicator, page-number control and Back; single-page mode and the 640 × 480 check moved into AC-2; backup and relocate into AC-3. Still 7 ACs | - |
| 3 | AC-7 mixes two checks (should) | Kept, one test per fixture stated | - |
| 4 | Consequence of Question 2 for the learner (should) | Written into the learner's D17 question | - |

## F-043 Evening theme by the clock

| # | Finding | Decision | Reason |
|---|---|---|---|
| 1 | AC-5 bundles seven behaviours (should) | Split: AC-5 the row and saving, AC-7 equal times and the `Theme (daytime)` row; the old AC-7 (local only) is now part of AC-2. Still 7 ACs | - |
| 2 | Native time input and the Windows locale (should) | AC-5 asserts the inputs' `value` | A 12-hour PC shows other text |
| 3 | Override clearing half tested (should) | AC-3: changing an evening setting clears the pick | - |
| 4 | Both directions (nice) | "Not applicable (colour only)" under Edge cases | - |

## F-044 / F-046 Turn a page by hand

| # | Finding | Decision | Reason |
|---|---|---|---|
| 1 | Dependencies are drafts (blocker) | F-044 no longer depends on F-041, F-042 or F-045 (build order only; pairing is `computeSpreads` on sizes, proven in F-042's own table). F-046 depends on F-041 and F-045 (`ready`) and F-044 | - |
| 2 | OCR re-read route unconfirmed (should) | Moved to F-046 and named: the existing `ocr:save`, which replaces a page's file (planner read `src/main/ocr/index.ts:79-93`) | - |
| 3 | Counter "named by the planner" (should) | Named: `renders()` returns `{ running, canvasesByPage }` (F-044) | - |
| 4 | Corner button against link areas and area drags (should) | F-046 AC-4: the button lies above the link, text and highlight layers; a press follows no link, opens no peek, starts no selection or drag | - |
| 5 | Bundled ACs; AC-6's transient state (should) | The split spreads them; the "while it waits" state has its own AC with an OCR delay hook (F-046 AC-6) | - |
| 6 | An upside-down scan may still match a short word (should) | F-046 AC-5 searches S1's whole sentence | - |

## F-044 and F-046 after the split (review of 426c67d)

| Spec | # | Finding | Decision | Reason |
|---|---|---|---|---|
| F-044 | 1 | Broken page and OCR-in-flight have no AC (should) | AC-7: a turn on `broken-page.pdf` page 7 is saved and the placeholder is landscape. The OCR-in-flight line moved to F-046 | F-046 owns the queue |
| F-044 | 2 | AC-3 doesn't name F-042's setting (should) | "with F-042's switch off (its default)" | - |
| F-044 | 3 | AC-2 bundle and "at once" (should) | "within 500 ms"; backup/restore and relocate name their steps (those of F-031's and F-030's own e2e tests) and the check (`pageTurns()` equals the list). Kept in AC-2 | One AC for "the turn is kept", 7 ACs |
| F-044 | 4 | 5,000-item limit untested (nice) | The number is dropped: one item per page is the limit | A limit nobody can reach needs no test |
| F-046 | 1 | A stale OCR file is never read again after a restart or an Off period (blocker) | **Option (b):** every OCR result records its `turn` (optional field, missing = 0, `format` stays 1); a result is done only when its turn equals the shown turn; a stale page is read again on a press, on open and when OCR is set to Automatically. New AC-7 | A page I turned upright must not keep text that was read upside down for good: that would be a rule the reader cannot see or repair. The cost is one checked field in `src/main/ocr` |
| F-046 | 2 | In fullscreen the button can move out from under the pointer (should) | One fixed place: `max(page top + 8 px, toolbar height + 8 px)`, toolbar shown or hidden; the pointer on the button does not call the toolbar in. AC-4 rests the pointer 2 s and clicks | A control that moves under the pointer is not calm |
| F-046 | 3 | AC-2 timing and RTL corners (should) | Read after 300 ms; the corner of each page named for `outline.pdf` and `rtl.pdf` | - |
| F-046 | 4 | Conditional link test (should) | The e2e is dropped; a unit test of the page layers with a fake link under the corner (no follow, no peek) | No fixture has such a link; a test that may skip is not a test |
| F-046 | 5 | OCR hooks and counts undefined (should) | `setOcrDelay(ms)` and `ocrSaves()` named in Data and interfaces | - |
| F-046 | 6 | Focus after a re-pair; label example (should) | AC-3: `Enter` on page 5's button of [4, 5] makes it wide and the button keeps focus; labels `page 1` (`outline.pdf` page 4) and `page 2` (`two-pages.pdf`) | - |
| F-046 | 7 | Peek assertion in an OCR AC (nice) | Moved to AC-4 | - |

## F-045 Link peek

| # | Finding | Decision | Reason |
|---|---|---|---|
| 1 | `Escape` order stated two ways (should) | One order: after "closes go-to-page" and "closes the meaning popup"; the popup opening closes the peek | The Input map wording |
| 2 | Release counts depend on F-024's window (should) | Exact: from [1] at Fit spread the window holds [1] and [2, 3] (`RENDER_RADIUS` 1); ten peeks of page 5 give 10 releases, ten of page 3 give 0 | Read in `lib/render-window.ts` |
| 3 | "No preview flashing" not observable (should) | `peek()` reports `open: false`, `canvases: 0` 500 ms after the click | - |
| 4 | Peek against the corner button (should) | One line under Edge cases; the assertion is in F-046 AC-4 | F-046 is built after |
| 5 | AC-5 wording (nice) | The last case is its own sentence | - |

## Questions answered by the learner

Both were answered **"okay"** by the learner on 2026-12-20 (relayed by the main session).

1. **D17.** The line "A book with 'Shift pages by one' on (F-042) pairs from page 1: its first page
   is not shown alone as a cover" is in `ROADMAP.md` D17, with its trade-off (a shifted book has no
   cover page on its own; after a wide page the pairing restarts the same way with the switch on
   or off). F-042 re-checked against the Gate 1 checklist: story, Given/When/Then ACs with exact
   spreads, error and read-only states, edge cases, both directions, saved field through F-000
   with a default and no version bump, no key, D16 (current page kept), Out listed, every AC in
   the test plan, dependencies `ready` or done (F-037 to F-040 `ready`), no open question. It
   passes: **`ready`**.
2. **Product-spec §6.** The last line now reads "Unscheduled ideas: see `docs/backlog.md`". Applied
   now rather than when F-039 and F-041 ship: both are scheduled, so the old line was already
   untrue.

## F-043 Gate 2 (product acceptance, 2026-12-20)

**Accept.** Merged as `5750411`.

| Checked | Result |
|---|---|
| User story (the app switches to my evening theme at my time and back in the morning, no switching by hand) | Met: AC-1 to AC-7 each have a passing test (`check-ac F-043`); AC-2 proves the switch while reading with the page kept and `theme` unsaved, AC-4 the right colour from the first paint |
| Code review | `code-review-F-043.md` round 2: APPROVED, 0 blocking; round 1's blocking finding (time fields now use the app's `Input`) fixed |
| Tests | Unit 1264/1264; six related e2e specs 46/46 (`evening-theme`, `themes`, `settings`, `saved-files`, `page-offset`, `book-state`). The full e2e was skipped at the merge by the learner ("no need for e2e since it all already ran in the workflow"); it runs at the v0.10 release gate |
| Click-through | Not walked yet. One F-043 line added to `docs/click-through.md` (v0.10) for the advisor's pass; not a condition of this acceptance, as for earlier features |
| Rules kept | Hard rule 1 (clock only: no request, no permission, `web-guards.ts` untouched), no `schemaVersion` bump, no new IPC, off by default so nobody's theme changes by surprise, no toast (calm) |

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | Builder: `checkClock` stores the clock reading in the settings store and everything reads that one time | **Keep; written into the spec** (The rule, Decisions 6) | Screen, Settings rows and the toolbar pick can never disagree; the spec's "at most 60 s late" still holds |
| 2 | Builder: the Theme row's line follows a toolbar pick (`Sepia is shown until 07:00.`) where AC-7 names only Dark | **Keep; written into the spec** (AC-7, Decisions 7) | The line says what is on screen; "Dark is shown" over a Sepia page would be untrue. AC-7's own case is unchanged |
| 3 | A toolbar pick survives a sleep from one evening into the next (review finding 3) | **Backlog fix, fast lane**; not documented as a rule | The spec says the pick ends at every boundary; rare and harmless, so it does not hold acceptance. It had no backlog line yet: added |
| 4 | The link question dialog (F-028) shows the daytime theme in the evening (plan, Spec problems 1) | **Backlog fix, moved to the fast lane**; F-028 is not reworded | F-028's story is "look like the rest of the app"; that rule stands and the code must follow it. Only seen with the evening theme on |

**Older specs brought up to date (job 6).**

| Spec | What now reads true |
|---|---|
| F-005 Themes | Applying: the shown theme (git-keeper's row); Before first paint: `windowBackground(settings, minutesOfDay)` and the toolbar control showing the shown theme (changed by F-043) |
| F-022 Settings | AC-2 holds with the evening theme Off or outside its hours; the evening row (git-keeper's row, checked) |
| F-043 | The two builder readings above (The rule, AC-7, Decisions 6 and 7) |
| F-028, F-033, F-023, F-041 | Nothing to change: F-028's rule stands (backlog fix); the look is untouched; the three fields follow F-023's per-field rule; no toast in fullscreen |

## F-045 Gate 2 (product acceptance, 2026-12-23)

**Accept.** Merged as `6ec7f56`.

| Checked | Result |
|---|---|
| User story (look at the linked page without leaving the page I am reading) | Met: AC-1 to AC-7 each have a passing test (`check-ac F-045`). AC-1 proves the page and the Back history do not move for a peek; AC-3 that a click or `Go to page` jumps exactly once; AC-5 that ten peeks leave no canvas and no held page |
| Code review | `code-review-F-045.md` round 3: APPROVED, 0 blocking. All blockers of rounds 1 and 2 were test gaps; no bug was found in the product code. Mutation checks: each broken rule fails its own test |
| Tests | Unit 1347/1347; related e2e 45/45 after merging `main` into the branch. The full e2e has not run: it is the last step of this merge wave, on F-038's branch. A failure there that names the peek reopens this acceptance. **Closed 2026-12-25:** the full e2e ran on `8f8ca0d` (F-045 and F-038 together): 459 of 461 ordinary tests with two workers, 29 of 29 timing tests alone. The 2 failures (`F031_AC1` backup, `F014_AC4` javabook search) passed alone and neither touches the peek, so this acceptance stands and no longer waits (`po-decisions-v0.9.md`, "F-038 Gate 2") |
| Click-through | Not walked yet. Two F-045 lines added to `docs/click-through.md` (v0.10): the walk, and "judge in use" for Gate 1 Decision 1; not a condition of this acceptance, as for earlier features |
| Rules kept | Renderer only: nothing in `src/main`, no IPC, no preload, nothing saved, no dependency, no new token. D10: the one log line holds a page number and an error name (tested). D15: a web link never peeks; the question is still the only route. F-024: the peek never frees a page the book view holds |
| Read in the code (product side only) | `lib/link-peek.ts` `peekClick`, `peekPlacement`; `peek-controller.ts` `draw`/`fail`; `app-peek.ts` closers; `link-layer.tsx` handlers |

The plan's five spec readings and the builder's deviation:

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | Placement: the spec said "below, else above, else the larger side"; the plan goes below, above, then left or right of the link (reading-end side first) and shrinks the picture only when no side holds the card | **Keep; written into the spec** | AC-6 says the preview never covers the link, and a full card (about 540 px) often fits neither above nor below. A full-size picture beside the link reads better than a shrunk one |
| 2 | "Box at most 360 × 480" read as the picture, not the card | **Keep; AC-5 reworded** | The rule already said "the picture is at most"; the card needs its padding and caption line. The memory cost is the picture's pixels, which is what the cap protects |
| 3 | AC-5's early-leave cancel needs a test delay (`setPeekDelay`) | **Keep; hook member written into the spec** | `links.pdf` draws faster than the 200 ms leave delay, so without it nothing is left to cancel. Test mode only; "no task left running" is a controller unit test |
| 4 | `Alt` + click on a link that cannot peek (web, `other`, a page now shown) acts as a plain click | **Keep; written into the spec, F-004, F-025** | Checked against the rules and AC-1: "web and `other` links never peek" and "resting or `Alt` + click shows no preview" both hold (`peekClick` returns `follow`, never `peek`). A web link then asks F-028's question, whose default is Cancel (D15 intact); a dead click would look broken. `Alt` with `Ctrl`, `Shift` or `Meta` does nothing on any link (AC-7) |
| 5 | The 500 ms start on pointer movement over the link, once per visit; after a close the pointer must leave the link first | **Keep; written into the spec** | The calmer reading of "rests": no preview pops up under a pointer left lying after a jump or a page turn, and `Escape` is not undone half a second later |
| 6 | Builder's deviation: when something else cancels the drawing while the preview is open (the page was released under it), the card shows `This page can't be shown.` | **Keep; written into the spec** | The honest state, and `Go to page` still works; the other choice is a shimmer that never ends. Rare: every page change closes the preview first. No retry is added (no new scope); resting again draws again |
| 7 | As built, a resize, a change of reading direction and focus entering a text input also close the preview; a side panel closing does too | **Keep; written into the spec** | All are "anything that changes the view" (Scope); none takes anything from the reader |
| 8 | Review finding 1: closers of a pending rest are untested | **Backlog, fast lane** (tests only) | The code is right (reviewer); the edge case "focus lost during the 500 ms" should have its test |
| 9 | Review finding 2: `peekSize().maxPixels` has no user | **Backlog, fast lane** (cleanup) | One place for the pixel cap |
| 10 | Gate 1 Decision 1: did the peek earn its place beside F-037's Back? | **Judged in use**: a click-through line asks the learner | Only reading with it can tell; nothing in the build speaks against it |

**Older specs brought up to date (job 6).**

| Spec | What now reads true |
|---|---|
| F-004 Navigation | Input map: the two pointer rows and the `Escape` (link preview open) row |
| `docs/releases/v0.2.md` | "Input map additions": the `Escape` order has "closes the link preview" after the meaning popup; the two pointer rows |
| F-025 Links | AC-6: a link to a page not on screen has no tooltip (its `aria-label` stays); rest and `Alt` + click (test `F025_AC6` was changed for this) |
| F-037 Back after a jump | AC-3 and Edge cases: a peek is not a jump |
| F-040 Page number offset | AC-4: the offset label of the link to PDF page 3 is read from its name, not a tooltip (test `F040_AC4` was changed for this) |
| F-045 | As built: opening, closing, size, failure, placement, the hook; Decisions 7 to 13 |
| F-028, F-024, F-036, F-038, F-041 | Nothing to change: the question, the render window, the meaning popup and the scrubber behave as their specs say. F-046 adds its own F-045 line at its Gate 2 |

Backlog: the F-045 Out line is completed (zoom inside the preview, text and links inside it, touch
and pen; web-link previews and pinning stay out by D15 and product spec §6); two fast-lane lines for
review findings 1 and 2.

## F-041 plan: spec problems (2026-12-25, before the tests)

The planner listed seven spec problems in `docs/plans/F-041-plan.md`, each with a proposal. Read for
this: the spec, the plan, and in the code (product side only) `navigation.tsx` `closeGoTo`,
`search-box.tsx` `closeAndRefocus`, `bookmarks-panel.tsx` (all three return focus to the opening
control), `toolbar.tsx` (the header has `border-b border-border bg-surface`; the indicator row has
neither), `jump.ts` callers of `jumpToPage`, and the notices store (`timeoutMs`; the Undo toasts
use 10 s). No advice was needed. The app is built in today's look; the Margin design is on hold.

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | AC-3 said the controls stay hidden after `B` and `Alt+Left`; the edge case said the row shows for 1,500 ms | **The edge case wins, as the plan builds it:** after `B`, `Alt+Left` (key or Back button) or a jump (go-to, a panel row, a search hit, a link, the scrubber) the indicator row alone shows for 1,500 ms; toolbar and arrows stay hidden; page turns and zoom show nothing. AC-3, the rules and the edge case reworded | `B` has no other feedback with the row hidden, and after a jump the reader wants to see where they landed and that Back exists. One row for 1,500 ms is the calm amount |
| 2a | What is "keyboard focus"? | **`:focus-visible`**, as proposed; a control with it is never invisible; a mouse click does not hold a control | An invisible control that `Enter` would press is a trap; a clicked control is already shown by its pointer zone |
| 2b | Closing go-to, search or a panel returns focus to the control that opened it, which then stays shown for good; the plan's test blurred it by hand | **Not as proposed.** While reading, closing go-to, the search box, a panel or Settings gives focus to the page (no toolbar, row or arrow control holds it), so both hide 1,500 ms after the close, as AC-3 always said. Outside reading the focus return is unchanged. The AC-3 test must not blur by hand after a close | The overlays lie over the page: with the proposal, one `Ctrl+G` or `Ctrl+F` would leave a bar over the top or bottom of the page until the reader tabbed away, against the user story ("nothing but the pages is in front of me"). A test that blurs by hand would have hidden exactly that |
| 3 | AC-8 asked for "their normal border"; the indicator row has no background or border today | **As proposed:** while reading the row spans the full width on `--surface` with a top `--border` line; the toolbar keeps its bottom border; nothing changes in a normal window. AC-8 and the Layout rule reworded | Over a page the row needs a ground to be readable; existing tokens only (F-033 AC-4) |
| 4 | How the page learns the state after a reload was not in "Data and interfaces" | **As proposed:** `onFullscreenChanged` sends `window:fullscreen-subscribe`, main answers with `window:fullscreen-changed(current)`; same sender rule, no new preload function. Written into the spec | The edge case "renderer crash and reload" needs it; the baseline holds (sender checked, no argument) |
| 5 | Toast duration | **`info` tone, 10 s**, as proposed | The time the Undo toasts use; long enough to read one line, gone before it is in the way |
| 6 | Which arrow is `arrowStart`? | **The previous-page arrow** (left in LTR, right in RTL); `arrowEnd` is the next one. Written into the test hook | Names by reading order stay true in both directions |
| 7 | No `docs/releases/v0.10.md`; no backlog item tagged `→ F-041` | **Nothing to do now.** This file stands in until the release doc is written at the release gate | The three Out ideas are already one backlog line (2026-12-20) |

Also corrected in the spec, found while reading: "A key that opens something shows the control it
lives in" contradicted "toolbar and indicator row both shown"; the second stands.

**Plan lines the planner has to bring in line** (the product-owner does not edit plans; only decision
2b differs from what the plan builds, 1 and 3 to 7 are as built):

| Plan place | Change |
|---|---|
| "Spec problems" 2 | "Built: the focus rule wins" stays for `:focus-visible`; add: when the last open thing closes while reading and focus sits on an overlaid control, focus moves to the page. Drop "The AC-3 test blurs the focused control before timing the hide" |
| Step 5, Inputs | one more line: `somethingOpen` true → false while `reading`, focus inside `[data-overlay]` → focus to the page |
| §5, first paragraph | "Move the pointer to the middle and blur before timing a hide" → blur only where the test itself put focus on a control (`Tab`); never after a close |
| §5, `F041_AC3_keyboardAndOpenThings_bothDirections` | Asserts add: after each of the five closes, no `[data-overlay]` control contains `document.activeElement`, and toolbar and row are hidden 1,500 ms later without a blur; `B`/`Alt+Left` flash the row only (already there) |
| §7 Risks | one line: the focus move must not run in a normal window or on the Library (F-010, F-011, F-013, F-039 focus-return tests must hold) |

## F-041 answers during the build (2026-12-25)

Asked by the tester of F-041.

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | AC-4: go-to-page closes on `Escape` only when focus is inside it. Should `Escape` with focus on the page also close it first? | **No, not in F-041.** `Escape` closes go-to-page only with focus inside it, as F-004 has it ("`Escape` (in go-to-page)"). With focus on the page the press runs its other steps and then leaves fullscreen; go-to-page stays open in the normal window. The test `F041_AC4_escapeOrder` (focus on a go-to button) is right as written | F-041 adds one last `Escape` step and says "Given a normal window, `Escape` is unchanged". A go-to that closes from the page in fullscreen only would be a second rule for the same key; changing it in both modes is a change to F-004, not part of fullscreen. Nothing is lost for the reader: the page reaches this state only after a mouse click on the page, the press still does something visible, and go-to-page is still there to use or close. The smaller option |

Spec: AC-4 now says this in words. No code or test changes. No advice was needed.

To sort into the backlog at F-041's Gate 2 (needs a decision, both modes at once): "`Escape` closes
an open go-to-page from any focus, before its other steps" (F-004 input map row).
(Sorted on 2026-12-25: `docs/backlog.md`, "needs a decision".)

## F-041 Gate 2 (product acceptance, 2026-12-25)

**Accept.** Decided on the feature branch with `main` merged in, before the merge. The merge is the
main session's and happens only if F-041's app specs and the regression suite pass on the merged
branch; this acceptance does not claim those two results. The full e2e suite has not run on this
code, and that is not a condition (as for F-047 and F-048): the learner says when it runs.

| Checked | Result |
|---|---|
| User story (the book fills the screen; the controls step back until I reach for them) | Met: AC-1 to AC-8 each have a test (`check-ac F-041`, 8 of 8, review round 2). AC-1 `F11`, the button and `Escape` enter and leave, the toast once; AC-2 the toolbar, row and arrows hide after 1,500 ms and return at their edges while the pages do not move; AC-3 `Tab`, the five keys that open something, page keys with everything hidden, `B` and `Alt+Left` showing the row alone, both directions; AC-4 the `Escape` order; AC-5 the Library, the empty window and a loading book keep the toolbar; AC-7 nothing about fullscreen is saved; AC-8 fit and look in three themes and both looks |
| Code review | `code-review-F-041.md`: approved in round 2, 0 blocking, 2 non-blocking (below). Round 1's two blockers are fixed: a clicked control no longer stays over the page after the next key (the fault a reader would have met on the first evening: enter with the button, turn pages with the keys), and `F041_AC5` was a test fault, the app was right |
| Broken-code check | `broken-code-F-041.md`: 63 of 77 planned breaks tried, 61 caught, 2 not caught (both decided below). Stopped early under the learner's lighter-testing rule of the same day |
| Tests reported on the merged branch | typecheck, lint, check-pins, check-suites pass; unit 1,440 of 1,440. App specs and regression suite: running at the time of this decision, the main session's merge condition |
| Older tests | The builder's commits change no test file (review, both rounds) |
| Click-through | Not walked. The F-041 line (real desktop, also from a maximized window) and a new "judge in use" line are in `docs/click-through.md`; the learner's visible check, not a condition (Decision 1) |
| Rules kept | No saved data and no `schemaVersion` change (AC-7); no menu, the page's own Fullscreen API still refused, the IPC call checks its argument and its sender, no network request (AC-6, D18, security baseline); one log line without book text or title (D10); test windows stay quiet (C-005); no new dependency or CSS token |

**Accepted gaps** (plan section 9 and the broken-code check; rule in `docs/accepted-gaps.md`, learner
2026-12-25: "I want to relax with test cases which are very rare or those gaps which are fine for me").

| # | Case | Decision | Reason |
|---|---|---|---|
| 1 | A control that appears up to about 0.4 s late instead of within 200 ms is not caught (plan section 9, proposed) | **Accepted gap** | An exact timing. The tests still prove the control appears and that it hides after 1,500 ms. Worst result: the controls feel a little slow; no data, no security, and every key works meanwhile. A tight timing assertion would be the kind of test that fails on a busy PC. The new "judge in use" click-through line asks the learner how it feels; if it is slow, it becomes a fix |
| 2 | The bottom edge zone not passed to F-038's bar is not caught (broken-code check; not in the plan's list) | **Accepted gap** | The reader sees no difference: the pointer at the bottom edge is on the shown row, and the row's own hover (F-038, tested there and in `F041_AC2`) shows the bar. Nothing saved or lost |

**The review's non-blocking notes.**

| # | Note | Decision | Reason |
|---|---|---|---|
| 1 | The click-through does not cover a maximized window | **Done** | The line now ends "Also from a maximized window: it is maximized again" (commit b119ed0) |
| 2 | The regression suite took 6.3 minutes, over its 5-minute goal | **Backlog, fast lane (QA)** | Not F-041's fault to settle here: the cause was not checked and another run may have shared the PC. Time it alone first |
| 3 | Round 1, finding 3: `F041_AC4_escapeOrder` lost its selection once in 4 runs beside a build | **Nothing to do now** | Passed in the reported run; a timing of the test, not of the app. If it fails again in the suites it goes to the QA lane |

Advice: none asked for. The review gives the cause and the worst case of each note, and the
learner's rule decides the gaps.

**Older specs brought up to date (job 6).** No rule changed by accident. Each note says "changed by
F-041, 2026-12-25".

| Spec | What now reads true |
|---|---|
| F-041 | `done (review)`; Gate 2 line; Decisions 14 and 15; the Gate 2 list marked done |
| F-004 Navigation | Input map: the `F11` row and the last `Escape` step; the arrows and the indicator row lie over the pages while reading in fullscreen |
| `docs/releases/v0.2.md` | "Input map additions": `F11` row; "leaves fullscreen" as the last `Escape` step |
| F-023 Window state | Fullscreen is built and never saved; the normal bounds from before entering are kept |
| F-038 Page scrubber | In fullscreen the row follows F-041 and does cover the bottom of a page when shown |
| F-003 Book spread | The reading area is the whole window while reading in fullscreen; single-page mode there |
| F-022 Settings | The Fullscreen button sits before Settings; focus after closing while reading; `F11` and `Escape` with Settings open |
| F-010, F-013 | Focus after `Escape` goes to the page while reading in fullscreen |
| ROADMAP | F-041 ticked; schedule step 2 |
| F-011, F-014, F-028, F-037, F-039, F-051, F-052, F-059 | Checked, nothing to change: the Library keeps its toolbar; search, the link question, Back and bookmarks act as written; F-059 already builds on F-041's rule |
| Product spec §6 | Already reads "Unscheduled ideas: see `docs/backlog.md`" (2026-12-20) |

**Backlog:** two new lines: "`Escape` closes go-to-page from any focus" (needs a decision) and the
regression suite's time (fast lane). The spec's Out items were already a line (2026-12-20).
**Accepted gaps:** two lines.

**For the learner (nothing to decide now).** One visible check when you next walk the click-through:
`F11` on the real desktop, also from a maximized window. You can move either accepted-gap line off
the list and it gets a test.

## Questions left for the learner

None.

## Advice needed

None. (The spec-reviewer round on F-044 and F-046 is done.)

## Proposals for the learner (not in any spec)

- A small page preview on F-038's scrubber, using F-045's drawing.
- Showing only the area a link points at in the peek, once the peek has been used.
