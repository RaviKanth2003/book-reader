# Code review: F-036 Meaning popup

## Round 1 — 2026-12-11
Verdict: CHANGES REQUESTED (2 blocking, 6 non-blocking)

Diff reviewed: `git diff 88315ea..HEAD` (plan 839699a, tests d794025, build 755654f, tester fixes c03e5f4).

### Checks
| Check | Result |
|---|---|
| typecheck | pass |
| lint | pass (no warnings) |
| unit (Vitest) | pass, 1243/1243 (167 files) |
| e2e `meaning.spec.ts --repeat-each=3 --workers=1` (out/ current, built after 755654f) | **fail: 41 passed, 1 failed** (`F036_AC2_notInTheWayAndClosing`, first of the three repeats; see finding 1) |
| e2e full suite | not run (release gate); the builder's full run had only F-036 failures, fixed by c03e5f4 |
| `meaning-budget.spec.ts` (`@slow`) | not run here (runs alone, as the spec says) |
| check-pins | pass |
| check-ac F-036 | pass, 7/7 ACs have a test |

### Tester fixes (c03e5f4): no AC weakened
- AC-2: `[role=dialog], [aria-modal], dialog` became `dialog[open]` plus visible `[role=dialog]`/`[aria-modal=true]`. The closed Settings `<dialog>` is always in the DOM, so the old check could never pass; the popup's own `role="region"` and missing `aria-modal` are still asserted. Not weaker.
- AC-3: `Escape` before the 94-character drag, so the drag does not start under the old pill. The 5-word check (disabled, title, `D` does nothing) runs before it. Not weaker.
- AC-5 budget: `headword.or(popup)` became `popup` (strict mode). The old locator was already satisfied by the popup alone; same strength.
- `reopen` waits for the text layers after a resize or zoom. Only timing.

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 found | yes | `F036_AC1_foundButtonAndKeyThenShowMore` (e2e), `F036_AC1_sensesCapAndShowMore` (unit) | `run`'s first 12 WordNet senses are all nouns (docs/stack.md), so the popup never shows its verb senses; spec-conform ("the data's order"), see non-blocking 6 |
| AC-2 not in the way | yes | `F036_AC2_notInTheWayAndClosing` (e2e, flaky: finding 1), `F036_AC2_placementRules` (unit) | `aria-live` missing: finding 2 |
| AC-3 limits, word forms | yes | `F036_AC3_limitsAndWordForms`, `F036_AC3_areaSelectionHasNoMeaning` (e2e), `lookupRuleTable`, `wordFormRules`, `limitsTable`, `meaningKeyRules` (unit) | link question, modalOpen, go-to, note, modifiers covered in e2e |
| AC-4 none, error, web link | yes | `F036_AC4_noEntryErrorAndWebLink` (e2e), `F036_AC4_unreadableLogsOnce` (unit) | |
| AC-5 lazy, budgets | yes | `F036_AC5_neverOpenedUntilFirstLookup`, `F036_AC5_measuredBudgets @slow` (e2e), `lazyOpenAndOneReadPerLookup`, `licenceBesideIndex` (unit) | index 12.4 MB; licence beside it and in `extraResources` |
| AC-6 refused calls | yes | `F036_AC6_refusedPageCallsAndSender` (e2e), `refusedCallsOpenNothing`, `resultIsTextNotHtml` (unit) | |
| AC-7 looks, keyboard, copy | yes | `F036_AC7_looks_<theme>_<look>` (6), `F036_AC7_tabOrderFocusReturnAndCopy` (e2e) | Fable click-through still to do |

### Security and main-side review (no findings beyond the list below)
- `meaning:lookup` (`src/main/ipc/meaning-ipc.ts`, `src/main/meaning/meaning.ts`): the sender check (`event.sender === win.webContents`, not destroyed) runs first, then the argument count (exactly one), type, raw length (1,000), then F-035's text rule with the 80-character and 4-word limits. Every refusal logs one line `[meaning] rejected (<field>: <reason>)` and rejects before the index is touched; success and failure lines hold only the status and word count. The text never reaches a log. Same pattern as `search:open`.
- Preload `lookupMeaning(...args)` forwards every argument so main can refuse a wrong count. It still exposes one named function and main checks everything, so this is acceptable (listed deviation).
- Index reader (`src/main/meaning/index-file.ts`): the path comes only from main (`process.resourcesPath` packaged, `app.getAppPath()/resources` otherwise), never from the renderer. Lazy open with one cached promise; a failed open is not cached. Header checks: size ≥ 36, magic `WNIX`, version 1, section offsets ordered and ≤ file size. Every read goes through `readExact` (a short read throws). A damaged lemma table, list or sense record ends in a `RangeError` or a short read, which `meaning.ts` turns into `unreadable`. Section reads are bounded by the file size, a sense by a 16-bit length. See non-blocking 5 for one soft spot.
- Packaging: `extraResources: resources/dictionary → dictionary` ships `wordnet.idx` and `WORDNET-LICENSE.txt` together, outside the asar. The `files` list doesn't pick the folder up a second time. `dictionary-src/` is git-ignored. No npm dependency is added; `npm run dictionary` is not part of `build`.
- Licence: `WORDNET-LICENSE.txt` holds the full Princeton notice (permission, copyright line, disclaimer, name clause) unchanged, with a short preface that says the index is a modified derivative. This meets the licence's "same appear on ALL copies" condition. The popup credits "WordNet". The spike facts (release 3.1, address, SHA-256, size, `.exc` tables, 12.4 MB, 6 ms cold, 3.9 MB) are in `docs/stack.md`. Note: S1 was run by the builder, not the planner, and the licence page sat behind a bot challenge, so the text was taken from the archive's file headers. That is the same licence text and is acceptable.
- The popup draws results as React text nodes only (no `dangerouslySetInnerHTML`). The unit test proves it with an `<img onerror>` result.

### Findings
1. **AC-2 e2e is flaky: the drag on page 3 can select `s run` instead of `run`** (blocking)
   - Where: `e2e/meaning.spec.ts:325-332`
   - Problem: in the first of the three repeats, `selectByDrag(window, 3, 'run')` caught the last letter of the word before (the page snapshot shows the region `Meaning of "s run"`). `s run` has no entry, so the card is the small "No entry" card (about 84 px). That card does fit below the last line, so the app correctly put it below. The test then failed at "above the first line" (popup bottom 855 > 745). The product behaved per spec; the test is not deterministic, and the feature's own spec must pass to meet the Definition of Done.
   - Suggested fix (tester): check the text that `selectByDrag` returns, and redo the drag (or fail with a clear message) unless it is exactly `run`. Or use `selectByRange` for this step, as the budget spec does, so the card is the long `run` card that really has no room below. Then re-run `--repeat-each=3`.
2. **The popup region has no `aria-live="polite"`** (blocking: spec not met)
   - Where: `src/renderer/src/features/meaning/meaning-popup.tsx:37-41`
   - Problem: the spec's UI section says `role="region"`, `aria-label` `Meaning of "<text>"`, `aria-live="polite"`. The popup never takes focus (on purpose), so without a live region a screen reader user hears nothing when the meaning appears.
   - Suggested fix: add `aria-live="polite"` to the region (the card element, so a content change for a new selection is announced), and assert it in the AC-2 or AC-7 e2e.

Non-blocking (backlog by default):
3. **The UI details differ from the spec's UI section**: "Search the web" has no `Search` icon (`meaning-popup.tsx:84-86`). The part of speech is `font-semibold text-xs`, not small caps (`:58`). Close is a `×` text glyph, not lucide `X` (`:100`). The `aria-label` filters punctuation out of the text (`:30`). The error state has no icon (the ui-design table wants a `--danger` icon). Either align the code or record these in the spec at Gate 2.
4. **The `Escape` branch ignores `modalOpen`** (`src/renderer/src/features/highlights/use-highlight-input.ts:116-128`). If a modal opens by keyboard while the popup is open, the first `Escape` is `preventDefault`ed by the popup branch. A native `<dialog>`'s cancel then doesn't run, and the user needs two presses. Skip the branch while `modalOpen` (or close the popup when a modal opens).
5. **Corrupt-index soft spot** (`src/main/meaning/index-file.ts:64`): lemma text offsets aren't checked against the texts block. An out-of-range offset compares `undefined` (NaN) and only gives a wrong "not found", never a crash or an out-of-file read. Optionally validate that the lemma table's offsets rise and stay inside `listsAt - textsAt` when the file opens.
6. **`run` shows nouns only**: WordNet's order puts all of `run`'s 12+ noun senses first, so the 12-sense cap hides every verb sense of common words. This follows the spec ("the data's order"). It's a backlog idea for the learner: interleave or cap per part of speech.
7. **`D` reads the live DOM selection, the pill uses the store's text** (`use-highlight-input.ts:130-137`). They can briefly differ, so `D` might act on text the pill would show as disabled, or the other way round. Harmless (main re-checks), listed deviation.
8. **Spec drift to record at Gate 2**: the plan's generated fixture `meaning-words.pdf` was not made (the e2e writes its own book through `helpers/meaning.ts`), plus the doubled-consonant rule, `HIGHLIGHT_PILL_ROOM_PX` 400→520 and the preload `...args`. The spec should say what was built (DoD "spec updated"). The `v0.2.md` input-map rows are also git-keeper's.

### Fixed since the previous round
- First round.

## Round 2 — 2026-12-11: blockers fixed (6f96e91, b108f81); learner chose to merge without a re-review
