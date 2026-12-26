# Plan: F-065 Margin notes

2026-12-26, planner (Team B). Paths without a folder are under `src/renderer/src/`.

## Spec problems (for the product-owner; none stops the build)
1. **Where the 180 px margin stands.** AC-2 takes 180 px off the reading area's two edges; the Scope says
   "two 180 px margins beside the spread" and the drawing puts them against the pages. **Plan:** the size
   comes from AC-2 (area less 180 px a side), and the slips stand in the 180 px **next to the page's outer
   edge** (slip 10 px from the page). At 1280 px the page edge is at x 204 in the area, the slip at 34. On
   a wide screen, measured from the window edge, slips would be far from their lines.
2. **Pushing.** AC-5 caps only the push down. At the foot of a page a crowded slip may also move **up**, at
   most 48 px, so the selected slip and `+3` both fit there.
3. **Choosing in the `+3` list** isn't described. **Plan:** it selects that highlight, closes the list, and
   the focus goes to its slip, which now stands in the margin.
4. **The selection buttons and note editor** are held inside the content box today, so near the right page
   they can reach over the right margin. "UI" says never in a margin. **Plan:** while margins show, both
   are held between the pages' outer edges.

### "Check again before the build": done, no contradiction
1. Rail: the button goes between `Bookmarks` and `<ViewMenu />`; `[aria-pressed='true']` already draws the
   2 px frame. 2. In Margin the panels are docked before `<main>`, so `area.width` is what is left (904 px
   with a panel at 1280). 3. The Settings screen, View menu, Library and link question all hold
   `modalOpen`, so testing it blocks `M`; the Settings `Escape` is a capture listener and comes first.
   4. `margin` is the look's flag in `book-view.tsx`: new names are `noteMargins` / `NOTE_MARGIN_PX`.
   5. `shelves` (F-057) is main only; `marginNotes` is a renderer field beside `eveningTo`.
   6. Area 1224 x 752: off `min(704, 1168/1.3333)` = 704 high, 469 wide; on `min(704, 808/1.3333)` = 606
   high, **404** wide. 469, 404 and the 1,220 px limit hold.

## 1. Summary
In Margin a rail button and `M` turn Margin notes on, and the choice is saved. At Fit spread in an area of
1,220 px or more the pages are laid out 180 px narrower on each side, and each highlight of the shown pages
has a slip beside its line; crowded ones fold into `+n`. Slip and highlight point at each other. Elsewhere
today's badge stays. No new IPC channel, no preload change, no package. Writing in a slip is F-066.

## 2. Files
| File | Change |
|---|---|
| `src/shared/ipc.ts` | `Settings.marginNotes?: boolean` (one line, with a comment) |
| `src/main/saved/app-files.ts` | `marginNotesField` (default `false`, valid only for a boolean), in both `fields` lists and both `rendererFields` lists. `saved-fields.ts` needs no change |
| `stores/settings-store.ts` | `setMarginNotes(on)`, `marginNotesOf(settings)` |
| `lib/note-margins.ts` (new) | pure: when margins show, the narrower layout, the columns, the bounds |
| `lib/margin-slips.ts` (new) | pure: place, push, fold; the slip's words |
| `lib/input-map.ts` | `isMarginNotesKey` (own function, at the end) |
| `stores/margin-notes-store.ts` (new) | session state: `state`, `pointedId`, `openFold` |
| `app-events.ts`, `main.tsx` | the `M` branch and its dependency |
| `features/rail/rail-button.tsx`, `rail.tsx` | optional `hint`; the button (lucide `NotebookText`, or an inline svg of the drawing's icon if it differs clearly) |
| `features/book-spread/book-view.tsx` | layout with margins, publish `state`, mount `MarginSlips` |
| `features/highlights/margin-slips.tsx` (new), `index.ts` | the slips, `+n` and its list |
| `features/highlights/highlight-layer.tsx` | prop `slips`: no badges; the pointed outline. `note-badge.tsx` is unchanged |
| `features/highlights/floating-buttons.tsx`, `note-editor.tsx` | optional `bounds`; without it the numbers are today's |
| `features/highlights/use-highlight-input.ts` | the `Escape` step for an open list |
| `styles.css` | **one block at the end** |

Not touched: `features/notebook`, `stores/notebook-store.ts`, `src/main/library` (Team C).

## 3. Interfaces
```ts
// lib/note-margins.ts
export const NOTE_MARGIN_PX = 180
export const NOTE_MARGINS_FROM_PX = 1220
export type NoteMarginsState = 'off' | 'shown' | 'zoom' | 'narrow'
/** off: not Margin, or not on. zoom: not Fit spread (tested before narrow). narrow: one page or < 1220. */
export function noteMarginsState(o: { look: Look; on: boolean; zoom: Zoom['mode']; mode: SpreadMode; areaWidth: number }): NoteMarginsState
/** layoutSpread in the area less 180 px a side, x moved right by 180. */
export function layoutBesideNotes(spread: Spread, sizes: readonly Size[], area: Size, options: SpreadLayoutOptions): PlacedPage[]
/** Left edge of the 180 px column. left: x - 180; right: x + width; center: right in ltr, left in rtl. */
export function noteColumnLeft(page: PlacedPage, side: Side, direction: ReadingDirection): number
/** Room between the margins, the same distance from both edges: left = min(first x, areaWidth - last right edge). */
export function noteBounds(pages: readonly PlacedPage[], areaWidth: number): { left: number; right: number }

// lib/margin-slips.ts
export const SLIP_GAP_PX = 8, MAX_PUSH_PX = 48, FOLD_HEIGHT_PX = 36
export interface SlipInput { id: string; top: number /* first box top - 6, in the page */; height: number; kind: 'note' | 'excerpt' }
export interface SlipPlacement {
  slips: Array<{ id: string; top: number }>          // top to bottom
  folds: Array<{ ids: string[]; top: number }>       // ids top to bottom; at most one a cluster
}
/** `items` in highlight order (top to bottom); `height` is the page box's height. */
export function placeSlips(items: readonly SlipInput[], selectedId: string | null, height: number): SlipPlacement
export function foldName(count: number): string       // '1 more note', '3 more notes'
/** heading: 'Area · page <label>', 'Highlight · page <label>' (no text), or null. */
export function slipWords(row: HighlightRow, label: string): { kind: 'note' | 'excerpt'; heading: string | null; text: string | null }

// lib/input-map.ts
export function isMarginNotesKey(e: NavKey, focus: FocusKind): boolean  // m or M; no Ctrl/Alt/Meta, no repeat, focus not 'text'

// stores/margin-notes-store.ts
{ state: NoteMarginsState; pointedId: string | null /* row id */; openFold: string | null /* first id of the open fold */
  setState(s): void; point(id: string | null): void; openList(id: string): void; closeList(): void }

// app-events.ts, AppEventsDeps
marginNotes?: { available(): boolean /* look is Margin */; toggle(): void }
```
**`placeSlips`, the rule** (what F-066 will reuse):
1. *Wanted place*: `top` held inside `0 .. height - slip height`.
2. *Pack* a sequence: downwards, each at `max(wanted, previous bottom + 8)`; then upwards from the bottom so
   nothing passes `height`. It *fits* when nothing starts above 0 and no slip is more than 48 px from its
   wanted place. The selected slip and fold buttons have no 48 px limit.
3. *Choose*: selected first, then notes in order, then excerpts in order; keep each one with which the kept
   ones still fit. The rest fold.
4. *Cluster*: a run of items whose wanted boxes, each with its 8 px gap, touch one another. Folded items of
   one cluster share one button (36 px high).
5. *Button*: tried at the first folded item's place in the order, then after each later kept slip of the
   cluster; the first place where the whole margin fits wins. If none fits, fold that cluster's last kept
   excerpt, else its last kept note, never the selected one, and try again.
6. Always ends: with only the selected slip and buttons left, the last packing is taken as it is.

**DOM contract (tests):** slips `<button data-testid="margin-slip" data-highlight-id={row.id}>` in page order,
`aria-current="true"` when selected, inside `[data-margin-slips][data-page]`; the square `[data-slip-mark]`,
heading `[data-slip-heading]`, text `[data-slip-text]` (`dir="auto"`). A folded slip kept for measuring has
testid `margin-slip-folded` and `visibility: hidden`. Fold button: testid `slip-fold`, text `+3`, name
`3 more notes`, `aria-expanded`; its list `slip-fold-list`, rows `slip-fold-row` with `data-highlight-id`.
The outline of a pointed slip: `highlight-pointed`, one a box (today's `highlight-outline` keeps meaning
"selected"; a selected highlight gets no second outline).

## 4. Steps
1. **Setting and key** (AC-1). The field in `ipc.ts` and `app-files.ts`; `setMarginNotes` through `change`
   (so read-only settings keep it for the session). `isMarginNotesKey`; in `app-events.ts` a branch beside
   F-039's: needs `available()`, a book **and** its document, `modal.modalOpen` false (that covers the
   Library, Settings and the View menu), then `preventDefault` and `toggle()`. Rail button with
   `shortcut="M"`, `aria-keyshortcuts="M"`, `aria-pressed`. Check: typecheck, unit tests.
2. **Size rule** (AC-2, 6). `lib/note-margins.ts`. In `book-view.tsx` work out `noteMargins` once from the
   look, setting, zoom, `mode` and `area.width`; `layoutAtZoom` gets a flag and uses `layoutBesideNotes` for
   Fit spread, for **every** page of the render window; `content` stays the whole area. `mode` stays on the
   full width. Publish the state in a layout effect, `'off'` on unmount. Rail: `hint` is `Margin notes show
   at Fit spread` (`zoom`) or `Margin notes show in a wider window` (`narrow`); it replaces the label's
   words and is the button's `aria-description`; `aria-label` never changes.
3. **`lib/margin-slips.ts`** with its unit tests (AC-3, 5).
4. **Slips** (AC-3, 7). `MarginSlips({ doc, pages, direction, labels })`, mounted in `book-content` between
   the pages and `<FloatingButtons>` only when the state is `shown`, keyed by view and spread. It draws only
   with highlights `ok`. Rows from `rowsOf`; a row stands on `firstShownPart(row, shownPages)`'s page; order
   by `sortRows`; wanted top = `linkBox(rects[0]).y - 6`.
   **Heights, the freeze lesson:** never call `offsetHeight` / `getBoundingClientRect` in a loop that also
   sets styles. One `ResizeObserver` watches all slips (folded ones too); its one callback reads every
   `borderBoxSize`, stores them in one map and commits once with `flushSync` (the pattern of
   `use-element-size.ts`: after layout, before paint, no forced layout). Slips with no height yet are
   `visibility: hidden`. Slip widths are fixed and heights never depend on `top`, so it cannot loop.
   Highlight boxes come from `linkBox` numbers, never from the DOM. `HighlightLayer slips` hides badges.
5. **Pointing and selecting** (AC-4). Pointer enter and focus call `point(row.id)`; leave, blur and unmount
   clear it. Click calls `select(row.id)`; `Enter` is the button's own click. Selected: ring, and up to 12
   lines, then it scrolls. New, changed, deleted and restored highlights follow from the store. A wheel over
   a slip or list that can scroll must not turn the page: a native listener that stops propagation unless
   `Ctrl` is held (as `results-panel.tsx` line 253).
6. **Fold and list** (AC-5). Button at its place; the list opens under it (above it if there is more room),
   160 px wide, over the slips, at most as high as the room, scrolling inside. Rows 32 px: square and one
   line (the note, else the excerpt or heading). Opening focuses the first row. Closing: `Escape` (a step in
   `use-highlight-input.ts`, straight after the meaning popup's step: focus not in a text field,
   `preventDefault`, `closeList()`, focus to `+n`); pointer down outside; a page turn, or the state leaving
   `shown`; the fold being gone.
7. **Buttons between the margins**: pass `noteBounds` as `bounds` to `FloatingButtons` and `NoteEditor`.
8. **CSS** (AC-3): one block at the end, every rule under `html[data-look='margin']`. Tokens only. The
   `--mark-*` values are declared again for `[data-margin-slips]` in the three themes (do **not** edit the
   `[data-margin-bar]` selectors: F-059's test matches them exactly). Slip: 160 px, left 10 px in its
   column, padding 6/8, min height 32, `box-sizing: border-box`, 1 px hairline, radius 4, `--surface`; text
   13/17; square 12 px, gap 6, 3 px down; note `--text`, `white-space: pre-line`, `overflow-wrap: anywhere`,
   4-line clamp; excerpt and heading `--text-muted`, one line. Selected: ink border plus `inset 0 0 0 1px`
   ink (2 px, no size change). Dark: no fill, border transparent, `--text-muted`, `--text` on hover, focus
   or selected; the open list keeps a fill and a 1 px ink border. Outline: 2 px `--text`. No animation.
9. **Compare with the drawings**, after the last code change, pointer away from the rail: Light, Sepia, Dark,
   a long note, many slips, below 1,220 px. Use a temp folder of your own; name it in the summary. Fix what
   isn't listed here; list the rest.

## 5. Tests
E2e in `e2e/margin-notes.spec.ts` (new; `launchMargin` as in `margin-rail.spec.ts`; Light, 1280 x 800;
highlights written with `writeHighlightsFile`; settings with `writeSettingsFile`):

| Test | Fixture | Asserts |
|---|---|---|
| `F065_AC1_buttonKeyRemembered` | `highlight-text.pdf`, `outline.pdf` | button between `Bookmarks` and `View`, off; click and `M` toggle, frame, `settings.json` true / false; `Shift+M`; `m` typed in the search field; nothing with Settings open, over the Library (button gone) or with `Ctrl`; on after a restart and in another book |
| `F065_AC2_marginsAndPageSize` | `highlight-text.pdf` | widths 469 off, 404 on, pair centred; cover the same height as 2-3; page kept on toggle; a new and a deleted highlight change no page box |
| `F065_AC3_slipsBesideLines` | same: S1 with a note, S2 without, a noted area on page 3 | one slip each, sides, 160 px wide, 10 px from the page, top = first box - 6 (1 px), 32 px excerpt, `Area · page 3` and its note, square colours, paper and hairline, no `note-badge`; a 6-line note is cut at 4 lines; Dark: no fill, transparent border, muted text |
| `F065_AC4_slipAndHighlight` | as AC-3 plus a long note | hover and focus outline every box; click and `Enter` select (buttons, ring); buttons stay out of the margins; `N` opens the editor and the saved note shows in the slip; colour change; `J` moves the ring; long note grows to 12 lines, and the wheel scrolls it with the page kept; `H` adds a slip; `Delete` removes it, Undo brings it back, note included in the file |
| `F065_AC5_crowdedFold` | same: six one-line rects on page 2, 15 pt apart, notes on the 1st, 3rd, 5th | three note slips in order, gaps >= 8, push <= 48, inside the page's height; `+3`, 36 px, name `3 more notes`; `J` to a folded one brings it out and folds another; click opens three rows; `Escape` closes with focus on `+3` and the selection kept, a second one deselects; click outside closes; choosing a row selects it |
| `F065_AC6_whenTheyCannotShow` | same | Fit width, 1100 px window, Contents open, area under 900 px: no slips, page size as with the choice off, badge back, button pressed with its name and the right hint; `Ctrl+0`, closing the panel and widening bring slips back, page kept; an open list is closed by resizing |
| `F065_AC7_directionPairClassic` | `rtl.pdf`, `highlight-text.pdf` | right to left: slips on their pages' outer sides; S3 (a linked pair) has one slip on page 2 and outlines both parts; the cover's slip on its own side; Classic with `marginNotes: true`: no button, `M` does nothing, 1280 px page size as today; saves `test-results/margin-notes.png` and `margin-notes-dark.png` |

Unit:
- `lib/note-margins.test.ts`: `F065_AC2_sizeRule` (404/469, all pages of a window alike, both directions,
  columns, bounds) and `F065_AC6_whenMarginsShow` (1219/1220, 899, other zooms, Classic, Japanese).
- `lib/margin-slips.test.ts`: `F065_AC5_placePushFold` (alone and level; a push of 48 fits and 49 folds;
  notes before excerpts; selected kept; one button a cluster, two clusters two buttons; foot of the page;
  **every id is in exactly one of slips and folds**) and `F065_AC3_slipWords`.
- `lib/input-map.test.ts`: `F065_AC1_marginNotesKey`.
- `src/main/saved/app-files.test.ts`: `F065_AC1_marginNotesField` (missing, `'yes'`, `1` count as `false`
  and other fields stay; a patch of `true` is saved; both modes).
- `lib/margin-slips-palette.test.ts`: `F065_AC3_slipColours` (mark values equal F-059's; Dark muted text on
  the desk >= 4.5:1; note and muted text on paper >= 4.5:1 in Light and Sepia).

**Merged tests the tester updates** (never weaker; name each in the report):
- `e2e/margin-rail.spec.ts`: `BOOK_RAIL` gets `Margin notes` after `Bookmarks` (`F061_AC2_railButtons` and
  the other tests that read it, the Tab loop too), and `['Margin notes', 'Margin notes (M)']` in the label list.
- `e2e/margin-look.spec.ts` line 441: the same list of rail names.
- `src/main/ipc/saved-ipc.test.ts` lines 107, 112, 124, 133: `marginNotes: false` in the exact settings.

Regression case, when green: `F065_AC3_slipsBesideLines`.
E2e to run: `margin-notes`, `margin-rail`, `margin-look`, `margin-panels`, `margin-screens`, `highlights`-side
Classic specs `text-highlighter`, `highlight-notes`, `highlight-keys`, `cross-page-highlights`, and
`book-spread`, `zoom`, `smooth-paging`, `saved-files`, `fullscreen`, plus the regression suite. Never the full
suite.

## 6. Dependencies
None.

## 7. Risks and unknowns
- **Freeze on a text-heavy page:** the `ResizeObserver` batch in step 4. The reviewer checks that no
  measurement and write take turns.
- **Font arriving late** changes slip heights: the observer places them again.
- **Order of `Escape`:** link preview (capture), note editor (its own root), meaning popup, fold list, then
  clear selection / deselect. One place, one `defaultPrevented`, so fullscreen's last step stays right.
- **`flushSync` inside an observer** must not run during a React render: only in the callback.
- No spike: size numbers are confirmed above; the page render cost is that of a window resize.

## 8. Shared surfaces
- Rail: the tests listed in section 5. `RailButton`'s new prop is optional.
- `Settings`: exact-value tests in `saved-ipc.test.ts` (above). `settings-store` tests use partial matches.
- `app-events.ts` and `lib/input-map.ts`: own lines only (F-051 may add its own); `app-events.test.ts` has
  no `marginNotes` dependency, so nothing changes there.
- `HighlightLayer`, `FloatingButtons`, `NoteEditor`: new optional props; without them today's output, which
  the Classic specs above assert unedited.
- `styles.css`: one block at the end (F-051 has its own).
- Test hook, e2e helpers, start-up, `session.json`: none.
- Input map rows for F-004 at Gate 2: `M`, and `Escape` with a `+n` list open.

## 9. Accepted gaps
- Sepia slips drawn on screen (only the tokens are tested): a wrong colour in one theme.
- `mixed-sizes.pdf`, a rotated page, a scanned page with OCR text: a slip a few pixels off its line.
- A centred wide page's side is unit-tested only: slips in the other margin.
- A highlight with no text (`Highlight · page n`) is unit-tested only: a plain-looking slip.
- Read-only settings: the choice is lost at the next start (same path as the Look).
- Read-only highlights file with slips showing: today's disabled buttons, not checked again.
- Fullscreen on a small screen: the rail, while shown, may lie over a slip's outer edge; it steps back.
- `Alt+M` and `Meta+M`, a held `M`: unit-tested only.
- A long selected note scrolls with the wheel, not with keys, until F-066: `N` shows it all in the editor.
- A pointed outline left when a slip vanishes under the pointer: gone at the next pointer move.
- 5,000 highlights with margins on: a slower page turn (slips exist only for the shown pages).
- A text highlight with no text that has a note (which heading it gets): a slip with or without the heading.

## Gaps for the QA team
- Slips on a scanned page with OCR text, a rotated page and `mixed-sizes.pdf`.
- Meaning popup and link preview drawn above slips; `Escape` with the popup and a list both open.
- Slips in fullscreen, with the rail shown and hidden.

## Backlog
No item is tagged `→ F-065`; `docs/backlog.md` is unchanged.
