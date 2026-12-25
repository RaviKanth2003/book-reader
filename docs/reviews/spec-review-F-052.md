# Spec review: F-052 Dark theme goes completely black

## Round 1 — 2026-12-25
Verdict: NEEDS CHANGES (4 blockers, 4 should, 2 nice)

Checked by reading code, tests and specs only; nothing was run. Contrast figures are hand-computed
from the start values (WCAG, sRGB alpha blend over `#000000`).

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| Real need in product-spec | pass | User story: reading at night; learner's words of 2026-12-25 |
| Every AC Given / When / Then, observable | fail | AC-1 asks for colours two elements do not have (finding 4); AC-7 "no frame" (finding 8) |
| No vague words | pass | Numbers throughout |
| Error, empty, loading states | fail | AC-7's loading placeholder cannot be black as written (finding 3) |
| Edge cases | pass | "Edge cases" |
| Both reading directions | pass | Edge cases: "both reading directions: same filter rules, nothing mirrored" |
| Saved data via F-000 | n/a | Nothing saved |
| Input map | n/a | No new key, mouse or wheel action |
| Page numbers | n/a | None stored |
| Out of scope listed | pass | "Out" |
| Test plan maps every AC | pass | All 7 rows, fixtures exist (finding 9 is a small gap) |
| Dependencies ready or done | pass | F-005 `done`; F-033, F-043 `done (review)` |
| Open questions empty | pass | "(none)" |

### Findings
1. **An older test holding today's Dark colours is not listed** (blocker)
   - Where: "Older specs and tests that change"
   - Problem: `e2e/link-dialog.spec.ts` (about lines 60-68) holds literal Dark values, including
     `surfaceRaised: '#2B2639'` and `surface: '#211D2C'`. Both change. The list says no other test may
     be changed, so the builder is stuck.
   - Suggested change: add "`e2e/link-dialog.spec.ts`: the Dark row of its colour table
     (`surfaceRaised`, `surface`); only the expected values change."

2. **`--page-shadow` is a literal in two listed tests but is not named as changing** (blocker)
   - Where: "Older specs and tests that change"
   - Problem: `look-palette.test.ts` (Japanese Dark table and Classic Dark table) holds
     `--page-shadow: 0 2px 8px #00000066, 0 12px 32px #00000080`. The entry names only `--bg`,
     `--surface`, `--surface-raised`, `--reading-bg`, so `F033_AC3_japaneseBlocksHaveTableValues` fails
     on a value the builder may not edit. The `look.ts` sentence about `--page-shadow` and the filter
     tokens is also unclear: `--page-shadow` is a literal in its `JAPANESE.dark` and `CLASSIC.dark`
     tables, and the filter tokens are only names in `UNTOUCHED_TOKENS` (nothing to edit).
   - Suggested change: for both files write "the Dark rows: `--bg`, `--surface`, `--surface-raised`,
     `--reading-bg`, `--page-shadow`", and drop the sentence about the filter tokens. Say that the
     Japanese Dark block's own `--page-shadow` becomes the same ring.

3. **The loading placeholder is `--surface-raised`, not black** (blocker)
   - Where: AC-7, token table, "Build order" ("no component changes")
   - Problem: `page-canvas.tsx` draws `page-placeholder` with `bg-surface-raised` (the error one uses
     `bg-surface`). With `--surface-raised` `#131019`, AC-7's "both placeholders have a `rgb(0, 0, 0)`
     background" fails. Changing the class also breaks `F005_AC4_placeholdersUseThemeTokens`, which
     expects `--surface-raised` and is not listed. The builder must guess.
   - Suggested change (smallest): "Given Dark and `broken-page.pdf`, when page 7 fails, then its
     placeholder has a `rgb(0, 0, 0)` background; while page 8 loads, its placeholder has
     `--surface-raised`; both have the same 1px `--border` edge as a page ..." If loading must be
     black, say that `page-canvas.tsx` changes in Dark only, list the F005 test, and update the
     "no component changes" and shared-files lines (F-041, F-042, F-044, F-046).

4. **AC-1 names two elements that have no background** (blocker)
   - Where: AC-1, "the app root ... the indicator row"
   - Problem: the root `div` in `app.tsx` and the row `div` in `page-indicator.tsx` set no background,
     so their computed colour is `rgba(0, 0, 0, 0)` (black comes from `body` and `main` behind them).
     The page pill inside the row is `raised`, so it is near-black grey.
   - Suggested change: "... then the computed background colour of `body`, the reading area, the
     toolbar and an open Contents panel is `rgb(0, 0, 0)`, and a screenshot pixel in the indicator row
     outside its controls is `rgb(0, 0, 0)`; ..."

5. **AC-6 fails at today's values, and the selection has no token** (should)
   - Where: AC-6, token table ("as today"), "Tokens are re-tuned only where a number here fails"
   - Problem: on black, a non-current search match (`--search-hit` `#ff947840`) is about 1.5:1 and the
     selection (`.textLayer ::selection`, 35% `--accent`) about 1.7:1 Classic and 1.95:1 Japanese;
     all need 2:1. The five bands and the current match pass, some barely (2.0-2.5:1). The selection
     is a shared CSS rule, so re-tuning it could change Light and Sepia.
   - Suggested change: add "`--search-hit` is raised in Dark (about `#ff947866`, with the current
     match raised too so they still differ); the selection gets a Dark-only strength (rule under
     `html[data-theme='dark']`, about 45%), so Light and Sepia are unchanged." Check that no
     Japanese block gets a new token (`F033_AC4` compares the exact set).

6. **The changed DeepWork luminance check may fail on picture pages** (should)
   - Where: "Older specs and tests that change", `F005_AC3_darkPagesAndInterface`
   - Problem: it pages through 10 spreads of `DeepWork.pdf`, which has some pages without text
     (10 of 12 sampled have text). A dark cover or picture, now inverted, can exceed 0.25. Not
     verified (real book, nothing run).
   - Suggested change: "scanned-kind pages keep the filter check; their luminance stays recorded only
     (AC-4 proves it on `scanned.pdf`)."

7. **The floating-things list and item 3 disagree with one popup** (should)
   - Where: AC-5; "What stays not black" item 3
   - Problem: item 3 says popups are near-black grey, but `meaning-popup.tsx` uses `bg-surface`,
     which becomes black. AC-5's list omits it, and also the search box.
   - Suggested change: add to AC-5 "the Meaning card is `--surface` (black) with its `--border` line"
     (no component change) and add the search box to the grey list; or require the card to be grey.

8. **"No frame shows a bright pixel" cannot be tested as written** (should)
   - Where: AC-7 ("no frame of a loading or failed page"), AC-4 ("no frame with a bright page")
   - Problem: screenshots cannot capture every frame.
   - Suggested change: AC-7 "and on every DOM change while page 8 loads, its placeholder's computed
     background and any visible canvas's `filter` are Dark's (MutationObserver), so nothing white is
     painted." AC-4 "... on the first paint too: every visible canvas record carries Dark's
     `--page-filter-scanned`."

9. **The peek picture claim has no test-plan entry** (nice)
   - Where: AC-4, "F-045's peek picture of a scanned page follows the same token"
   - Problem: the AC-4 row has no peek fixture or step; the claim is covered only by the existing
     `peekFilter` unit rows.
   - Suggested change: add "(existing `peekFilter` unit rows)" to the AC-4 test-plan row.

10. **Two bookkeeping lines** (nice)
    - Where: "Build order and shared files"
    - Problem: `e2e/evening-theme.spec.ts` is listed as holding today's values, but it reads tokens
      only and is absent from "tests that change". `ROADMAP.md` does not mention F-052 yet, though
      decision 5 places it in v0.10.
    - Suggested change: drop the evening-theme spec from the list; the product owner adds F-052 to
      `ROADMAP.md`.
