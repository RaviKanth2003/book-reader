# Code review: F-014 Search in book

## Round 2 — 2026-11-22
Verdict: APPROVED (0 blocking, 3 non-blocking)

The three blockers from round 1 are fixed. The builder's commit (0d40352) changed only
`app-events.ts`, `search-box.tsx` and `pdf-api.ts`: no test file. The tester's commit (d8c3251)
added the two failing tests round 1 asked for. Spot-check skipped (ordinary tier).

### Checks
The checks ran after the last change (results not reported to the reviewer; nothing in the
3-file diff raised a doubt that needed a re-run). The built CSS in `out/` (written with the
fix commit) was read to confirm the input's padding order (finding 3 below).

| Check | Result |
|---|---|
| typecheck / lint / unit / e2e / check-pins / check-ac | ran after the last change; not re-run |

### AC coverage
Unchanged from round 1 (AC-1 to AC-4 implemented and tested), plus:

| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 / AC-3 (scanned count) | yes | `F014_AC4_whitespaceOnlyPageIsEmptyAndScanned` | Whitespace-only pages now give `''` and `scanned` |
| AC-1 (F3 step) | yes | `F014_AC5_f3DoesNothingWhileTheLibraryCoversTheBook` | Named after an AC the spec doesn't have (finding 1) |

### Findings
1. **The new F3 test is named after AC-5, which F-014 doesn't have** (non-blocking)
   - Where: `src/renderer/src/app-events.test.ts:346`.
   - Problem: the spec has AC-1 to AC-4; F3 stepping belongs to AC-1. `check-ac` doesn't fail on an
     unknown id, so the name just misleads a reader looking for AC-5.
   - Suggested fix: rename it `F014_AC1_f3DoesNothingWhileTheLibraryCoversTheBook` (test file: tester).
2. **Closing the box drops the keyboard focus** (non-blocking, round 1 finding 4, still open: backlog).
3. **The "stopped" state hides the count of matches already found** (non-blocking, round 1
   finding 5, still open: backlog).

### Fixed since the previous round
- 1, whitespace-only page counted as text: **fixed**. `pdf-api.ts:375-377` returns `''` when the
  normalized text has no non-whitespace character, so the stored kind is `scanned`. `trim()` and
  F-024's `/\S/` use the same whitespace set, so the two agree. The test covers `' '`, `'\n'`,
  `'\t '`, an empty `str` with `hasEOL`, and a text control.
- 2, `F3` behind the library: **fixed**. `app-events.ts:114` returns after `preventDefault` when the
  library is shown, matching the `Ctrl+F` branch and `docs/releases/v0.3.md`. The test checks both
  directions, the swallowed key, and that stepping resumes once the library hides.
- 3, plain `<input>`: **fixed**. `search-box.tsx:91` renders `components/ui/Input`. `h-8!` and
  `text-sm!` override the shared `h-10` / `text-base`. `pl-8 pr-2` beat the shared `px-3` without
  `!`: in the built CSS `.px-3` (`padding-inline`, line 1125) comes before `.pr-2` (1169) and `.pl-8`
  (1185), so the icon padding holds.
- 4 and 5 (non-blocking): still open, going to the backlog.

## Round 1 — 2026-11-22
Verdict: CHANGES REQUESTED (3 blocking, 2 non-blocking)

The builder's commit (9a40137) changed no test file. The diff matches the plan closely: the pure
logic sits in `lib/`, only `pdf/` touches PDF.js, nothing logs the query or page text (D10),
nothing is saved, and no dependency was added. AC-1 to AC-4 are implemented. Three things need a fix:
whitespace-only pages, `F3` behind the library, and the plain `<input>`.

### Checks
Results from the run after the last change (not re-run; nothing in the diff raised a doubt that
needed a run).

| Check | Result |
|---|---|
| typecheck | pass |
| lint | pass |
| build | pass |
| unit (`npm test`) | pass, 868/868 |
| e2e search, text-highlighter, contents-panel, smooth-paging | pass, 40/40 in one run |
| e2e `search.spec.ts` `--repeat-each=3` | 17/18: one timing failure in `F014_AC2_marksMatchTextRangeAndScrollAndThemes`; that test alone x8: 8/8 |
| check-ac F-014 | pass (4/4) |
| check-pins | pass |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F014_AC1_normalizeAndFindMatches`, `F014_AC1_orderFromAndStepWrap`, `F014_AC1_searchKeys`, e2e `F014_AC1_ctrlFSearchStepWrapEscape`, `F014_AC1_mixedScannedNoteAndRtlEveryPage` | Scanned count is wrong for whitespace-only pages (finding 1) |
| AC-2 | yes | e2e `F014_AC2_marksMatchTextRangeAndScrollAndThemes` | One flaky run in 3 repeats, 8/8 alone: a timing problem, not a code finding |
| AC-3 | yes | `F014_AC3_normalizeQueryLimits`, `F014_AC3_runnerCapFailureCancelAndScanned`, `F014_AC3_labelsAndStates`, e2e `F014_AC3_noMatchScannedNoBookLimitsAndLogs`, `F014_AC3_boxFitsAt640x480` | |
| AC-4 | yes | `F014_AC4_getPageTextCachesAndFillsKind`, e2e `F014_AC4_javabookSmoothAndCancels`, `F014_AC4_javabookFullCountMemoryAndSecondSearch @slow` | The `@slow` part runs at the release gate |

### Findings
1. **A whitespace-only page counts as a text page, and the search then changes its page kind to `text`** (blocking)
   - Where: `src/renderer/src/pdf/pdf-api.ts:375` (`return normalizeText(items).text`) and
     `:381-382` (kind set from `value === ''`); `src/renderer/src/lib/search-text.ts:30-35`
     (whitespace is collapsed to one space but never trimmed).
   - Problem: F-024's `kindFromItems` (`pdf-api.ts:146`) calls a page `scanned` when no item has
     a non-whitespace character. Its test `F024_AC6_pageKindFromText` covers items `' '`, `'\n'`
     and `' '`. `getPageText` turns those same items (or an empty item with `hasEOL`) into
     `' '`, not `''`. This causes two problems. (a) The runner doesn't count that page as scanned,
     so the "N scanned pages weren't searched." note is short, and a scanned book whose pages hold
     a stray space shows "No matches" instead of AC-3's scanned-only sentence. (b) If the search
     reaches the page before F-024 has worked out its kind, `getPageText` stores `text` in the kind
     cache. F-008 and F-009 then treat a scanned page as a text page for the rest of the session,
     so the area tool is missing on it. The spec says `getPageText` fills the cache with
     `''` → `scanned`, so the two must agree.
   - Suggested fix: make `getPageText` return `''` when the normalized text has no non-whitespace
     character, so its result and the kind it stores agree with `kindFromItems`. Trimming the
     whole string would also work if the DOM mark path trims the same way.
   - Failing test first: **yes**, in `pdf-api.test.ts`. For a page whose items are only whitespace
     (`' '`, `'\n'`, an empty `str` with `hasEOL`), `getPageText` resolves `''` and `getPageKind`
     afterwards is `scanned`.

2. **`F3` / `Shift+F3` step the search, and turn the page, while the library covers the book** (blocking)
   - Where: `src/renderer/src/app-events.ts:110-116`.
   - Problem: the `Ctrl+F` branch returns when `library.getState().shown`, but the `F3` branch
     doesn't. `isModalOpenExcept('library')` leaves out the library on purpose. When the box was
     open before `Ctrl+L`, the store keeps `open: true` (`SearchBox` only hides itself), so `F3`
     calls `search.step()`, and the jump subscriber in `features/search/index.ts:261-269` sets
     `currentPage` behind the library. The release doc `docs/releases/v0.3.md:194-197` says that
     with the library shown over a book, `Ctrl+F` and `F3` do nothing.
   - Suggested fix: in the `F3` branch, return (after `preventDefault`) when the library is shown,
     the same way as the `Ctrl+F` branch.
   - Failing test first: **yes**, a unit test in `app-events.test.ts` (for example
     `F014_AC1_f3DoesNothingBehindLibrary`). With a book open, the box open and the library shown,
     `F3` doesn't call `search.step`.

3. **The search box uses a restyled plain `<input>` instead of `components/ui/Input`** (blocking: ui-design checklist rule)
   - Where: `src/renderer/src/features/search/search-box.tsx:90-112`.
   - Problem: the ui-design review checklist says "Reuses `components/ui/`; no one-off restyled
     native controls", and `components/ui/input.tsx:1` says features use it instead of restyling
     a plain `<input>`. `go-to-page.tsx` follows this rule. The search input copies the shared
     input's classes by hand (border, `bg-surface`, `rounded-sm`, placeholder colour), so a later
     change to the shared input won't reach it.
   - Suggested fix: render `<Input>` with the same props and a `className` for the compact size
     and the icon padding (`h-8 w-full pl-8 pr-2 text-sm`). Its `ref` prop already forwards.
   - Failing test first: no (no behaviour change; the existing AC-1 and AC-3 e2e tests cover it).

4. **Closing the box drops the keyboard focus** (non-blocking)
   - Where: `src/renderer/src/features/search/index.ts:18` (`searchButtonRef`, whose comment
     says the box gives the focus back) and `search-box.tsx:103-107, 140`.
   - Problem: `Escape` or the close button unmounts the focused input and nothing moves the focus,
     so it falls to `body`. `searchButtonRef` is created and attached but never used.
   - Suggested fix: after `closeSearch()` from the box, focus `searchButtonRef.current`, or remove
     the ref and its comment.

5. **The "stopped" state hides the count of matches already found** (non-blocking)
   - Where: `search-box.tsx:77` (`showCount` is only for `running` and `matches`).
   - Problem: after 10 failures in a row the box shows "Search stopped…" with no "i of n", although
     the previous and next buttons stay enabled and step through the earlier matches.
   - Suggested fix: also show the count when `status === 'stopped'` and there are matches.

### Fixed since the previous round
- First round.
