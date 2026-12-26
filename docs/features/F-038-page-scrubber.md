---
id: F-038
title: Page scrubber
release: v0.9
status: done (review)
depends_on: [F-003, F-004, F-007, F-010, F-013, F-024, F-032, F-033, F-037, F-040]
---

Drafted 2026-12-20 from ideas 1 and 4 of `docs/reviews/feature-ideas-2026-11-29.md` (idea 4,
"Chapter progress in the page indicator", is folded in).
Gate 1: decided by Fable (product-owner agent) in the learner's place on 2026-12-20; the learner
answered the Questions with "accept all" (`docs/reviews/po-decisions-v0.9.md`).
Changed 2026-12-23 after the plan and the failing tests (Decisions 10 to 13, same decisions file):
`java precisely.pdf` has chapters; the spread's lowest page decides the chapter; an arrow key with
no further chapter leaves the preview; three more older tests are listed.
Gate 2 (2026-12-25): **Accept**, merged as `8f8ca0d` (`docs/reviews/po-decisions-v0.9.md`,
"F-038 Gate 2"). The spec below reads as built: see Decision 14.

## User story
As a reader of long books (100 to 1,300+ pages), I want a bar that shows the whole book with my
place, the chapters and my highlights, and a page indicator that tells me how much of the chapter is
left, so that I keep the feeling of where I am in the book and can move far in one gesture
(product spec §1: "I lose the feeling of ... where I am in the book"; learner request 2026-12-20,
v0.9 "Find my way").

## Build order / shared files
- **v0.9 build order, one team, one after the other: F-040 → F-037 → F-038 → F-039.** F-038 is
  third and is built alone on `features/navigation/navigation.tsx`, the indicator row and
  `lib/input-map.ts`.
- **After F-037 (Back after a jump).** A scrub that moves the reader is **one jump**: F-038 calls
  F-037's `jumpToPage(page, 'scrubber')` (the function go-to-page and Contents use), so F-037's
  history gets one entry per scrub, never one per pointer move. The page does not move during a
  drag, so the page current at release is the origin.
- **After F-040 (Page number offset).** Every page name on the bar and in the indicator is built by
  the existing `formatIndicator` in `lib/page-labels.ts` from the labels of F-040's
  `usePageLabels(doc)`, so the bar follows the page offset. F-038 adds no label loading and never
  calls `loadPageLabels`.
- **Before F-039 (Bookmarks).** The bar draws marks from one list of `{ kind, page }` (below). F-038
  ships with the kinds `chapter` and `highlight` and doesn't know about bookmarks. F-039, built
  next, adds the kind `bookmark` (a small flag above the track, its own shape): one more source for
  `scrubberMarks`, the drawing and its test (F-039 AC-8). Shared files: `lib/scrubber.ts`, the bar
  component and the test hook's `scrubber()`. (Changed by F-039, 2026-12-25: built. The bar now
  also draws a `bookmark` mark per bookmarked page: an 8 × 8 px `--accent` square standing on the
  track, above the pill, with the contrast pair `--accent` / `--bg` in this feature's contrast
  unit test.)
- **F-013:** F-038 asks for the outline when a book opens, through F-013's existing
  `requestOutline(doc)` (one load per book, shared with the Contents panel; not read twice). The
  test hooks `failNextOutline` and `setOutlineDelay` stay one-shot and unchanged, and Contents still
  tries a failed read again when it opens. See "Specs and files updated at Gate 2" for the two
  F-013 e2e tests this moves.
- F-038 adds **no CSS token** (F-033 AC-4 pins the token set of each Japanese block).
- No new dependency, no saved data, no IPC, nothing in `src/main`.

## Scope
In:
- **Chapter progress in the page indicator** (idea 4): when the book has chapters (rule below), the
  indicator starts with the current chapter and what is left of it: `Part One · 2 pages left ·
  1–2 (4–5 of 8)`
- **The scrubber** (idea 1): a thin bar along the bottom of the reading area, in F-004's indicator
  row, shown on hover or keyboard focus. It shows the whole book as one line: my position, a tick per
  chapter, a dot per page with highlights. Hovering shows a label (chapter and page); a click or a
  drag jumps there **once, on release**
- Keyboard access: the bar is a focusable slider (`Tab`), with preview keys and `Enter` to jump
- Both reading directions: in a right-to-left book the bar runs right to left (page 1 at the right)
- One generic marks list so F-039 can add bookmark marks later

Out:
- Jumping while dragging, or after a pause in the drag: only release (or `Enter`) jumps (Decisions 2)
- Page thumbnails or a page preview image on hover: that renders pages (F-024/F-032 cost); "link
  peek" in v0.10 is the place for page previews
- A setting to hide the bar or the chapter progress (Decisions 6)
- Reading time estimates ("12 minutes left"): needs a reading-speed model
- Marks for search results (F-014) or OCR progress (F-019)
- Colouring highlight dots by highlight colour: one colour, `--text` (Decisions 7)
- A new global shortcut to focus the bar (reachable with `Tab`)
- The bar on the Library screen (D20: it hides with the other reading controls)

## Chapters (the rule both parts use)
- The outline is F-013's (`OutlineEntry[]`). Only entries with `target.kind === 'page'` count; `web`
  and `none` entries (broken, website) are skipped, and so are their places, but their children are
  still looked at.
- **Chapter level** = the shallowest outline level that has at least 2 page entries (a book whose
  outline is one root "Contents" entry uses the level below). No level with 2 → the book has no
  chapters.
- The chapters are the page entries of that level, sorted by page; for two on the same page the
  first in document order wins. Chapter *k* starts at its page and **ends** at the page before
  chapter *k+1* starts; the last chapter ends at the book's last page.
- The **current chapter** is the one holding the **lowest page number of the shown spread**, in both
  reading directions. It is not `currentPage`: `currentPage` (D16) can be either page of the spread
  (go-to `xii` in Effective Java gives 13, shown in spread 12–13), and the chapter must not change
  while the same two pages are shown. Pages before the first chapter have none. (The position mark
  and `aria-valuenow` do use `currentPage`: AC-3, AC-5.)
- **Pages left** = the chapter's end − the highest page number of the shown spread. 0 or less →
  `ends here`; 1 → `1 page left`; n → `n pages left`.
- The separator in every text below is ` · `: U+00B7 with one space on each side.
- Example, `outline.pdf` (top level: Preface → 2, Part One → 4, Broken entry, Website, Part Two →
  8): chapters Preface 2–3, Part One 4–7, Part Two 8–8.
- Example, `java precisely.pdf`: one root entry ("Table of Contents", page 3) with 24 page entries
  below it, the first on page 4. The root level has 1 page entry, so the chapter level is the one
  below: the book has chapters, the first starts on page 4, and pages 1–3 have none.

## Acceptance criteria
- AC-1 (chapter progress): Given `outline.pdf` in left-to-right, two-page mode, when [4, 5] is
  shown, then the indicator reads `Part One · 2 pages left · 1–2 (4–5 of 8)`; at [6, 7] it reads
  `Part One · ends here · 3–4 (6–7 of 8)`; at [2, 3] `Preface · ends here · i–ii (2–3 of 8)`; at [1]
  (before the first chapter) it reads `Cover (1 of 8)` exactly as before F-038. In single-page mode
  at page 4 it reads `Part One · 3 pages left · 1 (4 of 8)`. Given `buffalo-nationalism-1.pdf` (no
  outline), the indicator text equals `formatIndicator`'s, unchanged (`4–5 of 239` at [4, 5]). Given
  `java precisely.pdf` (one root entry, chapters on the level below, the first on page 4), at [1] and
  [2, 3] (before the first chapter) the indicator reads `1 of 119` and `2–3 of 119`; at [4, 5] it
  has a chapter part: the text ends with ` · 4–5 of 119` and its page part is `4–5 of 119`.
  Clicking the indicator still opens go-to-page (`Ctrl+G` unchanged).
- AC-2 (small window): Given `Build+Your+API+with+Spring.pdf` (69 outline entries) and `outline.pdf`,
  in a 640 × 480 window, on every chapter of the book (jumped to through go-to-page), then the
  indicator stays inside its row between the two 80 px arrow strips on one line; the page part
  (`formatIndicator`'s text) is never cut (its `scrollWidth` ≤ `clientWidth`); only the chapter title
  is shortened, with an ellipsis; the button's `title` holds the whole chapter title followed by
  ` — Go to page (Ctrl+G)`. The same holds with F-037's Back button shown beside the indicator
  (after one go-to jump): the button and the indicator do not overlap and the page part is still
  whole. The toolbar is unchanged (still one row, no clipped control).
  (Changed by F-067, 2026-12-26: on Margin's bar, in a window under 900 px the gaps are 8 px (12
  px from 900 px on), and with `Back to page N` shown the track gives way down to 64 px, so every
  control stays inside a 640 px window.)
- AC-3 (the bar and its marks): Given `outline.pdf` with highlights on pages 2 and 5 and a
  cross-page pair on 6–7 (added through the test hook), when the pointer enters the indicator row,
  then the bar is visible within 200 ms (at once with reduced motion), and `scrubber()` reports
  chapter ticks at pages 2, 4 and 8, highlight dots at pages 2, 5, 6 and 7, and the position mark at
  page `currentPage`; a mark for page p sits at `(p − 0.5) / pageCount` of the track width from the
  track's reading-start end (±1 px). Given the reading direction set to Right to left, then the same
  marks are mirrored (page 1's slot at the right end). Deleting the page-5 highlight removes its dot
  without a reload. When the pointer leaves the row and nothing is dragged, then the bar is hidden
  1,500 ms later. The bar is never shown with no book, while a book loads, with the Library open, or
  for a book with one spread (`one-page.pdf`).
  (Changed by F-067, 2026-12-26: the bar is always there while a book is open, also unused and
  while the book loads (F-059 AC-1, AC-5); the "no bar" states are gone.)
- AC-4 (drag: one jump on release, no renders on the way): Given `Atomic Habits by James
  Clear.pdf` at page 20 and the bar shown, when I press on the track at 10% and move the pointer in
  40 steps to 90%, then after every step the hover label names the chapter and page under the
  pointer (`<chapter> · <formatIndicator of that one page>`, or only the page part outside every
  chapter), `currentPage` is still 20 and `renderedPages()` equals the list from before the press.
  When I release, then `currentPage` is the page under the release point, the spread holding it is
  shown, and F-037's history holds exactly one new entry (Back returns to page 20 in one step). Given
  the same press and moves, when I press `Escape` before releasing, then nothing moves, no history
  entry is added, and that `Escape` is consumed (no panel, popup or book closes; the later release
  does nothing). Given a click (press and release with no move) on the slot of page 200, then the
  book jumps to page 200 as one jump. Given a release inside the shown spread's own pages, then
  nothing changes and no history entry is added.
- AC-5 (keyboard): Given `outline.pdf` at [2, 3], when I `Tab` from the page indicator, then the bar
  gets focus, is shown with the focus ring (`--focus-ring`) and has `role="slider"`,
  `aria-valuemin=1`, `aria-valuemax=8`, `aria-valuenow=2` and `aria-valuetext` equal to the
  indicator's text. When I press `→` (left-to-right book), then a preview moves to the next chapter
  start (page 4) and the label shows `Part One · 1 (4 of 8)` while the book stays at [2, 3]; with
  no further chapter start in that direction the preview stays where it is (`→` at 8, `←` at 2 or
  at 1: unchanged; no wrap, no step to the first or last page); `Home` and
  `End` preview pages 1 and 8; `Enter` jumps to the preview as one jump; `Escape` drops the preview
  (focus stays) and a second `Escape` goes to the global handler as today. In a right-to-left book
  `←` moves the preview forward and `→` back. Given `buffalo-nationalism-1.pdf` (no chapters), `→`
  moves the preview by 5% of the pages (12 pages), at least 1. With focus on the bar, `PageDown`,
  `Space` and every other key act as in F-004 (the bar keeps only `←`, `→`, `Home`, `End`, `Enter`,
  `Escape`); moving focus away drops the preview. While `modalOpen` or the link question is open
  (F-028 AC-5), the bar takes no input.
  (Changed by F-067, 2026-12-26: on Margin's bar the order is track, bookmark ribbon, page numbers
  (F-059 AC-1), so the track is reached with `Shift+Tab` twice from the page numbers, or with
  `Tab` from the chapter side.)
- AC-6 (missing or failing parts): Given the next outline read set to fail (`failNextOutline`, set
  before the book opens) and `outline.pdf` opened, then the indicator shows `formatIndicator`'s text,
  the bar has no chapter ticks but still shows the position and jumps, no toast or dialog appears
  and the log has exactly one line with `FormatError`. When I then open Contents, then it reads the
  outline again (F-013's rule, unchanged), shows its rows, and the indicator gains the chapter part
  and the bar its ticks with no reload. Given `failNextOutline` set before the book opens and set
  again before Contents is opened, then Contents shows F-013's error state, the indicator still
  shows `formatIndicator`'s text and the log has exactly two such lines. Given the outline delayed
  by 1,500 ms (`setOutlineDelay`, set before opening), the indicator shows `formatIndicator`'s text
  until the outline arrives and then the chapter part, with no other change. Given a highlights
  load that failed (`failNextHighlightsLoad`), then the bar shows no dots and works otherwise.
- AC-7 (looks, memory): Given each theme (Light, Sepia, Dark) with the normal and the Japanese look
  (F-033), then the bar uses only existing tokens: track `--border`; fill and position knob
  `--accent`, the knob with a `--surface` ring; chapter ticks `--text-muted`; highlight dots
  `--text` with a 1 px `--surface` ring; label text `--text` on `--surface-raised`. A unit test
  over the token values in `styles.css` (3 themes × 2 looks) proves at least 3:1 for each of these
  pairs: fill on track (`--accent` / `--border`), dot on track (`--text` / `--border`), dot on its
  ring (`--text` / `--surface`), ring on the fill (`--surface` / `--accent`), tick on track
  (`--text-muted` / `--border`), tick on the row's background (`--text-muted` / `--bg`), knob on
  its ring (`--accent` / `--surface`); and at least 4.5:1 for the label text (`--text` /
  `--surface-raised`). F-033's AC-4 test passes unchanged (no token added or changed). With
  `prefers-reduced-motion`, the bar shows and hides with no transition. Given `javabook.pdf` (1,313
  pages) and the bar shown, the bar draws at most one mark per kind per CSS pixel column of the track,
  and a 40-step drag across the whole bar starts no page render (`renderedPages()` unchanged until
  release).
  (Changed by F-067, 2026-12-26: one look; the three themes stand.)

## Data and interfaces
- **Saved data:** none. Nothing new in any saved file; no `schemaVersion` change.
- **Pure functions (`src/renderer/src/lib/scrubber.ts`, unit-tested, no DOM):**
  - `chapterList(outline: OutlineEntry[]): Chapter[]` with `Chapter = { title: string; page: number;
    end: number }` (the "Chapters" rule; `end` needs `pageCount`, so the signature also takes it)
  - `chapterAt(chapters, page): Chapter | null`
    (changed by F-048, 2026-12-25: `chapterList` and `chapterAt` have a second caller, the
    highlights panel, which groups its rows under chapter headers with them and adds no chapter rule
    of its own. It reads the outline this feature already asked for when the book opened: no second
    request per book. A change to the "Chapters" rule now changes the panel's headers too)
  - `chapterProgressText(chapters, spread, pageCount, labels): string` — the indicator text: the
    chapter part plus `formatIndicator`'s text, or `formatIndicator`'s text alone
  - `pageAtOffset(x, trackWidth, pageCount, direction): number` and
    `offsetOfPage(page, trackWidth, pageCount, direction): number` — mirror images in `rtl`; page =
    `clamp(floor(fraction × pageCount) + 1, 1, pageCount)` with the fraction measured from the
    reading-start end
  - `scrubberMarks(sources: { kind: 'chapter' | 'highlight' | string; page: number }[], trackWidth,
    pageCount, direction): Mark[]` — merges marks of one kind that fall into the same CSS pixel column
    (F-039 adds `'bookmark'` sources here)
  - `stepPreview(from, key, chapters, pageCount, direction): number` — the keyboard preview rule
    (next chapter start `> from` or previous start `< from`; none in that direction → `from`)
- **Indicator parts:** the page part (`formatIndicator`'s text) is its own element,
  `data-testid="indicator-page"`, so older tests can keep asserting it exactly.
- **Outline:** read through F-013's `requestOutline(doc)` when a book's spreads are ready; F-038 reads
  `contentsStore` (`status === 'ok'` → `entries`). A failed read is not retried by F-038 (Contents
  retries it, as today).
- **Highlight pages:** derived from the highlights store (`highlights[].page`, shown highlights only;
  `hiddenCount` ones are not drawn). A F-029 pair gives a dot on each of its two pages.
- **Jumps:** on release or `Enter`, F-038 calls F-037's `jumpToPage(page, 'scrubber')`; nothing
  else changes `currentPage`. During a drag F-038 changes no store that the render window (F-024) or
  the settled view (F-032) reads, so no page renders until release.
- **Test hook (test mode only):** `scrubber(): { visible: boolean; trackBox: HookBox | null; marks:
  { kind: string; page: number; x: number }[]; position: number; preview: { page: number; label:
  string } | null }` (x in CSS px from the track's left edge). Existing hooks used: `renderedPages()`,
  `setCurrentPage`, `getHighlights`, `addHighlightViaStore`, `setOutlineDelay`, `failNextOutline`,
  `failNextHighlightsLoad`, and F-037's history hook.
- **Logging:** none (a scrub is an ordinary jump; F-037 logs jumps if it logs them).
- **Input map (F-004 table, updated at Gate 2):** new rows: "Pointer on the scrubber track: press,
  drag, release → jump once on release to the page under the pointer; `Escape` during a drag cancels"
  and "Focused scrubber: `←` / `→` move the preview to the previous / next chapter start (no chapters:
  5% of the pages), following the reading direction, and with no further chapter start the preview stays; `Home` / `End` preview first / last page;
  `Enter` jumps; `Escape` drops the preview". The wheel over the bar keeps F-004's wheel rows. Checked:
  no clash with F-004, F-006, F-010, F-016, F-022, `docs/releases/v0.2.md`, F-035 (`S`), F-036 (`D`),
  F-037 (`Alt+Left`; the bar's plain `←` is a different row) and F-039 (`B`, `Ctrl+Shift+B`; with
  focus on the bar they act as everywhere, AC-5). A focused slider keeping its arrow keys is the
  same pattern as go-to-page's text input keeping typing keys.

## UI
- **Place:** F-004's indicator row (48 px, bottom of the reading area, between the 80 px arrow
  strips). The track runs the row's full width along its bottom: 4 px thick, 8 px while hovered,
  dragged or focused; its pointer area is the bottom 12 px of the row. The indicator pill stays
  centered above it and keeps its own clicks where the two overlap. The reading area does not change
  size (F-003's layout is untouched). **As built (Gate 2, Decision 14):** the row takes pointer
  events only while the bar is in it (a book with more than one spread, Library closed). With no
  bar the row lets the pointer through as before F-038: only the pill and the Back button take
  clicks. The page area ends above the row, so the row never covers a page.
- **Shown** while the pointer is in the indicator row, while dragging, and while the bar has focus;
  hidden 1,500 ms after the pointer leaves (a fade of 150 ms; none with reduced motion). Hidden it
  still takes `Tab` focus, which shows it.
  (changed by F-041, 2026-12-25: while a book is shown in fullscreen the whole indicator row
  follows F-041's rule: hidden, laid over the pages on `--surface` with a top `--border` line when
  it returns, so there the row does cover the bottom of a page. Both rules use the bottom 48 px
  and 1,500 ms, so the bar and the row come and go together; the bar's own rule is unchanged.)
  (changed by F-059, 2026-12-25: in the Margin look the track is part of the bottom bar and is
  always drawn, at rest in the muted colour; hover or keyboard focus shows the label above the
  bar. A highlight mark has its highlight's colour (one mark a page, the first highlight in
  F-047's page order; in one pixel column the lowest page wins); chapter and bookmark marks are
  ink. A `Mark` may carry a colour. Keys, click-to-jump and the chapter rule are unchanged; in
  fullscreen the whole bar follows F-041. Classic and Japanese are as above.)
- **Marks:** the part of the track before the position is filled with `--accent`; the position is a
  12 px round knob (`--accent`, 1 px `--surface` ring); chapter ticks are 2 px wide, 12 px tall
  vertical lines centred on the track (`--text-muted`), so they pass beyond it at both ends and stay
  visible over the filled part; highlight dots are 4 px circles centred on the track in **one
  colour, `--text`**, with a 1 px `--surface` ring (the ring keeps them visible on the filled part;
  `--coral` failed 3:1 on the track in Light and Sepia). Shapes differ, so colour is not the only
  cue (F-039's bookmark is a flag above the track).
- **Label:** while hovering or dragging (and for the keyboard preview) a small pill on
  `--surface-raised`, `--text-xs`, tabular numbers, above the track at the pointer (or preview) place,
  kept inside the row: `Part One · 1 (4 of 8)`. The chapter title is shortened with an ellipsis to fit;
  the page part never is.
- **Indicator:** `<chapter title> · <progress> · <formatIndicator text>`; the chapter title
  truncates first (CSS ellipsis), the page part never.
- **Accessibility:** `role="slider"`, `aria-label="Position in book"`, values as in AC-5,
  `aria-orientation="horizontal"`; the focus ring is always visible; `title` on the bar:
  `Position in book — drag or use the arrow keys`.
- No new screen, no new CSS token. Follows the `ui-design` skill (three themes, keyboard, reduced
  motion, contrast).

## Edge cases
- One-spread books (`one-page.pdf`): no bar; `two-pages.pdf` (two spreads): the bar works.
- Outline with only web or broken entries, or only one page entry per level: no chapters; indicator
  unchanged; bar without ticks.
- Outline entries out of page order, or several on one page: chapters are sorted by page, first in
  document order wins (Chapters rule); a chapter's end is never before its start.
- Very long chapter titles: truncated with an ellipsis in the indicator and the label; full in
  `title`.
- 1,300+ pages on a ~480 px track: several pages per pixel; a pointer px maps to one page by the
  formula; exact pages stay with go-to-page. Marks merge per pixel column (AC-7).
- Mixed page sizes, wide pages alone (`buffalo-nationalism-1.pdf`), single-page mode: the bar counts
  pages, not spreads; the target page's spread is derived (D16, D17).
- Zoomed in (F-006): the jump behaves like go-to-page's jump at that zoom.
- Window resized or another book opened during a drag: the drag is cancelled and nothing jumps.
- Pointer released outside the window: pointer capture still delivers the release; it jumps there
  (clamped to the track ends).
- Highlights hidden after a fingerprint mismatch (D4): no dots for them.
- Highlights read-only (newer `schemaVersion`): dots still shown.
- Right-to-left book: track, marks, label place, fill and arrow keys all mirror (AC-3, AC-5).
- Library open, settings or link question open: no bar input; the Library hides it (D20).

## Specs and files updated at Gate 2
Done on 2026-12-25 (F-004, F-013 and F-040 each carry a "changed by F-038" note). No spec-reviewer
pass was run for the older tests: the product owner read the diffs of the five tests against the
lines below (they match, none is weaker) and the code review found no weakened test in any round.
- `docs/features/F-004-navigation.md` "Input map": the two scrubber rows above (owner F-038).
- `e2e/contents-panel.spec.ts`, two tests change because the outline is now read when the book
  opens. The hooks stay one-shot; no product rule changes. The spec-reviewer confirms at Gate 2 that
  no check is weaker.
  - `F013_AC3_shimmerAfter300msAndNoBook`: **setup only.** `failNextOutline` is called before
    `openPath`, and the test waits for the one `FormatError` log line (the open-time read failed).
    Then, as today, `setOutlineDelay(1500)`, `recordFirstAppearance`, `openContents`: the panel's
    retry is the request that is measured. Every assertion stays byte for byte (`since >
    installedAt`, at least 295 ms, under 1,500 ms, 6 shimmer rows, then the rows).
  - `F013_AC4_unreadableOutlineShowsErrorAndLogsName`: `failNextOutline` is called before the book
    opens; the test expects exactly 1 `FormatError` line; `failNextOutline` is called again;
    Contents is opened. The error state, empty rows, `--danger` icon and "no title in the log"
    assertions are unchanged. The log count changes from exactly 1 to **exactly 2** (two failed
    reads, one line each), with the new "exactly 1" check before the panel opens. This is stricter
    than before (it proves one line per failed read and the retry), approved at Gate 1.
- Three older tests change because AC-1 puts a chapter part in front of the indicator text of every
  book with chapters (Decisions 12). No product rule of F-004 or F-040 changes: the page part is
  still `formatIndicator`'s text, byte for byte. The spec-reviewer confirms at Gate 2 that no check
  is weaker.
  - `e2e/page-offset.spec.ts` `F040_AC5_booksWithLabelsIgnoreOffset`: `outline.pdf` at page 4 now
    reads `Part One · 2 pages left · 1–2 (4–5 of 8)` (whole text asserted). The three
    `Cover (1 of 8)` checks are unchanged.
  - `e2e/navigation.spec.ts` `F004_AC6_goToLabelsAndIndicator_bothDirections` (Effective Java) and
    `F004_AC6_labelEdgeCases` (Java SE 17): the same strings are asserted exactly on the page part
    (`indicator-page`, helper `expectPageText`). The chapter part is proven by F-038's own tests
    on `outline.pdf`, not on real books whose titles the fixtures file doesn't record.
- `docs/features/F-004-navigation.md` "Indicator format" and AC-6: "the indicator reads exactly"
  becomes "the indicator's page part reads exactly", with a note that F-038 puts the chapter part
  in front in a book with chapters. `docs/features/F-040-page-number-offset.md` AC-5: the
  `outline.pdf` text at page 4 with its chapter part.
- `docs/features/F-013-table-of-contents.md`: AC-4 "one log line has the error name" becomes "each
  failed read writes one log line with the error name"; Test plan, AC-3/AC-4 rows: "the outline is
  read when the book opens (F-038); the tests fail that first read and measure the panel's retry".

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`chapterList`, `chapterAt`, `chapterProgressText` incl. one root level, out-of-order and same-page entries, a spread listed highest page first) + e2e (indicator text per spread, single-page mode; `java precisely.pdf` before and at its first chapter) | `outline.pdf`, `buffalo-nationalism-1.pdf`, `java precisely.pdf` |
| AC-2 | e2e (640 × 480 window, every chapter: box and `scrollWidth` checks, `title`) | `Build+Your+API+with+Spring.pdf`, `outline.pdf` |
| AC-3 | unit (`offsetOfPage`, `scrubberMarks` in both directions) + e2e (hover, marks via `scrubber()`, RTL, delete a highlight, hide timer, hidden states) | `outline.pdf`, `one-page.pdf` |
| AC-4 | unit (`pageAtOffset` both directions, clamping) + e2e (40-step drag, `renderedPages()` per step, release, Escape, click, release on shown spread, F-037 history) | `Atomic Habits by James Clear.pdf` |
| AC-5 | unit (`stepPreview` both directions, no further chapter, no chapters) + e2e (Tab, aria values, keys, Enter, Escape order, other keys global, `modalOpen`, link question) | `outline.pdf`, `buffalo-nationalism-1.pdf`, `links.pdf` |
| AC-6 | e2e (outline fail once: plain indicator, then Contents retry fills it; fail twice: error state; delay set before open; highlights load fail) | `outline.pdf`, `highlight-text.pdf` |
| AC-7 | unit (contrast of the eight named pairs over the token values of the 3 themes × 2 looks) + e2e (reduced motion; marks per pixel column; drag with `renderedPages()`) | `outline.pdf`, `javabook.pdf` |

AC-3, AC-4 and AC-5 each hold several behaviours: the tester writes one test per sentence group, each
with the AC id in its name (for example `F038_AC4_escapeCancelsDrag`, `F038_AC5_rtlArrowKeys`).

**Tier guess:** ordinary; renderer only (no `src/main`, no IPC, no saved data), so the review runs on
Sonnet. The AC-7 `javabook.pdf` drag is not a memory measurement (no `getAppMetrics` sampling), so it
can run with other specs; if a planner adds a memory sample, it follows "one full e2e at a time".

## Decisions (Gate 1, 2026-12-20)
The learner answered the seven Questions with "accept all"; the review findings were decided by the
product-owner agent (`docs/reviews/po-decisions-v0.9.md`).
1. The bar shows on hover or keyboard focus only; no always-on line.
2. A jump happens only on release or `Enter`, never after a pause in the drag.
3. A "chapter" is an entry of the shallowest outline level with at least 2 page entries.
4. The outline is read when a book opens. F-013's hooks stay one-shot and Contents keeps its retry;
   the two F-013 tests change as listed in "Specs and files updated at Gate 2".
5. Keyboard step: previous / next chapter start; 5% of the pages in a book without chapters.
6. No setting to turn the bar or the chapter progress off in v0.9.
7. Highlight dots have one colour, `--text`, with a `--surface` ring (learner: "one colour, a
   darker one so it's visible in every theme"; lowest contrast on the track 8.3:1).
8. F-039 adds the bookmark marks; F-038 ships without them.
9. Build order: third in v0.9, after F-040 and F-037.

Decided 2026-12-23 by the product-owner agent, after the plan's "Spec problems" and the tester's
finding (`docs/reviews/po-decisions-v0.9.md`, "F-038 after the plan and the tests"):

10. `java precisely.pdf` **has chapters** (one root entry, 24 page entries below, the first on page
    4). The Chapters rule stands; AC-1's "no chapter level" was a wrong reading of the fixture.
11. The current chapter comes from the **lowest page of the shown spread**, pages left from the
    highest; the position mark and `aria-valuenow` keep `currentPage`.
12. Older tests touched by the new indicator text: `F040_AC5_booksWithLabelsIgnoreOffset` asserts the
    new whole text; the two F-004 AC-6 tests assert the same strings on the page part.
13. An arrow key with no further chapter start in its direction leaves the preview where it is.

Decided 2026-12-25 at Gate 2 by the product-owner agent (`po-decisions-v0.9.md`, "F-038 Gate 2"):

14. The indicator row takes pointer events **only while the bar is in it** (more than one spread,
    Library closed); the plan gave them to the row always. Accepted as built: where there is no
    bar, nothing about the row changes for the reader.

## Open questions
None.

## Changed by F-070 (2026-12-26)
The chapter rule has a third user: the chapter line under the open book's title in the Margin
Library, for the saved page. The rule itself is unchanged.
