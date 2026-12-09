# Spec review: F-036 Meaning popup

## Round 1 — 2026-12-07
Verdict: NEEDS CHANGES (4 blockers, 5 should, 2 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | "understand it without leaving the book or going online" |
| Every AC Given/When/Then, observable | pass with notes | AC-5's "closing the book frees nothing it shouldn't" is not observable (finding 3) |
| No vague words | fail | "about 300 ms", "indicative", "at most the budget below" (finding 1) |
| Error, empty, loading states | fail | UI "States" lists loading, no entry, error; only no entry has an AC (finding 6) |
| Edge cases listed | pass | Edge cases section |
| Both reading directions | pass | AC-7 "both reading directions"; input map "both directions" |
| Saved data via F-000 / §8.1 | n/a | nothing is saved: "not a saved file in `userData`, so F-023 does not apply"; the index is read-only in resources |
| Keys checked against input map | pass with notes | `D` is free in F-004, v0.2 map, F-016 (`N`, `1`-`4`), F-010, F-014. `Escape` gains a first step: this changes the v0.2 `Escape` order row (finding 5) |
| Page numbers 1-based | n/a | none stored |
| Out of scope listed | pass | Scope "Out" |
| Test plan maps every AC | pass | fixtures exist in FIXTURES.md; AC-5 has none (data only) |
| Dependencies ready or done | fail | F-035 is `draft`; the Search link needs it (finding 8) |
| Open questions empty | fail | 7 open questions; Q1, Q5 are unmeasured data and budget decisions (finding 1, 2) |

### Findings
1. **Budgets are not numbers** (blocker)
   - Where: "Budgets"; AC-1 "within 300 ms"; AC-5 "at most the budget below"; Open question 5
   - Problem: the spec itself says "to be measured by the plan and set in the spec at Gate 1", "about 300 ms", "indicative; the plan fixes the number". AC-5 points at a budget that is not a value, so the tester cannot write the assertion. 50 MB is also loose for an index read by binary search (a few MB of data): it would pass even with the whole file loaded and never catch a regression. Also unsaid: which memory (main's `process.memoryUsage().rss`, `app.getAppMetrics()` private bytes?) and which run state (cold app, after N lookups).
   - Suggested change: set numbers now, adjustable only by the learner: "Cold first lookup (data file read) shows the popup within 300 ms; warm lookups within 100 ms; measured as the median of 20 presses of `D` on single words, on the machine of the F-032 measurements. After the first lookup main's private working set grows by at most 20 MB (index plus cache) and by at most 5 MB between lookup 1 and lookup 50." Name the metric and reuse F-032's single-measurement rule.

2. **The data set is unconfirmed, and AC-3 depends on it** (blocker)
   - Where: "Candidate data (all UNCONFIRMED ...)"; AC-3 (`running`, `children`, `Run`); Open question 1
   - Problem: Gate 1 means the builder does not guess. Licence, release, size and the morphology data are all "UNCONFIRMED", and AC-1/AC-3 name words the data may not contain (WordNet has no definition for many everyday function words; it has `children` in the noun exception list, `running` through its verb rules). The plan is told to verify, but the spec is where the licence and size decision, and the choice "WordNet vs Wiktionary", belong. Also unclear: whether raw data (10-30 MB) is committed to the repository, or only the compacted index (the build step reads "files committed or fetched once by hand"; the committed raw size affects every worktree and backup).
   - Suggested change: a short research step before Gate 1 (one agent, one page, in `docs/stack.md`): exact WordNet release, licence text, size, hash, the `exc` tables. Then fix in the spec: the data set (WordNet 3.1 if confirmed), whether only the built index is committed, and name the test words with the entries they must give (`run`: noun and verb senses; `children` -> `Form of "child"`; a word with no entry such as a name). The licence notice location (Settings "About" or a file) becomes an AC or a Gate 2 item.

3. **AC-5 is partly untestable** (blocker)
   - Where: AC-5 "closing the book frees nothing it shouldn't"
   - Problem: no observable result. "Runs outside the renderer" also has no test (what would fail?).
   - Suggested change: drop the closing-book clause. Rewrite: "Given a session where I never press Meaning, then the dictionary file is never opened (test hook counts file reads: 0). Given the first lookup, then the file is opened once and kept; given 50 lookups, then the file is opened once and main's memory grows by at most 5 MB between lookup 1 and 50. The renderer's `window` holds no dictionary data (test: heap snapshot not needed; the preload exposes only `lookupMeaning`)."

4. **F-033 and the popup in AC-7** (blocker, small)
   - Where: AC-7 "(and the F-033 look, if built)"; UI "F-033's look if built"; Open question 6
   - Problem: F-033 is `ready` and being built now; "if built" is an unknown to the tester. F-033 AC-4 checks "the exact token set of each Japanese block" and contrast of listed tokens, so the popup must use only existing tokens or F-033's checks would not cover it.
   - Suggested change: replace with "and with `look` set to `japanese` (F-033)" and add: "the popup uses only tokens that exist in F-005/F-033 (no new token)". Close Q6 as decided. Order the work: build F-036 after F-033 merges.

5. **Escape order, input map files, and where `D` lives** (should)
   - Where: Data and interfaces "Input map"
   - Problem: the `Escape` order lives in `docs/releases/v0.2.md` line "One step per press, in this order: ...". "Update the maps at Gate 2" does not say which; F-004 points to v0.2 for highlight inputs. Also not stated: `D` with Ctrl/Alt/Meta held; `D` with focus on a pill button or in a note (typing keeps `D`); and while the popup is open, what `D` does (closes? re-runs? "Two quick presses of `D`: one popup").
   - Suggested change: name the file (v0.2 "Input map additions", `D` row and the changed `Escape` row); say `D` needs no modifier; `D` while open for the same text keeps one popup (no flicker); `D` for a different selection replaces the content.

6. **Error state and "Show more" have no AC** (should)
   - Where: UI "States" (`The dictionary couldn't be read.`); Edge cases "dictionary file missing or damaged"; AC-7 "shows the first 4 senses, 'Show more'"
   - Problem: untraceable. AC-7 also bundles theme, direction, width, scrolling, keyboard and copy, and mixes two mechanisms (scroll inside itself AND a "Show more" after 4 senses). Main returns "at most 12 senses", so "Show more" shows at most 8.
   - Suggested change: pick one: first 4 senses, "Show more" reveals the rest (max 12), no inner scroll except when still taller than the window. Add to AC-4: "Given the test hook makes the index unreadable, when I press D, then the popup says `The dictionary couldn't be read.` with the search link, and the app keeps working." Split AC-7 into themes/width/direction and keyboard/copy/"Show more" (still 8 ACs: too many; so instead move the error case into AC-4 and "Show more" into AC-3's sibling; keep 7).

7. **Keyboard reachability and ARIA are unspecified** (should)
   - Where: AC-7 "reachable and closable by keyboard"; AC-2 "no dialog role with `aria-modal`"; UI "takes no focus from the page except via `Tab`"
   - Problem: the builder must invent the role, the tab order (from the page, where does `Tab` land?), and where focus goes on `Escape`. "Reachable by keyboard" cannot be asserted.
   - Suggested change: "role `region` with `aria-label` `Meaning of <headword>` (or non-modal `dialog` without `aria-modal`); `Tab` from the pill reaches the popup's first control (Show more / Search the web / close); `Escape` with focus inside returns focus to the page and closes the popup".

8. **Dependency on F-035 and shared text rule** (should)
   - Where: `depends_on: [..., F-035]`; AC-4 "behaves as F-035 for that text"; Edge cases "joined with single spaces ... soft hyphens removed"
   - Problem: F-035 is still a draft, so Gate 1 cannot pass. The web link must send the same normalized text (see F-035 finding 5). Selected highlight (F-035's pill row) gets Search but F-036's Meaning is only said for "the selection pill"; `D` on a selected highlight is "nothing without a text selection": state it explicitly.
   - Suggested change: approve F-035 first; add "`D` with only a selected highlight does nothing" (or support it; learner's choice, listed as a decision).

9. **Word count rule for non-space scripts** (nice)
   - Where: AC-3 "5 words or more"
   - Problem: how words are counted (whitespace tokens? a hyphenated word?) and what CJK or Arabic text gives (RTL books are in scope per D12; Japanese look is only a theme, not language).
   - Suggested change: "words = whitespace-separated tokens; a hyphenated word is one; a selection with no Latin letters gives `none` with the search offered".

10. **Resize or zoom while open closes: no AC** (nice)
   - Where: Edge cases
   - Suggested change: add to AC-2 ("or resize or zoom").

### Budget check (asked)
Time: 300 ms to show, cold read included, is realistic for a few-MB index read from SSD; but "about" and "on the learner's machine" is not a test. Memory: see finding 1; the 50 MB cap is too loose to catch loading the whole file and there is no "no growth over 50 lookups" number. Packaging: "at most the compacted size (F-018)" needs the number once the data is confirmed.

### File overlap with F-033 (Team C, being built)
- `src/renderer/src/styles.css` and tokens: the popup must add none (F-033 AC-4 pins the token set). It is a reader of F-033's tokens only.
- No overlap in `ipc.ts` `Settings`, `app-files.ts` or the Settings panel (F-036 adds no setting). `ipc.ts` gets a new channel (a trivial merge).
- F-035 and F-036 both change the selection pill, the pill room constants, `ipc.ts`, the preload and the input map: build them in sequence, not in parallel.

### Fixed since the previous round
- none (first review)
