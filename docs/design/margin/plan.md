# Margin: the migration plan (product owner, 2026-12-25)

This replaces the order in `migration.md`. The builder's findings there ("What the code says") still
hold; its feature table, "Planned work" and "Order, two teams" do not.

## What changed since the estimate

The learner closed the feature scope on 2026-12-25: "after this version. I'm good with the features.
Put the remaining in the Additional and make it another version. after the current version we'll be
working migrating the UI."

| The estimate assumed | Now |
|---|---|
| F-042, F-044, F-046, F-051, F-055, F-056, F-057 are built before or beside the migration | They come **after** it (v0.13 Additional), built directly in Margin |
| F-041 waits and is built for Margin only; F-049 is changed first | F-041, F-048 and F-049 are built in today's layout, so the migration **converts** them |
| The View menu has `Shift pages by one` | No shift item: F-042 adds it |
| Status tabs, the Finished spine, the status button in the record | None: F-056 adds them. A spine knows two states: never opened, and opened |
| Shelf rows, `New shelf`, shelf chips in the record | None: F-057 adds them. Rows are Recent and one row a folder |
| The Export menu and the shared menu component come from F-055 | The View menu (F-061) builds the menu component; F-055 uses it |
| Slips follow turned pages (F-044 first) | No turned pages exist; F-044 must make slips follow them |
| The Notebook has a filter box and rows that open the book (F-051) | Rows as today (F-050): a list to read. F-051 adds both |
| Page and page count reach the Library through F-056's scan | F-060 adds them to the scan itself: the one piece of data the spines still need |

## Rules for every migration feature

1. **Preview until the switch.** Settings > Look: `Classic | Japanese | Margin (preview)`. Classic stays
   the default until F-067. A feature changes only what the reader sees with Margin chosen; Classic and
   Japanese look and behave as before. After every merge the app is fully usable in all three looks:
   no control is unreachable in Margin, even when its final place comes in a later feature.
2. **Behaviour does not change, only its place and look**, unless the feature's own lines say so.
   Keys, saved data, the security baseline and the storage rules stay as they are.
3. **Tests, lighter rule** (`docs/accepted-gaps.md`; the learner finds the pipelines slow):
   - The existing tests run in Classic, the default, and stay untouched until F-067.
   - Each feature adds **one** Margin e2e spec file, one test per AC, and one regression case.
   - Colours and contrast: one unit test over the token table for Light, Sepia and Dark. Layout e2e
     runs in Light; Dark, Sepia and right-to-left get a check only where the AC names them.
   - A helper a Margin test needs (open a panel, go to a page) is made to work in both looks when it
     is first touched, so F-067 mostly changes a default.
   - No full e2e during the migration. One full run, the slow run and the release gate at F-067, when
     the learner says (the packaged smoke test opens visible windows: warn first).
4. **The drawings win over words** for sizes and colours (`README.md` order). A drawing shows the end
   state: anything in it that belongs to v0.13 (tabs, shelves, shift, filter box) is left out.

## The features: 11, and F-069, F-070 and F-057 added on 2026-12-25 (14), and F-051 on 2026-12-26 (15)

Paths are under `src/renderer/src/`, `f/` = `features/`. Sizes are estimates from reading the code.

### F-058 Margin look (preview) · M · spec: draft
- **Reader sees:** a third look in Settings. Chosen, the same screens turn to ink on paper: desk and
  paper colours in Light, Sepia and Dark, the Atkinson font, 4 px corners, hairlines, no shadows, the
  new buttons (filled = do it, framed = chosen, stitched focus ring), messages and questions as slips.
- **In:** `look: 'margin'`; the Margin tokens for three themes; font package; buttons, choices,
  fields, chips, focus ring; message and question style; Settings dialog; link question.
- **Out:** every move of a control or screen; spine colours and texture (F-060); the tick colours (F-059).
- **Files:** `styles.css`, `src/shared/themes.ts`, `components/ui/`, `f/settings/settings-dialog.tsx`,
  `f/notices/`, `link-dialog/`, `package.json` (`@fontsource-variable/atkinson-hyperlegible-next` and
  `-mono`, both `5.3.1`); the one test that changes is `src/shared/themes.test.ts`.
- **Needs:** F-052 (merged). The D14 line (font). A Margin part in the `ui-design` skill (main session).
- **Specs that change:** F-005, F-022, F-028, F-033 (three looks; its AC-4 token set gets a Margin set).

### F-059 Bottom bar · M · spec: draft
- **Reader sees:** one 48 px bar under the pages, always there: page arrows at its ends, `Back to
  page 212`, the chapter line, the track with highlight marks in their own colours, bookmark ribbon,
  page numbers. Go to page opens upward from the numbers. The pages grow by the space the side arrows took.
- **In:** the bar and everything on it; go-to and `Set printed page number…` from the numbers;
  messages and the OCR chip sit above the bar; fullscreen (F-041): the bar steps back and returns at
  the bottom edge.
- **Out:** the title in the bar (F-061, when the toolbar goes); margins (F-065).
- **Files:** `f/navigation/*`, `lib/scrubber.ts` (a mark gets a colour), `f/book-spread/book-view.tsx`
  (the 80 px side strips), `f/notices/notice-stack.tsx`, `f/ocr/ocr-chip.tsx`. F-041's rule needs no
  change: in Margin the arrows become part of its `indicator` overlay.
- **Needs:** F-058; F-041 merged.
- **Specs that change:** F-004, F-006 (fit size), F-037, F-038, F-039, F-040, F-041.

### F-060 Shelf rows of spines · M, may reach L · spec: draft
- **Reader sees:** the Library as rows of cloth spines: Recent, then one row a folder. A spine carries
  the title upright; a book I have opened is as wide as it is long and shows a band for the pages
  read. Missing and unreadable files are white spines. A click opens the book, as a card does today.
- **In:** header (`Add folder`, `Rescan`, `Open a file`); rows and labels; spine sizes, colours,
  texture A; loading, empty, first start, unreachable folder, missing, unreadable; a long row wraps;
  page and page count for every scanned book with a saved position; titles read without making covers.
- **Out:** status tabs, Finished, title search (F-056); shelves (F-057); the record and click-to-select
  (F-062); `Show all <n>` (F-062); covers (they return in the record).
- **Files:** `f/library/*` (new spine and row components beside the cards), `f/open-book/`
  (drop frame, empty state), `src/main/library/`, `src/main/book-state/`, `src/shared/ipc.ts` (two
  optional fields), new `lib/spine.ts`.
- **If still too large:** the grey blanks and the empty-shelf drawing also move to F-062.
- **Needs:** F-058.
- **Specs that change:** F-011, F-012, F-027, F-030 (where Relocate sits).

### F-061 Rail and View menu · L · spec: ready (2026-12-25)
- **Reader sees:** no toolbar. A 56 px rail on the left: Library, Notebook; with a book open Search,
  Contents, Highlights, Bookmarks, View; Settings at the foot. View is one menu: zoom, `Fit spread |
  Fit width`, `Light | Sepia | Dark`, `Left to right | Right to left`, `Fullscreen F11`. The book's
  title moves into the bar. Over the Library: `Back to Moby-Dick` first in the header, and the
  reader buttons leave the rail.
- **In:** the rail and its labels; the View menu and the shared menu component; title in the bar;
  open a file from the Library header, `Ctrl+O` and drop; Notebook reached from the rail (the
  `Books / Notebook` tabs hide); fullscreen: the rail steps back, returns at the left edge.
- **Out:** `Shift pages by one` (F-042); panels stay on the right (F-063); Settings stays a dialog and
  the Notebook keeps today's look (F-064); the `Margin notes` button (F-065).
- **Files:** `app.tsx`, `f/open-book/toolbar.tsx`, every `*-button.tsx`, `f/zoom/zoom-control.tsx`,
  `f/themes/theme-control.tsx`, `f/book-spread/direction-toggle.tsx`, `f/library/library-screen.tsx`,
  `f/notebook/notebook-tabs.tsx`, new `f/rail/`, new `components/ui/menu`.
- **Needs:** F-058, F-059, F-041. The D18 and D20 lines.
- **Specs that change:** F-001, F-005, F-006, F-011 (AC-3), F-021, F-022, F-041, F-043, F-050.
- **If it grows:** split off the View menu as its own run (then 12 features).

### F-062 Book record · M · outline
- **Reader sees:** one click on a spine rings it and opens its record at the right (360 px; full
  width under 900 px): cover, title, file name, `Page 42 of 635` or `Not started`, `Continue on page
  42` or `Start reading`, the latest three highlights and `All 14 highlights in the Notebook`,
  `Remove from recent`. A missing book shows its badge and `Relocate book…`. Double-click, or `Enter`
  twice, opens the book.
- **In:** the above; a read of one book's highlights in main (read-only, as F-050); `Show all <n>`
  for a row longer than two lines (moved here from F-060; test it with 40 books at 900 px).
- **Out:** status button (F-056); shelf chips (F-057); contents in the record (sized M by the builder:
  not built); opening a highlight from the record (F-051).
- **Files:** `f/library/*` (new record), `src/main/notebook/`, `src/shared/ipc.ts`, the preload.
- **Needs:** F-060.
- **Specs that change:** F-011, F-012, F-030, F-050.

### F-069 Library in piles · L · spec: ready (rewritten 2026-12-25)
- **Why:** after F-060 the learner said the Library "does not look like how I see it in the
  pitched design", asked for more looks of the real shelf, and chose: "piles looks awesome".
  Sources: `library-piles.md` and `pitches/2026-12-25-library-looks/piles-final/` (they replace
  `library-2.md`).
- **Reader sees:** books lying flat in piles of at most 8 on shelf boards that flow along the row;
  the book being read lying open on top with its title, page, progress and `Continue reading`;
  `Recent`, then one shelf a folder, the name under each board; eight cloth colours.
- **In:** grid, piles, the lying book, Reading now (the open book as two sheets with the title),
  states, one `Tab` stop a shelf with arrow keys, `Show all` by boards; pictures compared with
  the drawings by the ui-designer at Gate 2. **Out:** the page pictures and chapter (F-070);
  shelves of my own and dragging (F-057).
- **Files:** `f/library/shelves.tsx`, `spine.tsx`, new `reading-now.tsx`, `lib/spine.ts`, new
  `lib/piles.ts`. No main, IPC, cover queue or saved data.
- **Needs:** F-062. Not F-061.
- **Specs that change:** F-004 (input map), F-011, F-012, F-027, F-060, F-062.

### F-070 The open book shows its pages · M · spec: ready (added 2026-12-25)
- **Reader sees:** the two pages I stopped at on the open book, and the chapter under its title;
  a right-to-left book lies the other way round.
- **In:** one document load in the cover queue for the current book (chapter, two pages), memory
  only, 15 s limit; the scan carries `direction` (main, read-only). **Out:** pictures of any
  other book.
- **Files:** `f/library/reading-now.tsx`, `cover-queue.ts`, `pdf/`, new `lib/open-pages.ts`,
  `src/main/book-state/`, `src/main/library/`, `ipc.ts`.
- **Needs:** F-069. **Specs that change:** F-021, F-038, F-060, F-069.

### F-057 Shelves of my own · L · spec: ready (moved here from v0.13 on 2026-12-25)
- **Why:** learner: "Is it possible for me to sort out the shelves. where I can give the name and
  drag them and put it there"; then "yes add my own shelves with dragging to this version".
- **Reader sees:** `New shelf` in the header; shelves of my own as real rows, A to Z, between
  `Recent` and the folders; a book dragged onto a shelf (a drag between two shelves moves, `Ctrl`
  adds), or ticked in its record; a folder's shelf keeps the books not sorted yet; rename and
  delete beside the shelf's name, delete with Undo.
- **In:** the above; saved data (`settings.json` `shelves`, each book file's `shelfIds`), carried
  by backup, restore and relocate. **Out:** hand ordering; reading status (F-056, v0.13).
- **Files:** new `src/main/shelves/`, `src/main/book-state/`, `src/main/library/`, `ipc.ts`, the
  preload, `f/library/shelves.tsx`, `spine.tsx`, the record, `stores/library-store.ts`.
- **Needs:** F-062, F-069, F-070, F-061 merged; the spec's "Check again before the build" first.
- **Piles (2026-12-25):** the drag shows a gap where the book will lie; `Drop here for a new
  shelf` takes the place of the header's buttons during a drag.
- **Specs that change:** F-011, F-012, F-030, F-031, F-060, F-062, F-069; F-056 (v0.13) is
  revised to fit.

### F-063 Panels on the left, one Search panel · M · spec: ready (2026-12-25)
- **Reader sees:** Contents, Highlights and Bookmarks open beside the rail, on the left, one at a
  time, each with the same header. Highlights keeps F-048's chapter headers and five colour squares.
  Search is one panel: the field on top, the results under it; the floating box is gone. On the page
  a match is an outline, never a tint.
- **In:** converting F-048 and F-049 to the new panel; `Ctrl+F` opens the panel with the cursor in
  the field; under 900 px a panel lies over the page.
- **Out:** the Export menu's new entry (F-055); slips.
- **Files:** the three `*-panel.tsx` (one shared dock rule instead of three copies),
  `stores/panel-store.ts`, `f/search/*`, `app.tsx` (order of the panels).
- **Needs:** F-061; F-048 and F-049 merged.
- **Specs that change:** F-010, F-013, F-014, F-039, F-048, F-049.

### F-064 Notebook and Settings as screens · M · spec: ready (2026-12-25)
- **Reader sees:** the Notebook as a white 720 px column with a spine-coloured block before each
  book's name. Settings is a screen, not a dialog: one column of blocks, `Esc` or the rail leaves.
- **In:** both screens and their states; the Look group stays, three choices, until F-067.
- **Out:** the Notebook's filter box and opening a row (F-051).
- **Files:** `f/notebook/*`, `f/settings/*`, `app.tsx`.
- **Needs:** F-061; F-060 (the spine colour of a title).
- **Specs that change:** F-022, F-031, F-033, F-043, F-050.

### F-065 Margin notes · L · spec: ready (2026-12-26) · the riskiest
- **Reader sees:** a rail button `Margin notes` (`M`). On, a spread with highlights opens two 180 px
  margins at Fit spread in a wide enough window; each highlight has a slip level with its first line:
  the note, or one line of the excerpt. Crowded slips fold into `+3`. Pointing at a slip outlines its
  highlight. Elsewhere today's note badge stays.
- **In:** `reading.md`, "Margin notes", except "Editing"; the choice is remembered; the one-page rule
  measures the width before the margins; Dark's quiet slips.
- **Out:** writing in the slip (F-066); turned pages (F-044).
- **Step 0, before the build:** a trial on a crowded spread at 1280 x 800 (pages jump between 469 and
  404 px). If the jump reads badly, the margin space stays reserved while margins are on. The product
  owner decides with the advisor.
  **Decided 2026-12-26, without the trial:** the margins stay on every spread while Margin notes is
  on (the spec's decision 1); no Step 0 run. Accepted by the learner on 2026-12-26.
- **Files:** `f/book-spread/book-view.tsx`, `lib/spread-layout.ts`, `lib/spreads.ts`, new
  `lib/margin-slips.ts`, `f/highlights/*`, the settings store.
- **Needs:** F-059, F-061, F-063, and F-064 merged (`rail.tsx`, `app-events.ts`). May run beside F-057.
- **Specs that change:** F-003, F-006, F-009, F-016, F-029, F-047.

### F-051 Notebook: filter box, a row opens its book · M · spec: ready (added 2026-12-26)
- **Why:** learner, 2026-12-26, on the product owner's recommendation: "yes to all three, go with
  your recommendations". In Margin the Notebook is a screen of its own; rows that cannot be
  clicked read as broken there.
- **Reader sees:** a filter box in the Notebook's column; a row is a button that opens its book at
  that highlight, the page I was reading one Back away. Margin only.
- **Files:** `f/notebook/*`, `stores/notebook-store.ts`, new `lib/notebook-filter.ts`,
  `f/open-book/book-opener.ts`, `src/main/library/allow-list.ts`, `library.ts`, `app-events.ts`.
- **Needs:** F-064 (its column and rows), F-063 (`Ctrl+F`), and F-057 merged (same team,
  `src/main/library/`). Team C, beside F-065 or F-066.
- **Condition:** not merged when F-066 merges: back to v0.13; F-067 does not wait.
- **Specs that change:** F-011, F-014, F-037, F-050, F-064.

### F-066 Write in the margin · M · spec: ready (2026-12-26)
- **Reader sees:** a click on a slip, `Add note` or `N` turns the slip into the editor, in place. It
  grows downward over the slips below, never over the page. Emptying a note leaves an excerpt slip.
  `Highlight deleted.` with Undo sits centred above the bar.
- **In:** `reading.md`, "Editing", "Delete and undo", the `Tab` order. **Out:** anything new in notes.
- **Files:** `f/highlights/margin-slips.tsx`, `note-editor.tsx`, `floating-buttons.tsx`, `lib/margin-slips.ts`,
  `stores/margin-notes-store.ts`, the toast stack's Margin rule; `note-draft.ts` is not changed.
- **Decided at Gate 1:** changing form (margins start or stop showing) closes the editor and saves; while
  the margins show the whole toast stack is centred above the bar.
- **Needs:** F-065. **Specs that change:** F-009, F-016.

### F-067 Margin for everyone · L · spec: ready (2026-12-26)
- **Reader sees:** Margin without choosing it. The Look group is gone from Settings. Someone who had
  Classic or Japanese chosen gets Margin, without a message or an error.
- **In:** the default; the whole test suite starts in Margin: a test of behaviour is moved, a test
  that only checks the Classic or Japanese look or the toolbar is listed for removal with what it
  protected (the product owner signs the list); the new D14, D18, D20 lines; one full e2e, the slow
  run and the release gate, when the learner says.
- **Out:** deleting the old code (F-068).
- **Decided at Gate 1:** the `look` field stays in `settings.json` and only `margin` is valid, so a
  saved Classic or Japanese reads as Margin by F-023's field rule: no schema step. Tests have four
  fates (runs as it is, moved, replaced, removed); the plan's move table is signed before the build;
  the regression suite moves first. 92 spec files: 1 goes, 5 Margin files lose a Classic half, about
  55 are moved, about 24 should run as they are. Full e2e, slow run and release gate after the merge.
- **Files:** `src/shared/themes.ts`, `f/settings/`, `e2e/helpers/launch.ts`, `e2e/helpers/look.ts`,
  the e2e specs (the builder expected 20 to 30 of 76 to need edits).
- **Needs:** F-058 to F-066, and the learner's yes to question 1.
- **Specs that change:** F-033 (retired), and one pass over every spec's UI part by the product owner.

### F-068 Old looks removed · M · spec: ready (2026-12-26)
- **Reader sees:** nothing new. The app is smaller.
- **In:** deleting the toolbar, the page pill, the card grid, the floating search box, the settings
  dialog, `components/art/` (Japanese art, seal), the Classic and Japanese CSS, the Nunito package; the
  saved `look` field is dropped by the storage rules (a schema step if it is removed).
- **Out:** any change of behaviour. **Files:** as listed. **Needs:** F-067. **Specs:** F-033, F-034 (dropped).
- If F-067 turns out small, this is done inside it (then 10 features). **Decided 2026-12-26: F-067 is
  large, so F-068 stays a feature of its own.** It changes no saved data (the `look` field stays, no
  schema step in v0.12) and edits no e2e test; only proven-unreachable code and CSS is deleted.

## Order and pairs

| Step | Team A | Team B | Why this way |
|---|---|---|---|
| 1 | F-058 | | Everything stands on its tokens and `styles.css` |
| 2 | F-059 | F-060 | Reader (`f/navigation`, `book-view.tsx`) and Library (`f/library`, `src/main/library`): they share only `styles.css`, one block each at its end |
| 3 | F-061 | F-062 | Rail owns `app.tsx`, the buttons, `library-screen.tsx`, the Library header and the `Books / Notebook` choice (moved into `stores/library-store.ts`); the record owns rows, spines, the record files, `cover-queue.ts`, `features/library/index.ts`, `src/main/notebook`, `ipc.ts`. Shared, own lines each: `styles.css`, `stores/library-store.ts`, `e2e/helpers/library.ts` (spec review 2026-12-25, finding 1) |
| | | | **Changed 2026-12-25:** F-062 needs nothing of F-059, so it starts as soon as F-060 is merged, beside F-059; F-061 starts after F-059 merges. F-062 moves the `Books / Notebook` choice into the store; F-061 uses it |
| 3b | | F-069, then F-070 | Rewritten 2026-12-25 for the Piles look (`library-piles.md`), split in two: F-069 needs no document load and no main change; F-070 adds the page pictures, chapter and direction. Right after F-062, same team. Neither needs F-061 |
| 3c | | F-057 | Moved here from v0.13 on 2026-12-25; revised for Piles (`PilesDrag`). After F-070, same team; **needs F-061 merged** (the header holds `New shelf` and the drop place). Writes saved data: no accepted gaps there |
| 4 | F-063 | F-064 | Panels and search; Notebook and Settings. Both touch `app.tsx` in different places: the plans confirm, else one after the other |
| | | | **Changed 2026-12-25:** one after the other in Team B, F-063 then F-064: both change `app.tsx` and `rail.tsx`. Team C builds F-070 and F-057 beside them (shared: `styles.css` only) |
| 5 | F-065 | F-051 (Team C, after F-057 and F-064) | F-065 changes page size and `book-view.tsx`; F-051 the Notebook, the opener and `src/main/library/`. Shared: `app-events.ts` (own lines), `styles.css` |
| 6 | F-066 | F-051, if still building | Stands on F-065. F-051 not merged at F-066's merge: back to v0.13 |
| 7 | F-067 | | Touches the whole test suite |
| 8 | F-068 | | Deletes shared files |

**Never side by side:** `styles.css` blocks of the same screen; `book-view.tsx` (F-059, F-065);
`app.tsx` and the buttons (F-061, then F-063 and F-064); `f/library/` (F-060, F-062);
`f/highlights/` (F-065, F-066). The backlog lane may run beside any step except 1, 7 and 8.

## The numbers, honestly

- **11 pipeline runs in 8 steps**: 7 M, 1 M that may reach L, 3 L. 10 if F-068 fits into
  F-067; 12 if the View menu must leave F-061. The builder's estimate was 9 new features and 10
  planned ones beside them (19 runs); moving those ten behind the migration costs two conversions
  (panels with search; fullscreen inside the bar and the rail) and saves building F-041, F-049, F-056
  and F-057 twice.
- **Riskiest: F-065 Margin notes.** It changes the page size while reading and must hold for
  right-to-left, cross-page highlights, crowding and the keyboard order. Hence Step 0.
- **Likeliest to grow: F-061** (every toolbar button moves) and **F-067** (the test suite).
- Full specs exist for F-058, F-059 and F-060. The others are written when these three are merged:
  what the preview costs in tests and in `styles.css` decides how large the later ones may be.

## After the migration: what each v0.13 spec must change

> **No longer applies (learner, 2026-12-26).** v0.13 and every spec in this table were dropped unbuilt
> (`ROADMAP.md`, "Dropped"). Kept as history.

| Spec | Margin revision |
|---|---|
| F-051 | Moved into v0.12 on 2026-12-26 and revised (above); the record's `All 14 highlights` line stays as it is |
| F-042 | The switch is the View menu item `Shift pages by one`, not a toolbar button |
| F-055 | Export menu in the panel header of F-063; uses F-061's menu component instead of building one |
| F-056 | Status tabs with counts, the Finished spine (full band, check), the record's status button, the 220 px title search and the "nothing left" sentences; no card More menu |
| F-057 | Moved into v0.12 on 2026-12-25 and revised (above) |
| F-056 | Also: fit the status to F-057's shelves as built (no "More" menu on a card; a status tab filters every shelf) |
| F-044 | Margin slips follow a turned page |
| F-046 | The `Turn page` button in ink style; depends on F-041 as converted by F-059 and F-061 |
| F-053, F-054 | Settings screen instead of the dialog |
| F-015 | Must respect the margins |
| F-034 | Falls away with the Japanese look |
