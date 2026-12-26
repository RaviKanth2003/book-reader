---
id: F-061
title: Rail and View menu
release: v0.12
status: done (review)
depends_on: [F-001, F-005, F-006, F-011, F-021, F-022, F-041, F-043, F-050, F-058, F-059, F-060]
---

Drafted 2026-12-25 by the product-owner agent from `docs/design/margin/plan.md` (F-061).
Gate 1: `ready`, product-owner agent, 2026-12-25, after the last check against `main` with F-058,
F-059 (`0e00328`) and F-060 merged; see "Decisions (Gate 1)". No second spec-review round (learner,
2026-12-25: "pushing this version as quickly as possible").
Spec review round 1 applied 2026-12-25 (`docs/reviews/spec-review-margin-2.md`): findings 1 to 4 and
11 to 16, all accepted.

## User story
As a reader, I want every tool in one narrow rail at the left and every view choice in one menu, so
that no toolbar sits above my pages and I always know where a control is.

Learner, 2026-12-25: "Yes I'm good with the UI design." Step 4 of 11
(`docs/design/margin/plan.md`); ROADMAP D18 and D20 as changed that day. In the Margin look only;
Classic and Japanese keep the toolbar.

## Build order and shared files
- **Starts now** (2026-12-25): F-058, F-059 and F-060 are in `main`. It runs beside **F-062**
  (book record, being built) and then beside **F-069** (Reading now and shelves) by the split
  below. Never beside F-063 or F-064 (`app.tsx`).
- **Who owns what in the Library (both specs say the same):** F-061 owns
  `features/library/library-screen.tsx` (empty state or Library, first focus), the Library's header,
  `library-button.tsx`, `back-to-book-button.tsx`, and `features/notebook/notebook-tabs.tsx`. F-062 (and
  F-069 after it) owns the rows, the spines, the record, Reading now, `cover-queue.ts`,
  `features/library/index.ts` and main; **the first focus inside the Library's body stays theirs**
  (the first spine today, `Continue reading` after F-069). Shared, each adds its own lines:
  `styles.css` (one block each at the end), `stores/library-store.ts`, `e2e/helpers/library.ts`.
- **The `Books / Notebook` choice.** On `main` it is still local state in `library-view.tsx`
  (`useState<LibraryTab>('books')`). F-062 moves it into `stores/library-store.ts`: `tab: 'books' |
  'notebook'`, `setTab(tab)`, `showNotebook()`; `show` and `hide` set `tab` to `'books'`
  (`docs/plans/F-062-plan.md`, sections 2 and 3). The rail uses these. **If F-062 has not merged
  when this build starts, the builder does not wait:** they add exactly those three members, with
  those names and that meaning, and the one change in `library-view.tsx` that reads `tab` from the
  store, and nothing else of F-062. The lines are then the same in both branches; whichever merges
  second keeps F-062's version. If the rail needs more of the store (the Notebook with no book and
  an empty Library, AC-5), it adds its own members beside them.
- Other files (the planner confirms): `app.tsx`, `features/open-book/toolbar.tsx` (not drawn in
  Margin), every toolbar `*-button.tsx`, `features/zoom/zoom-control.tsx`,
  `features/themes/theme-control.tsx`, `features/book-spread/direction-toggle.tsx`,
  `features/fullscreen/*`, `lib/fullscreen.ts`, F-059's bar (the title), new `features/rail/`, new
  `components/ui/menu`.
- **Fullscreen:** in Margin the rail takes the place of F-041's `toolbar` control. That needs one
  rule change in `lib/fullscreen.ts`: in Margin the zone that shows the `toolbar` control is the
  left 48 px (`x < 48`) instead of the top 48 px; unit-tested in the `controlsShown` table. Classic
  and Japanese keep the top zone. (The side arrow strips are gone since F-059, so the left edge is
  free.)
- **If the plan finds it too large for one run**, the View menu becomes its own feature and this one
  keeps zoom, theme, direction and fullscreen as today's controls in a plain strip of the menu's
  place; the planner says so before the build.
- Design sources: `screens.md` parts 1 and 5, `buttons.md`, `agreed-base.md` ("Every screen").
  Drawings to open: `DetailView`, `DetailReading`, `DetailLibrary`, `DetailNarrow`. A drawing shows
  the end state: `Margin notes` (F-065), `Shift pages by one` (F-042), `New shelf`, the status tabs
  and the title search are not part of this feature.

## Scope
In (Margin look):
- No toolbar. A 56 px rail at the left of every screen: `Library`, `Notebook`; with a book shown
  `Search`, `Contents`, `Highlights`, `Bookmarks`, `View`; `Settings` at the foot
- The View menu: zoom, `Fit spread | Fit width`, `Light | Sepia | Dark`, `Left to right | Right to
  left`, `Fullscreen`; and the menu component it is built from (F-055 will reuse it)
- The book's title on F-059's bar
- The Library: the heading `Library`; over an open book `Back to <title>` first in the header; the
  `Books / Notebook` tabs are not drawn (the rail has both)
- Fullscreen (F-041): the rail steps back and returns at the left edge
Out (comes in the named feature; not backlog):
- `Shift pages by one` in the menu: F-042. The `Margin notes` button: F-065
- Panels on the left and the one Search panel: F-063. Panels, the search box and the result list
  stay where they are, on the right
- Settings as a screen and the Notebook's new look: F-064. `Settings` opens today's dialog
- Any change to what a key does, to zoom steps, the evening theme or the saved settings

## Acceptance criteria
- AC-1 (the rail): Given `outline.pdf` open in Margin in a 1280 x 800 window, then no toolbar is
  drawn, and a rail 56 px wide runs down the left edge with, from the top, `Library`, `Notebook`,
  `Search`, `Contents`, `Highlights`, `Bookmarks`, `View`, and `Settings` at its foot. Each is a
  44 px button with a 24 px icon and its name as `aria-label`; the name shows in a label to the
  right of the button on hover and on keyboard focus (with today's shortcut where one exists:
  `Search (Ctrl+F)`). The reading view starts right of the rail and F-059's bar spans it; the
  spread has F-006's fit size for that area. In a 640 x 480 window every rail button is fully
  visible.
- AC-2 (the buttons do what the toolbar's did): Given AC-1, when I click `Search`, `Contents`,
  `Highlights`, `Bookmarks` or `Settings`, then the same thing opens as from the toolbar today, in
  the same place, and the button shows it is on with a 2 px ink frame and `aria-pressed="true"`;
  a second click closes it (not Settings: its dialog covers the rail and closes as today). `Ctrl+F`, `Ctrl+Shift+C`, `Ctrl+Shift+H`, `Ctrl+Shift+B` and `Ctrl+,`
  act as today and set the same frame. `Tab` from the page reaches the rail first, top to bottom.
- AC-3 (the View menu): Given AC-1, when I click `View`, then a menu 280 px wide opens right of the
  rail with, in this order: `− 100% +` (zoom out, the zoom now, zoom in); `Fit spread | Fit width`;
  `Light | Sepia | Dark`; `Left to right | Right to left`; `Fullscreen` with `F11` at its right (`Leave fullscreen` while
  in fullscreen). The menu stays fully inside the window, also at 640 x 480.
  The choice in force in each group has the ink frame. Each control does what its toolbar control
  does today (F-006, F-005, F-021, F-041) and the menu stays open after it, except `Fullscreen`,
  which closes it. After a manual theme pick during the evening (F-043 AC-3, the one case
  where the toolbar's theme control shows it today) the theme group shows `until 07:00` with the
  evening's end time; at no other time. `Escape`, a click outside, or `View` again closes the menu and focus
  returns to `View` (while reading in fullscreen: to the page, as F-041 Decision 9). With the keyboard: `Enter` on `View` opens it with focus on its first control,
  `Tab` and the arrow keys move inside it, and the page does not turn while it is open.
- AC-4 (title on the bar): Given `outline.pdf` open in Margin, then the book's title (F-027) stands
  on the bar before the chapter line, in ink 600, and it is the page's `h1` (the toolbar's
  title was; on the Library and the Notebook, where the bar is hidden, the heading `Library` or
  `Notebook` is the `h1`, so each screen has one). In a 900 px wide window the title is the first thing on the bar to shorten, with an
  ellipsis, and the chapter line the second; the full title shows on hover. **This replaces F-059
  AC-7's order** ("the chapter line is the first to shorten"), which held while the bar had no
  title. Tested with a copy of `outline.pdf` under a long file name, made by the test (it has
  chapters). `outline.pdf` has an Info title of its own, "Outline", so the test removes the Info
  title from its copy: then the file name is the title (F-027) and it is long enough to shorten.
  The fixture itself is not changed (PO, 2026-12-25, during the build).
- AC-5 (Library and Notebook): Given `outline.pdf` open in Margin, when I click `Library` (or press
  `Ctrl+L`), then the Library covers the reading view, its header starts with `Back to <title>` and
  then the heading `Library`, the rail shows only `Library` (framed), `Notebook` and `Settings`,
  and the bar is hidden. `Back to <title>`, `Escape` or `Ctrl+L` returns to the book. When I click
  `Notebook`, then the Notebook (F-050) shows in the same place with `Notebook` framed, and no
  `Books / Notebook` tabs are drawn. `Library` on the Notebook shows the books; `Library` on the
  books returns to the open book (with no book it does nothing); `Notebook` on the Notebook does
  nothing. `Escape` and `Ctrl+L` return to the book from both. With no book open the rail shows the
  same three buttons, `Notebook` shows the Notebook also when the Library is empty (no folder, no
  Recent: the empty state is the books' view, not the whole screen), and a file opens through the
  header's `Open a file`, `Ctrl+O` or a drop.
- AC-6 (fullscreen): Given `outline.pdf` in fullscreen in Margin with the pointer in the middle and
  focus on the page, then after 1,500 ms the rail is not visible (`opacity: 0`, `pointer-events:
  none`, still in the page) and the pages' boxes do not change when it goes or returns. When the
  pointer moves to within 48 px of the left edge, the rail is visible within 200 ms; `Tab` onto a
  rail button shows it; while the View menu, a panel, the search box or Settings is open it stays.
  In fullscreen the rail ends above the bar (the bottom 48 px), so it never covers the bar's left
  arrow: with the pointer on that arrow, a click turns the page.
  On the Library, and with no book, the rail stays visible in fullscreen. `F11` and `Escape` act as
  F-041 says.
- AC-7 (no toolbar; changed by F-067, 2026-12-26): Given `outline.pdf` open on page 2, then no
  toolbar (`header`) exists, and every control the old toolbar held is on the rail, in the `View`
  menu, on the bar or on the Library: Library, Contents and Settings on the rail (Open is `Open a file` on the
  Library, and `Ctrl+O` everywhere); Zoom in, Zoom out, Fit
  spread, Fit width, Light, Sepia, Dark, the two reading directions and Fullscreen in the `View`
  menu; the book's title on the bar. Opening and closing the menu leaves the book on page 2.
  (Until F-067 this AC said: "Given Classic chosen again after Margin, then the toolbar is back
  with every control and no rail is drawn." There is no Classic to choose any more.)

## Data and interfaces
- No saved data, no IPC, no new setting, no new key. The input map (F-004) is unchanged.
- `components/ui/menu`: one menu component (a button that opens a panel of controls; closes on
  `Escape`, outside click and its button; returns focus). The View menu is its first user.
- The open View menu counts as "something open" for F-041's rule and blocks page keys as Settings
  does today (`modalOpen` or the same guard; the planner picks).
- Test hook: `controls().toolbar` reports the rail in Margin.

## UI
Follows `docs/design/margin/` and the `ui-design` skill's Margin part.
- Rail: paper colour, a 1 px hairline at its right; icons muted until hover or focus, ink when on;
  on = 2 px ink frame (never a filled block: filled means "do it"); 4 px between buttons.
- Menu: paper, 1 px ink edge, no shadow, 4 px corners; controls 36 px; a hairline above the last block;
  numbers in the Mono font.
- States: no book (three buttons); Library over a book (three buttons, `Back to <title>`); a book
  loading (the reader buttons show once the book is shown, as the toolbar's do today); read-only
  storage and errors keep today's messages.

## Edge cases
- Right-to-left books: the rail stays at the left; only the bar mirrors (F-059).
- Fullscreen from the Library or with no book: `F11` only, since `View` shows with a book (the
  toolbar's Fullscreen button showed on every screen). Proposed as an accepted gap.
- Under 900 px a panel lies over the page as today; the rail is never covered.
- A very long title: AC-4's ellipsis; the chapter line shortens after it.
- The link question, the meaning popup and messages: unchanged; a message still sits above the bar.
- The evening theme changes while the menu is open: the frame follows.

## Test plan
Lighter rule: one test per AC in one new spec file (`e2e/margin-rail.spec.ts`); rare cases go to the
plan's "Accepted gaps". The Classic toolbar tests stay unedited. **F-058's, F-059's and F-060's
Margin tests change where this feature changes the rule** (the toolbar on top and `Tab` through it,
F-058 AC-5 and AC-7; the `Books / Notebook` tabs in the header, F-060; the shortening order, F-059
AC-7): the tester moves or rewrites those steps for Margin, weakens nothing for Classic or Japanese,
and names each in the report. `e2e/margin-library.spec.ts` has no step on the `Books / Notebook`
tabs or on the heading, so that file stays as it is (PO, 2026-12-25, during the build). The builder edits no test. A helper that a Margin test needs
(open a panel, open Settings) is made to work in both looks when it is first touched.

| AC | Test type (unit / e2e / manual) | Fixture from test-fixtures/FIXTURES.md |
|---|---|---|
| AC-1 | e2e (rail box, order, names, label on hover and focus, fit size, 640 x 480) | `outline.pdf` |
| AC-2 | e2e (five buttons and their keys, frame, `Tab` order) | `outline.pdf` |
| AC-3 | e2e (menu order; one action a group; stays open; `Escape` and focus) + unit (the menu component: open, close, focus return) | `outline.pdf` |
| AC-4 | e2e (title on the bar, `h1`; at 900 px the title shortens before the chapter line) | `outline.pdf`, and a copy of it under a long file name with its Info title removed |
| AC-5 | e2e (Library over a book, Back, Notebook and back, second clicks, no book with an empty Library) | `outline.pdf` |
| AC-6 | unit (`controlsShown`: the left zone in Margin, the top zone elsewhere) + e2e (hidden after 1,500 ms, left zone, `Tab`, menu holds it, page boxes, a click on the bar's left arrow) | `outline.pdf` |
| AC-7 | e2e `F061_AC7_noToolbarEveryControlInMargin` (no `header`; each former toolbar control found by name in its Margin place; page unchanged) | `outline.pdf` |

Light only in e2e. Regression case: AC-2's test.

## Gate 2 (2026-12-25)
Product acceptance **Accept**, product-owner agent (`docs/reviews/po-decisions-margin.md`, "F-061
Gate 2"). The merge is the main session's, once the feature's e2e specs, `margin-record` and the
regression suite pass on `22ae462`. No full e2e during the migration.
- As built and accepted: `showNotebook()` also shows the Library screen (the rail opens the
  Notebook over an open book); a chosen control's frame uses `--focus-ring` (white in Dark); the
  menu's keys and focus rule are pure functions in `lib/menu.ts` with unit tests, its drawing is
  proven by e2e; the empty first screen has an `h1` `Library` for screen readers only; the View
  menu has a small label over each group.
- **Where the drawings differ** (`DetailReading`, `DetailView`): the bar's title is drawn in ink
  600 (built muted, as AC-4 said), the rail's buttons 4 px apart (built 8, as "UI" said), a
  hairline only above the menu's last block (built between all groups). The drawings win
  (`plan.md` rule 4): done before the merge, with the review's 6 px gap under 1180 px. Only the
  rail icons' colour at rest is left (backlog, ui-designer).
- The plan's gaps are in `docs/accepted-gaps.md`, two of them as backlog lines `→ QA team`.
- Specs brought up to date ("changed by F-061, 2026-12-25"): the list below, and F-004's input map.

## Specs updated at Gate 2 (done 2026-12-25)
F-001 (Open), F-005, F-006, F-021 (their controls in Margin), F-011 (AC-3, the header), F-022,
F-041 (the rail and its left zone), F-043 (`until`), F-050 (tabs), F-058 (AC-5, AC-7: no toolbar),
F-059 (the title; AC-7's shortening order), F-060 (the header without tabs).

## Decisions (Gate 1, 2026-12-25)
Decided by the product-owner agent. Spec review: `docs/reviews/spec-review-margin-2.md`, round 1,
all findings applied. Checked against `docs/process.md` §4: passes; every dependency is done.
1. The menu stays open after a choice, except `Fullscreen` (zoom is pressed several times).
2. The title stands on the bar before the chapter line, in ink, and is the first to shorten.
3. Fullscreen without a book is `F11` only: `View` shows with a book.
4. One run; the planner may split off the View menu before the build.
5. The builder does not wait for F-062: the store members are fixed by F-062's plan (Build order).
6. Checked against `main` as merged:
   - F-059's bar (`features/navigation/margin-bar.tsx`) is the `data-overlay="indicator"` element
     and holds `bar-chapter`, whose title part already shortens (`truncate`); the book's title goes
     before it. `F059_AC7_messagesAboveAndNarrow` is the test whose order changes (Test plan).
   - `lib/fullscreen.ts`: `pointerZones` gives `top: y < EDGE_PX` and `controlsShown` shows
     `toolbar` for `zones.top`. In Margin the rail needs `x < 48` instead: the planner chooses
     whether the look goes into `pointerZones` or a new zone is added; Classic's table rows stay.
   - `features/open-book/toolbar.tsx` holds the `h1`, the Open button and, over the Library, the
     Back button; `app.tsx` draws it above `<main>`. In Margin none of it is drawn and each piece
     has its new place (the bar, the Library header, the rail).
   - `theme-control.tsx` shows `(until <time>)` only when the evening theme is overridden by a
     manual pick: AC-3 says the same.
   - `library-view.tsx` has a hidden `h2` heading and the `NotebookTabs`; in Margin the heading
     becomes visible (`Library`, 24/600) and the tabs are not drawn.
   - Tests on `main` that this feature changes, all Margin: `F058_AC5_stitchedFocusRing` and
     `F058_AC7_nothingMoves` (`e2e/margin-look.spec.ts`), `F059_AC7_messagesAboveAndNarrow`
     (`e2e/margin-bar.spec.ts`). The tester changes them (Test plan); the builder does not.
     `e2e/margin-library.spec.ts` was listed here for its tab steps; it has none (its `Tab` steps
     are the key, on spines and cards), so it is unchanged (PO, 2026-12-25, during the build).

## Open questions
None.

## Changed by F-063 (2026-12-26)
AC-2's "opens in the same place": in Margin the four panels open beside the rail, at the left, and `Search` is a panel, not a box.

## Changed by F-057 (2026-12-26)
The Library header's group is `New shelf`, `Add folder`, `Rescan`, `Open a file`. While a book is
dragged the group's room is one dashed place, `Drop here for a new shelf` (the buttons stay when I
already have 30 shelves); nothing below moves.

## Changed by F-064 (2026-12-26)
AC-2's Settings line: in Margin the rail's `Settings` shows the Settings screen and a second press leaves it; nothing covers the rail. While the screen shows, the rail has `Library`, `Notebook` and `Settings` only, with `Settings` alone framed; the book's tools come back with the book.

## Changed by F-051 (2026-12-26)
AC-5's "a file opens through the header's `Open a file`": that button (and `Add folder`) stands on the Library's books only. On the Notebook the heading line holds only `Back to <title>`, and a file opens with `Ctrl+O` or a drop. `Ctrl+L` and `Escape` are unchanged, except that `Escape` in the Notebook's filter box with text in it only clears the box. The rail's `Notebook` shows the Notebook with the filter text and the opened row of this session.

## Changed by F-065 (2026-12-26)
Scope and AC-2's list of rail buttons: with a book shown the rail has `Search`, `Contents`, `Highlights`, `Bookmarks`, `Margin notes`, `View`. `Margin notes` (key `M`, tip `Margin notes (M)`) is a toggle with `aria-pressed` and the 2 px ink frame while on; it opens no panel. While it is on but the margins cannot show, it stays pressed and its hint reads `Margin notes show at Fit spread` or `Margin notes show in a wider window`. Over the Library, the Notebook and Settings it is hidden with the other book buttons.
