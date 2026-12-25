# Product-owner decisions: F-052 Dark theme goes completely black

Date: 2026-12-25. Spec: `docs/features/F-052-black-dark-theme.md`. Review:
`docs/reviews/spec-review-F-052.md` (round 1, independent, Sonnet). Advice taken: the spec
reviewer's, on wording, testability and today's code. No other advice was needed.

## Learner decisions (2026-12-25: "okay go with the recommendations")
| # | Question | Decision |
|---|---|---|
| 1 | Change Dark or add a fourth theme? | Dark itself changes; today's tinted Dark is gone |
| 2 | Scanned pages in Dark | Inverted like text pages. Replaces the learner's decision of 2026-11-21 (F-005, option a) |
| 3 | What stays not black | Accepted: thin lines, near-black grey for floating things |
| 4 | Text brightness | Soft white, about 85% |
| 5 | Release and place | v0.10, build schedule step 4 (in the place of the backlog batch, which started early on Team C) |

## Review findings
| # | Finding | Decision | Reason |
|---|---|---|---|
| 1 | `e2e/link-dialog.spec.ts` holds Dark colours, not listed | Accept: listed (`surfaceRaised`, `surface`) | Checked: lines 61 and 64; `accentContrast` stays |
| 2 | `--page-shadow` literals not listed | Accept: five tokens named for `look-palette.test.ts` and `look.ts`; the unclear sentence is gone | The builder may change only named tests |
| 3 | Loading placeholder is `--surface-raised`, not black | The loading placeholder stays `--surface-raised` (near-black grey); the error placeholder is black. AC-7 and the "not black" list say so | It is the tone the learner accepted for floating things, it shows for a moment, the pulse needs a tone to be seen, and no component or F-005 test changes. Told to the learner in the report |
| 4 | App root and indicator row have no background | Accept: AC-1 checks `body`, reading area, toolbar, panel, and a pixel of the indicator row | Observable as written |
| 5 | Search matches and selection are under 2:1 on black | Accept: both raised in Dark only (start values in the spec) | "Completely dark" must not hide where the search matches are; Light and Sepia unchanged |
| 6 | DeepWork picture pages may fail a new luminance check | Accept: `F005_AC3` is not changed; AC-4 proves darkness on `scanned.pdf` | Fewer changed old tests; a real book's picture page is not a rule |
| 7 | Meaning card is black, search box missing | Accept: Meaning card black with a line, search box in the grey list (AC-5, item 3) | Describes what the tokens do; no component change |
| 8 | "No frame" cannot be tested | Accept: MutationObserver wording in AC-4 and AC-7 | Testable |
| 9 | Peek claim has no test-plan entry | Accept: existing `peekFilter` unit rows named | |
| 10 | `evening-theme.spec.ts` listed; ROADMAP lacks F-052 | Accept: dropped from the list; the ROADMAP line goes to the main session | Other agents are editing ROADMAP.md now |

## Gate 1
Checklist (`docs/process.md` section 4): all items pass after the changes above; Open questions is
empty; dependencies F-005, F-033 and F-043 are done. **F-052 is `ready`.** Seven ACs.

No finding needed a new choice from the learner. One thing to tell them: a page that is still
loading is near-black grey, not black (finding 3).

## After the measuring spike (2026-12-25)
The spike measured the plan's three spec problems on black paper. Advice taken: the planner's spike
figures. None of the learner's five answers changes; no question for the learner.

| # | Question | Decision | Reason |
|---|---|---|---|
| S1 | Raise `--highlight-opacity` to 0.42 (plan problem 1)? | No: stays 0.35 | Measured: all five colours pass AC-6 and the older checks F008_AC5, F-016's colour test and F009_AC6 pass. AC-6 re-tunes only on a failure; no change is the smaller option |
| S2 | `--search-hit` | `#ff947863` | Band 2.157, text 5.775; `#ff947859` fails the band. The lighter passing fill leaves the most room for the current match |
| S3 | `--search-hit-current` (start value `#ff947899` fails: text 2.945) | First of `#ff947873`, `#ff94786f`, `#ff94786b` whose text is at least 4.7:1 in both looks; AC-6 also checks the current band is at least 0.15 above an other match's | For the reader: the strongest fill that keeps the words readable, so the current match is not marked by its outline alone. `#ff94786b` is measured and is the floor; no unmeasured value is fixed |
| S4 | Selection strength | 42% in both looks | 40% and 48% fail. 45% leaves the Japanese text at 4.630, close to a limit that moves with antialiasing; 42%'s thin figure is a band (2.077), a flat colour that does not move |
| S5 | `SKILL.md` also says scans are dimmed (plan problem 3) | Accept: added to the spec's file list | The skill must say what the app does |

## Answers during the build (2026-12-25)
Asked by the tester. No advice needed: the code and the design rule already agree. No question for
the learner.

| # | Question | Decision | Reason |
|---|---|---|---|
| B1 | AC-7 says the placeholder's "error text is `--danger`", but only the icon is `--danger` and the sentence is `--text`. Should the spec say "icon"? | Yes: AC-7 now says the warning icon is `--danger` and the sentence is `--text`, each at least 4.5:1 against black. No component change | The spec wording was wrong, not the app: the ui-design rule for an error state is a `--danger` icon with the words in the text colour, and every error state in the app follows it. A red sentence on black would be harder to read at night and would need a component change the learner did not ask for. The tester's test (a `--danger` icon, 4.5:1 for icon and sentence) already matches |

## F-052 Gate 2 (product acceptance, 2026-12-25)

**Accept.** Merged as `b61f55a`. No condition is open. The full e2e suite has not run on this code,
and that is not a condition of this acceptance: the learner says when the full suite runs
(`CLAUDE.md`, Commands), and before it the suite must already hold the tests of every new feature.
F-052's tests are in the suites: `e2e/black-dark.spec.ts` (7 tests) and the unit tables
(`themes.test.ts`, `look-palette.test.ts`, `peek-controller.test.ts`). A failure in that later run
that names Dark's colours, the page filters or a floating thing's edge is a bug to fix then.

| Checked | Result |
|---|---|
| User story ("night mode should be completely dark": black paper, black around the page, black toolbar and panels) | Met: AC-1 to AC-7 each have a passing test (`check-ac F-052`). AC-1 and AC-2 prove black in both looks and from the window's creation, the evening theme included; AC-3 and AC-4 black paper on text and scanned pages with the glare cap; AC-5 to AC-7 that edges, floating things, highlights, search matches, the selection and placeholders can still be told apart and read |
| Code review | `code-review-F-052.md`: approved in round 1, 0 blocking, 2 non-blocking (rows 1 and 2). `broken-code-F-052.md`: 77 broken versions, each caught (8 after a test was strengthened); no app fault found |
| Tests | On the merged code: unit 1,375, typecheck, lint, `check-ac`, `check-pins`; related e2e 147 of 147. Before the merge two listed e2e tests failed under load and passed alone (timing, not the feature). Full e2e: not run, not a condition (above) |
| Older tests | Changed only as the spec's "Older specs and tests that change" lists them (expected Dark values; "the two tokens are equal in Dark"). The builder's commit changes no test file |
| Click-through | Not walked. Two F-052 lines added to `docs/click-through.md` (v0.10); not a condition, as for earlier features |
| Rules kept | A token change: no component, IPC or saved-data change, no new setting, no fourth theme (decision 1). Light and Sepia are unchanged in both looks. No new literal colour in a component; `tokens.md` and the `ui-design` skill say what the app does |

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | `F052_AC1` reads the computed background of the reading area, so a tinted child that covers it goes unseen (review finding 1) | **Agreed; backlog, fast lane, tests only**: a screenshot pixel beside the pages | The code is right today and the test asserts AC-1 as worded, so it does not hold acceptance. But "black around the page" is the learner's own sentence, and F-034 draws on that area next: the pixel check should exist before or with it |
| 2 | In Dark, things with their own border and the `--page-shadow` ring can show a 2px edge (review finding 2) | **Accepted as built** (spec, Gate 2 decision 6). **Backlog, unassigned, low**, and a "judge in use" click-through line | AC-5 asks for "a 1px `--border` line or ring" and each has one. It follows the route the spec suggested (ring from the token, no component change). Whether 2px looks heavy is a matter of looking, not of a rule; removing one edge is a component change nobody has asked for yet |
| 3 | `--search-hit-current` | **`#ff94786f` as built** | The spike rule (S3): the first of the three whose text is at least 4.7:1 in both looks; a unit test now pins it from both sides |
| 4 | Spec's Out: a second, softer dark theme | **Backlog line added** (unassigned) | The spec promised the line; today's tinted Dark is gone by the learner's decision 1 |

**Older specs brought up to date (job 6).** No rule changed by accident. Each note says "changed by
F-052".

| Spec | What now reads true |
|---|---|
| F-052 | `done (review)`; Gate 2 section with decisions 6 and 7; the built `--search-hit-current`; the merge list marked done |
| F-005 Themes | Scope: in Dark scanned pages are inverted (the 2026-11-21 decision is named as replaced); AC-3 (black `--surface` and `--reading-bg`; scanned luminance still recorded only); AC-5 (one value for the two tokens in Dark); Data (Dark's filter as built; Dark's window colour `#000000`); edge cases (scans look like negatives; the error placeholder's icon and sentence) |
| F-033 Japanese look | Palette table: Aizome Night's four background tokens and `--page-shadow`, with the old values in a note |
| F-014 Search | Dark's two search fills |
| F-008 Text highlighter | The selection colour as built: `--accent` at 35 %, 42 % in Dark. The line said `--accent-soft`, which was already out of date before F-052 |
| F-043 Evening theme | AC-4: Dark's window colour is `#000000`; no rule changed |
| `docs/backlog.md` | Line of 2026-11-21 (per-image treatment in Dark): scanned pages too |
| ROADMAP | F-052 done; build schedule step 1 done |
| F-016, F-009, F-034 | Checked, nothing to change: `--highlight-opacity` is unchanged; F-034 (draft) checks its own contrast on black |

**Backlog lines added:** the AC-1 pixel test (fast lane), the double edge (unassigned, low) and the
softer dark theme (unassigned). **Click-through:** two F-052 lines (v0.10).

**For the learner (nothing to decide):** a page that is still loading is near-black grey, not black
(Gate 1, finding 3), and scanned photos look like negatives in Dark (decision 2). Both are in the
click-through line.
