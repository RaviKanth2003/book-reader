# Spec review: F-038 Page scrubber

## Round 1 — 2026-12-20
Verdict: NEEDS CHANGES (2 blockers, 5 should, 2 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | User story quotes product spec §1: "where I am in the book" |
| Every AC is Given / When / Then and observable | pass | AC-1 to AC-7 read text, `scrubber()` marks, `renderedPages()`; AC-3/AC-5 bundle several behaviours (nice 1) |
| No vague words | pass | numbers throughout (200 ms, 1,500 ms, ±1 px, 3:1) |
| Error, empty, loading states | fail | AC-6 covers them, but its outline-failure claim cannot happen (finding 1) |
| Edge cases listed | pass | "Edge cases" section: one-spread, 1,300+ pages, resize during drag, release outside window |
| Both reading directions | pass | AC-3 mirrored marks, AC-5 `←`/`→` swap in RTL, `pageAtOffset(..., direction)` |
| Saved data via F-000 | n/a | "Saved data: none" |
| Keys/mouse vs input map | pass | "Input map" lists the checks and two new rows |
| Page numbers 1-based (D16) | pass | `pageAtOffset` returns 1-based page; jump takes a page, not a spread |
| Out of scope listed | pass | "Out:" list |
| Test plan maps every AC | pass | 7 rows; fixtures exist in FIXTURES.md (outline.pdf, Atomic Habits, Build+Your+API, javabook, links.pdf, one-page.pdf, highlight-text.pdf) |
| Dependencies ready or done | fail (expected) | F-037 is still `draft`; F-040/F-039 also draft |
| Open questions empty | fail (expected) | 7 questions, all with recommendations; the learner answers them |

### Findings
1. **AC-6 and the F-013 AC-4 test cannot work with a one-shot failure that F-038 consumes** (blocker)
   - Where: AC-6 ("opening Contents afterwards shows F-013's error state and tries again as before"); "Specs and files updated at Gate 2" (F-013 AC-4 "assertions are unchanged"); Question 4.
   - Problem: `failNextOutline` is one-shot (`contents-panel/index.ts`). If it is set before the book opens, F-038's open-time `requestOutline` uses it up. `requestOutline` retries an earlier failure, and the panel calls it when it mounts (`contents-panel.tsx` line ~82), so the retry reads the outline fine and Contents shows rows, not the error. AC-6's second half is false, and `F013_AC4_unreadableOutlineShowsErrorAndLogsName` (expects `contents-error`, one `FormatError` log line) would fail with only its setup moved. So this is not a setup-only change.
   - Suggested change: pick one and write it in the spec. (a) Make the hook count-based: `failNextOutline(times = 1)`; F-013 AC-4 sets `2` before opening, and the log-line check becomes "two lines"; that edits an assertion, so the learner and spec-reviewer must approve it. (b) Let F-038 mark its read as "silent" and let Contents' first mount reuse a failed result without retrying, then the one-shot hits the right read; this changes F-013's "tried again" rule. Then rewrite AC-6 to say what Contents shows. Do not claim "assertions unchanged" until one is chosen.
2. **Dot contrast on the track fails AC-7 in Light and Sepia** (blocker)
   - Where: AC-7 ("every mark has at least 3:1 contrast against the track's background"; dots `--coral`, track `--border`).
   - Problem: by my estimate from `styles.css`: Light `--coral` #ff7a59 on `--border` #e4dff5 is about 1.8:1, Sepia #e8684a on #e3d5b8 about 2.2:1; Japanese looks are similar (#d9482b on #d9d2c1 is about 2.6:1). The unit test as written fails, and the spec forbids a new token (F-033 AC-4). The builder would have to guess.
   - Suggested change: keep the token set and change the mark: give each dot a 1 px `--surface` ring and test contrast of the dot against the ring (`--surface`), or use `--accent` (4.5:1 or more on `--border` in all themes by estimate) for the dots and make the position knob differ in shape. State the pair the test checks. Re-compute for all 6 theme/look pairs before approving.
3. **F-013 AC-3 test moves more than one line** (should)
   - Where: "Specs and files updated at Gate 2", AC-3 bullet; F-013 AC-3 test.
   - Problem: the test installs `recordFirstAppearance` after `openPath` and asserts `since > installedAt` ("the app requested this outline after the recorder started"). With the read at open, that assertion fails unless the recorder is installed before `openPath` (on the Library page, if the observer survives opening a book) or the assertion changes. Moving the setup is possible without weakening, but it is more than the "setup line" said.
   - Suggested change: say "`setOutlineDelay` and `recordFirstAppearance` are both set before `openPath`; the `since > installedAt` and 300 ms checks stay". Confirm `loadingSince.contents` still starts at the request, not at panel open.
4. **F-040 changed the label API; F-038 names the old one** (should)
   - Where: "Build order", F-040 bullet ("existing label helpers ... `formatIndicator` and its `labelOf`"); `chapterProgressText(..., labels)`.
   - Problem: F-040 adds `usePageLabels(doc)` to replace the per-feature `useLabels` copies (`navigation.tsx` has one). F-038 should get `labels` from that hook, and F-040 says F-038 "calls `usePageLabels`". `labelOf` is not a name in F-040. Built as written, a builder may add a sixth copy.
   - Suggested change: replace with "labels come from F-040's `usePageLabels(doc)`; F-038 adds no label loading". Add F-040 to `depends_on`.
5. **F-038 and F-039 disagree about the bookmark feed** (should)
   - Where: F-038 "Build order", F-039 bullet; F-039 "Build order" ("F-038 reads `bookmarkPages` ... Before F-038 (recommended)").
   - Problem: F-038 says "F-038 doesn't know about bookmarks" and F-039 adds the source; F-039 says F-038 reads `bookmarkPages`, with F-039 first as recommended. Two owners, or none, for the one-line wiring and its test row.
   - Suggested change: one rule in both specs. Suggest: F-038 ships without bookmarks; F-039 adds the `'bookmark'` source to `scrubberMarks` and the extra test row (F-039's own wording for the "F-038 first" case). Then F-038 and F-039 both say "F-038 before F-039" and the F-039 "recommended" line is dropped.
6. **Build order has F-038 after F-037 only; F-040 is missing** (should)
   - Where: "Build order": "After F-037"; `depends_on`.
   - Problem: F-040 and F-037 both change `navigation.tsx`, and F-040 says it goes before F-038 and F-039. The F-038 spec gives no position relative to F-040.
   - Suggested change: "Order: F-040, F-037, F-038, F-039; F-038 is built alone on `navigation.tsx` and `lib/input-map.ts`."
7. **Escape during a drag and the global handler** (should)
   - Where: AC-4 ("press `Escape` before releasing, then nothing moves") and AC-5 ("`Escape` drops the preview ... a second `Escape` goes to the global handler").
   - Problem: AC-4 does not say whether the first `Escape` also reaches the global handler (it might close a panel or the book). A test cannot tell.
   - Suggested change: add to AC-4: "the `Escape` that cancels a drag is consumed (no panel closes)", mirroring AC-5.
8. **ACs carry many behaviours** (nice)
   - Where: AC-3, AC-4, AC-5. The spec is at 7 ACs, so it cannot split; the tester must use several tests per AC id. Acceptable; say so in the test plan.
9. **`labelOf`, "idea 4" wording** (nice)
   - Where: "Build order"; the AC-1 example `Part One · 2 pages left` uses a middle dot while the indicator text for `title` uses " — ". Fine, but state the separator is `·` (U+00B7) once so tests match it.

### Checks the learner asked for
- **F-013 setup move:** it is NOT a setup-only change (findings 1 and 3). AC-3 can be kept as strong by moving the recorder; AC-4 "unreadable outline" cannot keep its assertions with a one-shot hook (needs approval of finding 1).
- **Parallel build:** F-038 can be built in parallel with none of the three. Shared files: F-037 and F-040 both change `navigation.tsx`, `lib/input-map.ts` (F-037) and the label hooks (F-040); F-039 changes `navigation.tsx` too and `scrubber.ts` marks. The least-overlap pair is F-038 and F-040 (only `page-labels.ts` is read by F-038), but F-040 changes `navigation.tsx`'s `useLabels` call that F-038 also edits, so build F-040 first.

### Fixed since the previous round
- First round; nothing to compare.
