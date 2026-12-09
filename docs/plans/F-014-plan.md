# Plan: F-014 Search in book

Date: 2026-11-22. Spec: `docs/features/F-014-search.md` (ready). Release: `docs/releases/v0.3.md` (row 5, exit criteria E2 and E5). Depends on F-008 (text layer, `textRangeBoxes`), F-024 (page kinds, release window), F-006 (zoom and scroll), F-004 (go-to, input rule).

## Spec problems
None that block. Choices the spec leaves open (the plan decides; the main session may tell the learner):
1. **Search order and the first match.** Pages are searched 1..N (spec), so a match on or after the current page can arrive late. Plan: `current` stays unset (the count reads "0 of n") until the first match on or after the current page arrives, or the pass ends (then wrap to the first match). From then on `current` never moves by itself: matches only append, so its index is stable. The first jump happens when `current` is first set.
2. **A match on a page already in the shown spread** does not change `currentPage` (it only marks and scrolls); a match on another spread sets `currentPage` like go-to. This keeps reading progress from moving inside one spread.
3. **Whole-search failure** ("Search stopped: couldn't read this book's text.") has no trigger in the spec. Plan: 10 consecutive page failures stop the search with that message; a smaller number of failures only counts pages.
4. **A page counts as scanned when its normalized text is `''`** (the page kind cache says `scanned`). A page of only soft hyphens is then counted scanned too; accepted.
5. **Wording for one page:** "1 scanned page wasn't searched." (plural in the spec); "1 page couldn't be searched." as spec. While the search runs and `current` is unset the count reads "0 of n".
6. **Mapping matches to spans.** The spec maps through item indexes to the text-layer spans, but PDF.js's text layer does not expose its item-to-span link. Plan: the shown page's marks are computed from the text layer's own DOM text (each span's text as an item, a `<br>` as `hasEOL`) run through the same `normalizeText`/`findMatches`; the i-th match of the page in the store is the i-th match found in the DOM text. AC-2's 2 px comparison against `textRangeBoxes` is the proof; if the counts differ on a fixture it is a bug to fix, not to weaken. `map` is therefore returned by `normalizeText` as the spec says and used by the DOM path.

## 1. Summary
After this feature a book has a "Search" toolbar button (and `Ctrl+F`) that opens a floating search box at the top-right of the reading area. Typing starts, 300 ms later, a cancellable background pass over the text pages (one `getPageText` at a time, scanned pages skipped and counted). The count "<i> of <n>" updates as matches arrive; `Enter`/`F3`/buttons step through matches with wrap; the current match's page is shown and, when zoomed, scrolled into view. Matches on the shown spread are drawn in a new search layer between F-008's highlight layer and text layer, soft for all, strong with a coral outline for the current. Nothing is saved.

## 2. Files
Create:
- `src/renderer/src/lib/search-text.ts` + `search-text.test.ts`: `normalizeText`, `normalizeQuery`, `findMatches`, `orderFrom`, `stepIndex`.
- `src/renderer/src/lib/search-labels.ts` + `search-labels.test.ts`: count, note and status sentences.
- `src/renderer/src/lib/search-runner.ts` + `search-runner.test.ts`: the pass, written against injected `getText`/`now`/`signal` so it runs in Node.
- `src/renderer/src/stores/search-store.ts` (+ `search-store.test.ts` is folded into the labels and runner tests; no separate file): the search store.
- `src/renderer/src/features/search/index.ts`: store instance, `startSearch` (debounce 300 ms, `AbortController`), `closeSearch`, `step(dir)`, `pageTextRequests` counter wrapper around `doc.getPageText`, button ref, published test-hook data.
- `.../search/search-button.tsx`, `search-box.tsx`: toolbar button; the floating box (input, count, spinner, prev/next/close, note line, states).
- `.../search/search-layer.tsx`, `search-marks.ts`: the mark layer per shown page; DOM text to boxes (`markBoxes(pageBox, matches)`); scroll-to-current via `lib/reveal.ts`.
- `e2e/search.spec.ts`, `e2e/helpers/search.ts`.

Change:
- `pdf/types.ts` (`getPageText` on `PdfDocument`), `pdf/pdf-api.ts` (`texts` cache in `DocumentState`, `getPageText`, cleared on destroy).
- `features/highlights/text-layer.tsx`: after `endOfContent` is appended, dispatch a bubbling `text-layer-ready` event on the layer (the search layer redraws on it).
- `features/book-spread/book-view.tsx`: `<SearchLayer />` on each shown page between `HighlightLayer` and `TextLayer`.
- `features/open-book/toolbar` usage in `app.tsx`: `<SearchButton />` before `<ContentsButton />`, `<SearchBox />` inside the `main` reading area (it is `relative`); reset the store when a book opens or closes.
- `app-events.ts` (+ test deps): `Ctrl+F` and `F3`/`Shift+F3`; `lib/input-map.ts` (+ test): `isSearchKey`, `searchStepKey`.
- `src/renderer/src/styles.css` and `.claude/skills/ui-design/tokens.md`: `--search-hit`, `--search-hit-current` per theme (values in the spec).
- `main.tsx`, `features/open-book/test-hook.ts`, `src/shared/e2e.ts`: hooks `searchState()`, `searchMarkBoxes()`, `pageTextRequests()`.
- `docs/backlog.md`: see Backlog.

## 3. Interfaces
```ts
// pdf/types.ts, PdfDocument
/** Normalized page text ('' for a page without text); cached per document as a string; rejects (not cached) on failure; RangeError outside 1..pageCount. */
getPageText(pageNumber: number): Promise<string>

// lib/search-text.ts
export interface TextItem { str: string; hasEOL: boolean }
export interface Normalized { text: string; map: Array<{ item: number; offset: number }> } // one entry per character of text
export function normalizeText(items: ReadonlyArray<TextItem>): Normalized
// join in order, ' ' after hasEOL; NFKC; U+00AD removed; whitespace runs -> one space; toLowerCase. map is kept in step with every removal and collapse.
export function normalizeQuery(query: string): string | null   // same steps, trimmed; null when empty after trimming; max 200 characters (longer input is cut to 200 before normalizing)
export const MAX_QUERY_CHARS = 200, MAX_MATCHES = 1000
export function findMatches(text: string, query: string, limit: number): Array<{ start: number; end: number }>  // non-overlapping, left to right, at most `limit`
export function orderFrom(matches: ReadonlyArray<{ page: number }>, currentPage: number): number  // index of the first match with page >= currentPage; if none, 0 (wrap); -1 when empty
export function stepIndex(current: number, count: number, dir: 1 | -1): number  // wraps both ways; count 0 -> -1

// lib/search-runner.ts
export interface SearchMatch { page: number; start: number; end: number }
export interface RunnerDeps {
  pageCount: number
  getText(page: number): Promise<string>      // may reject
  signal: AbortSignal
  yieldNow(): Promise<void>                   // one macrotask between pages (setTimeout 0)
  onProgress(update: { matches: SearchMatch[]; scannedSkipped: number; failedPages: number; capped: boolean }): void
}
export type RunnerResult = 'done' | 'capped' | 'cancelled' | 'stopped'  // stopped: 10 consecutive failures
export function runSearch(query: string /* normalized */, deps: RunnerDeps): Promise<RunnerResult>
// pages 1..N one at a time (await between pages, never two getText waiting); '' -> scannedSkipped; reject -> failedPages (page number and error name only logged by pdf/); stops at 1,000 matches (capped); onProgress after each page that changes anything; nothing is called after the signal aborts.

// lib/search-labels.ts
export function countLabel(current: number, count: number, capped: boolean): string  // "1 of 1", "3 of 1,000+", "0 of 12"
export function noteFor(scannedSkipped: number, failedPages: number): string[]      // "3 scanned pages weren't searched." / "1 page couldn't be searched."
export function statusFor(s: { query: string; running: boolean; count: number; scannedSkipped: number; pageCount: number; stopped: boolean }):
  'idle' | 'running' | 'matches' | 'none' | 'scanned-only' | 'stopped'
// scanned-only when finished, no match and scannedSkipped === pageCount: "This book has only scanned pages, so it can't be searched yet."

// stores/search-store.ts
export interface SearchState {
  open: boolean; query: string
  matches: SearchMatch[]; current: number   // -1: none yet
  running: boolean; scannedSkipped: number; failedPages: number; capped: boolean; stopped: boolean
  jumpSeq: number                            // +1 on every move the user asked for (Enter, F3, button, first current): the layer scrolls only then
}
// actions: openBox(), closeBox() (aborts, clears marks), setQuery(q), reset() (book opens/closes), applyProgress(...), step(dir)

// test hooks (src/shared/e2e.ts)
searchState(): { count: number; current: number; running: boolean; scannedSkipped: number; failedPages: number; capped: boolean }  // current is 1-based, 0 when none
searchMarkBoxes(): Array<{ page: number; current: boolean; x: number; y: number; width: number; height: number }>  // CSS px relative to the page box
pageTextRequests(): number
```
Keys: `Ctrl+F` (also with focus in a text input; with no book, a modal other than the library, or the library shown: nothing; opens and focuses, selects the text if already open). `F3` and `Shift+F3` while the box is open, any focus. `Enter`/`Shift+Enter`/`Escape` handled on the input itself (Escape closes only with focus in the box). Typing keys keep their text meaning (F-004's text rule is unchanged).

`getPageText` design (replaces the spec's "release unless in the render window" with the same effect): it reads through `state.readPage`, which already frees a page that no render window holds, and a page in the window stays loaded. It uses the cached `textContents` entry when present and does not add one. It builds `normalizeText(items filtered to string str)`, stores only the string in `texts`, and if `kinds` has no entry for the page stores a resolved `text`/`scanned` kind (`''` -> `scanned`). A failure is logged once as `[pdf] page N: its text couldn't be read: <error name>` (never text) and not cached. The pass yields a macrotask between pages so a page render waits for at most one extraction.

Logging: counts, page numbers, error names, timings only; never the query or text (D10).

## 4. Steps
1. **Pure logic** (AC-1, AC-3). `lib/search-text.ts`, `lib/search-labels.ts`, `isSearchKey`/`searchStepKey`. Check: unit tests 1-3, 6.
2. **`getPageText`** (AC-1, AC-4). Types, `pdf-api.ts`, `texts` cache and its clearing on destroy. Check: unit test 7; existing `pdf-api` tests unchanged.
3. **Runner and store** (AC-3, AC-4). `lib/search-runner.ts`, `stores/search-store.ts`, `features/search/index.ts` (debounce, abort on new query, `Escape`, close, other book, request counter). Check: unit tests 4, 5.
4. **Tokens** (AC-2). `styles.css`, `tokens.md`. Check: `npm run typecheck`.
5. **Box, button, keys** (AC-1, AC-3). `search-button.tsx`, `search-box.tsx` (150 ms fade, none with reduced motion; spinner after 300 ms; second line for notes; `dir="auto"`, `maxLength` 200, tooltips and `aria-label`s as the spec UI), `app.tsx`, `app-events.ts`. Follow `ui-design`. Check: manual run of the built app once.
6. **Marks and jump** (AC-1, AC-2). `text-layer-ready` event, `search-layer.tsx`, `search-marks.ts`, book-view wiring; jump: set `currentPage` only when the match page is outside the shown spread; scroll with `scrollDeltaToReveal` after the layer drew, only when `jumpSeq` changed. Check: AC-2 test.
7. **Test hooks** (AC-2, AC-4). Check: `npm run typecheck`.
8. **e2e** (AC-1..4): helpers and `e2e/search.spec.ts` per section 5. Check: `npm run test:e2e -- e2e/search.spec.ts e2e/text-highlighter.spec.ts e2e/contents-panel.spec.ts e2e/smooth-paging.spec.ts --reporter=dot` (the last three cover the text layer, toolbar and book-view changes).
9. **Gate**: `npm run typecheck`, `npm run lint`, `npm test -- --reporter=dot`, `npm run check-ac`.

## 5. Tests
One test per AC where both directions or all themes fit inside it; error branches that could lose data or weaken security get their own. Unit tests sit next to the code.

| # | Test name | File | Type | Fixture | Asserts |
|---|---|---|---|---|---|
| 1 | `F014_AC1_normalizeAndFindMatches` | `lib/search-text.test.ts` | unit | items | items split mid-word join ("Hel"+"lo" finds "hello"); `hasEOL` gives a space (S2 over two lines); "ﬁ" matches "fi"; U+00AD removed; whitespace runs collapse; case folded; `map` points each character at its item and offset (also after a removal or collapse); `findMatches`: "aa" in "aaa" once, left to right, `limit` honoured; Hebrew "פרק" found in logical order |
| 2 | `F014_AC1_orderFromAndStepWrap` | same | unit | match lists | `orderFrom`: first on or after the page, none after -> 0, empty -> -1; `stepIndex` wraps last->first and first->last both ways, count 0 -> -1 |
| 3 | `F014_AC3_normalizeQueryLimits` | same | unit | strings | empty and whitespace-only -> null; trimmed; 250 characters are cut to 200; normalized like the text |
| 4 | `F014_AC3_runnerCapFailureCancelAndScanned` | `lib/search-runner.test.ts` | unit | fake `getText` | 1,000-match cap stops the pass (`capped`, no further `getText`); a rejecting page is skipped, counted and the pass goes on; 10 consecutive rejections -> `stopped`; `''` pages counted as scanned; never two `getText` calls waiting; after `abort()` no `getText` call and no `onProgress` |
| 5 | `F014_AC3_labelsAndStates` | `lib/search-labels.test.ts` | unit | n/a | "1 of 1", "3 of 1,000+", "0 of 12"; notes singular and plural ("3 scanned pages weren't searched.", "1 page couldn't be searched."); `statusFor`: empty query idle, running, none, scanned-only (all pages scanned), stopped |
| 6 | `F014_AC1_searchKeys` | `lib/input-map.test.ts` | unit | n/a | `Ctrl+F`/`f` accepted; rejected with Shift, Alt, Meta, or without Ctrl; `F3` and `Shift+F3` map to next and previous; `Ctrl+F3` rejected |
| 7 | `F014_AC4_getPageTextCachesAndFillsKind` | `pdf/pdf-api.test.ts` | unit | fake engine | second call for a page does one engine extraction; text is normalized; `''` for an image page and `getPageKind` afterwards is `scanned` with no second extraction; a failure rejects, logs page number and error name only, and the next call retries; a page outside the render window is not left loaded, one inside stays; destroy drops the cache; RangeError outside 1..pageCount |
| 8 | `F014_AC1_ctrlFSearchStepWrapEscape` | `e2e/search.spec.ts` | e2e | highlight-text.pdf | in LTR and RTL: `Ctrl+F`, S2 in capitals, after 300 ms count "1 of 1", spread [2, 3] shown, `searchMarkBoxes()` has a current box on page 2; a word with several matches (tester picks from `HIGHLIGHT_TEXT`): first match is the first on or after the current page, `Enter`, `F3`, "Next match" go forward in page order and wrap, `Shift+Enter`, `Shift+F3`, "Previous match" go back; `Escape` in the box closes it and `searchMarkBoxes()` is `[]` |
| 9 | `F014_AC1_mixedScannedNoteAndRtlEveryPage` | same | e2e | mixed-scanned.pdf, rtl.pdf | "page" on mixed-scanned: every match page is 1, 2 or 5 and the box says "3 scanned pages weren't searched."; "פרק" on rtl.pdf: each of the 12 pages has a match (`searchState` count >= 12 and a step through them visits 12 distinct pages), in LTR and RTL |
| 10 | `F014_AC2_marksMatchTextRangeAndScrollAndThemes` | same | e2e | highlight-text.pdf | S1 at fit spread and at 200%: the current box is within 2 px of `textRangeBoxes` for S1 on each side; other matches on the spread have the soft mark (not `current`); at 200% a match outside the view scrolls the reading area so its box is fully inside it; in Light, Sepia and Dark the mark's computed fill equals the theme's token, and no ancestor up to the page box has a `filter`; moving to a match on another spread removes the old spread's marks |
| 11 | `F014_AC3_noMatchScannedNoBookLimitsAndLogs` | same | e2e | two-pages.pdf, scanned.pdf | no match: "No matches" and the page does not change; empty query shows no count; typing 250 characters leaves 200 in the input; `scanned.pdf`: "This book has only scanned pages, so it can't be searched yet."; no book: "Search" is disabled and `Ctrl+F` opens nothing; after searching `zebra-quartz-7`, `main.log` does not contain it |
| 12 | `F014_AC3_boxFitsAt640x480` | same | e2e | highlight-text.pdf | at 640 x 480 with a book and the box open the toolbar is on one row with every control inside the window and the box is at most the reading area's width minus 16 px and does not overlap the page arrows |
| 13 | `F014_AC4_javabookSmoothAndCancels` | same | e2e | javabook.pdf | 1600 x 900, first spread, "class": count grows within 1 s; 5 presses of `→` at 500 ms during the search never record `loading` (F-024 AC-1's observer); typing a new query then, separately, `Escape`: `pageTextRequests()` has not grown 200 ms later |
| 14 | `F014_AC4_javabookFullCountMemoryAndSecondSearch` (`@slow`) | same | e2e | javabook.pdf | full count reached within 30 s; `app.getAppMetrics()` working set sum under 1 GB at every 2 s sample; a second search of the same query reaches its full count within 2 s |

Owned e2e spec: `e2e/search.spec.ts`. Also run after the change: `text-highlighter.spec.ts` (text layer event), `contents-panel.spec.ts` (toolbar), `smooth-paging.spec.ts` (book-view). Spec rows with no test of their own, on purpose: the spinner after 300 ms, the 150 ms fade and "Search stopped" (covered at unit level by labels and runner), rotated pages and overlapping matches beyond test 1.

## 6. Dependencies
None. Icons `Search`, `ChevronUp`, `ChevronDown`, `X`, `Info`, `TriangleAlert` come from the pinned `lucide-react` 1.70.0 (the builder checks the exact names).

## 7. Risks and unknowns
- **R1 Full pass on `javabook.pdf` under 30 s** (spec asks the planner to measure first): see Spike checks 1.
- **R2 Toolbar width** at 640 x 480 with a third new button: Spike checks 2.
- **R3 DOM text vs items** (Spec problem 6): spans may be split or merged differently from items, shifting match ordinals. Check: test 10 and test 8 on S2. If it fails, fall back to marking by the first N DOM matches of the page and report.
- **R4 Hebrew extraction.** `rtl.pdf` is a Noto Sans Hebrew subset; if PDF.js yields presentation forms or reversed text, "פרק" will not match every page. NFKC covers presentation forms; if still wrong it is a fixture or normalization finding to report before building.
- **R5 Memory.** `texts` holds about 4 MB for `javabook.pdf`; the pass keeps no page loaded outside the window. Cleanup runs through F-024's counter. Test 14 is the check; F-024's E3 margin (1009 MB) was tight, so record the peak next to it.
- **R6 Escape order.** The box's input handles `Escape` itself and stops it, so the library close and panel handlers do not also act.
- **R7 `Ctrl+F` with the library or a dialog open** does nothing, as the other panel keys.

## Backlog items tagged `-> F-014`
- None are tagged `-> F-014` in `docs/backlog.md`; no test-only items to retag.
- "Back" after a jump (link, TOC, search) stays `(unassigned, after F-014)`: it needs one shared jump history, outside F-014's scope.
- The spec's Out list (results list with snippets, search across books, regex / whole-word / match-case, search on scanned pages (F-019, F-020), hyphen joining, matches across pages, remembering the query) was not in the backlog; the planner added one line each (see `docs/backlog.md`).

## Spike checks
1. **Full extraction pass on `javabook.pdf`.** Measure one sequential pass over all 1,313 pages (`getPage`, `getTextContent`, normalize, `cleanup`) through `scripts/lib/pdfjs-node.mjs`, and the total size of the normalized strings. Limit: at most 20 s (the app adds IPC and render contention, and a second team may be running tests) and at most 6 MB of strings. If over, a learner decision (a longer limit, or search from the current page outward) comes before the build.
2. **Toolbar fit at 640 x 480** with the Search button: in the built app with a book open, sum the widths of all toolbar children except the title, plus gaps and padding, plus 38 px (32 px button + 6 px gap). Limit: at most 600 px (a title of at least 40 px). If not, a learner decision (hide or move a control) comes before the build.
