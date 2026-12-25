# Plan: F-039 Bookmarks

2026-12-25. Spec: `docs/features/F-039-bookmarks.md` (ready). There is no `docs/releases/v0.9.md`;
the release docs the spec updates are v0.2 (input map) and v0.3 (`books\` table, side panels).
Depends on F-004, F-010, F-012, F-021, F-023, F-030, F-031, F-037, F-038, F-040: all built.

## Spec problems (resolved here; none needs the learner)

1. **Loading state (AC-3, AC-8).** `book-opener` awaits `book-state:load` before `setOpen`, so a
   delayed IPC would delay the whole book and the state could never be seen. So
   `setBookStateLoadDelay(ms)` delays only the bookmarks store's **adoption** of the result (book
   shown, store `'loading'`). Without the test delay the state lasts 0 ms. The open flow is unchanged.
2. **Flag vs pill (AC-8).** The pill covers 8..40 px above the row's bottom; a flag "directly above
   the track" covers about 10..18 px, so it would be hidden under the pill (`z-10`). Draw flags with
   `z-20 pointer-events-none`: they overlap the pill's bottom padding by up to 10 px. For the
   product-owner at acceptance.
3. **F-028 sweep.** AC-7 gives main no "link question open" check, so a valid `setBookmarks` from page
   script while the question is open does save (like `setBookDirection`). "Change nothing" is read as:
   the question stays open with the same address and nothing is opened. No extra main check.
4. **AC-7 "one log line" for a wrong sender.** The existing book-state handlers don't log that case.
   `registerBookStateIpc` gets a `log` argument, used by the new handler only.
5. **`isBookmark` location.** Main must filter items too and doesn't import renderer `lib/`, so it
   lives in `src/shared/bookmarks.ts` and `lib/bookmarks.ts` re-exports it.

Backlog: the only `→ F-039` item (2026-11-20, "Bookmarks") is this feature. Nothing to retag.

## 1. Summary

`books\<key>.json` gains `bookmarks`, written through a new `book-state:set-bookmarks` channel.
`B` and a ribbon button beside the indicator toggle the shown spread; `Ctrl+Shift+B` and a toolbar
button open a Bookmarks panel in the right dock. F-038's scrubber draws a flag per bookmark.

## 2. Files

Create:
- `src/shared/bookmarks.ts`: `isBookmark`.
- `src/main/book-state/bookmark-rules.ts`: visible items, add, remove (pure).
- `src/renderer/src/lib/bookmarks.ts`: `bookmarkTarget`, `isSpreadBookmarked`, re-export `isBookmark`.
- `src/renderer/src/stores/bookmarks-store.ts`: the store factory.
- `src/renderer/src/features/bookmarks/`: `index.ts` (app store, `useBookmarks`, toggle with shown
  pages, load delay, loading clock, published rows), `ribbon-button.tsx`, `bookmarks-button.tsx`,
  `bookmarks-panel.tsx`.

Change:
- `src/shared/ipc.ts`, `src/shared/e2e.ts`, `src/preload/index.ts`
- `src/main/book-state/book-state.ts`, `book-state-notices.ts`
- `src/main/ipc/book-state-ipc.ts`, `src/main/index.ts` (pass `log`)
- `lib/input-map.ts` (the two keys), `app-events.ts`, `main.tsx` (wiring)
- `features/open-book/book-opener.ts`, `index.ts`, `test-hook.ts`
- `features/navigation/jump.ts`, `jump-app.ts` (`shownPages()` getter), `navigation.tsx`,
  `page-indicator.tsx` (ribbon slot), `scrubber.tsx` (source and flag)
- `stores/panel-store.ts` (`'bookmarks'`), `highlights-panel.tsx`, `contents-panel.tsx`
- `app.tsx` (button after Highlights, panel after Contents)
- `components/ui/icon-button.tsx` only if `className="size-8!"` on the ribbon is not enough

## 3. Interfaces

```ts
// shared/ipc.ts
export interface Bookmark { page: number; createdAt: string }
export interface BookmarksResult { bookmarks: Bookmark[]; readOnly: boolean }
// BookState += bookmarks: Bookmark[];  BookStateLoadResult += bookmarks: Bookmark[]
// IpcChannel.bookStateSetBookmarks: 'book-state:set-bookmarks'
// BookReaderApi:
setBookmarks(bookKey: string, pages: readonly number[], on: boolean): Promise<BookmarksResult>

// shared/bookmarks.ts: plain object, whole page 1..pageCount, createdAt an ISO 8601 string
export function isBookmark(item: unknown, pageCount: number): item is Bookmark

// main/book-state/bookmark-rules.ts
export function visibleBookmarks(items: readonly unknown[], pageCount: number): Bookmark[] // valid, first per page, by page
export function addBookmarks(items: readonly unknown[], pages: readonly number[], pageCount: number,
  createdAt: string): { items: unknown[]; added: number }
export function removeBookmarks(items: readonly unknown[], pages: readonly number[]): { items: unknown[]; removed: number }

// main/book-state/book-state.ts
BookStateFile.bookmarks: unknown[]   // default [], isValid: Array.isArray
BookStates.setBookmarks(bookKey: unknown, pages: unknown, on: unknown): Promise<BookmarksResult>
// main/ipc
registerBookStateIpc(win, states, log: Pick<Log, 'warn'>): () => void

// renderer lib/bookmarks.ts
export function bookmarkTarget(spreadPages: readonly number[]): number            // lowest
export function isSpreadBookmarked(spreadPages: readonly number[], bookmarkPages: readonly number[]): boolean
// lib/input-map.ts
export function decideBookmarkKey(e: NavKey, ctx: { hasBook: boolean; loading: boolean; modalOpen: boolean;
  libraryShown: boolean; focus: FocusKind }): { kind: 'toggle' } | { kind: 'panel' } | { kind: 'none' } | null
// null = not B / Ctrl+Shift+B; 'none' = the key but nothing happens (repeat included);
// 'panel' ignores focus and loading

// stores/bookmarks-store.ts
export interface BookmarksState {
  status: 'none' | 'loading' | 'ok'
  readOnly: boolean
  bookmarkPages: readonly number[]
  /** null closes. Newest call wins. */
  show(loaded: { bookKey: string; bookmarks: Bookmark[]; readOnly: boolean } | null): void
  toggle(shownPages: readonly number[]): Promise<void>
  remove(page: number): Promise<void>
}
export function createBookmarksStore(deps: {
  setBookmarks: BookReaderApi['setBookmarks']
  warn(message: string): void
  delay?(): Promise<void> | null   // test mode: awaited before adopting a load
}): StoreApi<BookmarksState>

// BookOpenerDeps
showBookmarks?(loaded: BookStateLoadResult | null): void   // called right after setOpen
// jump.ts / jump-app.ts
shownPages(): readonly number[]   // the pages of the spread holding currentPage

// test hook
getBookmarks(): { status: 'none' | 'loading' | 'ok'; readOnly: boolean; pages: number[] }
setBookStateLoadDelay(ms: number): void                    // the NEXT load only
bookmarksRows(): Array<{ page: number; label: string; current: boolean }>   // [] while closed
// e2e writeBookState options += bookmarks?: unknown
```

Store rules (where a bug would lose data):
- `toggle`/`remove` do nothing unless `'ok'` and not `readOnly`.
- Calls are **chained**: each press reads `bookmarkPages` after the previous save resolved, then picks
  `on` and the pages (add: `[bookmarkTarget]`; remove: all shown pages). Shown pages are captured at
  press time. Two quick presses end empty.
- State changes only after main resolves, and only if no `show` happened since. A rejection warns,
  changes nothing and doesn't break the chain.

Main `setBookmarks`: handler checks sender, then exactly three arguments. The module checks, in this
order, `bookKey` (string, `BOOK_KEY`, loaded), `pages` (array of 1 or 2 distinct safe integers within
`opened.pageCount`), `on` (boolean). Then in the book queue: current items are `[]` for a `changed`
book; read-only returns the visible items, nothing patched; no change resolves without a save (and
without keeping aside); else `startFreshIfChanged` (failure rejects, nothing saved), then
`patch({ book: opened, bookmarks })`; log `[book-state] <key8>: bookmarks <added|removed> (<n> pages)`.
`load` returns `visibleBookmarks(...)`, or `[]` when `changed`.

## 4. Steps

1. Shared type, `isBookmark`, `bookmark-rules.ts`. AC-5. Unit.
2. `book-state.ts`: field, load result, `setBookmarks`; the four notice texts from the spec. AC-5,
   AC-7. Unit.
3. Channel, handler (with `log`), preload. AC-7. Unit, typecheck.
4. `lib/bookmarks.ts`, `decideBookmarkKey`. AC-1, AC-4. Unit.
5. Store, app wiring: opener calls `showBookmarks`; `show(null)` when the book closes; load delay
   (store is `'loading'` from the `show` call until the delay ends); test hooks. AC-3. Unit.
6. Ribbon and keys. `app-events` handles the keys with a `bookmarks?: { toggle(); togglePanel() }`
   dep; `focusKindOf` is exported from `use-navigation-input.ts` for it. Ribbon goes after the pill in
   `PageIndicator` (`flex-row-reverse` puts it at the reading end in RTL), `z-10 pointer-events-auto`,
   32 px, `preventDefault` on mousedown, disabled unless `'ok'` or when read-only. AC-1, AC-3, AC-4.
7. Panel and toolbar button. `panel-store` gets `'bookmarks'`; both older panels drop at once when any
   other panel takes the dock (`sidePanel !== 'none' && sidePanel !== '<own>'`). Copy F-010's shell:
   slide, reduced motion, wheel stops, `Escape` closes and focuses the button, `useRowFocus` (no
   virtualizing), first current row (else first row, else close) focused on open. Rows:
   `rowLabel(page, usePageLabels(doc))`; while labels are `undefined` show the loading look. A click
   hides the library if shown, then `jumpToPage(page, 'bookmark')`. After a delete resolves, focus the
   same index (else previous, else close). The button returns null with no book. AC-2, AC-3, AC-5.
8. Scrubber: add `bookmarkPages` as `'bookmark'` sources; flag 8 x 8 px, `bg-accent`, bottom edge on
   the track's top edge, `data-testid="scrubber-flag"` (spec problem 2). Add the contrast pair. AC-8.

## 5. Tests

E2E file the feature owns: `e2e/bookmarks.spec.ts`. Also run: `book-state`, `recent`, `scrubber`,
`back-after-jump`, `highlights-panel`, `contents-panel`, `library-open`, `link-dialog-security`,
`page-offset`, `direction-per-book`.

Unit:

| Test | File | Asserts |
|---|---|---|
| `F039_AC1_targetAndSpreadBookmarked` | `lib/bookmarks.test.ts` | [4,5] and RTL-ordered input give 4; single and D17 singles; any shown page counts |
| `F039_AC1_quickTogglesEndEmpty` | `stores/bookmarks-store.test.ts` | two presses before the first resolves: add then remove; both pages removed in one call; rejection changes nothing |
| `F039_AC3_loadingAndNewestBook` | same | toggle while loading sends nothing, even after; a late load or save of the old book is ignored |
| `F039_AC4_bookmarkKeys` | `lib/input-map.test.ts` | the whole AC-4 table |
| `F039_AC5_itemsAndMerge` | `main/book-state/bookmark-rules.test.ts` | invalid and duplicate items skipped, kept in place on add; remove takes every item of the page |
| `F039_AC5_oldFileChangedAndReadOnly` | `main/book-state/book-state.test.ts` | no field gives [], version stays 1; non-array; `changed` gives [] and keeps aside only on a real change; 999 writes nothing |
| `F039_AC5_keepAsideFailureSavesNothing` | same | rejects, old file unchanged |
| `F039_AC7_refusedArguments` | same | argument table, one log line each, no path |
| `F039_AC7_senderAndArgumentCount` | `main/ipc/book-state-ipc.test.ts` | other sender and 2 or 4 arguments reject and log; handler removed |
| `F039_AC8_bookmarkMarksBothDirections` | `lib/scrubber.test.ts` | `bookmark` source placed and mirrored; other marks unchanged |

E2E (all in `e2e/bookmarks.spec.ts`; AC-1 and AC-2 split per the spec):

| Test | Fixture | Asserts |
|---|---|---|
| `F039_AC1_addRemoveAndRestart` | `outline.pdf` | `B` and ribbon, attributes and title, file, spread/zoom/selection unchanged, restart |
| `F039_AC1_rtlSinglePageAndScanned` | `rtl.pdf`, `outline.pdf` 800x900, `scanned.pdf` | page 6 saved; 5 then filled on [4,5] then []; scanned |
| `F039_AC2_panelRowsJumpAndBack` | `outline.pdf` | title, rows, one panel at a time, `Ctrl+Shift+B` from go-to, jump, Back |
| `F039_AC2_labelsAndOffset` | `DeepWork.pdf`, `two-pages.pdf` | `Page 13`; `1 · page 2` |
| `F039_AC2_deleteMovesFocus` | `outline.pdf` | count, file, focus next/previous/close, live update |
| `F039_AC2_oneRowAt640x480` | `outline.pdf` | toolbar one row, nothing clipped; Back, pill, ribbon one line, no overlap |
| `F039_AC3_emptyLoadingNoBook` | `two-pages.pdf` | sentence; delay: disabled, `B` not queued, shimmer; no book: nothing |
| `F039_AC4_inputsAndLinkQuestion` | `two-pages.pdf`, `links.pdf` | go-to types `b`; focused button toggles; question open and Settings: nothing |
| `F039_AC5_savedFileCases` | `two-pages.pdf` | old file, invalid items kept, duplicate removed, `changed` |
| `F039_AC5_newerVersionReadOnly` | `two-pages.pdf` | rows shown, new toast once, controls disabled, byte-identical |
| `F039_AC6_relocateAndRestore` | `highlight-text.pdf` copy, `two-pages.pdf` | bookmarks after relocate; restored files byte-equal |
| `F039_AC7_refusedCallNoPathInLog` | `two-pages.pdf` | rejects, file unchanged, log has no path or label |
| `F039_AC8_scrubberFlags` | `outline.pdf` | `scrubber()` marks ±1 px, RTL, live add/remove, none while loading, ticks and dots unchanged |

Updates to existing tests (expected changes, nothing loosened):
- `book-state.test.ts`, `e2e/book-state.spec.ts`, `e2e/recent.spec.ts` (~332): exact file and load
  objects gain `bookmarks: []`.
- Notice texts: `book-state-notices.test.ts`, `book-state.test.ts` (~402, ~427),
  `e2e/book-state.spec.ts` (~41-43).
- `book-state-ipc.test.ts`: `setup()` passes a `log`.
- `link-dialog-security.spec.ts` F028_AC3: add a valid `setBookmarks` call (spec problem 3).
- `scrubber-palette.test.ts`: the `--accent` / `--bg` pair.

## 6. Dependencies

None (`Bookmark`, `BookMarked` are in the installed lucide-react).

## 7. Risks and unknowns

- **Toolbar at 640x480 (spike, before tests).** One more 32 px button plus a 6 px gap. Measure with a
  book open, Classic and Japanese: the title's width plus any spare space must be at least 38 px,
  else a control has to leave the toolbar (a learner decision, as F-010/F-013 spike R1).
- Indicator row at 640x480: the ribbon takes 40 px from the pill; only the chapter title may shorten.
  Covered by `F039_AC2_oneRowAt640x480` and F-038's AC-2 test.
- The default `bookmarks: []` now appears in every saved books file (the exact-object tests above).
- Shared files (`book-state.ts`, `ipc.ts`, preload, `panel-store.ts`, toolbar, `navigation.tsx`,
  `scrubber.tsx`, `input-map.ts`, `app-events.ts`, `main.tsx`, `book-opener.ts`): this feature
  cannot run in parallel with another team editing them.

## 8. Shared surfaces

| Surface | Change | Existing tests that rely on it |
|---|---|---|
| Test hook | three new functions | None break |
| `e2e/helpers/book-state.ts` | optional `bookmarks` | None break |
| Books file and load result | new field | `book-state.test.ts` exact-object tests; `F012_*` exact files in `e2e/book-state.spec.ts`; `recent.spec.ts` ~332 |
| Notice texts | new wording | listed in section 5 |
| Toolbar | one more button | `F010_AC1_toolbarOneRowAt640x480WithPanel`, `F013_AC1_toolbarOneRowAt640x480WithPanel`, `F011_AC3_toolbarOneRowAt640x480`, F-038's AC-2 640x480 test |
| Indicator row | ribbon beside the pill (pill 20 px off centre) | F-037's and F-038's 640x480 layout tests |
| Scrubber bar | new flag elements | `scrubber.spec.ts` `drawnBar` checks (no bookmarks there, so unchanged) |
| Panel dock | third panel | `highlights-panel.spec.ts`, `contents-panel.spec.ts` switching tests |
| Input map | `B`, `Ctrl+Shift+B` (both unused) | None |
| `BookOpenerDeps`, `jump.ts` | optional dep, one getter | `book-opener.test.ts`, `jump.test.ts` unaffected |
| Start-up / `session.json` | None | |
