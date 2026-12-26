# Plan: F-070 The open book shows its pages

2026-12-25. Spec: `docs/features/F-070-open-book-pages.md` (`ready`). F-062 and F-069 are in this branch.

## 0. Spec problems (none blocks; for the product-owner at Gate 2)

1. **Slow state.** `library-piles.md` part 5's table says "two empty sheets" while not ready; AC-1 and
   AC-6 say "F-069's sheets", which carry the title. The plan follows the ACs: the title stays on the
   sheet until both pictures are ready, and stays for good when slow or failed.
2. **Right to left before the pictures.** F-069's sheets are drawn left to right. AC-3 mirrors "the first
   of the two pages", so the plan also puts the sheet title on the right for an even page in an `rtl` book.
3. **Shift and page 2.** "The other way round" with `shift` does not say what page 2 does. The plan keeps
   "page 1 alone", so a shifted page 2 is alone too. F-042 will decide; nothing passes `true` today.

## 1. Summary

The Margin Library's open book shows pictures of the two saved pages in the book's reading direction,
with the chapter under the title. One queue item loads the current book once, reads the chapter, renders
the pages, keeps them in memory and destroys the document. The scan gains an optional, read-only
`direction`. The book record takes the `DetailLibrary` layout (backlog "→ with F-070"; looks only).

Do not touch (F-061): `library-screen.tsx`, the header, the rail, `margin-bar.tsx`.

## 2. Files

| File | Change |
|---|---|
| `src/renderer/src/lib/open-pages.ts` (+ `.test.ts`) | new, pure: `openPartner`, `openPages`, `edgeLines` |
| `src/shared/ipc.ts` | `direction?` on `LibraryBook` and `RecentBook` |
| `src/main/book-state/book-state.ts` (+ `positions.test.ts`) | `positionOf` returns `direction`; `positions` and `recentOne` pass it |
| `src/main/library/library.ts`, `index.ts` | type of `positions` only (the spread already carries the field) |
| `src/renderer/src/pdf/pdf-api.ts` (+ test), `index.ts`, `types.ts` | `renderBookPages` |
| `src/renderer/src/features/library/cover-queue.ts` (+ test) | one more kind of item, with the 15 s limit |
| `src/renderer/src/features/library/open-pages-store.ts` | new: the kept pictures, chapter, state, render count, test hold |
| `src/renderer/src/features/library/index.ts` | `showOpenPages`, `closeOpenPages` |
| `src/renderer/src/features/library/reading-now.tsx` | pictures, chapter line, direction |
| `src/renderer/src/features/library/book-record.tsx` | record layout |
| `src/shared/e2e.ts`, `src/renderer/src/main.tsx` | hook `openBookPages`, `holdOpenPages` |
| `src/renderer/src/styles.css` | one block at the end (all theme rules scoped to `html[data-look='margin']`) |
| `e2e/margin-open-book.spec.ts` | new |
| `e2e/margin-piles.spec.ts` | move the sheet-title step of `F069_AC4` (see 8) |

No new IPC channel, no preload change, no `schemaVersion` change.

## 3. Interfaces

```ts
// lib/open-pages.ts
export type OpenPages =
  | { kind: 'wide'; page: number }                                   // across both sheets
  | { kind: 'sides'; first: number | null; second: number | null }   // first = where reading starts
export function openPartner(page: number, pageCount: number, shift: boolean): number | null
export function openPages(page: number, pageCount: number, sizes: ReadonlyMap<number, Size>, shift: boolean): OpenPages
export function edgeLines(read: number, direction: 'ltr' | 'rtl'): { left: number; right: number } // line counts
```

Rules:
- Partner: page 1 none; even `p` → `p+1`; odd `p` → `p-1`. With shift: even → `p-1`, odd → `p+1`
  (page 1 none, and never partner 1). Outside `1…pageCount` → null.
- `openPages`: the saved page wide (`width > height`) → `wide`. A wide or missing partner, or a partner
  with no size → the saved page alone on its own side. Own side: even → `first`, odd → `second`; the other
  way round with shift. A pair: the lower page is `first`.
- `edgeLines`: ltr `left = 1 + round(4*read)`, `right = 1 + round(4*(1-read))`; rtl swapped. Width = 2 px x count.

```ts
// shared/ipc.ts, on LibraryBook and RecentBook
direction?: 'ltr' | 'rtl'   // absent unless the book file holds one

// main/book-state: positions(keys) → Map<string, { page: number; pageCount: number; direction?: 'ltr' | 'rtl' }>

// pdf/
export interface BookPagesOptions {
  signal: AbortSignal
  onOutline(entries: OutlineEntry[], pageCount: number): void   // not called when the read fails
  choose(pageCount: number, sizeOf: (page: number) => Promise<Size>): Promise<Array<{ page: number; maxWidth: number; maxHeight: number }>>
}
renderBookPages(bytes: Uint8Array, options: BookPagesOptions): Promise<Array<{ page: number; blob: Blob }>>

// cover-queue.ts
export const OPEN_PAGES_TIMEOUT_MS = 15_000
export interface OpenJob { key: string; run(signal: AbortSignal): Promise<void>; timedOut(): void; failed(error: unknown): void }
// on CoverQueue
setOpenJob(job: OpenJob | null): void

// shared/e2e.ts
openBookPages(): { pages: number[]; direction: 'ltr' | 'rtl'; chapter: string | null; renders: number; state: 'none' | 'waiting' | 'ready' | 'failed' }
holdOpenPages(hold: boolean): void   // a held job waits before reading; an abort ends the wait
```

`pages` is in `[first, second]` order. `renders` counts finished page pictures this session.

**Queue rules.**
- Order: a cover asked for with `request` (F-062), then the open job, then everything else. A running item
  is not interrupted for it.
- `setOpenJob` with the key already running or waiting does nothing (or replaces the waiting one). Another
  key, or null, aborts the running job and drops the waiting one.
- A timer of 15 s from the job's start aborts it and calls `timedOut`. The queue still waits for `run` to
  settle before the next item (one document at a time).
- `cancel()` also drops and aborts the open job. An abort that is not the timeout calls neither callback.

**Store and wiring.**
- Key = path + saved page. `showOpenPages(path, page)` does nothing while the Library is hidden, or when
  that key is `ready` or in the set of failed keys.
- A new key revokes the old object URLs and clears the chapter. `closeOpenPages()` cancels the job only;
  the pictures stay.
- The job: `library:read` (through the queue's `read`, so it waits for a cancelled queue) →
  `renderBookPages` → store. `choose` reads the sizes of the saved page and its partner only, calls
  `openPages(..., false)`, and asks for a 352 x 496 box a page (a wide page: 706 x 496).
- Chapter: in `onOutline`, `chapterAt(chapterList(entries, pageCount), page)?.title ?? null`.
- A failed read (`ok: false`), a throw or a timeout → `failed` for that key. Warn with the file name and
  error name only: never the title, chapter or page text. It never sets a cover state.

**Open book UI.**
- `ReadingNow` calls `showOpenPages` in an effect on `[path, page, scan, shown]` and `closeOpenPages` on
  unmount only.
- The two `[data-sheet]` spans stay (sizes unchanged), wrapped in one positioned `[data-spread]`. In `rtl`
  the DOM draws `second` then `first`; edge widths come from `edgeLines`.
- Ready: `<img data-open-page={n} alt="" aria-hidden="true">` fills its sheet with `object-fit: contain`
  and `filter: var(--page-filter)`; the sheet title goes. An empty side gets `data-blank` (no paper, the
  cloth shows). A wide page: one img over the whole spread. No fade, no spinner.
- Chapter: `<p data-chapter dir="auto">` under the `h4`, always present with a fixed 20 px height, one
  line with an ellipsis, `title` attribute, muted.

**Book record** (drawing `DetailLibrary`; names, texts and Tab order unchanged):
- Aside: flex column, padding `48px 24px 20px`; `Close` moves to `top-3 right-3`, still last in the DOM.
  The content fills the height.
- A row (gap 16): the 96 x 136 cover, then a column: title 24/600, line height 28 (still clamp 3), file
  name 13 muted, page line 13 mono muted (for a missing book, the `Missing` label there).
- Then the main button, full width; highlights and the Notebook button as now.
- Then `File` (13/600 muted) and `book.path` (13 muted, `break-words`/anywhere).
- A spacer, then `Remove from recent` at the foot, underlined text style, left aligned, no icon.
- Reading status and Shelves in the drawing belong to later features: leave out.

## 4. Steps

1. `lib/open-pages.ts` and its tests (AC-2, AC-3). Check: `npm test`.
2. `direction` in `ipc.ts`, `book-state.ts`, library types (AC-3). Check: unit, typecheck.
3. `renderBookPages` (a sibling of `renderCover`; counts in `maxLoadedAtOnce`, not in `made`; canvas freed
   and document destroyed in `finally`; abort cancels the render) and `setOpenJob` (AC-6). Check: unit.
4. Store, `showOpenPages`/`closeOpenPages`, test hook (AC-1, 4, 6). Check: typecheck.
5. `reading-now.tsx` and the CSS block (AC-1, 3, 4, 5). Check: the new spec and `margin-piles`.
6. Record layout (backlog). Check: `margin-record` passes unchanged. A change there is allowed only for a
   moved position, and is named in the report.
7. Pictures: `npm run build`, then `node scripts/design-shots.mjs app <scratch folder> light|sepia|dark`;
   compare `app-library-reading-*.png` with `Piles`, `PilesSepia`, `PilesDark`
   (`docs/design/pitches/2026-12-25-library-looks/piles-final/`), and a picture of the record with
   `docs/design/margin/drawings/DetailLibrary.dc.html`. Report the differences; commit no pictures.

## 5. Tests

E2E file owned: `e2e/margin-open-book.spec.ts` (margin look, recent list and book states seeded as in
`margin-piles`). To catch the state before the pictures: launch with `BOOK_READER_E2E_SCAN_DELAY=3000`
and call `holdOpenPages(true)` before the scan arrives.

| Test | Type, file, fixture | Asserts |
|---|---|---|
| `F070_AC2_openPagesTable` | unit, `lib/open-pages.test.ts` | page 1 alone (second); 4 → 4,5; 5 → 4,5; shift 4 → 3,4 and 5 → 5,6; wide saved page; wide partner; last page of an odd count and lone even last page on their own side |
| `F070_AC3_edgeLinesMirrored` | unit, same file | ltr and rtl counts at read 0, 0.5, 1 |
| `F070_AC3_directionFromSameReadNoWrite` | unit, `book-state/positions.test.ts` | `rtl`/`ltr` for a peeked and a loaded book; no field for null, invalid or changed; files unchanged, no `load`, no extra `peek`; `recent()` carries it |
| `F070_AC6_openJobOrderTimeoutCancel` | unit, `cover-queue.test.ts`, fake timers | requested cover, then job, then title; one at a time; 15 s → abort, `timedOut`, titles go on; another key or `cancel()` aborts with no callback |
| `F070_AC6_oneLoadAlwaysDestroyed` | unit, `pdf-api.test.ts`, fake engine | one load for outline and both pages; destroyed on success, render failure and abort; outline failure still renders |
| `F070_AC1_picturesAppearInPlace` | e2e, `outline.pdf` page 4 | held: two sheets with the title, `Continue reading` enabled; released: `[data-open-page]` 4 and 5 loaded, each inside its sheet and centred; open button, text and button boxes equal (0 px); name `<title>, page 4 of 8`; imgs hidden from readers. **Regression case** |
| `F070_AC3_rtlOpenBook` | e2e, `rtl.pdf` page 4, direction `rtl` | page 4 at the right of 5; edge widths mirrored; hook `direction: 'rtl'` |
| `F070_AC4_chapterLineKeepsItsRoom` | e2e, `outline.pdf` 4; `rtl.pdf` (check it has no outline, else another fixture without one) | `Part One`, muted; page line at the same y held, ready and with no chapter |
| `F070_AC5_themeFilterNoNewRender` | e2e, `outline.pdf`, light → sepia → dark | the img's computed `filter` equals the theme's `--page-filter`; `renders` unchanged |
| `F070_AC6_heldRenderCancelledNothingLogged` | e2e, `outline.pdf`, held for good | state `failed` after 15 s; sheets keep the title; no toast; no log line holds `Part One` or `Page 4` heading text; `books\` and `covers\` get no picture file |

Run: the new spec, `margin-piles`, `margin-record`, `margin-library`, then the regression suite.

## 6. Dependencies

None.

## 7. Risks

- `library:read` and PDF.js loading cannot be interrupted: an abort takes effect when they return. Same
  as covers today.
- The pictures start only after the scan and the first paint (an effect, then the async queue), so the
  first draw is not slowed.
- `--page-filter` and the sheet colour in Dark: letterbox strips beside a fitted page must not glow;
  check in step 7.
- Merge with F-061: `main.tsx`, `styles.css`, `margin-library.spec.ts` may also change there.

## 8. Shared surfaces

- **Test hook:** two new entries; nothing existing changes.
- **Open book DOM:** `[data-spread]` wrapper, imgs, `data-blank`. `e2e/margin-piles.spec.ts`
  `F069_AC4_readingNowContinues` asserts the title on the left sheet (about lines 362-366): the tester
  moves that step behind a hold (or into `F070_AC1`) and names it. Its sheet sizes stay.
- **A document now loads in Reading now:** tests that count `img` (`margin-library.spec.ts` line 127,
  `margin-record.spec.ts` `F062_AC2` lines 236 and 241) have no book being read, so they should hold. If
  one fails on this, report it; do not weaken it.
- **Record layout:** `margin-record.spec.ts` `F062_AC2` (order of tops: cover and title are now level,
  which still passes) and `F062_AC7` (narrow window, `Close` in view).
- **Scan answer:** the field is absent unless saved, so existing `toEqual`s hold.
- **Input map, start-up, session:** none.

Backlog: the "→ with F-070" line (record against `DetailLibrary`) is handled by step 6. No item is tagged
for test tooling.

## 9. Accepted gaps (also for the QA team)

- The record's new layout has no test of its own (F-062's tests cover its buttons and texts): a part may
  sit a few px off.
- A book file replaced at the same path and saved page: the old pictures stay until restart.
- A wide-page book may show another neighbour than the reader's spread (accepted in the spec).
- A wide page, page 1 and the odd last page are tested only in `openPages`: an empty side or a spread
  picture may look slightly off.
- A scanned book and a book open under the Library use the same path: no separate test.
- The book changes while its pictures are made: tested in the queue only; worst case the sheets keep the
  title until the Library is shown again.
- A file that hangs PDF.js loading holds the queue, as for a cover today: titles wait until a new scan.
- Page 1 with a shift (F-042, not built): its side is not tested.
- A page before the first chapter: not tested in the app (F-038's `chapterAt` has its own tests); worst, a wrong line.
- A book file moved between the scan and the picture load: no separate test; the sheets keep the title.

## 10. Gaps for the QA team

- The Library hidden while the pictures are being made, then shown again: they should be made afresh. Not tested in the app.
- A page that can't be drawn in a book that opens: only the queue and `pdf/` are tested; in the app the sheets keep the title and the chapter line empties.
