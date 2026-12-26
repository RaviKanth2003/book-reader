---
id: F-039
title: Bookmarks
release: v0.9
status: done (review)
depends_on: [F-004, F-010, F-012, F-021, F-023, F-030, F-031, F-037, F-038, F-040]
---

Drafted 2026-12-20 (ROADMAP v0.9).
Gate 1: decided by Fable (product-owner agent) in the learner's place on 2026-12-20; the learner
answered the Questions with "accept all" (`docs/reviews/po-decisions-v0.9.md`).
Gate 2: product acceptance **Accept**, product-owner agent, 2026-12-25 (merged as `3e90db1`; same
file, "F-039 Gate 2"). The full e2e suite has not run on this code; it runs when the learner says
(learner rule, 2026-12-25, which replaces "once at the end of this merge wave, on the F-047 branch").
A failure in that run that names bookmarks reopens this acceptance.

(Changed by F-067, 2026-12-26: the Bookmarks panel is on the left, opened from the rail (F-063);
the bookmark ribbon is on the bar (F-059); the 640 x 480 rule is F-061 AC-1 and F-063 AC-6.)

## User story
As a reader, I want to mark a page without highlighting anything on it, see my marked pages in a
list and jump back to one with a click, so that I can keep my place in more than one part of a book
(backlog 2026-11-20, gap report 2026-11-20: "a serious reader expects them"; feature ideas
2026-11-29, "Best of the parked list" #2; learner request 2026-12-20, v0.9 "Find my way"; product
spec §1 "find them again").

## Build order / shared files
- **v0.9 build order, one team, one after the other: F-040 → F-037 → F-038 → F-039.** F-039 is
  last and starts when the other three are in `main`:
  - **F-037:** jumping to a bookmark calls F-037's `jumpToPage(page, 'bookmark')`
    (`features/navigation/jump.ts`; F-037 defines the `'bookmark'` source, F-039 does not edit the
    type). F-039 keeps no history of its own and never calls `setCurrentPage` directly for a jump.
  - **F-040:** bookmark rows take their labels from F-040's `usePageLabels(doc)`, so they follow
    the page offset with no offset code here. F-039 never calls `loadPageLabels` itself.
  - **F-038:** the scrubber ships without bookmark marks. **F-039 adds them** (AC-8): one more
    source of kind `'bookmark'` for F-038's `scrubberMarks`, fed from `bookmarkPages` (a sorted
    `readonly number[]` of PDF page numbers, D16), the flag drawing in the bar, and the test.
- **Shared files, one team at a time, never in parallel with F-040, F-037 or F-038:**
  `src/main/book-state/book-state.ts` and `book-state-notices.ts`, `src/shared/ipc.ts`
  (`BookState`, `BookStateLoadResult`), `src/preload/index.ts`, `src/renderer/src/stores/panel-store.ts`
  (`sidePanel`), the toolbar, `features/navigation/navigation.tsx` (the indicator row, which F-037 and
  F-038 also change), `lib/scrubber.ts` and the bar component (F-038), `lib/input-map`,
  `e2e/helpers/book-state.ts`.
- No new CSS token (F-033 AC-4 pins the token set).

## Scope
In:
- One bookmark per page, saved in the book's own `books\<key>.json` as a new field `bookmarks`
- Adding and removing: the `B` key and a ribbon button beside the page indicator, both reading
  directions, text and scanned pages alike
- A "Bookmarks" panel in F-010's right-hand dock (one panel at a time), opened with a toolbar button
  or `Ctrl+Shift+B`: rows in page order, a click jumps, a row's delete button removes
- Empty, loading, `changed`-book, read-only and no-book states
- Relocate (F-030) and backup/restore (F-031) carry bookmarks, proven by tests
- A mark for each bookmark on F-038's scrubber; labels through F-040's `usePageLabels`; jumps
  through F-037
Out (goes to `docs/backlog.md`):
- A name or note on a bookmark; a chapter title in its row (Decisions 6)
- Bookmarks in the Markdown export (F-017) (Decisions 5)
- Undo after removing a bookmark (pressing `B` again re-adds it)
- Next/previous bookmark keys (a backlog line, "Next/previous highlight"; changed by F-047, 2026-12-25: F-047 built the highlight keys `J`/`K` only, the learner asked for those)
- Bookmarks across books, in the library cards, or synced anywhere (local only, D1)
- A bookmark at a place on the page (it marks the whole page)

## Which page a bookmark marks
- **Adding** marks the **first page of the shown spread in reading order**: the lower page number,
  in both reading directions (in an LTR spread [4, 5] the left page 4; in an RTL spread [4, 5] the
  right page 4). In single-page mode (F-003), and for a page shown alone (cover, wide page, D17), the
  page shown. Why not `currentPage`: inside a spread it can be either page (F-010 sets it to the
  highlight's page) and the reader can't see which; the first page is the one they can predict.
- **"This spread is bookmarked"** when **any** shown page has a bookmark (a page 5 bookmark made in
  single-page mode still shows on [4, 5]).
- **Removing** (`B` or the ribbon while bookmarked) removes the bookmarks of **every shown page**
  (one or two) in one save.
- **Jumping** to a bookmark goes to its page; the spread that holds it is shown.

## Acceptance criteria
- AC-1 (add and remove, both directions): Given `outline.pdf` (LTR) showing [4, 5] and no saved
  bookmarks, when I press `B`, then the ribbon button beside the indicator is filled with
  `aria-pressed="true"` and the title `Remove bookmark (B)`, and within 1,000 ms
  `books\<key>.json` has `bookmarks: [{ page: 4, createdAt: <ISO time> }]`; when I press `B`
  again, then the button is empty (`aria-pressed="false"`, title `Bookmark this page (B)`) and the
  file has `bookmarks: []`. Clicking the ribbon button does the same as `B`. Given `rtl.pdf`
  (right to left) showing [6, 7], when I press `B`, then page 6 is saved. Given `outline.pdf` in an
  800 × 900 window (single-page mode: the reading area is under 900 CSS px, F-003 AC-7) showing
  page 5, when I press `B`, then page 5 is saved; when I resize the window to 1600 × 900 so [4, 5]
  shows, the button is filled; when I press `B`, then `bookmarks` is `[]`. After a restart and reopening `outline.pdf` with bookmarks on 1 and 4, they show again
  (the button is filled on [1] and on [4, 5]). Pressing `B` does not change the shown spread, the
  zoom, a text selection or a selected highlight. Given `scanned.pdf`, `B` works the same.
- AC-2 (the panel and jumping): Given `outline.pdf` with bookmarks on pages 6, 1 and 2 written by
  the test before launch (`writeBookState`), when I click the toolbar's "Bookmarks" button (or
  press `Ctrl+Shift+B`, also with focus in the go-to input), then a panel titled `Bookmarks (3)`
  opens in the right dock with rows in page order `Cover · page 1`, `i · page 2`, `3 · page 6`
  (F-010's `rowLabel`, labels from `usePageLabels`); opening it closes the Highlights or Contents
  panel and pressing the button or `Ctrl+Shift+B` again closes it. When I click `3 · page 6` while
  [2, 3] is shown with page 2 current, then [6, 7] is shown and F-037's Back button reads `Back to page i`; after Back,
  [2, 3] is shown. Given `DeepWork.pdf` (no labels) with a bookmark on 13, the row reads `Page 13`.
  Given `two-pages.pdf` with `pageOffset: 1` (F-040) and a bookmark on 2, both written before
  launch, the row reads `1 · page 2` (F-040's labels for that book are `i`, `1`). When I click a row's delete button
  (`Remove bookmark`), then the row goes, the title counts down, the file follows within 1,000 ms
  and focus moves to the next row (or the previous, or the panel's close button when none is
  left). When a bookmark is added or removed on the page while the panel is open, the list follows
  at once. In a 640 × 480 window with a book open, the toolbar stays on one row with no clipped
  control, and in the indicator row F-037's Back button (after one jump), the indicator and the
  ribbon button are on one line and their boxes do not overlap.
- AC-3 (empty, loading and no book): Given a book with no bookmarks, when the panel opens, then it
  shows the empty state `No bookmarks yet. Press B to mark the page you're on.`; while the book's
  saved state is still loading (`setBookStateLoadDelay`, as F-010 AC-4 does for highlights), the
  ribbon button is disabled, `B` does nothing and is not queued (after the load the book has no
  bookmark from that press, and the next `B` adds one), and `Ctrl+Shift+B` opens the panel, which
  shows the loading look after 300 ms; with no book open
  (library or empty window), the ribbon button, the toolbar button and the panel are not shown and
  `B` and `Ctrl+Shift+B` do nothing.
- AC-4 (key rules): Given a book open, then `B` and `Shift+B` toggle the bookmark; with `Ctrl`, `Alt`
  or `Meta` held, `B` does nothing (`Ctrl+Shift+B` is the panel); with focus in a text input
  (go-to-page, a note editor, the search box), `B` types as normal; on a focused button or a panel
  row, `B` toggles; while `modalOpen` (settings, the library over a book) or the link question
  (F-028) is open, `B` and `Ctrl+Shift+B` do nothing; a `keydown` of `B` with `repeat: true` is
  ignored (one toggle per press).
  Both reading directions behave the same.
- AC-5 (saved data): Given a `books\<key>.json` for `two-pages.pdf` written before launch without a
  `bookmarks` field, when the book opens, then it has no bookmarks, its saved page and direction
  are used as before, and the file's `schemaVersion` stays 1 after the first bookmark is added.
  Given a `bookmarks` array with an invalid item (page 0, page 3 on a 2-page book, a second item for
  the same page, a missing `createdAt`) next to a valid item for page 2, then only page 2 shows and
  the invalid items stay in the file after a later save. Given `bookmarks` that is not an array,
  then the book opens with none and the other fields are used. Given the stored `book` doesn't
  match the opened file (`changed`, F-007 AC-4), then no bookmark shows and the old file is kept
  aside as F-012 already does. Given a file with two items for page 2 (the second is a duplicate,
  skipped on screen), when I press `B` on page 2, then the bookmark is gone and the file holds no
  item for page 2. Given the file has `schemaVersion` 999, then its bookmarks show, F-012's
  read-only toast shows once on open in its new wording
  (`The reading position and bookmarks for "two-pages.pdf" were saved by a newer version of Book Reader. Changes won't be saved.`),
  the ribbon button and the row delete buttons are disabled with the title
  `Saved by a newer version of Book Reader`, `B` does nothing and shows no second toast, and the
  file stays byte-identical.
- AC-6 (relocate and backup carry them): Given `highlight-text.pdf` copied to a temp folder with
  bookmarks on 2 and 4 and one highlight, then moved (F-030 AC-1's setup), when I relocate it, then
  `books\<new key>.json` has the same two bookmarks and opening the book shows them. Given
  bookmarks on `two-pages.pdf` and `highlight-text.pdf`, when I back up (F-031), delete them in the
  app and restore that backup, then both books show their bookmarks again and their
  `books\<key>.json` files equal the backed-up ones byte for byte.
- AC-7 (refused calls, quiet logs): Given a page-side call to `book-state:set-bookmarks` with a
  `bookKey` that isn't a string or isn't loaded in this session, `pages` that isn't an array of 1
  or 2 distinct integers each from 1 to the opened book's `pageCount`, an `on` that isn't a
  boolean, a missing or extra argument, or a call from any sender other than the main window's
  webContents (the link-question view, a frame), then it rejects, the file is unchanged, and one
  log line names the channel, the field and the reason. No log line contains a book path, a title
  or a page label; an accepted change logs `[book-state] <key first 8>: bookmarks <added|removed>
  (<n> pages)` (D10).
- AC-8 (marks on the scrubber): Given `outline.pdf` with bookmarks on pages 1 and 6 written before
  launch and F-038's bar shown, then `scrubber()` reports marks of kind `bookmark` at pages 1 and 6,
  each at F-038's place for its page (`(p − 0.5) / pageCount` of the track from the reading-start
  end, ±1 px), mirrored when the reading direction is Right to left; the chapter ticks and
  highlight dots are as without bookmarks. When I press `B` on [4, 5], then a mark at page 4 is
  added with no reload; when I press `B` again, it goes. The mark is a flag above the track in
  `--accent`, with at least 3:1 against the row's background `--bg` in the 3 themes × 2 looks (one
  pair added to F-038's contrast unit test); no token is added and F-033's AC-4 test passes
  unchanged. While the saved state loads, and for a `changed` book, there are no bookmark marks.

## Data and interfaces
- **Saved data:** `books\<key>.json` (F-012) gains `bookmarks: Bookmark[]`, default `[]`, owner
  F-039. A field with a default needs no `schemaVersion` bump (CLAUDE.md). Read and written only
  through F-023's `createSavedFile` and `patch`, in the per-book queue, with the same save policy
  as `page` and `direction` (F-023's default: keep in memory, retry).
  ```ts
  // src/shared/ipc.ts
  export interface Bookmark {
    page: number      // PDF page number, 1 ≤ page ≤ book.pageCount (D16), unique in the array
    createdAt: string // ISO 8601, set by main
  }
  ```
  - The field's `isValid` is `Array.isArray`; items are checked by a pure `isBookmark(item,
    pageCount)` when sent to the renderer (F-007's pattern), so an invalid item is skipped on screen
    and stays in the file. A second item for a page already seen is skipped too.
  - Valid items are kept sorted by `page` among themselves; an item that is not valid keeps its
    place in the array. At most one valid item per page, so no separate limit.
  - Removing a page (`on: false`) removes **every** item whose `page` equals it, valid or not, so a
    hidden duplicate can't bring the bookmark back. Adding (`on: true`) adds an item only when the
    page has no valid item.
  - `changed` book: bookmarks aren't used, as with `page` and `direction`; the first write keeps the
    old file aside (F-012, unchanged).
  - Why `books\` and not a new `bookmarks\` folder (v0.3 release doc already lists bookmarks as a
    "later field without a bump"): relocate and backup copy the whole file, so they carry
    bookmarks with no new code; a bookmark is one number, cheap to lose with a damaged file, unlike
    a highlight. Trade-off: a damaged books file now costs the page and the bookmarks together.
- **Load:** `book-state:load`'s `BookStateLoadResult` gains `bookmarks: Bookmark[]` (`[]` for a
  `changed` book).
- **IPC (`src/shared/ipc.ts`):**

  | Channel | Arguments → result |
  |---|---|
  | `book-state:set-bookmarks` | `(bookKey: unknown, pages: unknown, on: unknown)` → `{ bookmarks: Bookmark[], readOnly: boolean }`; rejects on a refused argument or sender |

  `on: true` adds the pages not already marked; `on: false` removes them; one `patch` for both
  pages; nothing to change → resolves without a save. `readOnly: true` → nothing written. Main
  checks, in this order: sender (`fromPage`, main window only); exactly three arguments; `bookKey`
  loaded in this session; `pages` 1 or 2 distinct safe integers within the opened book's
  `pageCount`; `on` boolean. The same handler pattern and `refusal(channel, field, reason)` log lines
  as `book-state:set-direction`.
- **Preload:** `setBookmarks(bookKey, pages, on)`; nothing else new.
- **Notice wording (`book-state-notices.ts`):** the four texts say "reading position", which no
  longer covers the file. They become (Decisions 2; changed once, here; the page offset of F-040 and
  the direction are settings and are not named):
  - `Couldn't read the reading position and bookmarks for "<name>". They were left unchanged; changes won't be saved.`
  - `Couldn't read the reading position and bookmarks for "<name>". They were kept aside and the book opens at the first page.`
  - `The reading position and bookmarks for "<name>" were saved by a newer version of Book Reader. Changes won't be saved.`
  - `Couldn't save the reading position and bookmarks for "<name>". Book Reader will keep trying.`
- **Renderer store** (`stores/bookmarks-store.ts`, Zustand vanilla): `{ status: 'none' | 'loading'
  | 'ok', readOnly, bookmarkPages: readonly number[], toggle(shownPages), remove(page) }`. Filled
  from the `book-state:load` result for the open book (newest book wins, F-001 AC-6); emptied when
  the book closes. Changes only after main resolves. `bookmarkPages` is what the scrubber's
  `'bookmark'` source reads (AC-8).
- **Pure functions (`lib/bookmarks.ts`, unit-tested):** `bookmarkTarget(spreadPages)` (the lower
  page), `isSpreadBookmarked(spreadPages, bookmarkPages)`, `isBookmark(item, pageCount)`.
- **Jump:** a row click calls F-037's `jumpToPage(page, 'bookmark')`.
- **Test hooks:** `__bookReaderTest.getBookmarks() → { status, readOnly, pages }`,
  `setBookStateLoadDelay(ms)` (if F-012 has none, added like F-007's `setHighlightsLoadDelay`; as
  built it delays only the bookmarks store's adoption of the load result, so the book itself opens
  as fast as before and the loading state lasts 0 ms outside tests: plan, Spec problems 1);
  `bookmarksRows()` for the panel, like `contentsRows()`. e2e helper `writeBookState` gains an
  optional `bookmarks`. F-038's `scrubber()` hook needs no change: its `marks` already carry `kind`.
- **Logging (D10):** as AC-7; key first 8 characters, counts and reasons only.
- **Input map** (both reading directions; checked against F-004, F-006, `docs/releases/v0.2.md`,
  v0.3, v0.4, v0.5 "Input map additions", F-035, F-036, F-037's `Alt+Left` and F-038's focused-bar
  keys (`←`, `→`, `Home`, `End`, `Enter`, `Escape`) on 2026-12-20: `B`
  and `Ctrl+Shift+B` are unused; `Ctrl+D` is also free but is a browser habit for "bookmark this
  site" and two keys for one action aren't needed):

  | Input | Does | Owner |
  |---|---|---|
  | `B` | Bookmarks the shown spread's first page, or removes the shown pages' bookmarks. No `Ctrl`, `Alt` or `Meta`; `Shift+B` acts as `B`; typing in a text input keeps `B`; works on a focused button; one toggle per press (no repeat); nothing with no book open, while loading, while `modalOpen` or while the link question is open | F-039 |
  | `Ctrl+Shift+B` | Opens or closes the bookmarks panel; also with focus in a text input; nothing with no book open, while `modalOpen` or the link question is open | F-039 |

## Specs and files updated at Gate 2
All done: the tests by the build (review round 1), the documents by the product owner on 2026-12-25.
- `docs/releases/v0.2.md` "Input map additions": the `B` and `Ctrl+Shift+B` rows, owner F-039.
- `docs/releases/v0.3.md` `books\<key>.json` table: the `bookmarks` row; "Side panels":
  `sidePanel` gains `'bookmarks'`.
- F-012's notice texts (and any test that pins them): the wording above.
- F-028 AC-3's sweep in `e2e/link-dialog-security.spec.ts` gains `setBookmarks` (junk arguments
  and a valid call while the dialog is open leave the question open with the same address and
  open nothing; the valid call does save its bookmark, as `setBookDirection` saves its direction:
  Decision 15); no assertion is removed or loosened.
- F-038's contrast unit test: the pair `--accent` / `--bg` for the bookmark flag is added (AC-8).
- `docs/features/F-004-navigation.md` "Input map": the same two rows.

## UI
- **Ribbon button:** a 32 px IconButton (lucide `Bookmark`) at the reading-end side of the page
  indicator pill (right in LTR, left in RTL); F-037's Back button has the reading-start side.
  (Changed by F-059, 2026-12-25: in the Margin look the ribbon sits on the bottom bar between the
  track and the page numbers, 36 px; same key and rule.) Empty outline
  in `--text-muted` when off; filled with `--accent` when on; `aria-pressed`; `aria-label` and
  tooltip `Bookmark this page (B)` / `Remove bookmark (B)`. It keeps a text selection when pressed
  (no mousedown default), like the pills. F-038's scrubber runs along the bottom of the same row;
  the button stays above it. In a 640 × 480 window the Back button, the indicator and the ribbon
  button are on one line without overlap (F-038 AC-2's check, repeated with the ribbon in AC-2's
  640 × 480 case).
- **Scrubber mark:** a small flag (8 px wide, 8 px tall) directly above the track at the page's
  place, `--accent`; marks in one pixel column merge as F-038's other kinds do. As built (Decision
  13): a plain square standing on the track, drawn above the indicator pill, so near the middle of
  the bar it lies over the pill's lower padding (up to 10 px); the pointer passes through it. It is
  seen only while the bar is shown. A notched flag shape is a fast-lane follow-up (backlog).
- **Toolbar:** a "Bookmarks" icon button (lucide `BookMarked`, so it differs from the ribbon's
  `Bookmark`) next to "Highlights", `aria-label` and tooltip `Bookmarks (Ctrl+Shift+B)`,
  `aria-pressed` while the panel is open; 32 px below 800 px window width (F-010's rule).
- **Panel:** F-010's dock (right in both directions, 320 px, `--surface`, `--border` divider),
  header `Bookmarks (<n>)` and a close button (X, `Close bookmarks`). **Row:** a button with the
  label (`--text-sm`, tabular numbers), hover and focus on `--accent-soft` with the focus ring; the
  rows of the shown pages use `--accent-soft` and `aria-current="true"`; a `Remove bookmark` icon
  button (Trash) at its right end, shown on hover and focus, always reachable with `Tab`.
- **Narrow window (Decision 14):** in a window under 900 px the panel lies over the page's right
  edge, as every side panel does (ADV-07, 2026-11-26). There, choosing a row jumps, closes the
  panel and puts focus on the toolbar's "Bookmarks" button, as choosing a Contents row does.
  Removing a row leaves the panel open. From 900 px up the panel stays open after a jump.
- **States:** empty (Bookmark icon and AC-3's sentence), loading (F-010's shimmer after 300 ms),
  `changed` book (empty state; F-012's toast already explains), read-only (rows shown, delete
  buttons and the ribbon disabled with the title `Saved by a newer version of Book Reader`).
- Opening and closing slide over 200 ms; none with reduced motion. No toast on success (the filled
  ribbon is the feedback). Three themes and both looks (Classic, Japanese) with existing tokens.

## Edge cases
- Cover alone, wide page alone, odd last page alone (D17): the page shown is marked
- Window narrows to single-page mode (800 px wide) after marking [4, 5]: page 4 shows filled,
  page 5 shows empty
- Both pages of a spread bookmarked (made in single-page mode): `B` removes both in one save
- Scanned and OCR-read pages: page-level, so the same as text pages
- A book with 1313 pages (`javabook.pdf`) and hundreds of bookmarks: one item per page bounds the
  list; the panel list is plain rows (no virtualizing until a test shows a need)
- Bookmark on a page that a newer PDF version no longer has: the book is `changed` (page count
  differs), so the bookmarks aren't used (D4)
- A row for the page already shown: the jump is still made; F-037 records no origin for a target
  in the shown spread
- Two quick `B` presses: each press waits for the previous save to resolve in the per-book queue;
  the end state matches the number of presses
- Quit right after `B`: pending saves are flushed (F-012's `flushAll`)

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (`bookmarkTarget`, `isSpreadBookmarked` in both directions, single page, D17 singles) + e2e (key, button, file, restart, single-page) | `outline.pdf`, `rtl.pdf`, `scanned.pdf` |
| AC-2 | e2e (panel rows, labels, one panel at a time, jump plus F-037 Back, row delete and focus, live update, 640 × 480 toolbar) + e2e (row label with an F-040 offset written before launch) | `outline.pdf`, `DeepWork.pdf`, `two-pages.pdf` |
| AC-3 | e2e (empty, loading delay, no book / library) | `two-pages.pdf` |
| AC-4 | unit (key rules in `lib/input-map`: modifiers, text input, repeat, `modalOpen`) + e2e (go-to input, link question open) | `two-pages.pdf`, `links.pdf` |
| AC-5 | unit (`isBookmark`, field defaults, merge) + e2e (old file, invalid items kept, `changed`, `schemaVersion` 999 byte-identical) | `two-pages.pdf` |
| AC-6 | e2e (relocate; backup and restore) | `highlight-text.pdf` copy, `two-pages.pdf` |
| AC-7 | unit (argument and sender table) + e2e (one refused call; log has no path) | `two-pages.pdf`, `links.pdf` |
| AC-8 | unit (`scrubberMarks` with a `bookmark` source in both directions; the contrast pair) + e2e (`scrubber()` marks, add and remove live, RTL, none while loading) | `outline.pdf` |

AC-1 and AC-2 each hold several behaviours: the tester writes one test per sentence group, each with
the AC id in its name (for example `F039_AC1_rtlFirstPage`, `F039_AC2_deleteMovesFocus`).

**Tier guess:** ordinary; it touches `src/main` (a new IPC handler on the books file), so the review
runs on Opus.

## Decisions (Gate 1, 2026-12-20)
The learner answered the seven Questions with "accept all"; the review findings were decided by the
product-owner agent (`docs/reviews/po-decisions-v0.9.md`).
1. Bookmarks are saved in `books\<key>.json`, next to the page.
2. F-012's four "reading position" toasts become "reading position and bookmarks".
3. Keys: `B` toggles, `Ctrl+Shift+B` opens the panel; no `Ctrl+D`.
4. A bookmark marks the first page of the spread in reading order; a spread is bookmarked when any
   shown page is; `B` removes both.
5. Bookmarks are not in the Markdown export in v0.9.
6. A row shows only the page label; no chapter title, no name.
7. No undo after removing (`B` re-adds).
8. Read-only file: one toast (F-012's, on open); the controls are disabled; no toast on `B`.
9. Removing takes every item of the page; adding only when no valid item exists.
10. F-039 adds the bookmark marks to F-038's bar (AC-8); F-037 owns the `'bookmark'` jump source.
11. The ribbon sits at the reading-end side of the indicator pill.
12. Build order: last in v0.9.

## Decisions (Gate 2, 2026-12-25)
By the product-owner agent (`docs/reviews/po-decisions-v0.9.md`, "F-039 Gate 2").
13. The scrubber mark is accepted as built: an 8 × 8 px `--accent` square standing on the track,
    drawn over the pill's lower padding. Its look is judged in the click-through; a notched flag
    shape is a fast-lane follow-up.
14. In a window under 900 px, choosing a bookmark row closes the panel (ADV-07, as Contents).
15. `book-state:set-bookmarks` has no "link question open" check in main, like
    `book-state:set-direction`: AC-4 stops the keys, and AC-7 lists what main refuses.
16. `bookmarks` stays **required** in `BookStateLoadResult`, as written above. The build made it
    optional so two older test files compile; that is fixed in the fast lane, not written in here.

## Open questions
None.

## Changed by F-063 (2026-12-26)
In the Margin look the panel stands at the left, beside the rail; a row is the ribbon and its one label (`rowLabel`) at 15 px, the current one with a 2 px ink ring. Classic and Japanese: unchanged.
