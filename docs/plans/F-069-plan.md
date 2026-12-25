# Plan: F-069 Library in piles (Reading now, then the shelves)

2026-12-25. Spec: `docs/features/F-069-reading-now-and-shelves.md`. Look:
`docs/design/margin/library-piles.md` parts 1-6, 8, 9 and the pictures in
`docs/design/pitches/2026-12-25-library-looks/piles-final/`. No dependency; no change in main, preload,
`src/shared/ipc.ts` or the cover queue. Classic and Japanese unchanged.

## Spec problems (none blocks the build; for the product-owner)
1. "6 columns at 1920" and "252 px at 1280" assume F-061's 56 px rail. Without it the formula gives 7
   columns in a 1920 window (4, 3, 2 at 1280, 860, 640 still hold). The formula wins; the unit test passes
   widths (`W` = 1784 gives 6).
2. Edge case "`Continue reading` returns to the book under the Library" holds only while that book counts as
   being read (AC-4). If it is on its last spread, another book lies open. The plan follows AC-4.
3. "The sheet at the reading side" (title) is not defined: the plan puts it on the saved page's side (even
   page left, odd page right), which fits F-070 AC-1 (page 4 left).
4. `readingNow(recent, columns)` can't know "readable": it gets a third argument (unreadable paths).

## 1. Summary
In Margin the Library is a grid of columns with shelves that flow like words; books lie flat in piles of at
most 8. The first board is `Reading now`: the current book lying open, `Continue reading`, the other books
being read. Then `Recent` and one shelf a folder, one `Tab` stop each, arrow keys inside, `Show all` after
two boards.

## 2. Files (all under `src/renderer/src/` unless said)
| File | Change |
|---|---|
| `lib/piles.ts` (new) + `piles.test.ts` | grid, piles, flow, being read, arrow moves (pure) |
| `lib/spine.ts`, `spine.test.ts` | eight cloths, `bookLook`, `shelfCount`; drop `SPINE_HEIGHT`, `spineWidth`, `bandHeight`, `titleLines`, `spinesInLines` |
| `features/library/spine.tsx` | the lying book; `useShelfBook` shared with the open book |
| `features/library/reading-now.tsx` (new) | open book, text, `Continue reading`, pile |
| `features/library/shelf.tsx` (new) | one shelf: boards, piles, name line, `Show all`, roving stop, arrow keys |
| `features/library/shelves.tsx` | measures columns, builds the shelves, waiting state, scroll and focus keeping |
| `features/library/shelf-hook.ts` (new) | `libraryShelves()` read from the DOM |
| `features/library/recent-section.tsx` | only `focusFirstRecentCard` (Margin's first focus) |
| `features/library/book-record.tsx` | only `recentNeighbour`'s selector |
| `features/library/shelf-empty.tsx` | the empty shelf becomes a board (words unchanged) |
| `features/open-book/test-hook.ts`, `main.tsx`, `src/shared/e2e.ts` | `libraryShelves` on the hook |
| `styles.css` | delete F-060's upright `[data-spine*]` rules; add one `F-069` block at the end. F-062's record rules stay |
| `scripts/design-shots.mjs` | the app picture also shows `Reading now` |

**Not touched:** `library-screen.tsx`, the header markup, `library-view.tsx` (F-061's). The 40 px / 20 px side
padding and no max width come from CSS:
`html[data-look='margin'] div:has(> [data-shelf-rows]) { max-width: none; padding-inline: 40px }`, and its
`> :first-child` (the sticky header) gets `margin-inline: -40px; padding-inline: 40px`; 20 px below 900 px.
`data-shelf-rows` keeps `pr-90` with the record open.

## 3. Interfaces
```ts
// lib/piles.ts
export function gridColumns(width: number): number            // max(1, floor((width + 24) / 260))
export function nameHash(text: string): number                // unsigned; below
export function piles<T extends { fileName: string }>(books: readonly T[]): T[][]
export interface FlowShelf {
  row: number            // 0-based flow row
  column: number         // 1-based start column
  span: number           // columns taken; the last shelf of a row runs to the right edge
  boards: number[][]     // pile indices per board; boards[i > 0] is "continued"
}
export function flowShelves(pileCounts: readonly number[], columns: number): FlowShelf[]
export function isBeingRead(book: RecentBook, unreadable: boolean): boolean
export function readingNow(recent: readonly RecentBook[], columns: number, unreadable?: ReadonlySet<string>):
  { current: RecentBook | null; pile: RecentBook[]; rest: RecentBook[]; count: number }
export type MoveKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End'
/** piles: thicknesses top to bottom; `at` and the result are flat indices in reading order; null: stay. */
export function moveInShelf(piles: readonly (readonly number[])[], at: number, key: MoveKey): number | null

// lib/spine.ts
export interface Cloth { cloth: string; title: string; darkCloth: string; light: boolean }
export const CLOTHS: readonly Cloth[]                          // 8
export function spineColour(title: string): Cloth              // CLOTHS[nameHash(title) % 8]
export interface BookLook {
  thickness: number; lengthStep: 0 | 10 | 20; indent: -4 | 0 | 4; binding: 'plain' | 'label' | 'stamps'
}
export function bookLook(title: string, pageCount?: number): BookLook
export function shelfCount(total: number, missing?: number): string  // "1 book", "2 books, 1 can't be found"
// kept: spineLabel, rowOfBook, folderName

// src/shared/e2e.ts, on BookReaderTestHook (stems; a pile top to bottom; Reading now: open book, then pile)
libraryShelves(): { name: string; boards: number; piles: string[][] }[]
```
**Rules**
- `nameHash`: FNV-1a 32 over UTF-16 units (offset `0x811c9dc5`, prime `0x01000193`), then
  `h ^= h>>>16; h = imul(h, 0x85ebca6b); h ^= h>>>13; h = imul(h, 0xc2b2ae35); h ^= h>>>16; h >>>= 0`.
- `piles`: while more than 8 are left, take `i` in `5..8` (0-based) with the lowest `nameHash(fileName)`
  (first on a tie); the first `i` books are a pile. The rest is the last pile.
- `bookLook`, `h = nameHash(title)`: `lengthStep = [0,10,20][h % 3]`, `indent = [-4,0,4][(h>>>4) % 3]`,
  `binding = ['plain','label','stamps','stamps'][(h>>>8) % 4]`; thickness with no page count (or 0)
  `[32,34,36][(h>>>12) % 3]`, else `min(44, round(32 + pageCount/100))`. CSS: `width: calc(100% - Lpx)`,
  `margin-left: clamp(0, L/2 + indent, L)` (ends differ by at most 14 px). `plain` has only the left stamps.
- `flowShelves`: boards = `max(1, ceil(piles / columns))`. More than one board: a new row, span `columns`,
  and the next shelf starts a new row. Else span `max(1, piles)`; wrap when it doesn't fit. Then the last
  shelf of each row gets `span = columns - column + 1`.
- `isBeingRead`: `exists && !unreadable && page !== undefined && pageCount > 0 && page < pageCount - 1`.
  `current` = first such in Recent order; `pile` = the next up to 4 when `columns >= 4`, else empty;
  `rest` = all others, found ones in Recent order, then missing ones; `count` = all being read.
- Progress line on a lying book: `page > 1 && page < pageCount - 1`, filled `page / pageCount`.
- `moveInShelf`: Up/Down = previous/next flat index (so it runs into the neighbour pile). Left/Right = the
  book in the previous/next pile whose centre height above the board is nearest. Home/End = first/last.

## 4. Steps (each leaves `typecheck` green)

**1. `lib/piles.ts`** (AC-1, 2, 4, 6). The functions above with their unit tests. Check: `npm test`.

**2. Lying books, shelves, grid** (AC-1, 2, 3, 5).
- `spine.tsx`: `useShelfBook(book, scan, recent)` returns today's title, label, `selected`, `error`,
  `missing`, `click`, near-view ref and title request. The book keeps the DOM names F-062 uses:
  `[data-spine-box] > button[data-spine][data-book-card][data-file-stem]` + `[data-spine-tip]`;
  `data-white="missing|error"`; `data-recent-card` wrapper for Recent-origin books. Adds
  `data-key="recent|<path>"` / `"folder|<path>"`, `data-binding`, `[data-spine-progress]`. Cloth goes in CSS
  variables (`--cloth`, `--cloth-title`, `--cloth-dark`); CSS picks by theme (components never read it).
  Title: one line, `dir="auto"`, 20 px left / 18 px right. Missing/unreadable: 34 px sheet, `var(--surface)`,
  dashed `var(--text)`, icon + `Missing` or the reason word.
- `shelf.tsx`: `section[data-shelf-row]` plus `data-recent-books` (Recent) or `data-folder-shelf`; placed by
  `grid-column`. Each board is `[data-board]`: a grid of `span` columns (gap 24) of `[data-pile]` (8 px
  inset, `justify-end`, no gap), then `[data-board-line]` (2 px ink top, 9 px plank). Boards align at the
  bottom of their row. Name line `[data-shelf-label]`, 36 px: `h3` name, count, ` · path` when `span >= 2`,
  else the path as a tip on hover/focus of the name (the name is then `tabIndex=0`). `Remove folder`: 36 px,
  transparent until hover/focus-within, never `display: none`. `continued` boards say `<name>, continued`.
- `shelves.tsx`: columns from a `ResizeObserver` on its own element (`gridColumns(contentRect.width)`, set in
  `useLayoutEffect` first, nothing drawn until known). Grid `repeat(columns, minmax(0,1fr))`, gap 30/24.
  Order: Reading now, Recent (`rest`), folders. Unreadable set = paths whose `covers[path]` is an error.
  Waiting: one board, 3 blanks (`data-testid="spine-blank"`, 34 px) a column. Empty or unreachable folder:
  F-060's words and `Rescan` on the board. `Your shelf is empty.` and the 5,000 message stay.
- CSS block: book, weave (24/17/13/8%, light cloth 9/6/6/4%), stamps, label, progress, Dark edge
  `#5e5e5e`, hover 1 px ink line, ring (keep F-062's `[data-spine-box]:has(...)` outline; raise z-index on
  selected and focus), tip. `--label-paper`, `--label-ink`, `--plank` in
  `html[data-look='margin'][data-theme='x'] [data-shelf-rows]` (notes part 3's values; this selector does
  not collide with `margin-palette.test.ts`).
- `recentNeighbour` uses `[data-recent-card] [data-spine]`. `shelf-empty.tsx`: the board.

**3. Reading now** (AC-4, 6). `reading-now.tsx`: `section[data-shelf-row][data-reading-now]`, one board, the
full width. DOM order for `Tab`: text block, open book, pile (CSS places the open book left). Text: title
32/600, 2 lines, full title in `title`; `Page N of M` (`data-numbers`); 6 px progress; `Button` primary
`lg` with `data-continue`, calls `openFromLibrary`. Open book: a button with `useShelfBook` (same data
names, `data-open-book`, label from `spineLabel`), two `[data-sheet]` 176 x 248 (120 x 169 at 2 columns or
fewer), 1 px fold, 6 px cloth, edge lines `1 + round(4 * read)` left and `1 + round(4 * (1 - read))` right,
title 16/600 on the sheet by spec problem 3; contents `aria-hidden`. Name `Reading now` + `shelfCount`.
No current book: not rendered. `focusFirstRecentCard`: `[data-continue]`, else
`[data-shelf-rows] [data-book-card]`, else today's Recent card (keep its name and signature).
`useFocusFirstRecent`'s `present` = scan and columns known and there is a book.

**4. Keyboard and `Show all`** (AC-6, 7).
- Roving stop per shelf (and for the pile beside the open book): state = last focused `data-key`; that book,
  else the first shown, has `tabIndex 0`, the others `-1`. F-062's record `Tab` rule reads the non `-1`
  buttons, so it keeps working.
- `onKeyDown` on the shelf's boards: the six keys with no modifier: always `preventDefault` (no scroll,
  also at the ends), then `moveInShelf` over the shown piles and focus the result.
- Boards shown = `all || boards <= 2 ? all : first max(2, board of the selected book + 1)`. The last shown
  board's name line is one stable element outside the board map, with `Show all <n>` / `Show fewer`
  (`aria-expanded`), so the button keeps focus.

**5. Selection keeps its place** (AC-6). In the columns observer: before the change note the selected book's
`getBoundingClientRect().top` and the focused book's `data-key`; `flushSync(setColumns)`; scroll the Library
(`NearViewRootContext`) by the difference; focus the book with the same `data-key` with `preventScroll`.
Needed because a book that moves to another board (or from the Reading now pile to `Recent`, 4 to 3 columns)
is a new element: without this `Enter` twice stops working. For that case match the key in either place.

**6. Hook and pictures** (AC-2, 8). `shelf-hook.ts` reads `[data-shelf-row]` / `[data-board]` /
`[data-pile]`; wire it like `scrubber-hook`. `design-shots.mjs app`: copy a few more fixtures so there are
piles, open `outline.pdf`, press `ArrowRight` twice, `Ctrl+L`, shoot `library-reading`. Then the builder
runs it in light and dark, **opens the PNGs beside `Piles`, `PilesNarrow`, `PilesDark`** (and the AC-8
pictures), and fixes differences before reporting. Ignore the rail, `Library` heading, page pictures,
chapter line, own shelves (F-061, F-070, F-057).

## 5. Tests
Feature e2e: `e2e/margin-piles.spec.ts` (new). Also run `margin-library`, `margin-record`, and `library`,
`recent` (Classic; `recent-section.tsx` changes). Light only, except AC-8's Dark picture. Content sizes set
with `setContentSize`.

**Unit**
| Test | File | Asserts |
|---|---|---|
| `F069_AC1_gridColumns` | `lib/piles.test.ts` | 1144→4, 1784→6, 784→3, 820→3, 600→2, 0→1 |
| `F069_AC1_flowShelves` | same | wrap; last of a row spans to the edge; zero piles takes 1; multi-board alone with `continued` boards |
| `F069_AC2_pilesKeepOrderAndSizes` | same | flat equals input; all but last 5 to 8; 112 names `Book 001.pdf`…: inserting one fixed name leaves at most 3 old piles missing from the new result (tester checks its fixed case against the algorithm above) |
| `F069_AC4_readingNowRule` | same | page/count table (4/8, 95/190, 2/2, 1/2, 8/9, missing, unreadable, no page); split at 4 and 3 columns; order of `rest`; count |
| `F069_AC6_arrowMoves` | same | Up/Down across piles, Left/Right by height, Home/End, `null` at ends |
| `F069_AC3_bookLookAndColour` | `lib/spine.test.ts` | stable across module reload; ranges; 44 cap; unopened 32/34/36 |
| `F069_AC3_titleContrast` | same | ≥4.5:1 for all 8 cloths (light and dark values) and the label pair of Light, Sepia, Dark read from `styles.css` |

**E2e** (`margin-piles.spec.ts`)
| Test | Fixture | Asserts |
|---|---|---|
| `F069_AC1_gridAndFlow` | folders of 30 and 3 (copies of `one-page`, plus `outline`, `long-title`) | columns at 1280/860/640; flow; right edge and board heights within 1 px; name, count, path |
| `F069_AC2_pilesInScanOrder` | same | `libraryShelves()` order equals scan; ≤8; same piles at 1280 and 860 |
| `F069_AC3_lyingBooks` | same + `rtl` | feet, touching, 32-44, ends ≤14, one-line title `dir=auto`; progress only mid-book; same size and cloth for a book on Recent and its folder and after restart |
| `F069_AC4_readingNowContinues` (regression case) | `outline` p4, `DeepWork` p95, `two-pages` p2, a gone file | board, sheets 176x248, texts, focus on `Continue reading`, `Enter` opens page 4; 860 px: no pile, DeepWork on Recent; nothing read: no section, first book focused |
| `F069_AC5_recentAndSheets` | as AC-4 + `corrupt` | members, order, count words; 34 px dashed sheets, icons and words; 3 blanks a column while waiting; empty folder words |
| `F069_AC6_selectAndKeyboard` | as AC-1 + Recent | ring; top kept within 2 px; focus kept and `Enter` twice opens, also from the reading pile; double-click; `Tab` order; arrows, Home, End; no scroll |
| `F069_AC7_showAll` | 112 copies (`linkOrCopy`) in a subfolder `Classics` | two boards, `continued`, `Show all 112`, `Show fewer`, focus stays; selected book stays shown; no button on a short shelf |
| `F069_AC8_pictures` | AC-1 + AC-4 data | saves `test-results/margin-piles.png` (1280x800), `-narrow.png` (860), `-dark.png` |

**Old tests that change because the rule changed** (tester; keep every saved-data check, no weakening).
Give the helpers there: Reading now is `[data-reading-now]`, folders `[data-folder-shelf]`. Keep the test
names (they are in `e2e/regression.json`).

| Test | What changes |
|---|---|
| `F060_AC1_recentThenFolderRows` | no 150 px label column; `Folder · path` wording; Recent is not always the first row |
| `F060_AC2_neverOpenedSpine` | 40x150, vertical two-line title, five colours, background read |
| `F060_AC3_openedSpineBandSurvivesRemove` | width and band become the progress line; the Recent book (p4 of 8) is the open book |
| `F060_AC4_openByClickAndKeyboard` | first focus `Continue reading`; `Tab` once a shelf, arrows to the next book; names |
| `F060_AC5_missingAndDamaged` | sheet colour/height, icon beside the title, not in the lower half |
| `F060_AC6_blanksEmptyAndDrop` | 6 blanks becomes 3 a column; `fewest` counts as before |
| `F060_AC2_colourFixedByTitle` (unit) | eight cloths, no band |
| `F060_AC3_widthBandAndLines` (unit) | removed with the functions; AC-3 keeps its e2e test |
| `F060_AC7_whiteContrastAndDarkEdge` (unit) | eight cloths, per-cloth title colour, Dark edge selector |
| `F062_AC1_selectThenOpen` | position after selecting: height kept, x may change; opened books move to Reading now / Recent |
| `F062_AC6_showAll` | counts boards, not lines: needs enough books for 3 boards (112) |
| `F062_AC7_narrowAndKeyboard` | the opened `outline` is the open book, not a Recent spine; `Tab` steps after the record |

`F062_AC2`, `AC3`, `AC4` should pass unchanged (their Recent books are not "being read"); if one fails, the
tester checks the rule before touching it.

## 6. Dependencies
None.

## 7. Risks
- A book that changes boards remounts (step 5): the likeliest break; `F069_AC6` covers it.
- The `:has(> [data-shelf-rows])` padding depends on F-061 keeping `data-shelf-rows` a direct child of the
  header's parent: check at merge.
- Old picture check: F-060 passed its tests and missed its drawing: step 6 is not optional.
- Backlog: no item is tagged `→ F-069`.

## 8. Shared surfaces
- Test hook: new `libraryShelves()` only; no existing method changes.
- DOM names used by e2e (`data-shelf-row`, `data-recent-books`, `data-recent-card`, `data-spine*`): the
  `F060_*` and `F062_*` tests above.
- First focus (`focusFirstRecentCard`, also called by `library-screen.tsx`'s overlay, F-061's file): Classic
  asserted by `recent.spec.ts`; Margin by `F060_AC4`.
- `styles.css` and `e2e/helpers/library.ts`: shared with F-061; own lines at the end.
- `scripts/design-shots.mjs`: one more picture; existing names unchanged.
- Session, input map code, start-up: unchanged (F-004's table is updated at Gate 2).

## 9. Accepted gaps (also the "Gaps for the QA team")
- Sepia e2e look of the books: a wrong plank or label shade (contrast is unit-tested).
- A title read late changes a book's cloth or length once, on the first ever scan: a small jump.
- A damaged current book shows open until its title is tried: it then moves; focus may drop to the page.
- A window resize moves the focused book to another board: focus restored by code, not tested for resize.
- A book open in this session: Reading now may show the page of the last scan; `Continue reading` still
  returns to the right page.
- Hebrew/Chinese/Japanese title direction beyond `rtl.pdf`: a title starts at the wrong side.
- Path tip on a one-column folder name; long unreachable message making a tall board: cosmetic.
- `Rescan` button on an empty folder's board and `Remove folder` hover reveal (keyboard reach is covered by
  Tab order only): button not seen until focus.
- The 5,000-book message and read-only storage: unchanged code, no new test.
- A missing book's sheet in Dark (black with a light dashed edge): a white slab on a black screen.
  Seen in no test (AC-8's Dark picture has one, for eyes only).
- The 1 px hover line and the z-order of a ringed book above its neighbours: a ring partly covered.
- Edge lines of the open book (pages read at each side): wrong count of thin lines.
- The open book's title on the right-hand sheet for an odd page: title on the other sheet.
- A right-to-left title's start edge in pixels (only `dir="auto"` is checked).
- Record open, then arrow keys to another book of the same shelf: `Tab` after the record's `Close` goes to
  the first control of the Library, not the book after the selected one.
