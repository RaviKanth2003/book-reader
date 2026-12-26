---
id: F-040
title: Page number offset
release: v0.9
status: done (review)
depends_on: [F-004, F-010, F-012, F-017, F-021, F-023, F-030, F-031]
---

Source: idea 3 "Page number offset for books without labels" in
`docs/reviews/feature-ideas-2026-11-29.md`; learner request 2026-12-20 (v0.9 "Find my way").
Gate 1: decided by Fable (product-owner agent) in the learner's place on 2026-12-20; the learner
answered the Questions with "accept all" (`docs/reviews/po-decisions-v0.9.md`).
Gate 2: product acceptance by the product-owner agent, 2026-12-20: Accept (same file).

## User story
As a reader of a scanned book that has no printed page labels, I want to tell the app once "this PDF
page is printed page 5", so that the indicator, go-to-page, the highlights panel and the Markdown
export all use the numbers printed on the pages, and "see page 212" in the book's own index takes me
to the right place.

## Build order / shared files
**v0.9 build order, one team, one after the other: F-040 → F-037 → F-038 → F-039.** F-040 is small,
but it changes the one place every page-number display reads: the book's page labels. F-037, F-038
and F-039 read the same labels, so F-040 goes **first**.
- **F-037, F-038 and F-039 after it.** F-037's "Back to page xii", F-038's scrubber labels and
  F-039's bookmark rows call `usePageLabels` (below) and need no offset code of their own; they
  follow the offset for free. None of them calls `loadPageLabels` itself.
- **Files F-040 changes:** `src/renderer/src/lib/page-labels.ts` (new pure `applyPageOffset`,
  `toRoman`, `printedPageRange`), `src/renderer/src/features/navigation/load-page-labels.ts`
  (`loadPageLabels` unchanged; next to it the new `loadLabelsWithOffset` and the hook
  `usePageLabels`), the **five** places that call `loadPageLabels` today: four with their own copy
  of a `useLabels` hook (`book-spread/book-view.tsx` for link tooltips, `navigation/navigation.tsx`,
  `contents-panel/contents-panel.tsx`, `highlights-panel/use-panel-rows.ts`) and the plain async
  `exportHighlightsFlow` in `features/highlights/export.ts`; then
  `src/renderer/src/stores/open-book-store.ts` (`pageOffset`), `src/main/book-state/book-state.ts`,
  `src/shared/ipc.ts`, the preload, `src/renderer/src/features/navigation/go-to-page.tsx`.
- **Shared-file risk:** `book-state.ts`, `ipc.ts` and the preload are also touched by F-039 (bookmarks
  are saved in the same file). The two are built one after the other, never in parallel.
- No new CSS token. No new input-map key (the control lives in the existing `Ctrl+G` panel).

## Scope
In:
- One saved number per book, `pageOffset` (default 0), in `books\<key>.json`
- A pure function `applyPageOffset(pdfLabels, offset, pageCount)` that gives the labels every
  display already reads (`string[] | null`): so the indicator (F-004), go-to-page and D19 (label
  first, then PDF page number), the highlights panel rows (F-010), the Markdown export headings
  (F-017), the Contents rows (F-013) and the link tooltips (F-025) follow the offset with no change
  of their own
- One shared hook `usePageLabels(doc)` that replaces the four copies of `useLabels`, over one plain
  function `loadLabelsWithOffset` that the Markdown export also calls
- A control in the go-to-page panel: "PDF page 12 is printed page [ 5 ]" with "Set", and
  "Use PDF page numbers" to clear it. Offered only when the PDF has no usable labels
- Pages before the first numbered page (the cover, front matter) get lowercase roman numerals
  `i`, `ii`, ...; so every page has a label and no two labels are equal
- Main validation of the new IPC call; the saved number is carried by backup and restore (F-031) and
  by relocate (F-030), because both copy the whole `books\<key>.json`

Out:
- Editing the offset when the PDF has real labels (it is hidden; see Edge cases)
- More than one offset per book (a book whose numbering restarts in an appendix; plates without
  numbers): one number only
- Printed numbers higher than the PDF page (an excerpt that starts at printed page 45): the offset
  stays 0 or more
- Detecting the offset automatically from the page text (OCR or digits at the page bottom)
- Changing what is stored as the reading position: still the PDF page (D16)
- Page numbers in search results: F-014's results show no page number today and stay as they are
- Naming the front-matter style (no "Cover", no custom label text)

## Acceptance criteria
- AC-1 (set it): Given `highlight-text.pdf` (4 pages, no labels; spreads [1], [2, 3], [4]) showing
  page 4 and `Ctrl+G` pressed, when I press `Set printed page number…`, enter `2` in "PDF page 4 is
  printed page" and click "Set", then the panel closes, the indicator reads `2 (4 of 4)`,
  `books\<key>.json` has `pageOffset: 2` and the same `page` as before, and no dialog or toast
  shows. Given spread [2, 3], the indicator reads `ii–1 (2–3 of 4)`; given [1], `i (1 of 4)`. On
  spread [2, 3] the row reads "PDF page 2 is printed page" (the lower page of the spread) in
  left-to-right and in right-to-left; setting works the same in a right-to-left book.
  (Changed by F-067, 2026-12-26: go-to-page is drawn above a staying message, so `Set printed page
  number…` can always be clicked; the message's `Dismiss` still takes a click.)
- AC-2 (the rule, pure): Given `applyPageOffset(null, 2, 4)`, then it returns
  `['i', 'ii', '1', '2']`; with offset 0 it returns `null` (the plain form: `Page 3`, "3 of 4"); with
  offset 4 on 12 pages the first four are `i`, `ii`, `iii`, `iv` and page 5 is `1`; given real
  labels (`['Cover','i','ii','1']`) it returns them unchanged whatever the offset; given an offset
  that is not an integer from 0 to 999 or not below `pageCount` it returns `pdfLabels` unchanged.
  Every result has no two equal labels (so D19 stays unambiguous).
- AC-3 (typing a number, D19): Given the offset 2 above, when I press `Ctrl+G` and enter `1`, then
  PDF page 3 shows; `ii` (any case) goes to page 2; `2` goes to page 4 (the page labelled 2);
  `3` has no label, so it goes to PDF page 3 (D19's second step);
  `zzz` shows
  `Enter a printed page number or a page from 1 to 4.`. The reading direction (both) does not
  change any of it. Test on both directions.
- AC-4 (everything follows): Given the offset 2 and a text highlight on PDF page 3 with the
  panel open, then its row reads `1 · page 3`; when I export to Markdown, the heading is
  `## 1 · page 3`. Given `links.pdf` (5 pages, no labels) with `pageOffset: 2` written before
  launch, F-025's tooltip of page 1's link to PDF page 3 uses the label `1` (changed by F-045,
  2026-12-23: this link can peek, so it has no tooltip; its name, `aria-label`, reads
  `Go to page 1`, and F-045's preview says `Page 1`). After I clear
  the offset ("Use PDF page numbers"), the row reads `Page 3`, the export heading `## Page 3`, the
  indicator on [2, 3] `2–3 of 4`, and the offset is `0` in the file.
- AC-5 (books with labels): Given `outline.pdf` (labels "Cover", "i", "ii", "1"-"5") open, when I
  press `Ctrl+G`, then the go-to panel has no offset control and the indicator is unchanged (changed by F-038,
  2026-12-25: `outline.pdf` has chapters, so at page 4 the indicator reads
  `Part One · 2 pages left · 1–2 (4–5 of 8)`; the page part `1–2 (4–5 of 8)` and `Cover (1 of 8)`
  on page 1 are as before). Given a
  `books\<key>.json` for `outline.pdf` with `pageOffset: 3` written before launch, then every label
  is still the PDF's (the saved number is ignored, not deleted, and the file is not rewritten on
  open).
- AC-6 (saved and refused): Given offset 2 saved for `highlight-text.pdf`, when I restart, then
  the indicator is as in AC-1. A page-side `book-state:set-page-offset` call with a non-integer,
  negative or over 999 offset, an offset at or above the page count, or a book key that is not
  loaded rejects, writes nothing and logs one line (channel, field, reason; no title or path). A
  call with an extra argument, or from any sender other than the main window, rejects and writes
  nothing; it logs no line, as every other handler in `src/main/ipc/` (reworded at Gate 2,
  2026-12-20, Decisions 10).
- AC-7 (read-only, changed, carried): Given a `books\<key>.json` with `schemaVersion` 999, then the
  offset changes for this session only, the file is byte-identical (F-021 AC-3 pattern; the result
  says `readOnly: true`) and no toast shows beyond F-012's one on open. Given a
  `books\<key>.json` whose stored `book` doesn't match the opened file (`changed`, F-012) with
  `pageOffset: 3`, then no offset is applied (the indicator is the plain form) and the control is
  offered; when I set an offset, then the old file is kept aside as F-012 does for a direction
  change, and the new file has the new `pageOffset`. Given a backup of a book with offset 2 (F-031)
  restored, and separately that book relocated (F-030), then the offset is the same afterwards.
- AC-8 (input that is refused in the panel): Given `highlight-text.pdf` on spread [2, 3] and the
  set-row open, when I enter `3`, `0`, `-1`, `1.5`, `abc` or nothing and press "Set" (or `Enter`),
  then `Enter a whole number from 1 to 2.` shows under the row, the row stays open with focus in
  the input, no call reaches main and the file is unchanged; entering `2` (offset 0) clears the
  offset. Given `printedPageRange(1500)`, then it returns `{ min: 501, max: 1500 }` (the offset is
  never above 999) and the message for that page is `Enter a whole number from 501 to 1500.`; given
  `printedPageRange(12)`, `{ min: 1, max: 12 }`. Given `setBookPageOffset` rejects, then
  `Couldn't set the page numbers.` shows under the row and nothing changes.

## Data and interfaces
- **Saved data:** `books\<key>.json` gains `pageOffset: number`, default `0` (F-012's `BookState`
  next to `direction`). A field with a default needs no `schemaVersion` bump (CLAUDE.md); the
  validator is `Number.isSafeInteger(v) && v >= 0 && v <= 999`, falling back to `0`. Read and
  written through F-023's `createSavedFile` and `patch` in the per-book queue, as F-021 does.
  `book-state:load`'s result gains `pageOffset` (`0` for a `changed` book, as `direction` is `null`).
  Setting the offset on a `changed` book works like `set-direction`: `startFreshIfChanged` keeps the
  old file aside and the offset is saved in the fresh file (AC-7). It is not refused.
- **Backup and restore (F-031) and relocate (F-030):** no new code. Both copy the whole
  `books\<key>.json`, so `pageOffset` rides along. F-031's allowed-names list is unchanged. The two
  tests in AC-7 prove it, so a later refactor that copies chosen fields only fails them.
- **IPC:** `book-state:set-page-offset (bookKey: unknown, offset: unknown)` →
  `{ pageOffset: number, readOnly: boolean }`; preload `setBookPageOffset(bookKey, offset)`. Main
  checks: sender is the main window, two arguments, `bookKey` loaded in this session, `offset` an
  integer 0 to 999 and below the opened book's `pageCount`. The same handler pattern and
  `refusal(channel, field, reason)` log lines as `setDirection`.
- **Pure functions (`lib/page-labels.ts`):**
  `applyPageOffset(pdfLabels: readonly string[] | null, offset: number, pageCount: number): string[] | null`;
  `toRoman(n: number): string` (1 to 999, lowercase);
  `printedPageRange(pdfPage: number): { min: number; max: number }` with `min = max(1, pdfPage − 999)`
  and `max = pdfPage` (the printed numbers the panel accepts; the offset is `pdfPage − printed`).
  `formatIndicator`, `resolveGoTo` and `rowLabel` are unchanged.
- **Renderer state:** `openBookStore` gains `pageOffset: number`, set from the `book-state:load`
  result and from the `setBookPageOffset` result (also when `readOnly` is true: session only), `0`
  with no book.
- **One label source (`features/navigation/load-page-labels.ts`):**
  `loadLabelsWithOffset(doc, offset, warn): Promise<string[] | null>` = `loadPageLabels`, then
  `applyPageOffset`. `usePageLabels(doc): readonly string[] | null | undefined` loads the PDF's own
  labels once per document, reads `openBookStore.pageOffset`, and returns `applyPageOffset(...)`
  again whenever the offset changes (`undefined` while loading, as Contents expects today).
  `exportHighlightsFlow` (not a component, so no hook) calls `loadLabelsWithOffset` with the
  store's `pageOffset`. After F-040 these two are the only callers of `loadPageLabels`.
- **Read-only file (`readOnly: true`):** the offset applies for the session and nothing is written;
  no extra notice (F-012's toast on open already says changes won't be saved).
- **Logging (D10):** `[book-state] <short key>: saved page offset`; never the number's meaning, the
  title or a label.

## UI
- In the existing go-to-page panel (`Ctrl+G`), under the input, a secondary text button
  `Set printed page number…`. Pressing it swaps in one row: `PDF page 12 is printed page`, a number
  input (`inputmode="numeric"`, visible label, focus on it), `Set` and `Cancel`; `Enter` sets,
  `Esc` cancels back to the go-to input. "PDF page" is the lower page number of the spread shown
  (the same number in left-to-right and right-to-left; in single-page mode, and for a page shown
  alone, that page).
- When an offset is saved, the same place shows `Page numbers start at PDF page 3` and a
  `Use PDF page numbers` button that clears it.
- An input that is not a whole number in `printedPageRange` (1 to the PDF page; from
  `PDF page − 999` in a book with more than 999 pages before it) shows
  `Enter a whole number from <min> to <max>.` under the row in the panel's existing message style
  and sends nothing to main. A rejected call shows `Couldn't set the page numbers.` there (AC-8).
- No offer when the book has real labels. Keyboard only works; visible focus ring; three themes;
  reduced motion; follows the `ui-design` skill.

## Edge cases
- The PDF has labels: hidden control, saved number ignored (AC-5). Why not allow both: a real label
  and an offset would disagree about what "page 5" means, and D19's "label first" has no answer
- The book has labels but not exactly one per page: `loadPageLabels` already treats that as
  "no labels" (F-004), so the offset is offered, and the result is plain offset labels
- A printed number higher than the PDF page (`PDF page 3 is printed 10`): refused with the message
  above (AC-8; Decisions 2)
- Offset set on page 1 (`PDF page 1 is printed 1`): offset 0, which is the same as clear
- A cover with no number: it gets `i`; a reader who dislikes it clears the offset
- A different PDF under the same name (F-012 `changed`): the stored offset is not applied, as
  `direction`; a new one can be set and goes into the fresh file (AC-7)
- A highlight or position saved before the offset was set keeps its PDF page (D16)
- Two windows or a second book: the offset is per book key, never global

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e (`Ctrl+G`, set on page 4, indicator on [4], [2, 3] and [1], file content, both directions) | `highlight-text.pdf` |
| AC-2 | unit (`applyPageOffset`, `toRoman` tables: no duplicates, bounds, real labels untouched) | none |
| AC-3 | unit (`resolveGoTo` with offset labels) + e2e (both directions) | `highlight-text.pdf` |
| AC-4 | e2e (panel row, export via `setNextSavePath`, link tooltip, clear) + unit (`rowLabel`) | `highlight-text.pdf`, `links.pdf` |
| AC-5 | e2e (no control; pre-written file with `pageOffset: 3` stays byte-identical) | `outline.pdf` |
| AC-6 | unit (IPC check table) + e2e (restart; calls from the page) | `highlight-text.pdf` |
| AC-7 | e2e (`schemaVersion` 999 byte-identical; `changed` file kept aside; backup/restore; relocate through F-030's test hook) | `highlight-text.pdf`, `one-page.pdf` |
| AC-8 | unit (`printedPageRange`, the row's validation and a rejecting `setBookPageOffset`) + e2e (refused inputs on [2, 3], file unchanged) | `highlight-text.pdf` |

`highlight-text.pdf` has 4 pages and no page labels (only `outline.pdf` has labels among the generated
files); no new fixture is needed. **Tier guess:**
ordinary; it touches `src/main` and an IPC handler, so review on Opus.

## Decisions (Gate 1, 2026-12-20)
The learner answered the five Questions with "accept all"; the review findings were decided by the
product-owner agent (`docs/reviews/po-decisions-v0.9.md`).
1. Front-matter pages (before the first numbered page) get lowercase roman numerals `i`, `ii`, ...
2. A printed number higher than the PDF page is refused in v0.9 (it needs a negative offset).
3. Books that already have labels: the control is hidden; real labels win.
4. "This page" on a two-page spread is the lower PDF page, and the text says so.
5. The offset is at most 999.
6. Build order: F-040 is first in v0.9.
7. The Markdown export gets its labels through `loadLabelsWithOffset`, not a hook.
8. A `changed` book: the stored offset is not applied; setting one is allowed and goes into the
   fresh file, as a direction change does.
9. A read-only file: session-only change, no extra notice.
10. (Gate 2, 2026-12-20; code-review-F-040.md finding 1) AC-6 contradicted the Data section: the
    log line is for the module's value refusals only. Sender and argument-count refusals reject
    silently, the same as `setDirection` and every other handler. The spec was wrong, not the code.

## Open questions
None.
