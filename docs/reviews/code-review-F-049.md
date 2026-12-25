# Code review: F-049 Search result list with snippets

## Round 1 — 2026-12-25
Verdict: APPROVED (0 blocking, 1 non-blocking)

Reviewed: `git diff a4d31bf..HEAD` (F-049's own commits; `main..HEAD` also shows F-041, merged into this branch first,
and newer commits on `main` in reverse).

### Checks
Results of the runs after the last change, from the pipeline; not run again.

| Check | Result |
|---|---|
| build / typecheck / lint | pass |
| unit | pass (195 files, 1444 tests) |
| e2e `search-list.spec.ts` (after the test fix) | pass (6; the 2 `@slow` tests passed 3/3 in the builder's `--repeat-each=3` run) |
| e2e listed specs and regression (builder) | 83 passed, 2 failed (F049_AC3 test problem, since fixed; F041_AC5 known); regression 76/76 |
| check-pins / check-ac | pass (all 7 ACs have a test) |
| Test files in builder commits | none changed |

The F-049 regression case is added in the pipeline's later "Regression cases" step (plan step 6).

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F049_AC1_listButtonShowsEveryMatchWithSnippet` | |
| AC-2 | yes | `F049_AC2_rowClickJumpsAndListFollowsSteps` | one jump point (`setCurrent` bumps `jumpSeq`) |
| AC-3 | yes | `F049_AC3_storeClears…`, `…listFollowsQueryBoxAndBook`, `…rowsArrive…` (`@slow`) | |
| AC-4 | yes | `F049_AC4_skippedOcrAndFailedPages` | |
| AC-5 | yes | `F049_AC5_snippetRuleTable`, `…pageTextKeepsCase…`, `…neverDrawnAsHtml` | |
| AC-6 | yes | `F049_AC6_oneDockPanelFocusAndKeys`, narrow rule in `F049_AC7_narrow…` | |
| AC-7 | yes | `F049_AC7_windowedRows` (`@slow`), `F049_AC7_narrowAndNoTextInLogs` | |

Security and saved data: no IPC, preload or saved data added; page text is drawn as React text only; no snippet or
query is logged; snippets live on the matches and go with them.

No further broken versions were run: the one untested rule found by reading (below 900 px, `Ctrl+F` with the list
remembered) is a small glitch and is in the plan's "Accepted gaps".

### Findings
1. **The search text can differ slightly from F-014's** (non-blocking)
   - Where: `src/renderer/src/lib/search-text.ts:38-39` (lowercasing per code point); `src/renderer/src/pdf/pdf-api.ts:163-166` (the cached cased string normalized again)
   - Problem: the spec says the matches are F-014's, unchanged. (a) A Greek capital sigma at a word's end now lowercases
     to the medial form, on the page and in the query. (b) The second NFKC pass can join a letter and a combining mark
     that sat in separate text items, while `search-marks.ts` still normalizes item by item, so that match can lose its
     mark. Both are rare; nothing saved is affected. Listed in the plan's "Accepted gaps".
   - Suggested fix: if picked up, lowercase with the whole string's context, and cache the cased text so that
     normalizing it again gives exactly the item-by-item result.
