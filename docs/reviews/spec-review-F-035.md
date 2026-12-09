# Spec review: F-035 Search the web

## Round 1 — 2026-12-07
Verdict: NEEDS CHANGES (2 blockers, 5 should, 2 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | "find the meaning without copying the text by hand" (learner request quoted) |
| Every AC Given/When/Then, observable | pass | AC-1..AC-6 all observable (recorder URL, settings.json, log line) |
| No vague words | pass | numbers and exact URLs used |
| Error, empty, loading states | fail | Edge case "`shell.openExternal` rejects" has a toast but no AC proves it (finding 4) |
| Edge cases listed | pass | Edge cases section |
| Both reading directions | pass | Input map row says both; the feature has no layout (n/a otherwise) |
| Saved data via F-000 / §8.1 | pass | `searchSite` through `createSavedFile`/`patch`; default, no bump; AC-3 covers newer `schemaVersion` |
| Keys checked against input map | pass with notes | `S` is free in F-004, `docs/releases/v0.2.md` (H, Delete, N, 1-4, Ctrl+Shift+H, Escape), F-016, F-010. Notes in findings 6 |
| Page numbers 1-based | n/a | no page number is stored or sent |
| Out of scope listed | pass | Scope "Out" |
| Test plan maps every AC | pass | Fixtures `highlight-text.pdf`, `scanned.pdf`, `two-pages.pdf` are in FIXTURES.md |
| Dependencies ready or done | pass | F-004, F-008, F-022, F-023, F-028 are done |
| Open questions empty | fail | 6 open questions, all "Recommended"; the learner said both ideas are good, but they are not yet recorded as decisions (finding 1) |

### Findings
1. **Open questions are not closed** (blocker)
   - Where: Open questions 1-6
   - Problem: Gate 1 needs the section empty. Q1 (no question each time, amends D15) is a security decision the learner must make in their own words.
   - Suggested change: learner answers Q1-Q6 (or accepts the recommendations in one line); move them into the spec as "Decided 2026-12-DD", leave the section empty.

2. **The D15 amendment is wider than ROADMAP: CLAUDE.md says the opposite** (blocker)
   - Where: "D15 amendment"; CLAUDE.md "Electron security baseline" and Hard rule 1
   - Problem: CLAUDE.md says "`shell.openExternal` only from the D15 confirmation flow, only `http:` and `https:` URLs" and Hard rule 1 says "External links in PDFs follow D15". The spec edits only `ROADMAP.md`. After the amendment a second caller exists that does not go through the question, so the baseline line becomes false and a reviewer or tester following CLAUDE.md would reject the code. F-028 AC-3/AC-5 ("calls every function the preload exposes ... `shell.openExternal` is never called") also exercises the preload; the new `searchWeb` is a preload function that does open it, so that F-028 test needs the stated exception.
   - Suggested change: the amendment lists three edits for the learner: D15 text in ROADMAP; the baseline line in CLAUDE.md ("... only from the D15 confirmation flow, or from F-035's `search:open` with a URL main builds from the four fixed https templates"); and a note in F-028's AC-3 test that `searchWeb` is excluded from the "every function" sweep. Say that D15's "Trust rests on" column gains: "main builds the URL from fixed templates; the text is only a query value".
   - Security read of the design itself: sound. The renderer sends text and an id, not a URL; main re-parses, checks `https:` and host; own handler; sender check; the link view cannot call it; `openExternal(url)` stays refused (AC-5). Two small gaps: (a) the page can call `searchWeb` with any text without a user gesture (a compromised renderer could open browser tabs repeatedly). Add a rate limit in main (for example, at most 1 open per 1,000 ms, a second call inside that rejects and logs) and one AC line. (b) `shell.openExternal` is passed the URL string; state that main passes the `URL.href` it parsed, not the pre-parse string.

3. **Scanned pages: AC-2 and Out contradict F-020** (should)
   - Where: Scope Out ("area (scanned) selection ... OCR text is F-020's and is not used here"); AC-2 "a selection on a scanned (area) page shows no 'Search' button"
   - Problem: F-020 is done: on an OCR'd page, a word drag gives a real text selection (`kind: 'text'`), and F-008's pill shows. "A selection on a scanned page shows no Search" is then false for those pages, and an unrecognized scanned page gives an area box only.
   - Suggested change: "a selection on a scanned page: an area box shows no 'Search' button; a text selection on an OCR-read page searches like any text selection." Reword the Out line to "an area selection or an area highlight".

4. **Browser failure has no AC** (should)
   - Where: Edge cases ("`Couldn't open your browser. Nothing was searched.`")
   - Problem: error state is only an edge case; the tester has no ACs to trace.
   - Suggested change: add to AC-1 (or a 7th AC): "Given the test recorder is set to reject, when I click Search, then the toast `Couldn't open your browser. Nothing was searched.` shows, and the view, selection and zoom are unchanged."

5. **Soft hyphen handling differs from F-036** (should)
   - Where: AC-4 "whitespace runs (and soft hyphens) collapsed to one space"; F-036 Edge cases "Hyphenated line breaks and soft hyphens ... removed before lookup"
   - Problem: here a soft hyphen becomes a space and splits a word (`infor-mation` -> `infor mation`); F-036 removes it. Same selection, different text, and F-036's web link would search different words than it looked up.
   - Suggested change: both specs share one rule: soft hyphens (U+00AD) removed, whitespace runs collapsed to one space. Better, F-035 defines the normalizer (one function in `lib/`) and F-036 reuses it for the link.

6. **Key `S` details** (should)
   - Where: Data and interfaces "Input map"; AC-2
   - Problem: (a) the row belongs in `docs/releases/v0.2.md` "Input map additions" (where `H`, `N`, `Escape` live; F-004 only points there), not "F-004's map". (b) Modifier keys: say `S` without `Ctrl`, `Alt`, `Meta` (a later `Ctrl+S` must stay free); `Shift+S` same as `S` or not. (c) Pressing `S` with focus on a pill button or on the highlights panel: state it works (the F-004 rule says a focused button keeps only Space and Enter). (d) While the link question is open, keys are blocked by F-028 AC-5; confirm `S` is in that blocked set. (e) F-036 adds `D` in the same table and edit; both specs touch the same rows at Gate 2.
   - Suggested change: add one sentence to the Input map bullet for (a)-(d), and one unit-test line in AC-2.

7. **AC-2 and AC-5 each carry many behaviors** (should)
   - Where: AC-2, AC-5
   - Problem: AC-2 bundles highlight search, four no-op cases and the scanned case; AC-5 bundles six rejected inputs plus the F-028 path. A failure would not say which.
   - Suggested change: split AC-2 into "highlight search" and "when `S` does nothing" (7 ACs total, within the limit).

8. **Disabled button has no test** (nice)
   - Where: Edge cases "only whitespace or punctuation: the button is disabled"
   - Suggested change: add the case to AC-4's e2e line, with the exact title (`Nothing to search`).

9. **Settings note and no-control for `searchSite`** (nice)
   - Where: UI "Settings"
   - Suggested change: name the control (select, label `Search site`, option labels exactly `Google`, `DuckDuckGo`, `Bing`, `Wikipedia`) so AC-3 can find it. Wikipedia is English only; label it `Wikipedia (English)`.

### File overlap with F-033 (Team C, being built)
- `src/shared/ipc.ts`: F-033 adds `look` to `Settings`; F-035 adds `searchSite` and the `search:open` channel. Same type, trivial merge conflict.
- `src/main/saved/app-files.ts`: both add a field to `settings.json`'s `createSavedFile` list.
- The Settings panel component and its e2e: both add a control. Build F-035 after F-033 merges.
- F-033 AC-4 pins "the exact token set of each Japanese block" in `styles.css`: F-035 must add no tokens.
- The pill and the input map: F-033 does not touch them.

### Fixed since the previous round
- none (first review)
