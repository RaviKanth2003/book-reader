# Fable decisions: spec review of F-033 and F-034 (Japanese look)

2026-11-29. Decided in the learner's place (`docs/orchestration.md`, "Fable reviews for the
learner"), on `docs/reviews/spec-review-F-033.md` and `spec-review-F-034.md`, round 1. Guide:
stable first, smallest first step, lean. Both specs are edited with these decisions and stay
`status: draft`.

## Left for the learner
| What | Why it is the learner's |
|---|---|
| Release placement of F-033 and of F-034 (DECIDED 2026-11-29: v0.7) | ROADMAP decision |
| F-034 open question 1: does the app icon change? (DECIDED 2026-11-29: no, the icon stays as today) | It changes the app for Classic users too: new scope beyond the Japanese look. Recommended yes, as the last, separable part. It does not hold up F-033 |

Apart from release placement, F-033 has no open question and no undecided finding. It still needs
a second spec-review round on the new wording before `ready`.

## Checked by calculation for this review
I computed the WCAG contrast of every pair in F-033's contrast table for all six palettes, and
the art's worst case behind Library text. Three results changed the spec:

1. **Sakura Dusk `--coral` `#D4577A` fails on `--reading-bg`: 2.83:1, needs 3.** The proposal had
   not computed that pair. New value `#CC4A70` (3.22 on `--reading-bg`, 3.94 on `--surface`).
2. **Art at opacity 0.15 breaks muted text in Light and Sepia.** The Library sits on
   `--reading-bg`, not `--bg`. Dark ink at 0.15 over it drops `--text-muted` to 3.98 (Light) and
   3.78 (Sepia). The highest opacity that keeps 4.5:1 with `--text` ink was 0.085 in Light and
   0.045 in Sepia, 0.21 in Dark.
3. **Classic does not pass this table.** Classic Light: `--accent` on `--accent-soft` 4.25,
   `--success` on `--surface` 3.45, `--warning` on `--reading-bg` 2.85, `--coral` on `--surface`
   2.57 and on `--reading-bg` 2.16. Classic Sepia: `--accent` on `--accent-soft` 4.23, `--success`
   on `--surface` 3.89, `--coral` on `--surface` 2.97 and on `--reading-bg` 2.44. Classic Dark
   passes. The pair list is this spec's, so some pairs may not be used on screen in Classic. A
   backlog note for F-005's values, not part of this feature.

## F-033 decisions

| # | Question or finding | Decision | Reason |
|---|---|---|---|
| 1 | Finding 2 (blocker): does the Library opened over a book get the art? | **No.** Art mounts in `LibraryScreen` only (both branches: `LibraryView` and the empty state). `LibraryOverlay` is unchanged. AC-5(d), AC-6, the mount point, UI and the memory edge case say so | The book stays mounted under the overlay and F-032's limits are close; no art while a book is open keeps the memory specs out of step 1. Smallest change. Cost: the Library looks plainer when opened over a book; accepted |
| 2 | Finding 3 (blocker): Look group in read-only mode | **Usable, as F-022 AC-6.** The change applies for the session, the note is shown, the file is byte-identical. "Disabled" is deleted; AC-2 covers it | F-022's rule is done and tested; one rule for every setting |
| 3 | Finding 4 (blocker): `--art-opacity` against AC-4's token rule | `--art-opacity` is the last row of the palette table, so "exactly the table's tokens" includes it. AC-3 checks its range, AC-6 that the layer's computed opacity equals it | Removes the contradiction without a special case |
| 4 | Open question 1: Background art switch in step 1 or F-034 | **F-034** (field `lookArt`). This drops it from my own step-1 proposal | Its main use is the reading band. In step 1 Classic is the way out, and the opacity can be tuned down in review. One less setting and test in the first step |
| 5 | Open question 2: palette values and the opacity cap | Cap stays **0.15**. Start values per theme: Light `0.08`, Dark `0.15`, Sepia `0.1`. New AC-4 rule: each art ink token (`--text`, `--accent`, `--coral`) blended at `--art-opacity` over `--reading-bg` keeps `--text` and `--text-muted` at 4.5:1. Review may tune the opacity down freely, up only to 0.15 while that rule passes. Sakura Dusk `--text-muted` `#6C5759` becomes `#645052` and `--coral` becomes `#CC4A70` | Calculation results 1 and 2. A flat 0.15 could not meet the spec's own contrast rule. The darker Sakura muted text (5.48 on `--reading-bg`) gives the art room at 0.1; without it Sepia's art would be near invisible |
| 6 | Open question 3: `tokens.md` and `SKILL.md` edits | **Allowed, additions only:** one new section "Japanese look" in each file, text written in the plan, approved by Fable in the learner's place. No existing line changes; if one must, the builder stops and reports | Reviewers use the skill, so it must know the look or they flag every Japanese value. An added section can't change how Classic work is judged, so it is a review, not a change to the agent system's rules |
| 7 | Open question 4: release placement | Learner | ROADMAP |
| 8 | Finding 1 (blocker): open questions not empty | Questions 1 to 3 are decided and moved into the spec; only release placement is left | |
| 9 | Finding 5 (should): "six combinations", Classic pairs | **AC-4 tests the three Japanese palettes only.** Classic is not tested and not changed | Calculation result 3: with Classic in, the test fails by construction, and F-005 owns those values |
| 10 | Finding 6 (should): AC-2 bundles five behaviours; window colour not observable | Start-up behaviour (saved `japanese`, window colour) moved to AC-1; the link question moved to AC-3; AC-2 is the Settings choice. Window colour is observed in a unit test of the pure function that picks it, plus the existing `styles.css` comparison. No new hook | Seven ACs kept; F-005 tests the colour the same way today |
| 11 | Finding 7 (should): AC-6 has no method, no hooks | Hooks added: `[data-art-layer]`, `<g data-art="...">`, other themes' groups `display: none`. The "worst pixel behind the heading" screenshot measure is **replaced** by the AC-4 art ink rule (a unit test), and AC-7 limits the art's colours to the ink tokens. It covers all text on the scene, muted captions and the empty state included | A calculated bound is exact and cheap: the layer's opacity is the ceiling, so no pixel can be worse than a full ink shape. A pixel sample is slow and can flake |
| 12 | Finding 8 (should): AC-5 pixel compare vs selected highlight and search | Added "no highlight selected, no search active, no popover open". Also corrected: search mark fills are fixed hex values, are not redefined and stay Classic; only the selected outline and the current match's outline follow the look | Checked in `styles.css` |
| 13 | Finding 9 (should): F-022 and F-005 text | Added "Specs updated at Gate 2" (F-022 a fourth group, F-005 look and theme); tests change in the plan, never weakened | |
| 14 | Findings 10 to 13 (nice) | All applied: pills wording, trim and lower-case, forced-colours method and the blocked-request counter named in the test plan, mount file named | Cheap |
| 15 | Extra, found while reading the code | The states text now matches `LibraryScreen`: nothing renders before the first scan, so no art there. `LibraryView` has an opaque `--reading-bg` background that would cover a sibling behind it; the spec says the plan must solve it. AC-7's "2-second pixel sample" is dropped; the markup scan and the computed animation and transition checks prove the same | Keeps the builder from guessing; one slow test fewer |

## F-034 decisions

| # | Question or finding | Decision | Reason |
|---|---|---|---|
| 1 | Finding 1 (blocker): toolbar seal has no AC; 640 px toolbar | AC-4 gains: at 640 x 480 with a book open the toolbar is on one row, nothing clipped, the seal `aria-hidden`; no seal in Classic. **If it doesn't fit, the seal is dropped**, no other control changes | F-022's rule wins over decoration |
| 2 | Finding 2 (blocker): AC-2 against F-033 AC-6 | Data and interfaces states the amendment: at F-034's Gate 2, F-033 AC-6 gains "and Background art is on" and its e2e sets `lookArt`. F-033's Out list points to it | One owner per behaviour at any time |
| 3 | Open question 1: the switch's name and place | `lookArt: boolean`, default `true`, in the Look group, shown only while Japanese is chosen | As recommended |
| 4 | Open question 2: fonts | One display font, Shippori Mincho 500 and 700, Latin only. The licence check is a spike in the plan; if it can't be confirmed the font piece is dropped, nothing substituted | My font facts were from memory. One font is the smallest dependency |
| 5 | Open question 3 and finding 6: memory budget | Both parts must hold: below F-032's own limits with the band mounted, and at most 30 MB above the Classic run of the same day. Otherwise the band is dropped | The limit is the real guard; 30 MB allows for high-DPI and run-to-run noise over the 8 MB estimate |
| 6 | Open question 4: icon | **Learner** (see top). Learner decided 2026-11-29: the app icon stays as today, removed from F-034 | New scope for Classic users |
| 7 | Open question 5 and finding 5: seal, motif, two layers behind the empty state | Both in, Japanese only. The Library scene stays behind the empty state; the motif stays inside the illustration's box with no text over it, so F-033's art ink rule still covers the text | No new contrast measure needed |
| 8 | Open question 6: one feature or several | Build order fixed: piece A (band, switch, memory check), then piece B (font, motif and seal). Split into two features only if the learner places them in different releases | The risky piece is judged alone, with its measurement, first |
| 9 | Open question 7: skill files | Same rule as F-033 decision 6 | |
| 10 | Finding 3 (should): icon sizes | Void since 2026-11-29 (icon removed from F-034). Was: AC-5 cites F-018's list (16, 24, 32, 48, 64, 256); F-018's icon paragraph is updated at Gate 2; F-018 added to `depends_on` | |
| 11 | Finding 4 (should): font in the link question | `link-dialog/main.tsx` imports the font; AC-3 lists Settings and the link question | |
| 12 | Finding 7 (nice): missing questions | (a) No art in the Library over a book; the band stays mounted under it. (b) AC-3 tests a kanji title: no missing-glyph box. (c) One icon for both looks, window and taskbar. (d) The display font applies to the Settings and link question titles | Answered in the spec, so no new open questions |

The F-034 ACs stay an outline. They need exact wording and a full spec review before its Gate 1.
