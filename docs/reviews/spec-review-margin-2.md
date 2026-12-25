# Spec review: F-061, F-062 (Margin, steps 4 and 5)

## Round 1 — 2026-12-25

| Spec | Verdict | Must fix | Should |
|---|---|---|---|
| F-061 Rail and View menu | NEEDS CHANGES | 4 | 6 |
| F-062 Book record | NEEDS CHANGES | 6 | 3 |

Speed first: only what would stop or mislead a planner or builder, or what a reader meets in normal use.
Checked by reading the specs and the code on `main`; F-058 to F-060 judged by their specs. No test or
build was run. One finding covers both specs (side by side).

## Must fix before Gate 1

### 1. Both: they are not safe to build side by side as written
- Where: F-061 lines 21-27; F-062 lines 22-27.
- Problem: each states a condition that is false. F-062 changes more than "its own files" (F-060's
  spine and row components, `cover-queue.ts`, `features/library/index.ts`). F-061 changes more than "the
  header": the Books/Notebook tab is local state in `library-view.tsx` (the rail cannot reach it),
  `library-screen.tsx` chooses between the empty state and the Library and focuses the heading, and
  `libraryButtonRef` takes focus on close. F-062 AC-3's Notebook line switches that same tab.
- Fix: replace both conditions with an ownership line. F-061 owns `library-screen.tsx`, the header, the
  tab state (moved to a store with `showNotebook()`) and `library-button` / `back-to-book-button`. F-062
  owns rows, spines, record, `cover-queue.ts` and main. F-062's Notebook line calls the tab setter it
  finds; whichever merges second changes that one call. Shared: `styles.css`, `stores/library-store.ts`,
  `e2e/helpers/library.ts`.

### 2. F-061: in fullscreen the rail covers the bar's left arrow
- Where: AC-6 (lines 89-95), Fullscreen line 28-30; F-059 AC-1 (arrows at the bar's two ends).
- Problem: the left 48 px zone and the bottom 48 px zone overlap in the corner. A pointer going to the
  bar's left arrow also brings up the full-height rail, which lies over it (`Settings` sits there). In
  normal fullscreen reading the previous-page arrow (next-page in RTL) cannot be clicked.
- Fix: add to AC-6: "In fullscreen the rail ends above the bar (bottom 48 px); with the pointer on the
  bar's left arrow, a click turns the page."

### 3. F-061: what `Library` and `Notebook` do on the Library itself, and with an empty Library
- Where: AC-5 (lines 82-88), Scope line 46-47.
- Problem: not said what `Library` does while the Notebook shows, or what a second click does on either
  (today the button toggles back to the book). With no book, no folder and no Recent, `LibraryScreen`
  draws the empty state, not `LibraryView`, so a rail `Notebook` button has nothing to switch and the
  highlights of books no longer listed are unreachable.
- Fix: add to AC-5: "`Library` on the Notebook shows the books; `Library` on the books returns to the
  open book (with no book it does nothing); `Notebook` on the Notebook does nothing. `Escape` and
  `Ctrl+L` return to the book from both. With no book, `Notebook` shows the Notebook also when the
  Library is empty."

### 4. F-061: earlier Margin tests and one F-059 rule must change, and the spec does not allow it
- Where: Test plan lines 127-129; AC-4 (line 79-81); Specs updated line 144-145.
- Problem: only Classic tests are mentioned. F-058 AC-7 (toolbar on top) and AC-5 (`Tab` through the
  toolbar) and F-060's tabs in the header will fail by design; a builder may not edit a test without
  being told. AC-4 "title shortens first" contradicts F-059 AC-7 and its edge case ("the chapter line
  is the first to shorten"). `long-title.pdf` has one page and no chapter line, so it cannot prove which
  shortens first.
- Fix: add, as F-062 does: "F-058's, F-059's and F-060's Margin tests change where this feature changes
  the rule (toolbar, tabs, shortening order); the tester moves those steps and names them." Say AC-4
  replaces F-059 AC-7's order. Fixture: a copy of `outline.pdf` with a long file name (builder checks it
  has no Info title). Add F-058 and F-060 to "Specs updated".

### 5. F-062: the page has no book key to send
- Where: Data lines 95-99; AC-5 line 79.
- Problem: "argument the book's key", but `LibraryBook` and `RecentBook` (`src/shared/ipc.ts`) carry no
  key, and F-060 adds only `page` and `pageCount`. The call cannot be made.
- Fix: the argument is the book's path. Main accepts it by `library.isKnownPath` (the allow-list of
  `library:open`), derives the key itself (the scan's own key; for a Recent book outside the folders
  without touching a network path), then reads only `highlights\<key>.json`.

### 6. F-062: the printed page number (F-040) never reaches the record
- Where: AC-2 line 63; Data lines 96 and 103.
- Problem: the offset lives in `books\<key>.json`; neither the scan nor the new call returns it. The
  builder cannot show the F-040 form for a closed book, and highlight pages would disagree with the
  Highlights panel and the Notebook.
- Fix: the answer also carries `pageOffset` (as `NotebookBook.pageOffset`, F-050); the record uses it
  for `Page N of M`, `Continue on page N` and the highlight rows. PDF labels of a closed book are not
  read (as the Notebook today).

### 7. F-062: the selected book's cover may never be made
- Where: AC-2 line 60 and 64; Data lines 101-102.
- Problem: `createCoverQueue.enqueue` ignores a path already seen since the queue was made. F-060 sends
  every spine near the view through the queue for its title, so asking for the cover of the same path
  does nothing: the shimmer stays for good. It would also wait behind all pending titles.
- Fix: add to Data: "The cover request is accepted for a path already handled as a title item and goes
  to the front of the queue." Test AC-2 on a book whose title was just read.

### 8. F-062: a double-click breaks when the record opens under the pointer
- Where: AC-1 lines 53-55; AC-7 line 89-90.
- Problem: the first click opens a 360 px record. The centred rows narrow and re-wrap, so the second
  click can land on another spine; under 900 px it lands on the record. Double-click then does nothing
  or selects the wrong book.
- Fix: add to AC-1: "The second click of a double-click opens the book of the first, wherever it lands
  (the event's click count, not its target)." Cover 640 x 480 in the test.

### 9. F-062 and F-061: `Escape` with a record open over a book
- Where: F-062 AC-1 line 56; F-061 AC-5 line 85.
- Problem: `app-events.ts` closes the Library on `Escape` unless the press was already used, and its
  listener is registered before any the record adds to `window`. One press closes the whole Library.
- Fix: F-062 AC-1: "Over an open book the first `Escape` closes the record only; the next returns to the
  book (and only a later one leaves fullscreen)." The record takes the key before the window listener
  and calls `preventDefault`.

### 10. F-062: under 900 px, `Tab` goes to spines the record hides
- Where: AC-7 lines 90-92.
- Problem: the record covers the body, yet `Tab` goes "on to the next spine", so focus moves to things
  the reader cannot see.
- Fix: "At full width the rows behind the record are `inert`; `Tab` stays in the header and the record.
  Beside the rows, `Tab` goes spine, record (main button first, `Close` last), next spine."

## Should (cheap, fix in the same pass)

| # | Spec, line | Problem | Fix |
|---|---|---|---|
| 11 | F-061 AC-2, line 68 | "A second click closes it" cannot happen for Settings: a modal `<dialog>` covers the rail | Exclude Settings; it closes as today |
| 12 | F-061 line 28, AC-6 | "No new rule in `lib/fullscreen.ts`" misleads: the `toolbar` control is wanted by `zones.top`, computed there; a left zone needs a rule change | Say the Margin toolbar zone is `x < 48`, with a unit test |
| 13 | F-061 AC-3, line 77 | In fullscreen F-041 gives focus to the page when the last open thing closes, not to `View` | "returns to `View` (in fullscreen reading: to the page, as F-041)" |
| 14 | F-061 AC-3, line 70 | At 640 x 480 a menu beside `View` (low in the rail) runs off the window | "The menu stays fully inside the window" |
| 15 | F-061 AC-3, lines 72 and 75 | In fullscreen the menu item must offer leaving (F-041 reads `Leave fullscreen`). `until 07:00`: F-043 shows it only after a manual pick, not while the evening theme is in force | "`Leave fullscreen` while in it"; state the exact condition for `until` |
| 16 | F-061 AC-4 | The page's `h1` is the toolbar's title; without a toolbar it is lost | "The bar's title is the `h1`" |
| 17 | F-062 AC-4, line 75 | A missing book's cover cannot be made; AC-2 says "shimmer until made" | Show the cached cover, else the placeholder, no shimmer |
| 18 | F-062 line 119-120 | "Highlights are read from disk" differs from F-050's read rules (the loaded entry for the open book, else peek) | Use F-050's rule; drop the debounce remark |
| 19 | F-062 AC-1, line 54 | Not said what a later single click on the selected spine does (`Enter` again opens) | "A single click on the selected spine keeps the record; only a double-click or `Enter` opens" |
