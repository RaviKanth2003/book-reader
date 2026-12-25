# Plan: F-038 Page scrubber

2026-12-23. Spec: `docs/features/F-038-page-scrubber.md` (ready). Release v0.9 (no `docs/releases/`
file for it; `docs/reviews/po-decisions-v0.9.md` holds its decisions). Paths without a prefix are
under `src/renderer/src/`.

## Spec problems (closed 2026-12-23: the product-owner accepted all three proposals, 35427f0)

1. **More existing tests change than the spec lists.** AC-1 changes the indicator text of every book
   with chapters. "Specs and files updated at Gate 2" names only two F-013 tests. Also affected:
   - `e2e/page-offset.spec.ts` `F040_AC5_booksWithLabelsIgnoreOffset`: `'1–2 (4–5 of 8)'` on
     `outline.pdf` at page 4. New expected text: `'Part One · 2 pages left · 1–2 (4–5 of 8)'`.
     The three `'Cover (1 of 8)'` checks stay.
   - `e2e/navigation.spec.ts` `F004_AC6_goToLabelsAndIndicator_bothDirections` (Effective Java,
     22 outline entries) and, if its page 1 is a chapter, `F004_AC6_labelEdgeCases` (Java SE 17).
     Proposal: for these real books assert the same strings, byte for byte, on the page part
     (`data-testid="indicator-page"`), through a new helper `expectPageText`. `expectIndicator`
     itself doesn't change. The chapter part is proven by F-038's own tests.
2. "The shown spread's first page (`currentPage`, D16)": in the built code `currentPage` can be the
   second page of the spread (go-to `xii` gives 13, spread 12–13). Proposal: the chapter uses the
   spread's lowest page; the position mark and `aria-valuenow` use `currentPage`, as AC-3 says.
3. The spec doesn't say what `→` / `←` do with no further chapter start in that direction.
   Proposal (planned): the preview stays where it is.

## 1. Summary

In a book with chapters the page indicator reads `<chapter> · <pages left> · <pages>`. A thin slider
along the bottom of the indicator row shows the position, chapter ticks and highlight dots, previews
a page on hover, drag or arrow keys, and jumps once (release or `Enter`) through F-037's
`jumpToPage(page, 'scrubber')`. Renderer only; nothing saved; no new token.

## 2. Files

| File | Change |
|---|---|
| `lib/scrubber.ts` (+ `.test.ts`) | New. Every rule: chapters, texts, px/page maths, marks, keyboard step, jump target |
| `lib/scrubber-palette.test.ts` | New. AC-7 contrast over the 6 token blocks (`parseTokenBlocks`, `contrastRatio`) |
| `features/navigation/scrubber.tsx` | New. The slider: drawing, hover, drag, keys, label |
| `features/navigation/scrubber-hook.ts` | New. Publishes the reader function for `scrubber()` |
| `features/navigation/navigation.tsx` | Requests the outline, derives chapters, passes parts to the indicator and `Scrubber` |
| `features/navigation/page-indicator.tsx` | Three-part text, `title`, slot and pointer enter/leave on the row |
| `features/ocr/ocr-chip.tsx` | `z-10` on its wrapper, so the now hoverable row can't cover it |
| `src/shared/e2e.ts`, `features/open-book/test-hook.ts`, `main.tsx` | `scrubber()` hook |
| `e2e/scrubber.spec.ts`, `e2e/helpers/scrubber.ts` | New (tester) |
| `e2e/contents-panel.spec.ts`, `page-offset.spec.ts`, `navigation.spec.ts`, `helpers/navigation.ts` | Updates (spec and problem 1) |
| `docs/features/F-004-navigation.md`, `F-013-table-of-contents.md` | Gate 2 rows the spec lists (not the builder's) |

No `src/main`, `src/preload` or `styles.css` change.

## 3. Interfaces

```ts
// lib/scrubber.ts (imports types only: OutlineEntry, Spread, ReadingDirection, NavKey)
export interface Chapter { title: string; page: number; end: number }
export interface MarkSource { kind: 'chapter' | 'highlight' | string; page: number }
export interface Mark { kind: string; page: number; x: number }
export type PreviewKey = 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End'

export function chapterList(outline: OutlineEntry[], pageCount: number): Chapter[]
export function chapterAt(chapters: readonly Chapter[], page: number): Chapter | null
/** '2 pages left' | '1 page left' | 'ends here' */
export function progressText(chapter: Chapter, lastShownPage: number): string
export function chapterProgressParts(chapters: readonly Chapter[], spread: Spread, pageCount: number,
  labels: readonly string[] | null): { title: string | null; progress: string | null; pages: string }
export function chapterProgressText(chapters: readonly Chapter[], spread: Spread, pageCount: number,
  labels: readonly string[] | null): string
/** Hover/preview label of one page: chapter title (or null) and formatIndicator of that page. */
export function scrubberLabel(chapters: readonly Chapter[], page: number, pageCount: number,
  labels: readonly string[] | null): { title: string | null; pages: string }
export function pageAtOffset(x: number, trackWidth: number, pageCount: number,
  direction: ReadingDirection): number
export function offsetOfPage(page: number, trackWidth: number, pageCount: number,
  direction: ReadingDirection): number
export function scrubberMarks(sources: readonly MarkSource[], trackWidth: number, pageCount: number,
  direction: ReadingDirection): Mark[]
export function stepPreview(from: number, key: PreviewKey, chapters: readonly Chapter[],
  pageCount: number, direction: ReadingDirection): number
/** null = the page is already on screen: no jump, no history entry. */
export function scrubTarget(page: number, shownPages: readonly number[]): number | null
/** The keys the focused bar keeps (no modifiers); null = leave it to the global handler. */
export function decideScrubberKey(e: NavKey, ctx: { modalOpen: boolean; hasPreview: boolean }):
  PreviewKey | 'Enter' | 'Escape' | null

// features/navigation/scrubber.tsx
export interface ScrubberProps {
  chapters: readonly Chapter[]; pageCount: number; currentPage: number
  shownPages: readonly number[]; labels: readonly string[] | null
  direction: ReadingDirection; valueText: string; rowHovered: boolean
}

// features/navigation/scrubber-hook.ts
export interface ScrubberSnapshot {
  visible: boolean; trackBox: HookBox | null
  marks: { kind: string; page: number; x: number }[]; position: number
  preview: { page: number; label: string } | null
}
export function publishScrubber(read: (() => ScrubberSnapshot) | null): void
export function scrubberSnapshot(): ScrubberSnapshot // none published: hidden, null, [], 0, null
```

Rules that are easy to get wrong:

- **`chapterList`:** walk the tree level by level (children of every entry, whatever its target).
  Take the first level with at least 2 `page` entries; none = `[]`. Stable sort by page, keep the
  first per page. `end` = next page − 1, or `pageCount`.
- **`chapterProgressText`:** `[title, progress, pages]` without nulls, joined with `' · '`. The
  chapter is `chapterAt(min(spread.pages))`; progress uses `end − max(spread.pages)`.
- **`scrubberMarks`:** one mark per kind per `floor(x)` column, lowest page wins. `trackWidth <= 0`
  gives `[]`, and `pageAtOffset` gives 1.
- **`stepPreview`:** forward is `→` in ltr, `←` in rtl. Chapters: next start `> from`, or previous
  start `< from`, else `from`. None: `max(1, round(pageCount * 0.05))`, clamped. `Home` = 1,
  `End` = `pageCount`, in both directions.
- **`decideScrubberKey`:** null when `modalOpen`, with any of Ctrl/Alt/Shift/Meta, or `Escape` with
  no preview.

## 4. Steps

1. **`lib/scrubber.ts` and both unit test files** (AC-1, 3, 4, 5, 7 logic). Check: `npm test`.
2. **Chapters and indicator** (AC-1, 2, 6).
   - `Navigation`: an effect on `[doc]` calls `requestOutline(doc)` only when
     `contentsStore.getState().document !== doc`. Without the guard a remount would retry a failed
     read, which the spec forbids. Read the entries with
     `useContents(s => s.document === doc && s.status === 'ok' ? s.entries : EMPTY)`.
   - `PageIndicator` takes the parts. The pill holds one inner `flex min-w-0 whitespace-pre` span:
     title (`min-w-0 truncate`), ` · progress · ` (`shrink-0`), page part (`shrink-0`,
     `data-testid="indicator-page"`). Its `textContent` must equal `chapterProgressText`. The button
     gets `min-w-0`; Back stays `shrink-0`. `title`: `<chapter> — Go to page (Ctrl+G)` or as today.
3. **The bar: drawing and visibility** (AC-3, 6, 7).
   - Render only when `spreads.length > 1` and the Library isn't shown (`Navigation` already covers
     no book and loading). Put it in the indicator row, **after** the pill in the DOM (Tab order);
     the pill stays above it (`relative z-10`). The row gets `pointer-events-auto` and reports
     pointer enter/leave, so moving over the pill doesn't count as leaving.
   - Visible = row hovered, dragging or focused; otherwise hidden after 1,500 ms. Hidden is
     `opacity-0` (still focusable). Fade with `motion-safe:transition-opacity motion-safe:duration-150`
     (the global reduced-motion rule forces `transition-property: opacity`, so set no duration
     outside `motion-safe`).
   - Pointer area: bottom 12 px. Keep the track's centre 6 px above the bottom, so 8 px thickness
     and 12 px ticks fit. Focus ring with a negative outline offset (the row touches the window edge).
   - Track width from `useElementSize`. Highlight dots from `highlightsStore` `highlights[].page`.
     Publish the snapshot; `trackBox` is measured when the hook is called.
4. **Pointer** (AC-4). State is local to `Scrubber`: nothing in a store changes before release.
   - `pointerdown` (button 0, not `modalOpen`): `preventDefault` (the bar takes no focus, so arrows
     keep turning pages), `setPointerCapture`, start the drag. Move and hover set the preview.
   - While dragging, add a **capture-phase** `window` keydown listener: `Escape` =
     `preventDefault` + `stopImmediatePropagation` + cancel. Also cancel on `resize`,
     `pointercancel`, `modalOpen`, and unmount.
   - `pointerup` while still dragging: `scrubTarget(pageAtOffset(x…), shownPages)`; non-null →
     `jumpToPage(page, 'scrubber')`.
5. **Keyboard and ARIA** (AC-5). React `onKeyDown` on the slider: when `decideScrubberKey` returns a
   key, `preventDefault` **and** `stopPropagation` (so the window handlers never see it). Preview
   starts from `preview ?? currentPage`. `Enter` with no preview is consumed and does nothing.
   `blur` drops the preview. Attributes as in the spec's UI and AC-5; `aria-valuetext` is the
   indicator text.
6. **Looks** (AC-7): only the tokens AC-7 names; `ocr-chip.tsx` `z-10`. Then `typecheck`, `lint`,
   `test`, the e2e specs below, `check-ac -- F-038`.

## 5. Tests

Unit, `lib/scrubber.test.ts`:

| Name | Asserts |
|---|---|
| `F038_AC1_chaptersAndProgressText` | outline.pdf shape (2–3, 4–7, 8–8); one root level; out-of-order and same-page; no level with 2; the AC-1 strings, `1 page left` |
| `F038_AC3_marksAndOffsetsMirror` | `(p − 0.5)/n`, rtl mirror, one mark per kind per column |
| `F038_AC4_pageAtOffsetAndTarget` | both directions, clamping outside the track, zero width; `scrubTarget` null on a shown page |
| `F038_AC5_stepPreviewAndKeys` | both directions, chapters, no further chapter, 12 of 239, Home/End; `decideScrubberKey` with modal, modifiers, Escape |

Unit, `lib/scrubber-palette.test.ts`: `F038_AC7_contrastPairsInEveryThemeAndLook` (7 pairs at ≥ 3,
label text at ≥ 4.5, 6 blocks: base theme overlaid with the Japanese block).

E2e, `e2e/scrubber.spec.ts`:

| Name | Fixture | Asserts |
|---|---|---|
| `F038_AC1_indicatorPerSpread` | outline.pdf, buffalo, java precisely | AC-1 strings (two-page, single-page), unchanged book (buffalo; java precisely only on pages 1-3, a chapter part from page 4), click opens go-to |
| `F038_AC2_smallWindowNeverCutsPagePart` | Build API, outline.pdf | 640×480, every chapter start, with and without Back: boxes, one line, `scrollWidth`, `title`, toolbar one row |
| `F038_AC3_marksShownMirroredAndRemoved` | outline.pdf | hover within 200 ms, marks and position ±1 px, RTL, delete highlight, hide after 1,500 ms |
| `F038_AC3_noBarWithoutUse` | one-page.pdf, outline.pdf | no book, Library open, one spread (loading is covered by `Navigation` not rendering) |
| `F038_AC4_dragJumpsOnceOnRelease` (both directions) | Atomic Habits | 40 steps: label, page 20, `renderedPages()`; release; history `[20]`; Back |
| `F038_AC4_escapeCancelsDrag` | Atomic Habits | Escape with a panel open: nothing moves, panel stays; resize during a drag also cancels |
| `F038_AC4_clickAndShownSpread` | Atomic Habits | click on page 200's slot; release on a shown page adds no history |
| `F038_AC5_tabSliderAndPreview` | outline.pdf, buffalo | Tab from pill, ring, ARIA, `→`, `Home`, `End`, `Enter`, Escape twice, 12-page step, blur drops |
| `F038_AC5_rtlArrowKeys` | outline.pdf | `←` forward, `→` back |
| `F038_AC5_otherKeysGlobalAndModalBlocks` | outline.pdf, links.pdf | `PageDown`, `Space`; no input with `setModalOpen(true)` and with the link question |
| `F038_AC6_outlineFailsOnceThenContentsRetries` | outline.pdf | plain indicator, no ticks, jumps, no toast, 1 log line; Contents fills both |
| `F038_AC6_outlineFailsTwiceOrLate` | outline.pdf | error state, 2 log lines; delayed outline changes only the chapter part |
| `F038_AC6_highlightsLoadFails` | highlight-text.pdf | no dots, bar works |
| `F038_AC7_reducedMotionAndManyPages` | outline.pdf, javabook | no transition; one mark per kind per column; 40-step drag, no render |

Updates to existing tests: the two F-013 tests exactly as the spec writes them; problem 1's three.

**E2e specs to run:** `scrubber`, `contents-panel`, `page-offset`, `navigation`, `back-after-jump`,
`ocr`.

## 6. Dependencies

None.

## 7. Risks and unknowns

- **Contrast (spike):** `--accent` on `--border` and `--text-muted` on `--border` must reach 3:1 in
  all 6 blocks, with no token change allowed (F-033 AC-4). Compute before building.
- The indicator row now takes pointer events. The OCR chip can reach into it (step 3's `z-10`).
  Wheel paging is a `window` listener, so it is unaffected.
- The pill's accessible name now holds a chapter title. Contents helpers are scoped to the panel
  (`contents-row`), so they don't clash; new tests should stay scoped or exact.
- During a keyboard preview `aria-valuenow`/`valuetext` stay on the current page (AC-5's values);
  the label is visual only.

## 8. Shared surfaces

| Surface | Change | Existing tests that rely on it |
|---|---|---|
| Indicator text and `title` | Chapter part added | Problem 1's tests. `back-after-jump.spec.ts` compares the pill's box (wider now; must still not overlap). `reopen`, `smooth-paging`, `zoom-input` check visibility only |
| Outline read time | At book open, not at Contents open | `contents-panel.spec.ts` `F013_AC3_shimmerAfter300msAndNoBook`, `F013_AC4_unreadableOutlineShowsErrorAndLogsName` |
| Test hook | New `scrubber()` | None |
| Indicator row | Pointer events; one more Tab stop after the pill | `navigation.spec.ts` (Tab reaches both arrows, 15 presses), `back-after-jump.spec.ts` (Tab to Back, 40): both still within their limits |
| Input map | Bar keeps `←` `→` `Home` `End` `Enter` `Escape` only while focused | None |
| Helpers | `helpers/navigation.ts` gains `expectPageText` | None |

Backlog: no item is tagged `→ F-038`.
