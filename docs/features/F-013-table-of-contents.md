---
id: F-013
title: Table of contents
release: v0.3
status: done (gate v0.4 passed 2026-11-28; Fable for the learner)
depends_on: [F-025, F-010, F-004]
---

(Changed by F-067, 2026-12-26: Contents is a panel on the left, opened from the rail (F-063); the
640 x 480 rule is F-063 AC-6.)

## User story
As a reader of long technical and non-fiction books, I want a sidebar with the book's chapters
that takes me to one with a click and shows which chapter I'm in, so that I can move around a
book the way I would with its printed contents page (product spec §5 v0.3 F-013).

## Scope
In:
- `PdfDocument.getOutline()` in `pdf/`, built on F-025's destination resolution
- A contents panel in F-010's right-hand dock, one panel at a time (release doc "Side panels",
  open question 4), opened from a toolbar button and with `Ctrl+Shift+C`
- Jumping to an entry's page; marking the entry that holds the current page
- Collapsing and expanding nested entries
- Entries that point to no page (disabled) or to a web address (F-025's confirmation)
- The new generated fixture `outline.pdf`
Out (goes to docs/backlog.md):
- Grouping highlights by chapter in F-010's panel (cheap later with `getOutline`)
- Building a contents list for books without an outline (from headings or page text)
- Remembering the panel's open state or collapsed entries across restarts
- Editing or adding entries; bookmarks

## Acceptance criteria
- AC-1: Given `outline.pdf` open, when I click the toolbar's "Contents" button (or press
  `Ctrl+Shift+C`, also with focus in the go-to input), then a panel titled "Contents" opens in the
  right-hand dock with the entries in order: "Preface" (i), "Part One" (1), "Chapter 1 Lantern"
  (1) and "Chapter 2 Orchid" (3) indented one level, "Section 2.1" (4) indented two levels,
  "Broken entry", "Website", "Part Two" (5); each shows its page label (F-004's label, or the
  number when the book has no labels; (changed by F-040, 2026-12-20: F-040's offset label when the
  book has a saved page offset); "Part One"'s chevron collapses its three descendants and
  expands them again; pressing the button or the shortcut again closes the panel; opening the
  highlights panel closes it and vice versa. Given `Build+Your+API+with+Spring.pdf`, the panel
  lists as many top-level entries as PDF.js's `getOutline` has (69) and, fully expanded, as many
  rows as its whole tree (112; main session clarification 2026-11-22). In a 640 × 480 window with the panel
  open, the toolbar stays on one row with no clipped control.
- AC-2: Given `outline.pdf` showing page 1, when I click "Chapter 2 Orchid" (or focus it and press
  `Enter`), then the spread containing page 6 is shown, the current page is 6, and the panel stays
  open; the entry holding the current page ("Chapter 2 Orchid" on page 6, "Section 2.1" after
  going to page 7 with go-to-page (`Ctrl+G`, then `7`)) is marked as current; in single-page
  mode `→` from page 6 marks "Section 2.1"; "Part Two" (a named destination) goes to page
  8; in both reading directions and in single-page mode.
- AC-3: Given `buffalo-nationalism-1.pdf` (no outline), the panel shows "This book has no table of
  contents." with the ListTree icon; while the outline loads for longer than 300 ms, 6 shimmer
  rows are shown; with no book open, the "Contents" button is disabled and `Ctrl+Shift+C` does
  nothing; with focus in the panel, `Escape` closes it and focus returns to the "Contents" button.
  (changed by F-041, 2026-12-25: while a book is shown in fullscreen the focus goes to the page
  instead, so the toolbar can step back; a normal window is unchanged.)
- AC-4: Given `outline.pdf`, "Broken entry" (its destination doesn't exist) is shown dimmed and
  disabled with the tooltip "This entry doesn't point to a page", and clicking it changes nothing;
  clicking "Website" shows F-025's "Open in your browser?" box with `https://example.com/` and
  opens nothing on "Cancel"; given an outline that PDF.js fails to read, the panel shows `Couldn't
  read the table of contents of "<file name>".` with a `--danger` icon and each failed read writes one log
  line with the error name (changed by F-038, 2026-12-25: the outline is first read when the book
  opens, so a failed read at the open and a failed retry by the panel give two lines); given an outline of 6,000 entries, 20 levels deep, with a 1,000-character title, the
  panel shows the first 5,000 entries, at most 16 levels, and the title cut to 300 characters
  with "…"; after these steps `main.log` doesn't contain "Lantern" (an outline title, D10).

## Data and interfaces
- **`pdf/` addition:** `PdfDocument.getOutline(): Promise<OutlineEntry[]>`, `OutlineEntry = { id:
  string, title: string, target: { kind: 'page', page: number } | { kind: 'web', url: string } |
  { kind: 'none' }, children: OutlineEntry[] }`. From PDF.js `getOutline()` (`null` → `[]`);
  destinations (explicit and named) resolve to a 1-based page with F-025's resolver; an item with
  a `url` of `http:`/`https:` is `web`, anything unresolvable or any other scheme is `none`.
  Titles: trimmed, whitespace runs collapsed, empty → "Untitled", cut to 300 characters plus "…".
  At most 5,000 entries (document order) and 16 levels; what is left out is counted in one log
  line (counts only). Computed on the first call and cached per document; a failure rejects, isn't
  cached, and logs the error name
- **Pure functions** (`lib/outline.ts`, unit-tested): `flattenOutline(entries, collapsed: Set<id>)
  → { id, title, level, target, hasChildren, expanded }[]` and `currentEntryId(rows, currentPage)`
  = the last entry in document order whose page is ≤ `currentPage` (entries without a page are
  skipped; `null` before the first)
- **Side-panel switch** (`stores/panel-store.ts`, changed from F-010's `open: boolean`):
  `sidePanel: 'none' | 'highlights' | 'contents'` (changed by F-039, 2026-12-25: `'bookmarks'` is a fourth value, set by F-039's button and `Ctrl+Shift+B`; changed by F-049, 2026-12-25: `'search'` is a fifth, set by the search box's list button); F-010's button and `Ctrl+Shift+H` set
  `'highlights'`, this feature's set `'contents'`; `'none'` when no book is open. Not modal: page
  keys, the wheel, zoom and `Ctrl+G` keep working beside it (as F-010)
- **Loading:** the outline is requested the first time the panel opens for a book; another book
  opening drops a pending result (newest wins)
- **Jump:** (changed by F-037, 2026-12-21: a `page` entry goes through F-025's
  `followLink(target, 'contents')`, which calls F-037's `jumpToPage`; one click leaves one Back
  entry, none when the page is in the shown spread.) A `page` entry sets `currentPage` like F-004's go-to (F-003 decides the spread); a
  `web` entry calls F-025's `openExternal(url)` (main's confirmation and checks); a `none` entry
  is disabled
- **Long lists:** rows outside the panel's scroll view aren't mounted (F-010's windowing over a
  fixed row height), so 5,000 entries open within the time F-010 AC-6 allows (1 s)
- **When the outline is read (changed by F-038, 2026-12-25):** once per book, through
  `requestOutline(doc)`, when the book's spreads are ready (F-038 needs the chapters for the page
  indicator and the scrubber); the panel uses the same result and does not read it twice. A
  failed read is tried again only when Contents is opened. The hooks `failNextOutline` and
  `setOutlineDelay` are one-shot: they act on the next read, which is now the one at the open
- **Test hooks:** `__bookReaderTest.contentsRows() → { title, level, label, current, disabled
  }[]` and `setOutlineDelay(ms)`; outline failures and limits are tested with F-002's fake engine
- **Fixture** `outline.pdf` (added to `scripts/generate-fixtures.mjs`, `fixture-spec.mjs`, the
  verifier and `FIXTURES.md` by this feature's plan): 8 pages, 432 × 648 pt, "Page *n*"
  headings; page labels page 1 "Cover", pages 2–3 "i"–"ii", pages 4–8 "1"–"5"; outline:
  "Preface" → page 2; "Part One" → page 4, with children "Chapter 1 Lantern" → page 4 and
  "Chapter 2 Orchid" → page 6 (child "Section 2.1" → page 7); "Broken entry" → named destination
  `missing` (not in the document's names); "Website" → URI `https://example.com/`; "Part Two" →
  named destination `part-two` (page 8)
- Logging: counts, error names and page numbers only; never a title (D10)
- Nothing is saved by this feature

## UI
- **Toolbar:** a "Contents" icon button (ListTree icon) next to F-010's "Highlights" button,
  `aria-label` and tooltip "Contents (Ctrl+Shift+C)", `aria-pressed` while the panel is open
- **Small windows (learner decision 2026-11-22, spike R1: 619 px needed at 640 px):** below 800 px window width the three Theme buttons leave the toolbar (Theme stays in Settings, `Ctrl+,`), which also leaves room for F-014's Search button. Wider windows unchanged; F-010's 32 px buttons below 800 px stay.
- **Panel:** F-010's dock (right, 320 px, `--surface`, `--border` divider), header "Contents" and
  a close button (X icon, "Close contents"); in both reading directions it stays on the right
  (app chrome, as F-010)
- **Row:** a button with the title (`--text-sm`, `dir="auto"`, one line with ellipsis, the full
  title in the tooltip) and the page label at the right end (`--text-muted`, tabular numbers);
  indent 16 px per level; a chevron button (ChevronRight, turned 90° when expanded, `aria-expanded`)
  before titles that have children; the current entry has `--accent-soft` and `aria-current="true"`;
  hover and focus on `--accent-soft` with the focus ring; a `web` row shows an ExternalLink icon
  instead of a label; a disabled row uses `--text-muted` and `aria-disabled`
- When the panel opens, the current entry is scrolled into view
- States: loading (shimmer rows after 300 ms), empty (AC-3), error (AC-4), per `ui-design`
  "Required states"
- Opening and closing slide over 200 ms like F-010; none with reduced motion
- Follows the `ui-design` skill (three themes, `Tab` through rows and chevrons, focus ring)

## Edge cases
- Two entries pointing to the same page: both are listed; the later one is current
- Entries out of page order (an appendix listed first): document order is kept; the current entry
  is the last one in document order whose page is ≤ the current page
- An entry pointing to a page in the shown spread: the spread stays, the current page changes
- An entry pointing to a wide page or in single-page mode: F-003's rules
- A right-to-left book's outline (Hebrew titles): `dir="auto"` per title; the panel itself stays
  left-to-right chrome on the right
- A book reopened by F-026 with the panel closed: the outline isn't read until the panel opens
- An outline with a cycle or a very deep tree: the 16-level and 5,000-entry limits end the walk
- Zoomed in: the jump shows the new spread like a go-to (F-006 keeps the zoom)

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`flattenOutline` with collapsed sets) + e2e (button and shortcut; rows via `contentsRows()`; collapse and expand; one panel at a time; entry count vs PDF.js `getOutline` read in the test through `scripts/lib/pdfjs-node.mjs`; 640 × 480 toolbar) | outline.pdf (new), Build+Your+API+with+Spring.pdf |
| AC-2 | unit (`currentEntryId` table incl. out-of-order entries) + e2e (click and `Enter`; current page; current mark follows go-to-page (and `→` in single-page mode); named destination; both directions; 800 px window) | outline.pdf (new) |
| AC-3 | e2e (no outline; slow load via `setOutlineDelay`; no book; `Escape` and focus return). Changed by F-038, 2026-12-25: the outline is read when the book opens, so the test fails that first read and measures the panel's retry | buffalo-nationalism-1.pdf, outline.pdf (new) |
| AC-4 | unit (`getOutline` with the fake engine: failure, limits, long title, unresolvable destination, other URL schemes) + e2e (broken entry; "Website" with F-025's dialog recorder; search `main.log` for "Lantern"). Changed by F-038, 2026-12-25: the read at the open and the panel's retry both fail; exactly 1 log line before the panel opens, exactly 2 after | outline.pdf (new) |

## Open questions
(none; release doc open question 4 decides the dock)

## Changed by F-063 (2026-12-26)
In the Margin look the panel stands at the left, beside the rail; a row is 36 px with the page label at the right in Mono, the current chapter in 600 with a 2 px ink bar. Classic and Japanese: unchanged.
