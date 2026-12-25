# Plan: F-049 Search result list with snippets
Date: 2026-12-25. Spec: `docs/features/F-049-search-result-list.md` (ready). Renderer only; no IPC, saved data, key or token.

## Spec problems (all decided by the product-owner, 2026-12-25; `docs/reviews/po-decisions-v0.11.md`, spec corrected)
1. **AC-6 against ADV-07 below 900 px.** Default accepted: AC-6 holds from 900 px up; below that the old rule stays
   (opening Highlights, Contents or Bookmarks closes the search box). The result list is the one panel exempt from it.
2. **`Escape` in the list.** Default accepted: it hides the panel and leaves `listOpen` true, so the next time the box
   opens the list is back. Only the list button and the panel's close button change `listOpen`.
3. `snippetOf(text, start, end, display)`: accepted, now in the spec.
4. `searchRows()`: every match's data while the panel is open, `[]` otherwise: accepted, now in the spec.
5. **AC-3 simplified.** One sample in place of five: at the first moment the list has a row, one in-page read gives
   spinner shown, rows = count, page order. A unit test proves rows = count after every progress step. **Spike check 1
   is removed**: the test no longer needs the search to last 800 ms.
6. **AC-7 simplified.** No memory comparison (**spike check 2 is removed**, and the test no longer needs `SERIAL`);
   640 x 480 positions in Light only. Mounted rows, 76 px and the log check stay.
7. **AC-2:** the "row whose page is already shown" click uses page 7 while [6, 7] is shown (was accepted gap 4).

No spike check remains.

## 1. Summary
A "Search results" panel in the right dock, opened by a list button in the search box. One row per F-014 match:
page text and a snippet in the page's own letters with the match marked. Click or `Enter` jumps through F-014's one
jump point. The list follows the running search, the current match, the box and the book.

## 2. Files (all under `src/renderer/src/` unless said)
| File | Change |
|---|---|
| `lib/search-text.ts` | `Normalized.display`; `Snippet`; pure `snippetOf` |
| `lib/search-runner.ts` | `getText` returns `PageText \| PageSkip`; `SearchMatch.snippet` |
| `lib/search-labels.ts` | `listButtonLabel`; move `STOPPED_SENTENCE` here (both box and panel use it) |
| `lib/panel-window.ts` | pure `revealScrollTop` |
| `pdf/types.ts`, `pdf/pdf-api.ts` | `getPageText` returns `PageText` |
| `stores/search-store.ts` | `listOpen`, `setListOpen`, `setCurrent` |
| `stores/panel-store.ts` | `SidePanel` gains `'search'` |
| `features/highlights-panel/index.ts` | narrow rule skips `'search'` |
| `features/search/index.ts` | `.text/.display`; `startSearch(panel)` keeps panel and box in step; `toggleResultsList`, `closeResultsList`; `searchRowsSnapshot` |
| `features/search/search-box.tsx` | list button; narrow rule skips `'search'`; position left of the panel below 900 px |
| `features/search/results-panel.tsx` (new) | the panel |
| `app.tsx` | `<ResultsPanel />` beside the other three |
| `main.tsx` | `startSearch(panelStore)`; hook `searchRows` |
| `src/shared/e2e.ts` | `searchRows()` in the hook type |
| `e2e/helpers/search.ts`, `e2e/search-list.spec.ts` (new), `e2e/regression.json` | tester |

## 3. Interfaces
```ts
// lib/search-text.ts
export interface Normalized { text: string; map: Array<{ item: number; offset: number }>; display: string[] }
export interface Snippet { before: string; match: string; after: string }
export function snippetOf(text: string, start: number, end: number, display: readonly string[]): Snippet

// lib/search-runner.ts
export interface PageText { text: string; display: readonly string[] }
export interface SearchMatch { page: number; start: number; end: number; snippet: Snippet }
getText(page: number): Promise<PageText | PageSkip>   // text '' still means 'unread'

// pdf/types.ts
getPageText(pageNumber: number): Promise<{ text: string; display: string[] }>

// stores/search-store.ts
listOpen: boolean                 // false at start; closeBox, setQuery and reset keep it
setListOpen(open: boolean): void
setCurrent(index: number): void   // out of range: nothing; else current = index, jumpSeq + 1

// lib
export function listButtonLabel(open: boolean, count: number): string
// 'Show results list' (count 0), 'Show results list (1 match)', '(12 matches)', 'Hide results list' when open
export function revealScrollTop(scrollTop: number, viewport: number, index: number, rowHeight?: number): number
// unchanged when the row is fully visible, else the smallest scroll that shows it

// features/search/index.ts
export function startSearch(panel: StoreApi<PanelState>): void
export function toggleResultsList(): void
export function closeResultsList(): void   // the panel's close button: listOpen false, panel 'none'
export function searchRowsSnapshot(): Array<{ page: number; pageText: string; before: string; match: string; after: string; current: boolean }>
```

**Where `display` comes from.** `normalizeText` fills it in `push`, one entry per unit of `text`: the source code
point (after NFKC, before lowercasing) on its first unit, `''` on the rest; a collapsed space is `' '`.
`pdf/` caches **only the cased page string** (`display.join('')`, `''` when blank) in place of today's lowercased one,
and every `getPageText` call returns `normalizeText([{ str: cased, hasEOL: false }])`'s `text` and `display`.
So a second search keeps capitals, no page is extracted twice, the cache is no bigger and no array is cached.

**Snippet rule** (indexes on `text`, output from `display.slice(..).join('')`):
- Page bounds ignore leading and trailing spaces, so a final line-end space never causes `…`.
- Before: from `max(first, start - 30)`. If cut and not already on a word start, move to just after the first space
  inside the window (none: keep the character limit); prefix `…`.
- Match: whole up to 80; longer: first 80 + `…`, and `after` is `''`.
- After: to `min(last, end + 60)`. If cut and not on a word end, back to the last space in the window; suffix `…`.
- Surrogate pairs cannot be split: the second unit's `display` entry is `''`.

**Keeping box and panel in step** (subscriptions in `startSearch`; `listOpen` is memory, `sidePanel` is what shows):
```
box closed -> open  && listOpen            -> panel 'search'
box open -> closed  && panel == 'search'   -> panel 'none'   (includes another book: reset())
list button: panel == 'search' ? listOpen=false, 'none' : listOpen=true, 'search'
another panel opens: replaces 'search'; listOpen stays
```
`aria-pressed` follows `sidePanel === 'search'`, not `listOpen`. `features/search` and `highlights-panel` import each
other's stores: the panel store is passed to `startSearch`; no top-level use across the cycle.

**Panel** (`<aside data-testid="search-results" aria-label="Search results">`, same classes, slide, `inert` while
closing, wheel `stopPropagation` and "unmount at once when another panel takes the dock" as `highlights-panel.tsx`):
- `<aside>` so F-041's `[data-reading] aside` padding applies. Returns `null` while the library is shown.
- Header `Search results (n)` when there is a query, else `Search results`; close button.
- Rows: `role="listitem"`, `aria-setsize`/`aria-posinset`, `data-row-index`, 76 px, windowed with `visibleRange`;
  button with `aria-current`, accent bar on the current one; label `rowLabel(page, labels)` (`truncate`); snippet
  `line-clamp-2`, `dir="auto"`, text nodes and one `<mark>` in `--search-hit`. No `dangerouslySetInnerHTML`.
- **No focus taken on opening** (the reader is typing in the box). `useRowFocus` for Up/Down/Home/End.
- Click / `Enter`: `setCurrent(index)`. The existing `jumpSeq` subscriber does the jump; nothing else calls `jumpToPage`.
- Scroll the current row into view when `current` changes and once on first layout; not when rows merely arrive.
  Query change or empty list: scroll back to 0.
- Messages from `statusFor`/`searchNote`: no query, `No matches`, scanned-only, stopped; after the last row, the
  capped line and the box's note.
- `Escape` (not `defaultPrevented`): `preventDefault`, panel `'none'`, `openBox()` (focuses the input). The
  `preventDefault` also keeps F-041 in fullscreen and leaves a page selection for the next `Escape`.
- Close button: `closeResultsList()`, then focus the input the same way.

**Narrow box** (below 900 px, panel `'search'`): right offset 320 px + 8, width `min(28rem, 100% - 21rem)`, and the
first row wraps (input `min-w-32`) so the input stays usable in about 300 px. F-041's `top` rule still applies.

## 4. Steps
0. After F-041 is in `main` (and any F-048 review changes), merge `main` into this branch. Check: typecheck, unit tests.
1. `normalizeText.display` and `snippetOf`. (AC-5) Unit.
2. `getPageText`, runner and `SearchMatch.snippet`, `features/search` call sites (OCR through `normalizeText` too). (AC-3, AC-4) Unit.
3. Store fields, `SidePanel`, labels, `revealScrollTop`, panel/box wiring, both narrow exemptions. (AC-3, AC-6) Unit.
4. List button and narrow position in the box. (AC-1, AC-7) `search.spec.ts`.
5. `results-panel.tsx`, `app.tsx`, test hook. (AC-1, AC-2, AC-4, AC-6, AC-7) `search-list.spec.ts`.
6. Full check: typecheck, lint, unit, the e2e specs below, regression; add the AC-1 test to the regression suite.

Not the builder's job now: the spec's "updated at Gate 2" docs (product-owner).

## 5. Tests
| Test | Type, file | Fixture | Asserts |
|---|---|---|---|
| `F049_AC1_listButtonShowsEveryMatchWithSnippet` | e2e `search-list.spec.ts` | `outline.pdf` | header `(1)`, 1 row = count `1 of 1`, `3 · page 6`, `<mark>` is `Page 6` for query `page 6`; a second query and back still has the capital; button name, `aria-pressed`, second press keeps the box |
| `F049_AC2_rowClickJumpsAndListFollowsSteps` | e2e same | `outline.pdf` (short window so rows overflow) | click and `Enter` on a row: spread, count, page mark, `aria-current`, history `[2]`; the row of page 7 while [6, 7] is shown (the spread's other page) changes the current match and adds no entry; `F3`/`Shift+F3` move the current row and scroll it in |
| `F049_AC3_storeClearsRowsAndKeepsListChoice` | unit `stores/search-store.test.ts` (new) | fake progress | after every progress step the rows equal the count and are in page order; matches empty after `setQuery`, `closeBox`, `reset`; `listOpen` kept by all three; `setCurrent` bumps `jumpSeq`, out of range does nothing |
| `F049_AC3_listFollowsQueryBoxAndBook` | e2e `search-list.spec.ts` | `outline.pdf`, `two-pages.pdf` | new query replaces rows; `No matches`; empty-input sentence; `Escape`/close button close both; `Ctrl+F` reopens the list, also after `Escape` in the list; after the panel's close button it stays closed; other book: both closed, no old row; after restart closed |
| `F049_AC3_rowsArriveWhileRunningAndCapAt1000 @slow` | e2e same | `javabook.pdf` | one atomic in-page sample at the first moment a row exists (spinner shown, rows = count, page order); then 1,000 rows, count 1,000 and the cap line |
| `F049_AC4_skippedOcrAndFailedPages` | e2e same | `mixed-scanned.pdf`, `ocr-text.pdf`, `broken-page.pdf` | pages 1, 2, 5 only and the note; OCR row from S1's words, marked; no page 7, nine rows, failed note |
| `F049_AC5_snippetRuleTable` | unit `lib/search-text.test.ts` | strings; Hebrew from `rtl.pdf` | every AC-5 row (input through `normalizeText`), trailing line end, all ≤ 180. `dir="auto"` is checked in the AC-1 e2e |
| `F049_AC5_pageTextKeepsCaseAlsoWhenCached` | unit `pdf/pdf-api.test.ts` | fake page | first and second call give the same cased `display`; one extraction |
| `F049_AC6_oneDockPanelFocusAndKeys` | e2e `search-list.spec.ts` | `outline.pdf` | at ≥ 900 px: list closes Highlights, `renderedPages()` same; each of the three keys replaces the list, box and matches stay; button brings it back with the current row; arrows/Home/End don't turn the page; `Enter`; `Escape` to input, second closes box; page key beside it; in fullscreen `Escape` closes the list and stays fullscreen; no book, no button |
| `F049_AC7_windowedRows @slow` | e2e same | `javabook.pdf` | ≤ 40 rows mounted at top, middle, end; 76 px (may share the AC-3 `@slow` test's search if the tester keeps both AC ids in test names) |
| `F049_AC7_narrowAndNoTextInLogs` | e2e same | `outline.pdf` | 640 × 480 in Light: panel over the page, box and header don't overlap, input usable; after `zebra-quartz-7` and `Page`, no log holds query or snippet |

Existing tests the tester updates for the new shapes (same assertions, nothing weakened): see section 8.
Owned e2e: `e2e/search-list.spec.ts`. Also run `search.spec.ts`, `contents-panel.spec.ts`, `black-dark.spec.ts`,
`highlights-panel.spec.ts`, `bookmarks.spec.ts`, `fullscreen.spec.ts` (from F-041), plus the regression suite.

## 6. Dependencies
None (lucide `List` is already available).

## 7. Risks and unknowns
- AC-3: the one running sample needs a moment with the spinner and at least one row. `the` fills many pages before the
  cap, so this is not a spike; if it ever cannot be observed, report it (the product-owner picks another query).
- AC-7 memory: no longer measured. The snippets ride on the matches whether or not the panel is open, so the existing
  `F014_AC4_javabookFullCountMemoryAndSecondSearch` already runs with them in memory.
- A cached page is normalised again on each search (CPU only). The same F-014 test guards it.
- F-048 is still in review: re-read its panel files at step 0.
- F-041: an open list counts as "something open" (toolbar stays shown) through `sidePanel`; no change there.
- There is no `docs/releases/` file for v0.11; the spec and ROADMAP were the source.
- Backlog: no item is tagged `→ F-049`.

## 8. Shared surfaces
| Change | Existing tests that assert it |
|---|---|
| `getPageText` returns `{ text, display }` | `pdf/pdf-api.test.ts` `F014_AC4_getPageText*` (read `.text`) |
| Runner `getText` shape; matches carry `snippet` | `lib/search-runner.test.ts`: the `F014_AC3_runner*` and `F020_AC3_runnerCountsUnreadAndOff` tests |
| `Normalized.display` (added) | `lib/search-text.test.ts` reads single fields: unchanged |
| `SidePanel` gains `'search'` | `stores/panel-store.test.ts` `F010_AC4_*`, `F013_AC1_sidePanelSwitchOneAtATime`: unchanged |
| Narrow one-tool rule exempts `'search'` | `e2e/contents-panel.spec.ts` (Ctrl+F closes Contents): unchanged |
| One more button in the search box | `e2e/search.spec.ts` `F014_AC3_boxFitsAt640x480`; `e2e/black-dark.spec.ts` (box floating check) |
| `startSearch(panel)`, hook `searchRows()` | none; `searchState()` unchanged |
| Input map: `Escape` in the list | none (F-041's last-step `Escape` respects `defaultPrevented`) |

## 9. Accepted gaps (proposed; the product-owner found them rare and harmless on 2026-12-25 and confirms them in `docs/accepted-gaps.md` at Gate 2)
- Two panel slides at once, or reopening during the 200 ms slide-out: a flicker until the next press.
- Long page label ("Cover") cut with an ellipsis: an ugly row label.
- Back button after a row click keeps list and current row: the mark is on a page not shown until the next step.
- Turned page (F-044) and right-to-left book order of rows: rows are plain text in page order; a wrong look until reopened.
- Japanese look at 640 px, and the list in fullscreen at 640 px: a slight overlap; widen the window.
- List panel under the toolbar in fullscreen (shared `aside` rule): the header is hidden until `F11`.
- "Stopped" search (10 failed pages in a row) shown in the panel: a missing sentence; the box still shows it.
- Scanned-only sentence in the panel: the panel is blank; the box shows it.
- Cut points beside emoji or combining marks: a snippet starts on an odd character.
- Library shown over the book hides the panel: a panel left beside the library until it is closed.
- (tester) Keys beside the list other than a page key (wheel, `Ctrl+G`, `J`/`K`, `Alt+Left`): one shortcut dead while the list is open; close the list.
- (tester) "The list is empty at once" on a new query in the running app (the store test covers it): old rows for 300 ms.
- (tester) Theme change, reduced motion and the accent bar or mark colour of a row: a wrong look, nothing lost.
- (code review) A Greek all-capitals word ending in sigma is now lowercased letter by letter (F-014 lowercased the whole string): a typed query with the final sigma form misses it; search for part of the word.
- (code review) An accent kept as a separate PDF text item is joined to its letter when the cached page text is normalized again, but not in the page marks: such a match may have no mark, or a plain-letter query may miss it.
- (code review) Below 900 px, no test reopens the box with the list remembered (`Ctrl+F`): a break there hides the list until the list button is pressed again.
