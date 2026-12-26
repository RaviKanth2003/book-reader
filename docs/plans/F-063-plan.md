# Plan: F-063 Panels on the left, one Search panel

2026-12-25, planner (Team B).

## Spec problems (top: for the product-owner)
1. **Bookmark rows (AC-2) can't be met as written.** It asks for "the label at 15 px and the page in Mono
   muted", but a bookmark row has one string, the page's label (`rowLabel`: `Page 13`, `1 · page 2`;
   F-039 decision 6: no chapter title, no name). The drawing's chapter titles are sample words, and "no
   change to what a panel lists" is out of scope. **Proposal (the plan's default):** the row shows
   today's one string at 15 px, and no second page column; `data-numbers` is dropped from it in Margin.
2. AC-4 says `Enter` works "from the page"; today it works only in the field, and "Data and interfaces"
   says no key gains a meaning. **Plan follows the AC** (Margin only, Search panel open, focus not on a
   button, link, field or slider). Note it in F-004's input map at Gate 2.
3. AC-4 says closing gives the focus to the page "exactly as closing the box does today", but today
   `Escape` and `Close` give it to the Search button. **Plan follows the AC's first words:** `Escape` in
   the field and `Close` leave the focus on the page; a rail click leaves it on that button.
4. Test against drawing, for the ui-designer and PO at Gate 2 (the plan keeps built behaviour):
   highlight rows stay a fixed 76 px (windowed list; the drawing's rows are 54 to 72); chapter headers
   keep F-048's `· n` (not drawn); the count line keeps F-014's words and two arrows; the header
   keeps today's Export button (F-055).

## 1. Summary
In Margin the four panels open between the rail and the pages, styled as `DetailPanels`, sharing one
dock rule. Search is one panel (field, count, notes, results), with no floating box or list button, and
page matches are ink outlines. Classic and Japanese look and behave as before. No main, preload, IPC or
saved data.

## 2. Files (all under `src/renderer/src/`)
| File | Change |
|---|---|
| `components/ui/dock.ts` (new) | `DOCK_CLASSES`: the one copy of the four panels' aside classes |
| `features/{contents-panel,highlights-panel}/*-panel.tsx`, `bookmarks/bookmarks-panel.tsx`, `search/results-panel.tsx` | use `DOCK_CLASSES` + `data-dock`; small markup hooks |
| `features/highlights-panel/colour-filter-row.tsx` | Margin: hint `J / K to move` at the right of the buttons' line |
| `lib/search-dock.ts` (new) | pure rules for when the Margin Search panel opens, ends and steps |
| `lib/panel-window.ts` | `SEARCH_ROW_MARGIN_PX = 62` (58 px row + 4 px gap) |
| `features/search/use-search-status.ts` (new) | status, notes, count flag and spinner, moved out of `search-box.tsx` |
| `features/search/search-panel.tsx` (new) | Margin panel content: header, field, count line, notes, the list |
| `features/search/results-panel.tsx` | export the windowed list (`rowHeight`, `margin`); Margin renders `search-panel.tsx` |
| `features/search/search-box.tsx` | use the shared hook (no visible change) |
| `features/search/index.ts`, `app-events.ts` | wire the rules; `Enter` from the page |
| `app.tsx` | Margin: panels before `<main>` (DOM and Tab order), no `<SearchBox />` |
| `styles.css` | **one block at the end**, every rule under `html[data-look='margin']` |

`stores/panel-store.ts` and `stores/search-store.ts` need no change.

## 3. Interfaces
```ts
// lib/search-dock.ts
export function opensSearchPanel(margin: boolean, listOpen: boolean): boolean            // margin || listOpen
export function endsSearch(margin: boolean, before: SidePanel, after: SidePanel, open: boolean): boolean
  // margin && open && before === 'search' && after !== 'search'
export function pageEnterStep(e: {key; ctrlKey; altKey; shiftKey; metaKey?}, focusOnControl: boolean): 1 | -1 | null
// features/search/use-search-status.ts
export function useSearchStatus(): { hasQuery; status; scannedOnly; notes; showCount; countText; spinner; none }
// features/search/results-panel.tsx
export function ResultsList(props: { rowHeight: number; margin: boolean; children?: React.ReactNode }): React.JSX.Element
```
DOM contract (tests):
- Every panel `<aside>` has `data-dock`; testids are unchanged.
- Margin Search panel: the same aside `data-testid="search-results"`, `id="search-box"` (the rail's
  `aria-controls`), `aria-label="Search"`, heading `Search`, button `Close search`; `<label>` `Find in this
  book` tied to the input; `search-count`, `search-note`; buttons `Previous match (Shift+F3)` / `Next
  match (F3)`; rows `search-result-button` / `data-row-index`. No `search-box`, no list button.
- Result row in Margin: the short label `labels?.[page-1] ?? String(page)` shown (`aria-hidden`,
  `min-width: 24px`), `rowLabel` visually hidden and as the row's `title`. `searchRows()` is unchanged.
- Header count: `<h2>Highlights <span data-panel-count><span data-paren>(</span>14<span data-paren>)</span></span></h2>`
  (same for Bookmarks). Text and accessible name stay `Highlights (14)`, so Classic tests and helpers hold;
  Margin draws the parentheses at `font-size: 0` and the number in Mono muted.

## 4. Steps
1. **Dock** (AC-1, 6, 7): `dock.ts`, `data-dock`, the `app.tsx` order (keep `<main>` in the same child
   slot so it is not remounted). CSS: `border-right` not left, no shadow, `[data-dock] > div {width:100%}`
   (the scrollbar stays inside 320), under 900 px `left:0; right:auto`, slide from the left (new keyframes,
   `animation-name` only, so reduced motion still wins). **Fullscreen:** the rail lies over the left edge
   there, so `[data-reading] [data-testid='reading-row'] > [data-dock] { margin-left: 56px }`, docked and
   narrow. Check: typecheck; Classic unchanged.
2. **Headers and rows** (AC-1, 2): CSS from the ACs and the drawing. Header padding `0 6px 0 16px`, title
   sans 15/600, count Mono. Contents: title starts 34 px + 16 per level, right padding 16, no fill on the
   current row, weight 600 and a 2 px ink bar (top/bottom 4 px), list top 4 px. Highlights: buttons 36 px,
   16 px square, gap 4, pressed framed; `--highlight-*` overridden **inside `[data-dock]`** with F-059's
   mark hex per theme (don't edit the `[data-margin-bar]` selectors: an F-059 test matches them exactly);
   row as a grid (text and note left, page right in Mono muted), text muted 13/18, note ink, 12 px square,
   2 px transparent border turning ink for the selected row, radius 4; headers 13/600 ink. Bookmarks: list
   padding `4px 8px`, gap 4, row min 44, ribbon icon (Margin only, outside the button so its text stays
   the label), label 15 px with `title`, ink ring on the current row, remove icon `X` in Margin.
3. **Rules** (AC-4): `lib/search-dock.ts` + unit test. In `startSearch`: open uses `opensSearchPanel`; a
   panel subscription calls `closeSearch()` on `endsSearch`; a settings subscription ends the search and
   closes a `search` panel **when the look changes** (else a search stays with no way to see it). `listOpen`
   is never written in Margin.
4. **Search panel** (AC-3, 4): move the status logic to the hook; `search-panel.tsx`. Field 36 px, 16 px
   sides, `--control-border`, `dir="auto"`, `maxLength`, `onChange → setSearchQuery`; focus and select on
   `focusSeq`. Count line shows the count, `No matches` or the spinner, arrows at the right. Under it the
   scanned-only / stopped / notes text, then a hairline; each sentence shows **once** (not again in the
   list). The list keeps the no-query sentence and the capped line. Rows 58 px in a 62 px pitch, 2 px
   transparent border, ink on the current one; `<mark>` no background, ink, underlined; snippet muted,
   2 lines. Keys: input `Enter` / `Shift+Enter` step, `Escape` = `preventDefault` + `stopPropagation` +
   `closeSearch()` + blur; `Escape` elsewhere in the panel focuses the input; `Close` = `closeSearch()` +
   blur. `useRowFocus` and `revealScrollTop` get the row height. Keep the wheel listener.
5. **Enter from the page** (AC-4): in `app-events.ts`, beside the F3 branch, with the same guards (book,
   no modal, library not shown), Margin and panel `search` only; `defaultPrevented` events are left alone.
6. **Marks** (AC-5): `.search-mark` no background, `outline: 1px solid var(--text)`;
   `[data-current='true']` 2 px `var(--text)`.
7. **Check** (AC-7): compare the four `test-results/margin-panel-*.png` with the drawing
   (`node scripts/design-shots.mjs draw <folder holding a copy of DetailPanels.dc.html>`), fix differences
   not listed above, list the rest in the report.

## 5. Tests
E2e in `e2e/margin-panels.spec.ts` (new; Light; `launchMargin` as in `margin-rail.spec.ts`):

| Test | Fixture | Asserts |
|---|---|---|
| `F063_AC1_panelOnLeft` | `outline.pdf`, `rtl.pdf` | 1280x800: each of the four (key or rail) at x 56, y 0, 320x800, `--surface`, no shadow, 1 px right border `#B9BCB6`; header 56 px, title 15/600 at 16 px, Close 36 px at 6 px, hairline; main starts at x 376; fit size and page kept; one open at a time; rail button framed. `rtl.pdf`: still at x 56 |
| `F063_AC2_rowStyles` | `outline.pdf`, `highlight-text.pdf` | the AC-2 values for Contents, Highlights (two colours, hint, header, selected ring, delete on hover) and Bookmarks (label per spec problem 1); short window: list scrolls, no row text or button past `clientWidth`, panel still 320 |
| `F063_AC3_oneSearchPanel` | `outline.pdf`, `mixed-scanned.pdf` | `Ctrl+F` and rail: input focused, no `search-box`, no list button; label, 36 px field, count line, arrows; `No matches` once; scanned note once, above the hairline; row height >= 44, short label, mark underlined with no background; no-query sentence |
| `F063_AC4_keysFocusClose` | `outline.pdf`, `two-pages.pdf` | query `Page`: `Enter`, `F3`, shifted, from field and page; current row ringed and in view; row click then Back returns once; `Ctrl+F` selects text; Up/Down/Home/End, `Escape` to field; each of `Escape`, `Close`, rail `Search`, another panel: panel gone, no `search-mark`, focus per spec problem 3; a page key works beside the panel; opening another book leaves no panel or marks |
| `F063_AC5_outlineMarks` | `outline.pdf` | computed: background transparent, outline ink 1 px, current 2 px |
| `F063_AC6_narrowAndFullscreen` | `outline.pdf` | 860 px: panel at x 56 over the page, page boxes unchanged, rail takes clicks. Fullscreen: panel at x 56 (not under the rail), rail and bar stay; closed, they step back |
| `F063_AC7_classicBackAndPictures` | `outline.pdf`, `highlight-text.pdf` | saves the four pictures; with a search open choose Classic: no panel or marks left, panels open on the right, box and list button back |

Unit:
- `lib/search-dock.test.ts` `F063_AC4_searchDockRules`: the three functions, including "Classic never
  ends a search by changing panel" and "`Enter` on a button does nothing".
- `lib/margin-search-palette.test.ts` `F063_AC5_markContrast`: from `styles.css`, the mark uses `--text`
  and `--text` is >= 3:1 against the page colour (`--surface`) in the three Margin themes.

**Merged tests the tester updates** (never weaker; Classic parts unchanged; name each in the report):
- `margin-rail.spec.ts` `F061_AC2_railButtons`: Search is the `search-results` panel; panels at x 56.
- `margin-rail.spec.ts` `F061_AC6_fullscreenRail`: panel and search steps.
- `margin-look.spec.ts` `F058_AC7_nothingMoves`: Margin panel is `[56, 0, 320]`; Classic before equals
  after. Also any other Margin step there that opens a panel.
- `margin-bar.spec.ts` `F059_AC4_goToAndBack`: change only what really fails.
- `e2e/helpers/{contents-panel,highlights-panel,bookmarks,search}.ts`: work in both looks (in `search.ts`
  the field's name is `Search in book` or `Find in this book`, and `openSearch` accepts box or panel).

Regression case (tester/builder, when green): `F063_AC4_keysFocusClose`.
E2e to run: `margin-panels`, `margin-rail`, `margin-look`, `margin-bar`, `contents-panel`,
`highlights-panel`, `highlights-chapters`, `bookmarks`, `search`, `search-list`, `ocr-text`,
`fullscreen`, plus the regression suite. Never the full suite. Known timing faults elsewhere:
`F030_AC2`, `F039_AC6`, `F038_AC3`; if `F009_AC1` fails keep its full error text.

## 6. Dependencies
None.

## 7. Risks and unknowns
- Fullscreen rail overlapping a left panel: handled in step 1, asserted in AC-6.
- A leftover search with no visible panel (look switch, panel switch): step 3's rules.
- CSS over Tailwind utilities: the new block is unlayered and last, so it wins; no `!important`.

## 8. Shared surfaces
- `app.tsx` child order in Margin only: `F061_AC2`, `F061_AC6`, `F058_AC7` (above).
- `startSearch` subscriptions and `app-events.ts` keys: `e2e/search.spec.ts`, `search-list.spec.ts`
  (Classic, unedited), `app-events` unit tests if any.
- The four e2e helpers above: used by the Classic specs listed under "E2e to run".
- `styles.css`: one block at the end (shared with Team C). Nothing in `features/library`.
- Test hook, start-up, `session.json`, input-map functions: unchanged.

## 9. Accepted gaps
- Sepia and Dark rows and outlines not checked in e2e: a wrong colour in one theme.
- Loading, error and empty panel states not re-tested in Margin (same code): an odd spacing.
- 5,000 highlights / 1,000 results not re-run in Margin: a brief blank while scrolling.
- Under 900 px the Search panel stays open after a row click and may cover the match: close the panel.
- A long F-040 page label widens the label column: a narrower snippet.
- Reduced motion for the left slide not tested: one 200 ms slide.
- The Contents list is not forced to scroll in e2e (same dock rule as the two lists that are): a row end under the scrollbar in a long book.
- AC-2 loading, error and remove-on-focus states of Bookmarks not asserted: an icon that shows late.
- Page wheel and `J`/`K` beside the Search panel not asserted (unchanged code; `PageDown` and `Ctrl+G` are): that key or the wheel does nothing until the panel is closed.
- Sepia and Dark `--text` checked only as a token, not on a drawn mark: a faint outline in one theme.
- The count line's spinner and rows appearing while a search runs are not asserted in Margin (same hook as the box): no sign that a long search is still running.
- The notes for skipped or failed pages and the 1,000 cap line are not asserted in Margin (only the scanned-pages note is): one sentence missing under a search.
- A long chapter title or bookmark label (ellipsis, full text on hover) not asserted in Margin: a title cut off with no tooltip.
- Fullscreen: the strip under the rail's lower end stays empty background while a panel is open.
- Changing between Classic and Japanese with a search open ends the search (the look subscription fires for any change): press `Ctrl+F` again.

## Gaps for the QA team
The list in section 9; none touches saved data or security.
