---
id: F-059
title: Bottom bar
release: v0.12
status: done (review)
depends_on: [F-004, F-006, F-037, F-038, F-039, F-040, F-041, F-058]
---

## User story
As a reader, I want everything about "where am I and where can I go" on one bar under the pages, always
there, so that the pages get the full width and nothing slides in at the edge of my sight while I read.

Learner, 2026-12-25: "Yes I'm good with the UI design." Step 2 of 11
(`docs/design/margin/plan.md`). In the Margin look only; Classic and Japanese are unchanged.

## Build order and shared files
- After F-058 and after F-041 is in `main` (this feature converts F-041's fullscreen rule for the bar).
- May run beside **F-060** (Library). Shared: `styles.css` only; each feature adds one block of its
  own at the end. Never beside a feature that changes `features/book-spread/book-view.tsx`.
- Files (the planner confirms): `features/navigation/*` (`navigation.tsx`, `page-arrows.tsx`,
  `page-indicator.tsx`, `back-button.tsx`, `go-to-page.tsx`, `scrubber.tsx`), `lib/scrubber.ts` (a
  mark carries no colour today), `features/book-spread/book-view.tsx` (the 80 px arrow strips,
  `left-20 right-20`), `features/bookmarks/ribbon-button.tsx`, `features/notices/notice-stack.tsx`,
  `features/ocr/ocr-chip.tsx`, `styles.css`.
- **Fullscreen needs no new rule** (spec review 2026-12-25, read at F-041's `cac3f61`):
  `controlsShown` in `lib/fullscreen.ts` does not depend on the look, and its `indicator` control
  already does what AC-6 asks. The change is in the markup: in Margin the arrows are part of the
  `data-overlay="indicator"` element and carry **no** `data-overlay="arrowStart"` or `"arrowEnd"`
  (else CSS hides them on their own and a focused arrow would not show the bar). In `book-view.tsx`
  the Margin reading area outside fullscreen ends above the bar; fullscreen keeps F-041's full
  window. Build on F-041 as merged, with its fix for a clicked control that keeps the focus.
- Design sources: `docs/design/margin/screens.md` part 1, `reading.md` ("Back after a jump",
  "Scrubber"), `buttons.md`. Drawings to open: `DetailReading`, `DetailTools`, `DetailSepiaRtl`.

## Scope
In (Margin look):
- A 48 px paper-coloured bar across the bottom of the reading view, drawn at rest
- On it, from the reading-start end: page arrow, `Back to page N` (only with a target), the chapter
  line, the track with its marks, the bookmark ribbon, the page numbers, page arrow
- Highlight marks in the colour of their highlight; chapter and bookmark marks in ink
- Go to page, and `Set printed page number…` (F-040), opening upward from the page numbers
- The side arrow strips are gone; the pages use that width
- Messages and the OCR chip sit above the bar
- Fullscreen (F-041): the bar is what steps back and returns at the bottom edge
Out (comes in the named feature; not backlog):
- The book's title on the bar: F-061, when the toolbar goes
- The rail, the View menu, the panels' side: F-061, F-063
- Margins beside the pages: F-065
- Any change to what a key does, to the jump history, the chapter rule or the page labels

## Acceptance criteria
- AC-1 (always there): Given `outline.pdf` open in Margin at page 2 in a 1280 x 800 window, with the
  pointer in the middle of the page and nothing focused, then a bar 48 px high spans the bottom of
  the reading view in the paper colour, and on it are visible, from left to right: the
  previous-page arrow, the chapter line (the chapter's title and what is left, with today's words:
  `Preface · ends here`), the track, the bookmark ribbon, the page numbers, the next-page arrow. No
  arrow is drawn beside the pages, the reading area is as wide as the window, and the spread has
  F-006's fit size for the area above the bar.
  (Changed by F-067, 2026-12-26: in a window under 900 px the bar's gaps are 8 px, 12 px from 900
  px on; with `Back to page N` shown the track gives way down to 64 px. Every control stays inside
  a 640 px window.)
- AC-2 (reading direction): Given `rtl.pdf` open in Margin, then the arrow at the left end of the bar
  goes to the next page and the one at the right end to the previous page, `Back to page N` sits at
  the right end, and the track counts from the right. `ArrowLeft`, `ArrowRight`, `PageDown`, `Space`
  and the wheel do what F-004's input map says in both directions.
- AC-3 (marks in colour): Given `highlight-text.pdf` with one yellow highlight on page 2 and one
  blue on page 3, then the track shows a mark at each page in that highlight's mark colour for the
  theme (table under UI). A page with several highlights shows one mark, in the colour of its first
  highlight in F-047's page order. Chapter and bookmark marks are ink (Dark: `#FFFFFF`). Every mark
  colour is at least 3:1 on the bar's colour in Light, Sepia and Dark.
- AC-4 (go to page and Back): Given `DeepWork.pdf` open in Margin, when I click the page numbers or
  press `Ctrl+G`, then go-to-page opens above the bar, anchored to the numbers and inside the window,
  with `Set printed page number…` in it; entering "120" and `Enter` shows the spread with page 120;
  `Escape` closes it and focus returns to the page numbers. Given `outline.pdf` in Margin, when I
  jump from page 2 to a chapter through Contents, then `Back to page i` (page 2's label) is on the
  bar at the reading-start end, 36 px high; a click or `Alt+Left` returns to page 2, and the button
  goes when no target is left.
- AC-5 (the track at rest and in use): Given Margin, then the track's line is drawn at rest in the
  muted colour and its marks keep AC-3's colours at all times; hovering or focusing the track shows
  F-038's label (chapter and page) above the bar (focus alone shows the current page's label, in
  Margin only; Classic shows it on hover or after an arrow key, unchanged; plan decision 2); F-038's keyboard steps and click-to-jump work as
  in Classic.
- AC-6 (fullscreen): Given `outline.pdf` in fullscreen in Margin with the pointer in the middle and
  focus on the page, then after 1,500 ms the bar is not visible (`opacity: 0`, `pointer-events: none`,
  still in the page) and the pages' boxes do not change when it goes or returns. When the pointer
  moves to 10 px above the bottom edge, the bar with its arrows is visible within 200 ms. `Tab`
  shows it, as F-041 AC-3 says for the indicator row, also when the focus lands on an arrow.
- AC-7 (above the bar): Given Margin and a book open, when a message is shown (the test's `pushStorageNotice`; changed 2026-12-25, plan decision 1: there is no `showNotice` hook),
  then its lower edge is 16 px above the bar and it does not cover the bar. In a 900 px wide window
  the arrows and the page numbers stay fully visible and the chapter line is the first to shorten,
  with an ellipsis (tested with a long text put into the title: no fixture has a long chapter
  title; plan decision 3).

## Data and interfaces
- No saved data, no IPC, no new setting.
- `lib/scrubber.ts`: a highlight `Mark` gains its colour name; pure, unit-tested. Highlights are
  passed in F-047's page order; when two marks fall in one pixel column the lowest page's colour
  wins (today's one-mark-a-column rule).
- The input map (F-004) is unchanged: no key gains or loses a meaning.

## UI
(Changed by F-061, 2026-12-25: the book's title stands on the bar before the chapter line and is the page's `h1`. In a narrow window the title shortens first, the chapter line second: this replaces AC-7's "the chapter line is the first to shorten". The bar starts right of the 56 px rail; in fullscreen it spans the window and the rail ends above it.)

Follows `docs/design/margin/` and the `ui-design` skill's Margin part. Arrows 44 px (rail, arrows and
a screen's one main action are the only 44 px controls); everything else on the bar 36 px; numbers in
the Mono font.

Mark colours (`agreed-base.md`, "Shared rules"); they are drawn only on a paper-coloured surface:

| Highlight | Light and Sepia | Dark |
|---|---|---|
| Yellow | `#A37A00` | `#F2C200` |
| Pink | `#D93F7C` | `#FF6FA8` |
| Blue | `#2A7FD0` | `#5AAEFF` |
| Mint | `#178A63` | `#3FD0A0` |
| Lavender | `#8A5CF0` | `#A98BFF` |

States: while a book loads the bar is not drawn (as the indicator row today). A book without chapters:
no chapter line and no chapter marks, the track takes the space; before a book's first chapter the
same (page 1 of `outline.pdf`). A page that fails to render: the bar
is unchanged.

## Edge cases
- One-page books (`one-page.pdf`): both arrows disabled (grey on grey), the track has no length to
  step; nothing overlaps.
- Single-page mode under 900 px, mixed page sizes, a lone cover: the bar is the same; only the fit
  size above it changes.
- Zoomed in with panning (F-006): the bar stays fixed; the pages scroll under nothing (the bar is not
  an overlay outside fullscreen).
- A panel open on the right (until F-063): the bar spans the reading view only, not the panel.
  Under 900 px, where a panel lies over the page, it may cover the bar's right end until F-063; the
  keys still work.
- The OCR chip sits above the bar (in scope, a CSS offset). Not tested by e2e: it is looked at in
  the click-through and proposed as an accepted gap (starting the OCR engine to check one offset
  costs more than the glitch).
- Library over a book: the bar is hidden with the reading view, as the indicator row today.
- Very long chapter titles and printed labels such as "xxviii": the chapter line shortens first.
- Reduced motion: the bar appears and disappears in fullscreen without a fade (F-041 AC-8).

## Test plan
Lighter rule: one test per AC in one new spec file (`e2e/margin-bar.spec.ts`); rare cases go to the
plan's "Accepted gaps". The Classic navigation, scrubber, back-after-jump, bookmarks and fullscreen
tests stay unedited. One F-058 test changes: `F058_AC7_nothingMoves` compared Margin's indicator row
and page boxes with Classic's, which now differ by design; the tester narrows it for Margin only
(plan decision 4).

| AC | Test type (unit / e2e / manual) | Fixture from test-fixtures/FIXTURES.md |
|---|---|---|
| AC-1 | e2e (bar box and order, chapter line, no side arrows, fit size) | `outline.pdf` |
| AC-2 | e2e (arrow meaning, Back's end, keys) | `rtl.pdf` |
| AC-3 | unit (mark colour, several highlights on a page, one pixel column; contrast table, three themes) + e2e (two marks, Light) | `highlight-text.pdf` |
| AC-4 | e2e (go to page; Back with its label) | `DeepWork.pdf` (as F-004 AC-5), `outline.pdf` |
| AC-5 | e2e (at rest, label on focus, one keyboard step) | `outline.pdf` |
| AC-6 | e2e (hidden after 1,500 ms, bottom zone, `Tab` on an arrow, page boxes) | `outline.pdf` |
| AC-7 | e2e (message position; 900 px) | `outline.pdf` |

Light only in e2e; the unit token table covers Sepia and Dark. The Classic layout is proven by the
existing suite and is not checked again here.

Regression case: AC-1's test.

## Gate 2 (2026-12-25)
Product acceptance **Accept**, product-owner agent (`docs/reviews/po-decisions-margin.md`, "F-059
Gate 2"). The merge is the main session's, once this feature's specs and the regression suite pass
again on the branch with F-060 merged in. No full e2e during the migration (plan rule 3).
- The plan's four readings were decided before the build and hold as built (`pushStorageNotice`;
  focus alone shows the track's label in Margin; the long title put in by the test;
  `F058_AC7_nothingMoves` narrowed by the tester for Margin only).
- The plan's nine "Accepted gaps" are in `docs/accepted-gaps.md`; its one "Gap for the QA team" is
  a backlog line `→ QA team`.
- Specs brought up to date ("changed by F-059, 2026-12-25"): F-003, F-004, F-037, F-038, F-039,
  F-041, F-058.

## Open questions
None. Closed on 2026-12-25 (`docs/reviews/po-decisions-margin.md`, R8 to R15): one mark a page, in
the first highlight's colour; F-041's rule is used as it is; the title stays in the toolbar until
F-061.

## Changed by F-063 (2026-12-26)
With a Margin panel open the bar starts right of the panel; under 900 px the panel covers the bar's left end while open.
