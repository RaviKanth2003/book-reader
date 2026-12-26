---
id: F-014
title: Search in book
release: v0.3
status: done (gate v0.4 passed 2026-11-28; Fable for the learner)
depends_on: [F-008, F-024, F-006, F-004]
---

## User story
As a reader of technical books, I want to type a word or phrase and step through the places where
it appears, marked on the page, so that I can find a passage again without paging through the
whole book (product spec §5 v0.3 F-014; D7: text pages only until OCR).

## Scope
In:
- A search box opened from a toolbar button and with `Ctrl+F`; next and previous match with
  `Enter`, `Shift+Enter`, `F3`, `Shift+F3` and buttons; a count "<i> of <n>"
- Searching the text pages of the open book, page by page, in the background, cancellable
- Marking every match on the shown spread, the current one more strongly; scrolling a zoomed
  spread to the current match
- Saying how many scanned pages weren't searched (D7)
- Staying inside F-024's memory and smoothness limits (release doc "Memory and smoothness")
- Tokens `--search-hit` and `--search-hit-current` per theme in `styles.css` and `ui-design`
  `tokens.md`
Out (goes to docs/backlog.md):
- A list of all results with snippets; search across books; regular expressions, whole-word or
  match-case options
  (changed by F-049, 2026-12-25: the list of all results with snippets is built by F-049; the rest
  stays out)
- Search on scanned pages (F-019, F-020 add OCR text) (done by F-020; changed by F-020); joining words hyphenated across lines
- A match that runs from one page onto the next (each page is searched on its own)
- Remembering the last query across books or restarts

## Acceptance criteria
- AC-1: Given `highlight-text.pdf` (F-008's fixture) at fit spread, when I press `Ctrl+F`, type
  sentence S2 in capital letters (S2 wraps over two lines of page 2) and wait 300 ms, then the count
  reads "1 of 1", the spread [2, 3] is shown and S2 is marked; given `mixed-scanned.pdf` and the
  query "page", then every match is on pages 1, 2 or 5 and the box notes "3 scanned pages haven't
  been read yet, so they weren't searched." (with `ocr: 'off'`: "3 scanned pages weren't searched
  because reading text on scanned pages is off. Turn it on in Settings.") (changed by F-020); `Enter`, `F3` and the "Next match" button go to the next match in page order and
  wrap from the last to the first, `Shift+Enter`, `Shift+F3` and "Previous match" go back; the
  first match shown is the first one on or after the current page; `Escape` with focus in the box
  closes it and removes every mark (changed by F-049, 2026-12-25: closing the box also closes
  F-049's result list; `Escape` with the focus in that list closes the list and puts the focus
  back in the search input, and a second `Escape` there closes the box); given `rtl.pdf` and the query "פרק", then each of its 12
  pages has at least one match; in both reading directions.
  (Changed by F-067, 2026-12-26: search is the Search panel on the left (F-063 AC-3, AC-4):
  `Ctrl+F` or the rail's `Search` opens it; closing it gives the focus to that rail button.)
- AC-2: Given `highlight-text.pdf` showing [2, 3] and a query matching S1, then the current match's
  marked box is within 2 px of F-008's text-range boxes for S1 on each side, at fit spread and at
  200%; other matches on the shown spread have the softer mark; at 200%, going to a match outside
  the view scrolls the reading area so its box is fully visible; the marks are drawn above the
  page filter, so they are visible in Light, Sepia and Dark; moving to a match on another spread
  removes the old spread's marks.
  (Changed by F-067, 2026-12-26: matches are ink outlines, 1 px and 2 px for the current one, with
  no fill (F-063 AC-5).)
- AC-3: Given a book open, when the query has no match, then the box says "No matches" and the
  page doesn't move; given `scanned.pdf` with `ocr: 'off'`, then it says "This book has only scanned pages. Turn
  on "Read text on scanned pages" in Settings to search it.", and with `ocr: 'auto'` and no page
  read yet "This book has only scanned pages, and none has been read yet. Search again in a
  moment." (changed by F-020); an empty query shows no count; the box accepts at most 200 characters;
  a page whose text can't be read is skipped and counted ("1 page couldn't be searched."); at
  1,000 matches the search stops and the count reads "<i> of 1,000+"; with no book open the
  "Search" button is disabled and `Ctrl+F` does nothing; after searching for `zebra-quartz-7`,
  `main.log` doesn't contain it (D10).
  (Changed by F-067, 2026-12-26: "No matches" stands in the Search panel; the 640 x 480 rule is
  F-063 AC-6.)
- AC-4: Given `javabook.pdf` open at its first spread in a 1600 × 900 window, when I search for
  "class", then the count starts growing within 1 s and the full count is reached within 30 s;
  during the search, pressing `→` 5 times at one press per 500 ms shows spreads whose canvases
  never record `loading` after the press (F-024 AC-1's check), and the combined working set is
  below 1 GB at every sample (every 2 s); a second search on the same book reaches its full count
  within 2 s; typing a new query or pressing `Escape` stops the running search: no page text is
  requested more than 200 ms later.

## Data and interfaces
- **`pdf/` addition:** `PdfDocument.getPageText(pageNumber): Promise<string>`: the page's text
  from `getTextContent()`, normalized (below); cached per document as plain strings only (about
  4 MB for `javabook.pdf`), dropped when the document is destroyed. It fills F-024's page-kind
  cache (`''` → `scanned`), so a page is never extracted twice for both. After extracting, the page
  is released with F-024's `releasePage` unless it is in the render window. A failure rejects and
  isn't cached (F-024's rule)
  (changed by F-049, 2026-12-25: `getPageText` returns `{ text, display }`: `display` holds the
  page's own letter case, one entry per character of `text`, from the same one extraction. The
  search still runs on `text`; `display` is used to cut a match's snippet when the match is found
  and is not kept. Each match carries a `snippet` (at most 180 characters, memory only). The
  matches, their order, the 1,000 cap and the skipped and failed counts are unchanged by rule; two
  rare differences found in review are a backlog fix, 2026-12-25)
- **Pure functions** (`lib/search-text.ts`, unit-tested):
  - `normalizeText(items: { str, hasEOL }[]) → { text, map }`: items joined in order, a space for
    `hasEOL`; NFKC (so "ﬁ" matches "fi"); soft hyphens (U+00AD) removed; whitespace runs collapsed
    to one space; lowercased; `map` gives, for each character of `text`, its item index and offset
    (used only for the shown pages)
  - `normalizeQuery(query)`: the same steps, trimmed; 1–200 characters
  - `findMatches(text, query, limit) → { start, end }[]`: every non-overlapping occurrence
  - `orderFrom(matches, currentPage)`: the index of the first match on or after `currentPage`
- **Search runner** (renderer, `features/search/`): starts 300 ms after the last keystroke;
  requests one page at a time in page order (`await` between pages, never more than one request
  waiting in the PDF.js worker, so a page render waits for at most one extraction); skips pages
  whose kind is `scanned`; stops at 1,000 matches; an `AbortController` cancels it on a new query,
  `Escape`, closing the box or another book opening. The count shows the matches found so far
  while it runs (a small spinner after 300 ms)
- **Marks:** for the text pages of the shown spread, the match's characters map (through `map`) to
  F-008's text-layer spans; DOM `Range.getClientRects()` over those spans gives boxes in CSS px,
  relative to the page box (F-008's `textRangeBoxes` approach). They are drawn in a search layer
  between F-008's highlight layer and its text layer, `pointer-events: none`, not filtered by
  `--page-filter`. Zoom, resize or a page change redraws them
- **Jump:** (changed by F-037, 2026-12-21: the page change goes through F-037's
  `jumpToPage(page, 'search')`; a match on another spread leaves one Back entry, so stepping with
  `F3` leaves one entry per change of spread and none inside a spread.) Going to a match sets `currentPage` to its page like F-004's go-to (F-003 decides the
  spread); with an overflowing spread (F-006) the reading area scrolls so the current match's box
  is inside it (like F-010's jump)
- **Search store** (renderer): `{ open, query, matches: { page, start, end }[], current, running,
  scannedSkipped, failedPages, capped }`; reset when a book opens; not saved. `scannedSkipped`
  is now the total of `unreadSkipped` (not read yet) and `offSkipped` (`ocr` off), also in
  `searchState()` (changed by F-020)
- **Tokens** (added to `styles.css` and `tokens.md`): `--search-hit` (fill) Light `#FF7A5933`,
  Sepia `#E8684A33`, Dark `#FF947840`; `--search-hit-current` (fill, with a 2 px `--coral`
  outline) Light `#FF7A5966`, Sepia `#E8684A66`, Dark `#FF947866`. Coral keeps search marks apart
  from the yellow Sunny highlights. Changed by F-052 (2026-12-25): on Dark's black paper the two
  fills are stronger, `--search-hit` `#FF947863` and `--search-hit-current` `#FF94786F`, so a
  match stands at least 2:1 against the paper and its words keep 4.5:1; Light and Sepia are
  unchanged
- **Test hooks:** `__bookReaderTest.searchState() → { count, current, running, scannedSkipped,
  failedPages, capped }`, `searchMarkBoxes() → { page, current, x, y, width, height }[]` and
  `pageTextRequests() → number` (calls to `getPageText` so far, for AC-4's cancel check)
- **Logging:** counts, page numbers and timings only; never the query or page text (D10)
- Nothing is saved by this feature

## UI
- **Toolbar:** a "Search" icon button (Search icon) next to "Contents", `aria-label` and tooltip
  "Search (Ctrl+F)", `aria-pressed` while the box is open
- **Search box:** a floating bar at the top-right of the reading area, 8 px under the toolbar, on
  `--surface-raised` with `--radius-md` and the toast shadow: an input (Search icon, placeholder
  "Search in book", `aria-label` "Search in book", `dir="auto"`), the count (`--text-muted`,
  tabular numbers, `aria-live="polite"`), "Previous match" (ChevronUp) and "Next match"
  (ChevronDown) icon buttons with tooltips "Previous match (Shift+F3)" and "Next match (F3)",
  disabled with no matches, and a close button (X, "Close search"). (Changed by F-049,
  2026-12-25: a list button (lucide `List`, `Show results list (12 matches)` / `Hide results
  list`, `aria-pressed`) sits between the count and "Previous match"; it opens F-049's "Search
  results" panel in the right-hand dock. With that panel open the box sits left of it. From
  900 px up, opening Contents, Highlights or Bookmarks closes the list and leaves the box open;
  below 900 px it closes the box as before.) The note about scanned or
  failed pages sits on a second line in `--text-xs` `--text-muted`
- It never covers the page arrows; in single-page mode and at 640 × 480 it shrinks to the reading
  area's width minus 16 px
- **States:** running (spinner after 300 ms next to the count), no matches ("No matches" in
  `--text-muted`, not an error), scanned-only (AC-3's sentence with an Info icon), error (a page
  that couldn't be read counted in the note; a failure of the whole search shows "Search
  stopped: couldn't read this book's text." with a `--danger` icon)
- Marks: soft fill for every match on the shown spread; the current one with the stronger fill and
  the coral outline, `--radius-sm` 2 px
- Opening shows the box with a 150 ms fade; none with reduced motion
- In a 640 × 480 window with a book open, the toolbar stays on one row with no clipped control
- Follows the `ui-design` skill (three themes, keyboard, focus ring, `aria-label`s)

## Edge cases
- A query that matches across two text items (words drawn as separate runs) or across a line
  break: found, because items are joined and whitespace collapsed (AC-1's S2)
- A sentence that starts on one page and ends on the next (S3 of `highlight-text.pdf`): not found
  as one match (Out)
- A match on a page in the shown spread's hidden neighbour: marked when that spread is shown
- Overlapping matches ("aa" in "aaa"): non-overlapping, left to right
- Right-to-left text: matched in the text's logical order; boxes come from the text layer, so they
  follow the glyphs (F-008's RTL rule)
- Rotated pages: boxes come from the text layer, which follows the rotation
- Editing the query while a jump is shown: the marks clear until the new search finds matches
- A page turn by any route while the box is open: the box stays; marks follow the shown spread;
  the current match stays the same until `Enter` or `F3`, which go to the next one after it
- `H`, `Delete`, `Ctrl+A` typed in the box keep their typing meaning (F-004's text-input rule)

## Test plan
AC-4's 30 s is an estimate (about 1,300 text extractions); the planner measures one full pass on
`javabook.pdf` first and reports before building if it can't be met (as F-002 did for page sizes).

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`normalizeText`: items split mid-word, `hasEOL`, NFKC ligature, soft hyphen, case; `findMatches`; `orderFrom`) + e2e (S2 typed in capitals; next/previous by keys and buttons, wrap; `Escape`; `mixed-scanned.pdf` note; `rtl.pdf`; both directions) | highlight-text.pdf, mixed-scanned.pdf, rtl.pdf |
| AC-2 | e2e (`searchMarkBoxes()` vs F-008's boxes for S1 at fit and 200%; scroll into view; screenshots in three themes) | highlight-text.pdf |
| AC-3 | unit (limits: 200 characters, 1,000-match cap, failed page skipped via the fake engine) + e2e (no match; `scanned.pdf`; no book; search `main.log` for `zebra-quartz-7`) | two-pages.pdf, scanned.pdf |
| AC-4 | e2e (timings; F-024 AC-1's MutationObserver during the search; memory samples via `app.getAppMetrics()`; second search; `pageTextRequests()` before and 200 ms after cancel). The 30 s and memory parts are tagged `@slow` | javabook.pdf |

## Open questions
(none)

## Changed by F-020 (2026-11-29)
Recognized scanned pages are searched (F-020 AC-3): AC-1's note and AC-3's scanned-only sentence are
replaced by F-020's sentences, the Out line "Search on scanned pages" is done, and `scannedSkipped`
splits into `unreadSkipped` and `offSkipped`.

## Changed by F-063 (2026-12-26)
In the Margin look search is one panel at the left (field, count line, notes, results); there is no floating box. A match on the page is an ink outline, 1 px, the current one 2 px, never a tint. `Escape` in the field and `Close` leave the focus on the page; `Enter` and `Shift+Enter` also step from the page while the panel is open. Classic and Japanese: unchanged.

## Changed by F-051 (2026-12-26)
`Ctrl+F` with the Margin Notebook shown puts the focus in the Notebook's filter box and selects its text; the book's search does not open behind it, also with a book open. Everywhere else the key is unchanged. The filter uses this feature's text rules (`normalizeQuery`, `normalizeText`).
