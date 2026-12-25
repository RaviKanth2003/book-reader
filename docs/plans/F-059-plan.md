# Plan: F-059 Bottom bar

Date: 2026-12-25. Spec: `docs/features/F-059-bottom-bar.md` (ready). Release v0.12 (no release doc in
`docs/releases/`; `docs/design/margin/plan.md` step 2 is used). Built **after F-058 has merged**.

## Spec problems
None needs the learner. Readings the plan uses (product owner confirms at Gate 2):
1. **AC-7 "hook `showNotice`":** no such hook exists. The test uses `pushStorageNotice`
   (`e2e/helpers/open-book.ts`).
2. **AC-5 "focusing the track shows the label":** Classic shows it only on hover or after an arrow key.
   In Margin, focus alone shows the current page's label. Classic is unchanged.
3. **AC-7 "chapter line shortens first":** `outline.pdf`'s titles are too short to shorten at 900 px.
   The test puts a long text into the title span and checks the ellipsis and the other boxes.

**Product-owner decisions (2026-12-25, before the tests; learner the same day: "pushing this version
as quickly as possible"). All three readings are confirmed now, so Gate 2 does not reopen them.**
| # | Reading | Decision | Reason |
|---|---|---|---|
| 1 | No `showNotice` hook | **Use `pushStorageNotice`.** Spec AC-7 corrected | The spec named a hook that does not exist; any shown message proves the position |
| 2 | Focus alone shows the track's label in Margin | **Yes, Margin only; Classic unchanged** | AC-5 already says "hovering or focusing"; a keyboard reader sees where the track stands before stepping |
| 3 | The 900 px shortening is tested with a long text put into the title span | **Yes** | No fixture has a long chapter title; the rule under test is the ellipsis and that the other boxes keep their widths. Spec AC-7 says so |
| 4 | `F058_AC7_nothingMoves` (section 8) | **The tester narrows it, for Margin only.** Kept: the header and toolbar boxes against Classic, every toolbar button inside the header at 1280, 900 and 640, the panel box if it is still equal, and "back in Classic the boxes equal those from before". Dropped: Margin's indicator row and page boxes equal to Classic's. Nothing about Classic or Japanese is weakened; the builder does not touch the test | F-059 changes exactly those two boxes by design (the bar, the full width). Margin's fit size is now proven by `F059_AC1`. The tester names the change in the report |

Backlog: no item is tagged `→ F-059`.

## 1. Summary
In Margin, a 48 px paper bar at the bottom holds arrow, Back, chapter line, track, ribbon, page numbers
and arrow, always drawn; the side strips are gone and the pages take the width. Highlight marks take
their highlight's colour. Fullscreen uses F-041's `indicator` control for the whole bar. Classic and
Japanese render as today; main, preload, saved data and IPC are untouched.

## 2. Files
All under `src/renderer/src/` unless noted.

| File | Change |
|---|---|
| `lib/scrubber.ts` | `color` on `MarkSource` and `Mark`; `highlightSources` |
| `features/navigation/margin-bar.tsx` (new) | the bar's markup; the only place that lays it out |
| `features/navigation/navigation.tsx` | Margin: render `MarginBar` instead of `PageArrows` + `PageIndicator`; anchor go-to-page |
| `features/navigation/page-arrows.tsx` | bar variant (44 px arrows around `children`); focus hand-over reused |
| `features/navigation/scrubber.tsx` | `doc` and `bar` props; ordered, coloured marks; in-bar drawing and label |
| `features/navigation/back-button.tsx` | optional `variant` (Margin: `secondary`, 36 px) |
| `features/navigation/go-to-page.tsx` | optional `className` for its position |
| `features/bookmarks/ribbon-button.tsx` | optional `bar` (36 px instead of 32) |
| `features/book-spread/book-view.tsx` | Margin, not fullscreen: `absolute top-0 right-0 bottom-12 left-0` |
| `features/ocr/ocr-chip.tsx` | `data-ocr-chip` on its wrapper |
| `styles.css` | one F-059 block at the end |
| `src/shared/e2e.ts` | `color?: HighlightColor` on `scrubber().marks` |
| `e2e/regression.json` | AC-1's case, via `regression:add` |

Not changed: `page-indicator.tsx`, `notice-stack.tsx` (CSS only), `lib/fullscreen.ts`,
`use-controls.ts`.

**Both F-059 and F-060 touch:** `styles.css` (one block each at the end: keep both on merge),
`e2e/regression.json`, `docs/backlog.md`, and `src/shared/e2e.ts` only if F-060 adds a hook for its held
scan (different members). Nothing else.

## 3. Interfaces
```ts
// lib/scrubber.ts
export interface MarkSource { kind: 'chapter' | 'highlight' | string; page: number; color?: HighlightColor }
export interface Mark { kind: string; page: number; x: number; color?: HighlightColor }
/** One source per part of each row, in the rows' order, with the row's colour. */
export function highlightSources(
  rows: readonly { color: HighlightColor; parts: readonly { page: number }[] }[]
): MarkSource[]
```
`scrubberMarks` keeps its signature. It adds `color` only when the source has one (no `color: undefined`).
It already keeps the lowest page in a column and, for one page, the first source: that is F-047's first
highlight, so the order of the input is the whole rule.

In `Scrubber`: `geometries = useStore(rowOrder.store, s => s.geometries)` (from `../highlights-panel`);
`highlightSources(orderedRows(doc, highlights, geometries))` (`highlights-panel/row-order.ts`). Classic
passes the same sources; its positions and drawing do not change.

```tsx
// margin-bar.tsx
export interface MarginBarProps {
  direction: ReadingDirection
  arrows: Omit<PageArrowsProps, 'direction' | 'children' | 'bar'>
  back: React.ReactNode
  chapter: string | null
  progress: string | null
  pages: string | null            // null while labels are pending: arrows only
  track: React.ReactNode          // false: an empty flex-1 spacer (one spread)
  ribbon: React.ReactNode
  onOpenGoTo(): void
  ref?: React.Ref<HTMLButtonElement>
}
```
The look is read in `navigation.tsx` and `book-view.tsx` only:
`useSettings((s) => s.settings.look) === 'margin'`.

**Markup.** One `div data-overlay="indicator" data-shown data-margin-bar data-testid="margin-bar"`:
`absolute inset-x-0 bottom-0 h-12 flex items-center gap-3 px-2 bg-surface border-t border-border`,
`flex-row-reverse` in RTL. DOM order (= Tab order): previous arrow, Back, chapter, track, ribbon,
numbers, next arrow. The arrows have no `data-overlay` of their own.
- Arrows: `IconButton size="lg"` with `size-11! shrink-0`, no opacity classes, always rendered (also
  narrow with a panel open).
- Chapter (`data-testid="bar-chapter"`, only when not null): `flex min-w-0`; title span `truncate`,
  `· progress` `shrink-0`.
- Track: `relative flex-1 min-w-40 h-9`.
- Numbers: `Button size="sm" data-testid="page-indicator"`, `shrink-0`, inside it
  `<span data-testid="indicator-page" data-numbers>`; same title and `aria-keyshortcuts` as today.
- Go-to-page stays a **sibling** of the bar, not a child (inside `data-overlay`, F-041's clicked-control
  blur would take the focus from "Set printed page number…"). Margin position:
  `bottom-[54px]`, `right-16` (LTR) or `left-16` (RTL), no translate: its edge lines up with the
  numbers' edge (8 px padding + 44 arrow + 12 gap = 64).

**Track in the bar.** Always `opacity-100` and `visible`. Line `bg-muted`, filled part and knob as
today. Marks get `data-testid="scrubber-mark"`, `data-kind`, `data-page` (flags keep `scrubber-flag`).
Highlight: a 6 px square, `var(--mark-<color>)`; chapter tick and bookmark flag: `var(--mark-ink)`.
Label: `data-testid="scrubber-label"`, `bottom-[calc(100%+10px)]` (above the bar); shown for
`preview ?? (focused ? currentPage : null)`. Keys, drag and jump are unchanged.

**CSS block** (all under `html[data-look='margin']`):
- `[data-theme='light'|'sepia'|'dark'] [data-margin-bar]`: three separate blocks with `--mark-sunny`,
  `--mark-pink`, `--mark-sky` (Blue), `--mark-mint`, `--mark-lavender` (values from the spec's table) and
  `--mark-ink` (the theme's Ink hex; Dark `#ffffff`). Separate selectors, so F-058's "one block per
  theme" test still holds.
- `body:has([data-margin-bar]) [aria-label='Notifications'] { bottom: 64px }` (48 + 16).
- `body:has([data-margin-bar]) [data-ocr-chip] { bottom: 48px }`.

## 4. Steps
| # | Do | ACs | Check |
|---|---|---|---|
| 1 | `lib/scrubber.ts`, coloured ordered sources in `Scrubber`, hook type | 3 | unit tests, `typecheck` |
| 2 | `margin-bar.tsx`, arrows/back/ribbon/go-to props, `navigation.tsx`, track `bar` drawing, reading-area classes | 1, 2, 4, 5, 6 | e2e AC-1, 2, 4, 5, 6 |
| 3 | CSS block, `data-ocr-chip` | 3, 7 | unit contrast, e2e AC-3, AC-7 |
| 4 | `regression:add`; full check list of CLAUDE.md | all | specs in section 5 |

## 5. Tests
E2e file owned by the feature: `e2e/margin-bar.spec.ts` (look pre-written with `writeSettingsFile`,
1280 x 800, Light).

| Name | File, type, fixture | Asserts |
|---|---|---|
| `F059_AC1_barAlwaysThere` | e2e, `outline.pdf` page 2 | pointer mid-page, nothing focused: after 2 s the bar is 48 px at the bottom, full width, `--surface` colour, opacity 1; arrow, `Preface · ends here`, track, ribbon, numbers, arrow in x order; arrows 44 px; no `[data-overlay^=arrow]`; `book-view` is window wide and ends at the bar's top; pages fit that area (one side touches, F-006). **Regression case** |
| `F059_AC2_rightToLeft` | e2e, `rtl.pdf` | left arrow goes forward, right arrow back; Back is at the right after a jump; track knob starts on the right; `ArrowLeft`, `ArrowRight`, `PageDown`, `Space`, wheel as F-004. Then direction switched to LTR: arrows mirror |
| `F059_AC3_marksColourPerColumnAndOrder` | `lib/scrubber.test.ts`, unit | `highlightSources` + `scrubberMarks`: colour carried; two highlights on a page give the first row's; a pair's second part colours its page; two pages in one column give the lower page's; chapter and bookmark have no `color` |
| `F059_AC3_markColourContrast` | `lib/margin-bar-palette.test.ts`, unit | all three themes: each `--mark-*` equals the spec's table and is >= 3:1 on that theme's Margin `--surface`; Dark `--mark-ink` is `#ffffff` |
| `F059_AC3_marksInHighlightColour` | e2e, `highlight-text.pdf` | yellow on page 2, blue on page 3 (`addHighlightViaStore`): computed background of the two marks `#A37A00`, `#2A7FD0` |
| `F059_AC4_goToAndBack` | e2e, `DeepWork.pdf`, `outline.pdf` | click and `Ctrl+G` open go-to above the bar, edge on the numbers', inside the window, with `Set printed page number…`; clicking that leaves focus in its box (then Cancel); "120" + Enter shows page 120; Escape closes, focus on numbers. `outline.pdf`: Contents jump from page 2, `Back to page i` 36 px at the left; click returns; again with `Alt+Left`; button gone |
| `F059_AC5_trackAtRestAndInUse` | e2e, `outline.pdf` | at rest the line is visible in the muted colour with its marks; Tab to the slider: label above the bar; one `ArrowRight` changes the label, `Enter` jumps; hover shows a label |
| `F059_AC6_fullscreenBarStepsBack` | e2e, `outline.pdf` | after 1,500 ms opacity 0, `pointer-events: none`, still in the page, page boxes recorded; pointer 10 px above the bottom: visible within 200 ms, boxes equal; away, hidden; `Tab` to an arrow: bar visible |
| `F059_AC7_messagesAboveAndNarrow` | e2e, `outline.pdf` | `pushStorageNotice`: the toast's bottom is 16 px above the bar; at 900 px arrows and numbers are fully inside; long title text gives `scrollWidth > clientWidth` with `text-overflow: ellipsis`, the other boxes keep their widths |

Run: `margin-bar`, `navigation`, `scrubber`, `back-after-jump`, `bookmarks`, `fullscreen`, `zoom` spec (the
reading area), `notices`, `highlight-keys`, `margin-look`, plus the regression suite. Classic tests stay
unedited.

## 6. Dependencies
None.

## 7. Risks and unknowns
- **F-058 is not merged yet:** this plan relies on its Margin theme blocks (`--surface`, `--text`), its
  unlayered button sizes (36 px for `sm`/`md`; `lg` left to utilities) and `data-numbers`. Builder: check
  these names in the merged code first.
- **Focus hand-over** between the arrows now crosses other bar controls; keep the logic in
  `page-arrows.tsx`, don't copy it.
- **640 px window:** with Back and a long printed label the bar can be tighter than its minimums; see
  Accepted gaps.
- No data risk: nothing is written; `Set printed page number…` uses F-040's flow unchanged.

## 8. Shared surfaces
| Surface | Change | Existing tests |
|---|---|---|
| `scrubberMarks` / `scrubber().marks` | marks may carry `color` | `scrubber.test.ts` `F038_AC3_marksAndOffsetsMirror` and `scrubber.spec.ts` compare kind, page, x: unaffected |
| `page-indicator`, `indicator-page` test ids | reused by the bar in Margin | `e2e/helpers/navigation.ts`, `scrubber.ts`: Classic unchanged |
| `PageArrows`, `Scrubber`, `GoToPage`, `BackButton`, `RibbonButton` | optional props; Classic output unchanged | `navigation`, `scrubber`, `back-after-jump`, `bookmarks`, `fullscreen` specs |
| Reading area in Margin | full width | `margin-look.spec.ts` `F058_AC7_nothingMoves` compares Margin's indicator row, panel and page boxes with Classic's: **this now differs by design**. The tester narrows that test to the toolbar boxes and names it in the report |
| Notices, OCR chip position | CSS, only while the bar exists | `notices.spec.ts` (Classic): unaffected |

Start-up behaviour, fakes and the input map: unchanged.

## 9. Accepted gaps
- OCR chip offset above the bar: the chip could overlap the bar (click-through).
- One-page book: a layout flaw around the disabled arrows or the empty track.
- 640 px window with Back, a long printed label and a panel: the bar's right end clips or is covered; keys work.
- Sepia and Dark bar in e2e: a wrong-looking colour; marks are unit tested.
- Book without chapters, or before the first: an empty gap instead of the track taking it.
- Cross-page or rotated-page highlight order in the track: a mark in the second highlight's colour until geometry loads.
- Reduced motion in fullscreen: a fade that should not show (F-041's rule, unchanged).
- Single-page mode, lone cover, mixed sizes, zoom and panning with the bar: a wrong fit until resize or reopen.
- Panel open in Margin: the bar could reach under the panel; closing it restores.

## Gaps for the QA team
- Fullscreen in Margin: a message stays 64 px above the bottom while the bar is hidden.
