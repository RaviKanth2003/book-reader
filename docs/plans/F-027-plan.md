# Plan: F-027 Book titles

Date: 2026-11-27 · Spec: `docs/features/F-027-book-titles.md` (ready) · Release: v0.4 (row 3)

## Spec problems

None blocks the build. Each item below has a resolution the plan already uses; the main session
may pass them to the learner.

1. **"Copies of `one-page.pdf`, no title inside" is false for the built fixture.** The generator
   gives `one-page.pdf` the title "One page" and `two-pages.pdf` "Two pages" (`textBook('One page'…)`).
   Resolution: the generator writes both without a `/Title` (pdf-lib with `updateMetadata: false`
   then has no Info dictionary). Other generated fixtures keep their titles.
2. **AC-1's expected names clash with F-011 AC-1's `c.pdf` (a copy of `rtl.pdf`).** `rtl.pdf` now has
   the title "ספר בדיקה", so card "c" becomes "ספר בדיקה". Resolution: cards get a
   `data-file-stem` attribute (file name without `.pdf`); the e2e helpers `bookCard`, `recentCard`,
   `recentWrapper`, `cardTitles` match on it, so ~67 existing uses keep working unchanged. New
   helper `cardTexts` reads the displayed titles.
3. **"`titles.json` can't be written: no toast"** vs F-023/F-000: a failed save in the app's shared
   storage sends a `save-failed` notice (a toast). Resolution: `titles.json` lives in its own
   storage folder `<storage dir>\titles\` with its own `createStorage` whose `notify` only writes one
   log line (like highlights, books and covers each have their own folder).
4. **AC-8 ("saved … if `titles.json` has no entry") and AC-6 (replace on a new stamp) use one channel.**
   Resolution: the open flow always calls `saveBookTitle`; main writes only when the stored entry
   for that key differs (different stamp or title). An existing equal entry is a no-op.
5. **AC-2 order of cleaning is ambiguous** ("removing control characters" would glue words split by a
   newline). Resolution: tab, CR and LF count as whitespace (become a space); all other control
   characters (U+0000–U+001F, U+007F–U+009F) and U+FFFD are removed; then trim and collapse.
   Length is counted in code points after cleaning.
6. **Recent cards need a title too** (AC-1, AC-8) but the spec only names `LibraryBook`. Resolution:
   `RecentBook.title?: BookTitle` is added (set by main in every scan; absent means unread).
   `recent:remove` returns the list without titles, so the library store keeps each path's title
   across `setRecent`.
7. **"Card keeps its height" (AC-3, AC-4)** needs a fixed two-line title box, so every card gains up
   to one blank line under one-line titles (`min-h-[2lh]`). Visible change to all cards; no spec text
   forbids it.
8. **Back to <book>** (F-011/ADV-10) shows the title where the toolbar title was; the spec doesn't name
   it. Resolution: it uses the same display title.

Backlog: no item is tagged `→ F-027` (line 88 is the item that created this spec, already
`→ new spec`). Nothing to handle or defer.

## 1. Summary

After this feature, every library and Recent card shows the PDF's own title when it passes the
sensible-title rule, else the cleaned file name, with the full file name as tooltip and a two-line
clamp. The title is read in F-011's cover pass (same document load; cached covers without a title get
a title-only item in the same one-at-a-time queue), cached in main's `titles.json`, and returned by
`library:scan`. The toolbar, the "Back to" button and the window title use the same display title,
read from the open document. `library:save-title` is the only new channel. Titles are never logged.

## 2. Files

| File | New/changed | Purpose |
|---|---|---|
| `src/renderer/src/lib/book-title.ts` (+ `.test.ts`) | new | `displayTitle`, `cardTitle` (pure) |
| `src/shared/ipc.ts` | changed | `BookTitle`; `LibraryBook.title`; `RecentBook.title?`; channel `librarySaveTitle`; `BookReaderApi.saveBookTitle` |
| `src/preload/index.ts` | changed | `saveBookTitle` |
| `src/main/saved/titles-file.ts` (+ `.test.ts`) | new | `TitlesFile`, `titlesField` (validation), `cutTitle`, `createTitlesFile` |
| `src/main/library/library.ts` | changed | `deps.titles`; `saveTitle`; scan adds `title` to books and recents; `RefusalReason` gains `'bad-title'` |
| `src/main/library/library.test.ts` | changed | Deps gain `titles`; new tests U2, U4 |
| `src/main/library/index.ts` | changed | `createAppLibrary` takes `titles` |
| `src/main/ipc/library-ipc.ts` | changed | `library:save-title` handler (page-only sender) |
| `src/main/index.ts` | changed | Own storage `<storage dir>\titles` (log-only notify), load, pass to library, add `'titles.json'` to quit flushes |
| `src/renderer/src/pdf/types.ts` | changed | `PdfDocument.getMetadataTitle()` |
| `src/renderer/src/pdf/engine.ts` | changed | `EngineDocument.getMetadata?()` (optional so fakes still fit) |
| `src/renderer/src/pdf/pdf-api.ts` | changed | `getMetadataTitle`; `renderCover` returns `{ blob, title }`; `readCoverTitle(bytes, signal)` |
| `src/renderer/src/pdf/read-title.ts` | new | `readTitle(doc)`, DOM-free so the open flow can import it |
| `src/renderer/src/pdf/index.ts` | changed | Exports `readTitle`, `readBookTitle`; `renderCover` type |
| `src/renderer/src/pdf/pdf-api.test.ts`, `pdf-api.pdfjs.test.ts` | changed | U7, U8; existing `renderCover` tests read `.blob` |
| `src/renderer/src/features/library/cover-queue.ts` (+ test) | changed | `render` returns `{ blob, title }`; `readTitle` dep; `saveTitle` dep; `setTitle`; `enqueue(path)` picks cover or title-only from a `needs` callback |
| `src/renderer/src/features/library/index.ts` | changed | Wires deps; `enqueueCover` unchanged signature; titles in store |
| `src/renderer/src/stores/library-store.ts` (+ test) | changed | `titles: Record<path, BookTitle>` (reset on `setScan`), `setTitle`; `setRecent` keeps titles |
| `src/renderer/src/features/library/library-card.tsx`, `recent-card.tsx` | changed | `cardTitle`, `data-file-stem`, `dir="auto"`, two-line fixed box, title-only enqueue |
| `src/renderer/src/features/library/back-to-book-button.tsx`, `app.tsx` | changed | Display title |
| `src/renderer/src/stores/open-book-store.ts` (+ test) | changed | `metaTitle: string \| null`, `setOpen(book, doc, page, bookKey, metaTitle = null)` |
| `src/renderer/src/features/open-book/book-opener.ts` (+ test) | changed | Deps `readTitle`, `saveBookTitle`; reads title after load, saves after `setOpen` |
| `src/renderer/src/features/open-book/index.ts` | changed | Wires deps |
| `src/renderer/src/lib/book-file.ts` (+ test), `app-events.ts` (+ test) | changed | `windowTitle(title \| null)`; app-events uses the display title |
| `src/renderer/src/features/open-book/test-hook.ts`, `src/shared/e2e.ts` | changed | `libraryState().books[].title` and `.recent[].title` (displayed text) |
| `scripts/generate-fixtures.mjs`, `scripts/verify-fixtures.mjs`, `test-fixtures/FIXTURES.md` | changed | Titles for rtl/cjk; `bad-title.pdf`, `long-title.pdf`; untitled one-page/two-pages; regenerated files in `test-fixtures/generated` |
| `e2e/book-titles.spec.ts` | new | F-027's e2e (E1–E8) |
| `e2e/helpers/library.ts` | changed | Helpers use `data-file-stem`; `cardTexts`; `CallName` gains `saveBookTitle` |
| `e2e/helpers/titles.ts` | new | `readTitlesFile(userDataDir)`, `makeTitledPdf(path, title)` (via `@cantoo/pdf-lib`), `expectedTitleOf(path)` for real books |
| `e2e/library-security.spec.ts`, `e2e/open-book.spec.ts`, `e2e/library-open.spec.ts`, `e2e/book-state.spec.ts`, `e2e/helpers/open-book.ts` | changed | See section 8 |
| `docs/features/F-011-*.md` | at merge | Out line becomes "PDF metadata titles (see F-027)" (main session) |

## 3. Interfaces

```ts
// src/shared/ipc.ts
export type BookTitle = { state: 'unread' } | { state: 'read'; title: string | null }
// LibraryBook gains:   title: BookTitle
// RecentBook gains:    title?: BookTitle      // main always sets it in a scan; absent = unread
// IpcChannel gains:    librarySaveTitle: 'library:save-title'
// BookReaderApi gains: saveBookTitle(path: string, title: string | null): Promise<void>

// src/renderer/src/lib/book-title.ts
/** AC-2. metaTitle is the raw metadata string (or null); fileName has .pdf. Never returns ''. */
export function displayTitle(metaTitle: string | null, fileName: string): string
/** A card's text: displayTitle(state.state === 'read' ? state.title : null, fileName). */
export function cardTitle(title: BookTitle | undefined, fileName: string): string

// src/main/saved/titles-file.ts
export const MAX_TITLE_CHARS = 400
export const MAX_SAVE_TITLE_CHARS = 4000
export interface TitleEntry { stamp: string; title: string | null }
export interface TitlesFile { titles: Record<string, TitleEntry> }
/** Plain object; each entry exactly { stamp: /^\d+-\d+$/, title: null | string of ≤ 400 code points }. */
export const titlesField: FieldSpec<Record<string, TitleEntry>> // default {}
/** First 400 code points. */
export function cutTitle(title: string): string
export function createTitlesFile(deps: { storage: Pick<Storage, 'load' | 'save'>; log: Log }): SavedFile<TitlesFile>
// name 'titles', currentVersion 1, rendererFields [] (never seen or written by the page)

// src/main/library/library.ts
export interface LibraryDeps { /* … */ titles: Pick<SavedFile<TitlesFile>, 'get' | 'patch'> }
export interface Library { /* … */ saveTitle(path: unknown, title: unknown): Promise<void> }
// saveTitle: path via listedPath('library:save-title') (scan or recent paths); title must be
// string ≤ 4000 code points or null, else refuse('library:save-title', 'bad-title') (log line names
// channel and reason only); stat → stamp (none → return); entry = { stamp, title: cut(title) };
// stored entry equal → return; else patch({ titles: { ...current, [key]: entry } }).
// A patch failure is caught: one log line with the error name, never the title.

// src/renderer/src/pdf (types.ts / pdf-api.ts / read-title.ts)
// PdfDocument gains:
/** XMP dc:title, else Info Title, as PDF.js gives it (a string); anything else or a failed read → null (error name logged, never the text). */
getMetadataTitle(): Promise<string | null>
export function readTitle(doc: PdfDocument): Promise<string | null>   // never rejects
// PdfApi: renderCover(bytes, box): Promise<{ blob: Blob; title: string | null }>
//         readCoverTitle(bytes, signal?): Promise<string | null>   // title-only: load, read, destroy; counts in coverStats' max-at-once

// src/renderer/src/stores/library-store.ts
// LibraryState gains: titles: Record<string, BookTitle>; setTitle(path, title: string | null): void
// setScan resets titles; setRecent(list) copies `title` from the previous recent entry of the same path when the new one has none.

// src/renderer/src/features/library/cover-queue.ts
export interface CoverQueueDeps {
  read(path): Promise<ReadBookResult>
  render(bytes, signal): Promise<{ blob: Blob; title: string | null }>
  readTitle(bytes, signal): Promise<string | null>
  save(path, bytes): Promise<void>
  saveTitle(path, title: string | null): Promise<void>
  setTitle(path, title: string | null): void
  needs(path): 'cover' | 'title'          // asked when the item starts: cover missing → 'cover'
  setState; warn
}
// 'cover': read → render → save cover → saveTitle → setTitle → state. 'title': read → readTitle → saveTitle → setTitle (no state change).
// Failures (read, load, render) set no title and save none. A saveTitle rejection: one warn with file name + error name, title still set for the session.

// src/renderer/src/stores/open-book-store.ts
// OpenBookState gains: metaTitle: string | null (null when no book)
// src/renderer/src/features/open-book/book-opener.ts: BookOpenerDeps gains
//   readTitle(doc: PdfDocument): Promise<string | null>
//   saveBookTitle(path: string, title: string | null): Promise<void>   // failure → warn(error name)
// src/renderer/src/lib/book-file.ts
export function windowTitle(title: string | null): string   // "Book Reader" or "<title> — Book Reader" (no .pdf stripping)
```

`displayTitle` algorithm (AC-2): clean meta (tab/CR/LF → space; remove other control chars and U+FFFD;
trim; collapse whitespace); use it if 1–120 code points, has a letter or digit (`\p{L}|\p{N}`), is not
`untitled`/`untitled document`/`document`/`title` (case-insensitive), does not start with
`Microsoft Word - `/`Microsoft PowerPoint - `/`Microsoft Excel - ` (case-insensitive) and does not end
in `.doc .docx .indd .tex .pdf .qxd` (case-insensitive). Else file name: drop one trailing `.pdf`
(any case), `+` and `_` to spaces, collapse, trim; empty result keeps the original name.

## 4. Steps

Each step leaves the project compiling.

1. **Pure rule** (AC-2): `lib/book-title.ts` + unit test U1. Check: `npm test` on that file.
2. **Fixtures**: generator changes (titles for rtl/cjk, `bad-title.pdf`, `long-title.pdf`, untitled one-page and two-pages), `verify-fixtures`, `FIXTURES.md`; run `npm run fixtures` (the workflow runs it). Check: `npm run verify-fixtures`; grep for tests that hard-code one-page/two-pages fingerprints (none found in e2e except via `fingerprint` helpers; confirm). Serves AC-1, 3, 6.
3. **PDF reading** (AC-1, AC-4): `getMetadataTitle`, `readTitle`, `renderCover` → `{ blob, title }`, `readCoverTitle`; update callers (`features/library/index.ts` render dep adapts) and the existing `renderCover` tests. Check: U7, U8.
4. **Main cache** (AC-5, AC-6, AC-7, AC-8): `titles-file.ts`; `library.saveTitle`; scan adds `title` (books and recents); shared types, IPC handler, preload, `index.ts` wiring, quit flush. Check: U2–U4 and typecheck.
5. **Store and queue** (AC-4): library-store `titles`/`setTitle`/`setRecent`; cover-queue changes; `features/library/index.ts` wiring (`needs` asks the store scan: cover `missing` → 'cover', else 'title'). Check: U5, U6, U9.
6. **Cards** (AC-1, AC-3, AC-4, AC-5): `cardTitle`, attribute `data-file-stem`, `dir="auto"`, fixed two-line box, tooltip keeps the full file name, title-only enqueue when cover cached and title unread (near view, not error, not missing); Back button. Test hook returns the displayed `title`. Check: typecheck.
7. **Open flow and window title** (AC-8, AC-9): `metaTitle` in the store; opener reads and saves; `windowTitle`, app-events, toolbar title in `app.tsx`. Check: U10 and the updated unit tests.
8. **E2E** (AC-1, 3–9): helpers (stem attribute, `cardTexts`, `titles.ts`), update the existing specs listed in section 8, write `book-titles.spec.ts`. Check: `npm run test:e2e -- e2e/book-titles.spec.ts e2e/library-security.spec.ts e2e/open-book.spec.ts e2e/library-open.spec.ts e2e/recent.spec.ts e2e/library.spec.ts e2e/library-covers.spec.ts e2e/book-state.spec.ts --reporter=dot`.

## 5. Tests

Unit (vitest), one per AC plus the error branches that guard data and security:

| Test | File | Asserts |
|---|---|---|
| U1 `F027_AC2_displayTitleTable` | `lib/book-title.test.ts` | Table: empty, spaces, control chars and U+FFFD, producer prefixes, `.docx`/`.indd` etc. endings (any case), generic names, only punctuation, 120 ok / 121 and 400 fall back, RTL, CJK, astral characters counted as one, `+`/`_` names, `.PDF`, `.pdf` alone keeps original, `1i3kWDCzNEnyAfXUTYnSbp`, `9780140449464`; `cardTitle` unread → cleaned name; a metadata title "unread" is returned as "unread" |
| U2 `F027_AC6_saveTitleChecksAndCuts` | `library.test.ts` | Path not a string / not in allow-list, title not string/null or > 4000 code points: rejects, no patch, one log line with channel and reason and no title text; 500-char title saved as 400 code points (surrogate pair not split); key and stamp computed by main; new stamp replaces the old entry; equal entry → no patch (AC-8); patch failure caught, log has no title |
| U3 `F027_AC6_titlesFieldRejectsBadEntries` | `titles-file.test.ts` | Bad stamp, extra key, title of 401 characters, non-object: field resets to `{}`; valid entries and `title: null` survive; renderer sees no field |
| U4 `F027_AC7_scanReturnsTitleStates` | `library.test.ts` | Matching stamp → `read` (also `title: null`); other stamp or stat failure → `unread`; recents get their title by key; moved file's entry stays in the file |
| U5 `F027_AC4_coverQueueReadsTitleWithCover` | `cover-queue.test.ts` | Cover item: render, save cover, saveTitle, setTitle; title-only item renders no cover and sets no state; still one at a time |
| U6 `F027_AC5_failuresSaveNoTitle` | `cover-queue.test.ts` | Read/load/render failure: no saveTitle, no setTitle; a saveTitle rejection warns with file name and error name only (no title) |
| U7 `F027_AC1_readTitlePrefersXmpThenInfo` | `pdf-api.test.ts` | Fake engine: XMP first, Info second, non-string / throwing `getMetadata` / missing method → null; error name only logged; `renderCover` returns `{ blob, title }`; `readCoverTitle` destroys the document |
| U8 `F027_AC1_realPdfjsReadsRtlAndCjkTitles` | `pdf-api.pdfjs.test.ts` | Real PDF.js: `rtl.pdf` "ספר בדיקה", `cjk.pdf` "中文测试书", `bad-title.pdf` raw string, `one-page.pdf` null |
| U9 `F027_AC1_storeKeepsTitles` | `library-store.test.ts` | `setTitle` shows; `setScan` clears `titles`; `setRecent` after a removal keeps each path's title |
| U10 `F027_AC9_openFlowKeepsAndSavesTitle` | `book-opener.test.ts` | `metaTitle` in store after open and reopen; `saveBookTitle(path, title)` called after `setOpen`; `readTitle` null → null; save rejection warns (error name only) and the open still succeeds |

Updated, not new: `book-file.test.ts` (`windowTitle(title)`), `app-events.test.ts` lines ~166 and ~178, `open-book-store.test.ts` (`metaTitle` default null), `pdf-api.test.ts` `F011_AC2_renderCover*` (read `.blob`), `cover-queue.test.ts` (render returns an object), `library.test.ts` (new dep, `title` in expected books), `library-store.test.ts` and any `LibraryBook` literals (`title`), fakes of `PdfDocument` in `book-opener.test.ts`, `start-reopen.test.ts`, `pdf-api.test.ts` (new method).

E2E, all in `e2e/book-titles.spec.ts` (the only spec F-027 owns; the others are run because their code changes, section 8):

| Test | AC | Fixture | Asserts |
|---|---|---|---|
| E1 `F027_AC1_cardsShowTitlesAndTooltips` | AC-1 | rtl, cjk, bad-title, one-page copies `Build+Your+API+with+Spring.pdf`, `Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf` | After covers: `libraryState().books` rows give "ספר בדיקה", "中文测试书", "Build Your API with Spring", "Dr Walpola Rahula What the Buddha Taught", "bad-title" (one table row per card, order by file name); each card's `title` attribute is the full file name; open one book, Recent card shows the same title |
| E2 `F027_AC3_longTitlesClampTwoLines` | AC-3 | long-title, one-page copy with a 100-character name, rtl | In a 140 px column: ≤ 2 lines, clamped one ends with "…", card height equal to a one-line card's, `scrollWidth <= clientWidth` for all card text, tooltip is the full file name; rtl title has `dir="auto"` |
| E3 `F027_AC4_unreadThenTitleInSameBox` | AC-4 | one-page copies, `makeTitledPdf(…, 'unread')`, bad-title/rtl | Records text and box of a card from first paint: first the cleaned file name, then the title; the box height and width never change, no overflow; the PDF titled "unread" shows "unread" |
| E4 `F027_AC5_errorCardsUseFileNameAndLogHasNoTitles` | AC-5 | corrupt, password, rtl, bad-title, long-title | Error cards show cleaned file name plus F-011's error cover; after opening books and quitting, `main.log` holds none of the three titles nor any metadata text; `titles.json` has no entry for corrupt/password |
| E5 `F027_AC6_replacedFileShowsNewTitle` | AC-6 | two-pages, bad-title | Card shows "two-pages"; bytes replaced by bad-title's under the same name, rescan: card shows "two-pages" again from the new result (file-name fallback for the bad title) and, with an rtl-titled replacement variant, the new title; `titles.json` holds no entry with the old stamp |
| E6 `F027_AC7_titlesShownAfterRestart` | AC-7 | rtl, cjk, one-page | After a relaunch with the same user data: every title shown within 1 s, `libraryReads(app)` is 0 |
| E7 `F027_AC8_bookOutsideFoldersSavesTitle` | AC-8 | rtl copy and one-page copy in a temp folder, opened by path | `titles.json` gets the rtl entry for its stamp; its Recent card shows "ספר בדיקה"; the untitled copy shows its cleaned file name |
| E8 `F027_AC9_windowToolbarLoadingAndError` | AC-9 | bad-title, rtl, corrupt | Native title "bad-title — Book Reader" and "ספר בדיקה — Book Reader"; toolbar heading shows the same; the loading indicator and the error for corrupt show the real file name |
| E9 `F027_AC6_saveBookTitleRefusesBadCalls` | AC-6 | any | Row added to `library-security.spec.ts` (name above): unlisted path, number title, 4,001-character title reject and `titles.json` is unchanged |

Reuses `libraryReads`, `watchCovers`, `callBridge`, `copyToTemp`, `killApp`, `makeUserDataDir`.

## 6. Dependencies

None. `getMetadata()` is part of `pdfjs-dist` 6.5.438; `@cantoo/pdf-lib` 2.11.1 (already a dependency) writes the test PDFs.

## 7. Risks and unknowns

- **R1 Save cost:** each save writes the whole `titles` map. With 5,000 entries that is a few hundred KB per patch, once per book in a first scan. Spike S1 measures it; if too slow, batch in the queue (a learner decision, since the spec says "a patch per entry").
- **R2 Title encoding:** PDF.js must return the exact Hebrew and Chinese titles from pdf-lib's UTF-16BE Info strings. Spike S2 (also test U8).
- **R3 Second storage:** `<storage dir>\titles` with its own `createStorage` and a log-only notify; check it creates the folder like highlights/books do.
- **R4 Fixture bytes change:** untitled one-page/two-pages change their bytes and PDF.js fingerprint; grep and run `book-state.spec.ts`, `reopen.spec.ts`, `recent.spec.ts` to confirm nothing stores a fixed fingerprint.
- **R5 Real books:** `DeepWork.pdf` and the others have unknown metadata and I do not open them. Tests for real books compute the expectation with `expectedTitleOf(path)` (pdfjs in Node plus the same rule), never a literal.
- **R6 Open-flow ordering:** `saveBookTitle` must run after `setOpen` (the Recent entry is pushed by `book-state:load` before), or main refuses the path in AC-8. A stale save after a newer open is harmless (it names its own path).
- **R7 Title-only items and `seen`:** `enqueue` is once per path per queue; a path already made as a cover is not re-queued as title-only.
- **R8 No title logging:** `deps.warn`, `refuse` and storage log lines must never include a title; U2, U6 and E4 check it.

## 8. Shared surfaces

| Surface | What changes | Existing tests that assert it |
|---|---|---|
| `renderCover` return type | `Blob` → `{ blob, title }` | `pdf-api.test.ts`: `F011_AC2_renderCoverFitsTheBoxAndFreesCanvas`, `F011_AC2_renderCoverFitsLandscapeAndTallPagesAndHighDpr` and the other `renderCover (F-011)` tests; `cover-queue.test.ts` fakes |
| `PdfDocument` (new method) | `getMetadataTitle()` | Fakes in `book-opener.test.ts`, `start-reopen.test.ts`, `pdf-api.test.ts` (compile) |
| `LibraryBook`, `RecentBook` shapes, `library:scan` | `title` added | `library.test.ts` scan tests, `library-store.test.ts` literals, `e2e/library.spec.ts`, `e2e/recent.spec.ts` (`toMatchObject` on `libraryState`) |
| `libraryState()` test hook | `books[].title`, `recent[].title` added | `e2e/recent.spec.ts:258` (maps `fileName`, unaffected); `toMatchObject` calls in `library.spec.ts:63,112` |
| Card accessible name and text | Now the display title; new `data-file-stem` | Every e2e using `bookCard`, `recentCard`, `recentWrapper`, `cardTitles`, `expectCardTitles` (67 uses in `book-state`, `direction-per-book`, `library*`, `recent` specs): helpers switched to the attribute. `e2e/book-state.spec.ts:114` (`name: /^DeepWork(\s|$)/`) must become `bookCard(window, 'DeepWork')`. `library-security.spec.ts:128-129` use `bookCard(...).getByText(...)`: unchanged |
| Window title, toolbar title, "Back to" | Display title | `e2e/open-book.spec.ts:100` (`titleFor(BUDDHA)`), `:155` (Effective Java), `:163` (Upper Case): pass because the copies are untitled, but `titleFor` in `e2e/helpers/open-book.ts` stays file-name based and is only valid for untitled files; `e2e/library-open.spec.ts:54` ("DeepWork — Book Reader") and `:233` ("Back to DeepWork") use `expectedTitleOf`; `app-events.test.ts` ~166, ~178; `book-file.test.ts` (`windowTitle`) |
| Open-book store / `setOpen` | extra optional param, `metaTitle` state | `open-book-store.test.ts` (no change needed beyond a new default test); callers use default `null` |
| Generated fixtures | `one-page`, `two-pages` untitled; `rtl`, `cjk` retitled; two new files | Specs that open them by path (many); `F-011` AC-1 `c.pdf` card name (handled by `data-file-stem`); `verify-fixtures`; `ocr.spec.ts`/`reopen.spec.ts` only open them |
| `library:*` channel list, preload API | `library:save-title`, `saveBookTitle` | `e2e/library-security.spec.ts` (`F011_AC5_badLibraryCallsRejectAndChangeNothing` pattern; new row E9), `helpers/library.ts` `CallName` |
| Start-up and session | None (no `session.json` change; `titles.json` is a separate file and folder) | none |
| Quit flush | `'titles.json'` added to `flushes` | `quit-after-flush.test.ts` unaffected (generic) |
