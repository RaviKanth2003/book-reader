# Plan: F-060 Shelf rows of spines

Date: 2026-12-25. Spec: `docs/features/F-060-shelf-rows-of-spines.md` (ready). Release v0.12
(ROADMAP, "v0.12 Margin"; there is no `docs/releases/v0.12.md`). Build after F-058 is merged.

## Spec problems
None blocks the build; none needs the learner. Readings the plan uses (product owner confirms at Gate 2):
1. `Remove from recent` shows on **every** Recent spine (hover and focus), not only a missing one:
   "as on today's Recent card", and otherwise it would be out of reach. So `Tab` passes through it
   (and through `Remove folder`) between spines.
2. AC-4 names two button names. A missing spine adds `, missing`; an unreadable one is
   `<title>, <reason word>`.
3. A spine's colour follows the shown title, so it can change once, when the PDF's title is first read.

**Product-owner decisions (2026-12-25, before the tests; learner the same day: "pushing this version
as quickly as possible"). Confirmed now, so Gate 2 does not reopen them.**
| # | Reading | Decision | Reason |
|---|---|---|---|
| 1 | `Remove from recent` on every Recent spine, on hover and focus | **Yes.** Spec AC-5 says so | Today's Recent card has it on every card; without it a book could not be taken off Recent until F-062 |
| 2 | Button names for white spines | **Missing: the usual name plus `, missing`** (`<title>, page 95 of 190, missing` or `<title>, not started, missing`). **Unreadable: `<title>, <reason word>`** (`Damaged`, `Password-protected`, `Not a PDF`, `Can't be read`). Spec AC-4 says so | A screen-reader user hears the state the eye sees; the words are today's |
| 3 | A spine's colour can change once, when the PDF's title is first read | **Accepted** (stays in section 9) | The colour follows the shown title, which is what makes it stable afterwards and after a restart. Colour by file name would differ from the title the reader sees and change on a rename |
| 4 | Main: `positions(keys)` reads saved positions | **Accepted as planned**: read-only (`storage.peek` or the loaded entry; never `load`, write, rename, notice or a log line per book), a failure gives books without the fields. It is the spec's own "Data" rule | No saved data can change; the unit test `F060_AC3_positionsReadOnlyLoadedEntryWins` proves a damaged file stays byte-for-byte |
| 5 | Main: `BOOK_READER_E2E_SCAN_DELAY` | **Accepted, with three limits the code review checks:** read only inside the existing e2e test-mode branch (never in a normal or packaged start); a whole number of milliseconds, at most 10,000, anything else ignored; it only delays `library:scan`'s answer and changes nothing else | AC-6's blanks need a slow scan and there is no other way to hold one; off by default it cannot reach a reader |

Size: fits one run; nothing moves to F-062. Backlog: no item is tagged `→ F-060`.

## 1. Summary
In the Margin look the Library's body is a `Recent` shelf and one shelf a library folder, made of
spines (colour from the title, width from the page count, band from the saved page). The scan carries
page and page count for every scanned book. Covers are not made; only titles are read. Classic and
Japanese are unchanged.

## 2. Files
| File | Change |
|---|---|
| `src/renderer/src/lib/spine.ts` (new) | pure rules: colours, width, band, label, row of a book, folder name |
| `features/library/spine.tsx` (new) | one spine: states, tip, `Remove from recent`, `Relocate book…`, title request |
| `features/library/shelves.tsx` (new) | `Recent` row, folder rows, label column, blanks, truncated note |
| `features/library/shelf-empty.tsx` (new) | first start / empty Library (replaces `EmptyState` in Margin only) |
| `features/library/library-view.tsx` | Margin: body is `<Shelves>` instead of pills, Recent and grid; header untouched |
| `features/library/library-screen.tsx` | Margin: `empty` renders `ShelfEmpty` |
| `features/library/recent-section.tsx` | export `useFocusFirstRecent(focusOnShow, present)` and `removeAndRefocus` |
| `features/library/cover-queue.ts`, `index.ts` | title failure sets the reason in Margin |
| `features/open-book/drop-overlay.tsx` | Margin: 2 px dashed ink frame, `Drop to open` |
| `src/shared/ipc.ts` | `LibraryBook.page?`, `pageCount?` |
| `src/main/book-state/book-state.ts`, `index.ts` | `positions(keys)`, read-only |
| `src/main/library/library.ts`, `index.ts` | optional `positions` dep; scan adds the fields |
| `src/main/index.ts` | test mode only: `BOOK_READER_E2E_SCAN_DELAY` (ms) delays `library:scan` |
| `src/renderer/src/styles.css` | one block at the end: texture A, spine, tip, Dark edge |

Not edited: `library-card.tsx`, `recent-card.tsx`, `folder-pills.tsx` (only its `middleTruncate` and
`UNREACHABLE_MESSAGE` are imported), `empty-state.tsx`, `App.tsx`, preload.

**Shared with F-059:** `styles.css` (a block each, at the end), `e2e/regression.json` (a case each),
and the docs `backlog.md` / `accepted-gaps.md`. Nothing else; F-060 does not touch
`features/navigation`, `book-view.tsx`, `notices`, `ocr` or `App.tsx`.

## 3. Interfaces
```ts
// shared/ipc.ts, on LibraryBook
page?: number        // both set, or both absent (no saved position)
pageCount?: number

// lib/spine.ts
export const SPINE_HEIGHT = 150
export const SPINE_COLOURS: readonly { spine: string; band: string }[]   // the spec's table, in order
export function spineColour(title: string): { spine: string; band: string }  // stable string hash % 5
export function spineWidth(pageCount: number | undefined): number  // none or 0: 40; else min(64, round(28 + n / 36))
export function bandHeight(page: number, pageCount: number): number  // px: min(150, round(150 * page / pageCount)); pageCount <= 0: 0
export function titleLines(width: number): 1 | 2                    // width < 32: 1
export function spineLabel(title: string, page?: number, pageCount?: number): string
export function rowOfBook(bookPath: string, folders: readonly string[]): string | null
  // longest folder that holds the path: case-insensitive, at a `\` boundary (`D:\Books` not `D:\Books2`; `D:\` works)
export function folderName(path: string): string                    // last segment; `D:` for a drive root

// main/book-state: BookStates
positions(keys: readonly string[]): Promise<Map<string, { page: number; pageCount: number }>>
// BookStateDeps: storedKeys?(): Promise<readonly string[]>   (left out: peek every key)

// main/library: LibraryDeps
positions?(keys: readonly string[]): Promise<ReadonlyMap<string, { page: number; pageCount: number }>>

// cover-queue: CoverQueueDeps
titleFailureShows?(): boolean   // true in Margin
```

**`positions`:** `storedKeys` is one `readdir` of the `books` folder (names `<32 hex>.json` without the
ending; a failure gives none). Take the keys that are listed or already loaded, 32 at a time. Each runs
in the book's queue with the same rule as `recentOne` today (loaded entry, else `storage.peek`): pull
that rule into one `positionOf(key)` used by both. Never `load`, never write, no `bookNames` or log per
book. `pageCount === 0` is left out. In `scan()` it uses the scan's own key; a rejection is one warning
and books without the fields.

**Cover queue:** in `makeTitle`, only when `titleFailureShows()`: `!result.ok` sets
`{ error: coverFailureOfRead(result) }`; a throw (not an abort) sets `{ error: coverFailureOf(error) }`.
A `saveTitle` failure stays a warning.

**Spine** (`Shelves` and `ShelfEmpty` render only when `look === 'margin'`):
- A wrapper with `<button data-book-card data-spine data-file-stem>` and its siblings (buttons can't
  nest). Recent row: section `data-recent-books`, each wrapper `data-recent-card`, label heading
  `id={RECENT_HEADING_ID} tabIndex={-1}`. So ADV-12 focus, focus after removal, the overlay's focus and
  the e2e helpers (`recentCard`, `bookCard`) work as they are.
- Title from `cardTitle(titles[path] ?? book.title, fileName)`; page data from the scan book, or from
  `RecentBook` in Recent (`pageCount` 0 = not started).
- Near the view, title unread, not missing, no error: `enqueueTitle(path)`; effect also depends on
  `scan`, so a rescan asks again. Never `enqueueCover`.
- Click or Enter: `openFromLibrary(path)`. Missing: `relocateBook(recent)` with today's spinner and
  disabled state.
- Vertical title: `writing-mode: vertical-rl` (default `text-orientation: mixed`, so CJK stands upright),
  `dir="auto"`, top 18 px, `line-clamp` by `titleLines`, ellipsis.
- Tip: a child of the wrapper with the full title and the file name, `display: none` until the spine is
  hovered or `:focus-visible`; below the spine. No native `title` as well.
- White states (missing, unreadable): white, 1 px dashed ink edge, icon at the foot, no band, no
  texture, ink title; literal Margin Light ink, warning and danger values in every theme. Unreadable
  shows the reason word as the second line.
- Band: an absolute block at the foot; texture: a `::after` over colour and band, black only
  (`textures.md` A: 4 px weave, two uneven threads, double line at the head). Dark edge:
  `[data-theme='dark'] [data-spine]` with 1 px `#5E5E5E` (not an `html[data-look]…` token block, which
  F-058's and the look tests collect).

**Rows** (`shelves.tsx`): 150 px label column, `flex flex-wrap gap-1` of spines, 1 px hairline under.
Folder label: name, `Folder · ` + `middleTruncate(path)` (full path in `title`), a quiet
`IconButton label="Remove folder"` calling `removeLibraryFolder`. Unreachable: warning icon and
`UNREACHABLE_MESSAGE`, no spines. No books: `No PDF files here yet.` and `Rescan`. `scan === null`:
one row of six `data-testid="spine-blank"`. Truncated: today's sentence.

**ShelfEmpty:** an empty shelf line, `Your shelf is empty.`, `Open a file` (primary, lg, takes
`focusOnMount`), `Add a library folder` on its own line, `or drop a PDF here`.

## 4. Steps
| # | Do | ACs | Check |
|---|---|---|---|
| 1 | `lib/spine.ts` | 1, 2, 3, 7 | spine unit tests |
| 2 | `ipc.ts`, `positions`, library scan and wiring | 3 | main unit tests, `typecheck` |
| 3 | `spine.tsx`, `shelves.tsx`, the look branch, focus hook, styles block | 1–4, 7 | e2e AC-1 to AC-4 |
| 4 | Missing and unreadable, cover-queue change | 5 | unit, e2e AC-5 |
| 5 | Blanks, `ShelfEmpty`, drop overlay, scan delay | 6 | e2e AC-6 |
| 6 | `regression:add F-060 F060_AC4_…`; CLAUDE.md check list | all | specs below + regression |

## 5. Tests
E2e file owned: `e2e/margin-library.spec.ts`; settings pre-written with `look: 'margin'`, Light; folders
from `makeLibraryFolder`. No existing test is edited.

Test contract beyond the card attributes (tester): `data-shelf-row` on every row (Recent too) and
`data-shelf-label` on its 150 px column; the spine colour (`background-color`) and the dashed border on
the `data-spine` button, the icon an `svg` inside it; inside the button's parent (the wrapper)
`data-spine-title`, `data-spine-band` (absent without a band), `data-spine-tip`; `data-testid="spine-blank"`.
The Dark edge rule's selector is `[data-theme='dark'] [data-spine]`. The colour unit test can't pin a
title to a colour (the hash is the builder's): it checks the same answer after a module reload instead.

| Name | File, type, fixture | Asserts |
|---|---|---|
| `F060_AC1_rowIsLongestHoldingFolder` | `lib/spine.test.ts`, unit | folder inside a folder, in either list order; other case; `D:\Books2` not in `D:\Books`; drive root; no match; `folderName` |
| `F060_AC2_colourFixedByTitle` | same, unit | same title same pair on repeated calls, pinned for two titles; only the five pairs; several titles give more than one |
| `F060_AC3_widthBandAndLines` | same, unit | 65/190/641/1313 → 30/33/46/64; none → 40; band 95 of 190 = 75; page past the count = 150; count 0 = 0; lines 30 → 1, 32 → 2 |
| `F060_AC3_positionsReadOnlyLoadedEntryWins` | `main/book-state/positions.test.ts`, unit | saved file gives page and count; loaded book with an unsaved later page gives that page; no file, or unused key, absent and not read; a damaged file absent, byte-for-byte unchanged, not renamed, no notice; no write |
| `F060_AC3_scanCarriesPageAndPageCount` | `main/library/positions.test.ts`, unit | a book outside Recent gets both fields by the scan key; one without position has neither; a rejecting `positions` still returns every book |
| `F060_AC5_titleFailureSetsReasonOnlyInMargin` | `features/library/cover-queue.test.ts` (added), unit | failed read, and a throwing `readTitle`, set the reason when on; nothing when off; abort sets nothing |
| `F060_AC7_whiteContrastAndDarkEdge` | `lib/spine.test.ts`, unit | white ≥ 4.5 on all ten colours; `styles.css` has the Dark `#5E5E5E` edge rule |
| `F060_AC1_recentThenFolderRows` | e2e, `one-page`, `two-pages`, `outline` | two folders, two Recent: Recent first, then folders in order; label 150 px, path line with full path on hover; books in the right rows and in Recent; no `img`, no pills |
| `F060_AC2_neverOpenedSpine` | e2e, `long-title`, `bad-title` | 40 × 150, no band, white 13 px title on at most two lines; tip shows the full title on hover and on focus; `bad-title` shows its file name; `coverStats().made` 0; same colour after restart |
| `F060_AC3_openedSpineBandSurvivesRemove` | e2e, `outline` (open at page 4 of 8) | width 28; band half of 150 ± 2; after `Remove from recent` the folder spine keeps width and band |
| `F060_AC4_openByClickAndKeyboard` | e2e, `outline`, `two-pages` | first Recent spine focused; click opens at the saved page; `Enter` too; `Tab` meets header buttons, then spines in row order; both name forms. **Regression case** |
| `F060_AC5_missingAndDamaged` | e2e, `two-pages` (two copies), `corrupt` | deleted file: white, dashed, icon; `Relocate book…` by keyboard moves the page to the chosen copy; the other missing one removed by keyboard; `corrupt` shows `Damaged` and clicking it gives today's message |
| `F060_AC6_blanksEmptyAndDrop` | e2e, `outline` | scan delay + launch argument, `Ctrl+L`: six blanks, then spines, which stay through `Rescan`; no folders, no Recent: the sentence, 44 px `Open a file`, `Add a library folder`, hint; empty folder: its words and `Rescan`; unreachable folder: F-011's message; dragging: dashed frame, `Drop to open` |

Specs to run: `margin-library`, `library`, `library-covers`, `library-open`, `recent`, `relocate`,
`book-titles`, `open-drop`, `margin-look`, plus the regression suite.

## 6. Dependencies
None.

## 7. Risks and unknowns
- **Data safety:** `positions` only peeks; tested. Remove and relocate reuse today's functions.
- **Row matching** relies on `book.path` being the stored folder path joined with the rest
  (`library-scan.ts`), so plain prefix matching is right.
- **Scan cost:** measured in the spec review (221–263 ms for 5,000 books, 500 opened); no spike.
- The delay env var is read only when the e2e test mode is on.

## 8. Shared surfaces
| Surface | Change | Existing tests that rely on it |
|---|---|---|
| Card attributes (`data-book-card`, `data-recent-*`, `data-file-stem`) | Margin spines reuse them | `e2e/helpers/library.ts` users run Classic: unaffected |
| `recent-section.tsx` | two exports, same behaviour | `recent.spec.ts`, `relocate.spec.ts` |
| `CoverQueueDeps` | optional member | `cover-queue.test.ts` compiles unchanged |
| `BookStates` / `LibraryDeps` | new method / optional dep | a `Pick<BookStates, …>` in `createAppLibrary` widens; `library.test.ts` compiles unchanged |
| Main test mode | scan delay env var, off by default | none |
| `styles.css` | new block at the end | `look.spec.ts`, palette unit tests: selectors chosen not to match them |

Test hook, start-up behaviour, session and input map: unchanged.

## 9. Accepted gaps
- Chinese, Japanese or right-to-left title on a spine (click-through only): an odd-looking title.
- A title's colour changing when first read: one spine changes colour once.
- Look switched Classic ↔ Margin while covers are being made: a card keeps its shimmer until `Rescan`.
- A folder whose books all belong to an inner library folder: it says `No PDF files here yet.`
- A tip near the window's right edge: a sideways scroll while it shows.
- Under 900 px wrapping, long rows and thousands of spines: cosmetic or a slow draw.
- Saved page beyond the page count, in the app (unit only): a full band.
- A changed file opened this session: page 1 on its spine, as on a Recent card today.
- Over 5,000 books message and read-only storage in Margin: today's mechanisms, already tested.
- Sepia and Dark spines in e2e: a wrong-looking edge; colours and the edge are unit tested.
- Texture at other zoom levels: cosmetic.
- A long path's middle cut in the label beyond the 48-character rule (tester): an odd-looking path.
- A native `title` left on a spine next to the tip: two tips at once.
- `spineColour` of one exact title is not pinned to one colour: a new build could recolour the shelf.
- Header staying while the page scrolls (unchanged code): the buttons scroll away.
- A test-mode scan delay over 10,000 ms or not a number (code review checks it): test mode only.
- Storage that can't list the `books` folder: spines show no page until the next scan.

## Gaps for the QA team
Found during the build (none touches saved data or security):
- An unreadable spine narrower than 32 px is widened to 32 px so that its reason word fits.
- "Password-protected" may end in an ellipsis on a spine; the button's name has the whole word.
- The `Remove from recent` cross covers the top of the spine's title while it shows (hover or focus).
- A missing book's `Relocate book…` button is wider than its spine, so the Recent row has a wider gap there.
- A long folder path wraps over several lines in the 150 px label column.

## Build note
`openFromLibrary` (`features/library/index.ts`) now hides the Library itself only for `unchanged`. A newly
opened book hides it already, and the late second hide closed a Library reopened while the previous document
was still being destroyed (`F060_AC4` failed once on this under load). It applies to all three looks.
