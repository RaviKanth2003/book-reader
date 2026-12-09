---
id: F-020
title: Text features on scanned pages
release: v0.5
status: done (review)
depends_on: [F-019, F-008, F-009, F-014]
---

Restored by the learner 2026-11-28. Gate 1: ready (Fable for the learner, 2026-11-28). Builds in
parallel with F-031; F-031 shares little code (settings section only).
Spec review round 2 (`docs/reviews/spec-review-F-020-2026-11-28.md`) applied 2026-11-28; decisions in
`docs/reviews/fable-decisions-F-020.md`.

## Decision (learner, 2026-11-28)
When F-020 ships, the `ocr` setting's default for new installs returns to `'auto'` (Automatically). A saved choice (for example Off) is always kept. Already stated in Scope (last In bullet), the Test plan and the release doc; Gate 1 must also check F-019's current default-Off wording.

## Decisions (Fable for the learner, 2026-11-28)
1. **An install whose `settings.json` holds `"ocr": "off"` stays Off after F-020**, also when the
   reader never chose it (F-019 shipped with Off). No migration and no new field: a stored value
   can't be told from a choice without one. The reader picks "Automatically" once in Settings.
2. **Click versus drag over OCR words: no change.** F-008's rule holds: a click on a highlight
   selects it, a drag selects text, also when the drag starts on a word and crosses a highlight
   (AC-2).
3. **A cross-page selection whose second page isn't recognized yet stays silent.** The selection is
   the first page's text only and `H` makes one single highlight; no toast, no note (AC-5).

## Changes (2026-11-28, spec review round 2)
The OCR container's marker is named (class `textLayer`, trailing `.endOfContent`,
`data-testid="ocr-text-layer"`); AC-1 and AC-5 follow ADV-25 (the new highlight is selected after
`H`); AC-2 gains the click-versus-drag sentence; AC-3 gains the wholly scanned, not yet read book
and names the changed F-014 sentence; search names its two files and counters; edge cases for F-030
relocate and F-031 restore; other e2e tests on scanned fixtures pin `ocr`; "Saved data" and
"Changes to earlier specs" sections added.

## Changes (2026-11-27, learner)
After spec-review round 1 (`docs/reviews/spec-review-F-020.md`): AC-5 added (F-029's linked pair on
OCR pages); "Making highlights" now names F-029's rule; the OCR layer's DOM slot and per-page
rebuild are stated; search reads OCR text without filling F-019's cache; the `ocr` default goes back
to `'auto'` when F-020 ships (a reader's saved Off is kept; F-020's e2e tests seed `ocr: 'auto'`
themselves); the "off" notes name Settings.

## User story
As a reader of scanned books, I want to select, highlight, copy and search the text on scanned
pages once Book Reader has read it, while still being able to drag a box over a picture, so that
scanned books work like text books (product spec §5 v0.5 F-020, principle 6 "every book works";
criterion 9 still holds).

## Scope
In:
- An OCR text layer on recognized scanned pages of the shown spread, built from F-019's words, with
  the same marker as F-008's text layer, so F-008's selection, "Highlight", `Ctrl+C`, F-016's
  colors and notes and F-029's linked pairs work on it unchanged
- The tool rule on recognized pages (release doc "Input map changes"): a drag from a word selects
  text, a drag from anywhere else draws an area (F-009)
- The layer appearing when the shown page's OCR result arrives, without a page turn
- Search (F-014) over recognized scanned pages, marks through the OCR layer, and F-014's notes for
  pages not yet read or with `ocr: 'off'`
- Inserting OCR words as text only (security)
- The `ocr` setting's default returns to `'auto'` (F-019 made it Off only until F-020; learner
  2026-11-27). A reader's saved `'off'` is kept, including an Off that F-019's default wrote
  (decision 1); F-020's e2e tests seed `ocr: 'auto'` themselves
Out (goes to docs/backlog.md):
- Correcting OCR text; showing low-confidence words differently
- Re-running search automatically when more pages are recognized during a search
- Matches across pages and hyphenated words (F-014 Out, stays)

## Acceptance criteria
- AC-1: Given `ocr-text.pdf` with every page recognized (F-019), showing [2, 3], when I drag across
  S1 on page 2 and press `H`, then one highlight is made with `kind: 'text'`, `page: 2`, a `text`
  within a character error rate of 2% of S1, each drawn box within 1 px of the OCR layer's boxes for
  that text, and its stored rect within 4 PDF units of S1's line box in `fixture-spec.mjs`;
  after `H` the text selection is cleared and the new highlight is selected (ADV-25; F-008 AC-1),
  and `N` pressed right after `H`, with no click, opens its note;
  `Ctrl+C` with S1 selected puts that text on the clipboard; selecting S2 (two lines) gives 2 rects
  (F-008's rule); S4 on page 4 (`/Rotate 90`) works the same; after a restart the highlight is
  drawn in the same place, also after the test deletes `ocr\` before the restart; in both reading
  directions.
- AC-2: Given `mixed-scanned.pdf` with pages 3, 4 and 6 recognized, showing [2, 3], then over page
  3 the pointer is the text cursor over words and the crosshair elsewhere; a drag that starts on the
  word "Page" selects text and draws no area selection; a drag that starts in the page's blank
  bottom margin draws the dashed area selection and selects no text, and `H` makes an `area`
  highlight (criterion 9); a click on an existing highlight over words selects it (F-008 AC-4), and
  a drag that starts on a word and crosses that highlight selects text and doesn't select the
  highlight (F-008's click-versus-drag rule, unchanged over OCR words; decision 2).
  Given the shown page is still being recognized (F-019 slowed by the test hook), then it behaves as
  in F-009 (area only), and when its result arrives, the text layer appears within 500 ms without a
  page turn, and an area drag in progress at that moment still completes.
- AC-3: Given `ocr-text.pdf` recognized, when I search for S2 in capital letters, then the count
  reads "1 of 1" on page 2 and the current mark is within 2 px of the OCR layer's boxes for S2; given
  `mixed-scanned.pdf` recognized, the query "page" has matches on pages 3, 4 and 6 as well as 1, 2
  and 5 and the box shows no note; given `mixed-scanned.pdf` with no page recognized yet (F-019
  held back by the test hook), the note reads "3 scanned pages haven't been read yet, so they
  weren't searched."; with `ocr: 'off'` it reads "3 scanned pages weren't searched because reading
  text on scanned pages is off. Turn it on in Settings.", and `scanned.pdf` with `ocr: 'off'` says "This book has only
  scanned pages. Turn on "Read text on scanned pages" in Settings to search it."; given
  `scanned.pdf` with `ocr: 'auto'` and no page recognized yet (held back by the test hook), it says
  "This book has only scanned pages, and none has been read yet. Search again in a moment." (with
  some pages recognized, the search runs over them and the "haven't been read yet" note counts the
  rest). F-014's shipped sentence "This book has only scanned pages, so it can't be searched yet."
  is no longer shown.
- AC-4: Given a cache file for `scanned.pdf` page 2, written by the test with the book's identity,
  holding the words `<img src=x onerror="window.__xss=1">` and `zebra-quartz-7`, when page 2 is
  shown, then the text layer contains those words as text, no `img` element exists in the page,
  `window.__xss` is undefined and the request log shows 0 blocked requests; after highlighting and
  searching `zebra-quartz-7`, `main.log` doesn't contain it (D10).

- AC-5 (cross-page pairs, F-029): Given `ocr-text.pdf` recognized, showing [2, 3], when I select S3
  across pages 2 and 3 (it runs from page 2 onto page 3 in `highlight-text.pdf`) and press `H`, in
  both reading directions, then the file holds two `kind: 'text'` items on pages 2 and 3 with the
  same `groupId` (F-029 AC-1), the two texts joined with one space are within a character error
  rate of 2% of S3, the panel shows one row "Pages 2–3", the pair is selected as a group after `H` (ADV-25), and
  `Delete` pressed straight after `H`, with no click, removes both and one Undo restores both.
  Given `mixed-scanned.pdf` showing [2, 3] with page 3 recognized, when I select from the last line
  of text page 2 into the word "Page" on page 3 and press `H`, then the same holds (text layer plus
  OCR layer). Given page 3 not yet recognized (`holdOcr`), the same drag selects only page 2's text
  and makes one single highlight (no `groupId`); nothing tells the reader that page 3 was left out
  (no toast, no note; decision 3). Given a selection on page 2 and page 3's result
  arriving afterwards, the selection on page 2 is kept.

## Data and interfaces
- **OCR text layer** (`features/ocr/ocr-text-layer.tsx`): for each recognized scanned page of the
  shown spread (`getOcrPage`, F-019), one `span` per word positioned with F-025's `linkBox(rect,
  geometry, shown)` (F-008's geometry), `font-size` from the box height and a `scaleX` so the
  glyph run fills the box width (as PDF.js's text layer does), `color: transparent`; a space text
  node between words of a line and a line break between lines, so a selection reads as words and
  lines; words set with `textContent` only. The container carries F-008's text-layer marker: class
  `textLayer` (`read-selection.ts` finds text with `closest('.textLayer')`; `search-marks.ts` reads
  `.textLayer`), a trailing `.endOfContent` child after the last word (F-014's `search-layer.tsx`
  waits for `.textLayer > .endOfContent` before it marks; without it no search mark appears on an
  OCR page and AC-3 fails), and `data-testid="ocr-text-layer"` (not `text-layer`, so tests can tell
  the two apart). So F-008's `pointerup` handling, `textRangeBoxes` and F-014's marks treat it as a
  text layer. Rebuilt on zoom, resize and when `onOcrPage` reports the page;
  removed when the page leaves the shown spread. Only the arriving page's layer is rebuilt; a
  selection on the other page is kept
- **Pointer routing:** on recognized pages the OCR layer sits above F-009's area tool (under F-025's
  link layer); the container has `pointer-events: none` and the word spans `pointer-events: auto`,
  so a press on a word starts a native text selection and a press elsewhere reaches the area tool.
  A drag that starts on a word and leaves it stays a text selection
- **Making highlights:** unchanged F-008 action, including F-029's rule: a selection across two
  pages is one linked pair (`groupId` written only by main's pair `add`). The text of each part
  comes from the selected spans in line order with F-008's whitespace rule; the OCR layer adds no
  stored key (`kind: 'text'`). The OCR layer's container sits in its page's slot, in the same DOM
  order a text layer has in each reading direction, so a selection across pages follows page order
- **Search** (F-014's runner): a page whose kind is `scanned` asks `getOcrPage` instead of
  `getPageText`: with a result, its words become F-014's items (`{ str: word, hasEOL: last word of a
  line }`) for `normalizeText`, and the map points at word spans for the marks; without one, the page
  counts as "not read yet" (or "off" when `ocr` is `off`). One page at a time and only plain strings
  kept, as in F-014. Search reads a page's words through a read-only call (`readOcrPage`) that
  doesn't fill F-019's in-memory cache (window pages plus the latest 10) and never starts the
  worker; F-020 adds no memory limit of its own (F-019's 1.2 GB with OCR running stands). Search results don't update when more pages are recognized during or after a
  search (Out); a new search includes them. Code today: `features/search/index.ts` calls
  `doc.getPageText(page)` only and `runSearch` counts `scannedSkipped`; the build adds
  `getPageKind` there, splits `scannedSkipped` into "not read yet" and "off" counts, and
  `searchState()` (test hook) reports both
- **F-014 notes** (pure `searchNote(counts, ocrMode)`, unit-tested): AC-3's sentences, including
  both scanned-only sentences (`ocr` off; `auto` with nothing read yet), which replace
  `SCANNED_ONLY_SENTENCE` in `search-box.tsx`; F-014's unit and e2e expectations for the old
  sentence (`search-labels`, `noteFor`) change with it. After F-030's relocate or F-031's restore
  the pages count as "not read yet" until OCR has read them again (Edge cases);
  "1 scanned page hasn't been read yet, so it wasn't searched." and the "off" singular for 1;
  F-014's "couldn't be searched" note unchanged and shown on the line after
- **Test hooks:** `__bookReaderTest.ocrLayerBoxes(page, text) → Box[]` (the OCR layer's boxes for a
  text, like F-008's `textRangeBoxes`); F-019's `setOcrFailure` and `holdOcr(boolean)` (both defined in
  F-019's test hooks; F-020 only uses them) to keep the queue from starting

## Saved data
No new saved field and no `schemaVersion` change (review round 2, confirmed). F-020 writes only
normal `kind: 'text'` highlights (F-007's schema) and, for a pair, F-029's `groupId` through main's
pair `add`. `settings.json` keeps `ocr` (F-023's field table); only its default changes. Per
decision 1 there is no migration and no "was it chosen" field.

## Changes to earlier specs
For the planner; F-020's build makes these, in the same branch:
- **F-019 spec:** its default wording is updated (2026-11-28): Off as F-019 ships, `'auto'` once
  F-020 ships. Its AC-2 ("Off" set in Settings) stands
- **F-022 spec:** has no `ocr` row of its own (F-019 adds the control), so no text changes; the
  settings hint `OCR_HINT` stays
- **F-014 spec:** AC-1's note "3 scanned pages weren't searched." and AC-3's scanned-only sentence
  are replaced by F-020 AC-3's sentences; its Out line "Search on scanned pages" is done by F-020;
  `searchState()`'s `scannedSkipped` splits in two. Add a "changed by F-020" line there when
  F-020 is built
- **Code that still says default `'off'`:** `ocrSettingOf` (`stores/settings-store.ts`) falls back
  to `'off'`, `settings-store.ocr.test.ts` pins that, and the shared default for `ocr` is `'off'`.
  The F-020 build flips all three to `'auto'`; the test changes because the spec changed (not a
  weakened test) and keeps the case "a stored `'off'` is kept"
- **F-014 code and tests:** `SCANNED_ONLY_SENTENCE`, `search-labels`, `noteFor`, `runSearch`'s
  counters (see "Search" and "F-014 notes" above)
- **Other e2e tests that open a scanned fixture** (F-009, F-014, F-019 AC-2, F-024's scanned
  checks, the memory runs): each pins `ocr` itself (Test plan)
- **Release doc `docs/releases/v0.5.md`, "Input map changes":** still no new keys and one changed
  row. Add to the note under the table that `N` and `1`-`5` act on the selected highlight on a
  recognized page like on any other (nothing to build)
- **Backlog:** the parked line "ADV-25 follow-up: e2e for area highlights and cross-page pairs" is
  covered for OCR pages by AC-1 and AC-5; the rest of that line stays parked

## UI
- No new controls and no new keys. `N` and `1`-`5` act on the selected highlight on a recognized
  page like on any other (nothing to build). The OCR layer is invisible; the selection uses F-008's `::selection` color;
  cursors: text over words, crosshair elsewhere on scanned pages (F-009)
- F-014's note line shows AC-3's sentences in `--text-xs` `--text-muted`, with the Info icon for
  the scanned-only sentence
- Follows the `ui-design` skill

## Edge cases
- OCR word boxes that overlap or touch: each span is its own box; a selection across them follows
  DOM order (line order), which is the engine's reading order
- A two-column scan whose lines the engine joins across columns: the selection follows the engine's
  order (accepted)
- Low-confidence words were dropped by F-019, so a selection may skip a smudge
- An area highlight drawn before OCR and later covered by words: stays an area highlight; a click
  on it selects it (F-008's hit test runs before text selection for a click)
- A recognized page in Dark: the canvas keeps `--page-filter-scanned`; the layer is transparent;
  highlight colors per F-008/F-016 tokens
- Right-to-left scans: words come in the engine's order (English data reads them poorly; release
  open question 2)
- The cache is deleted while the book is open: the layer stays from memory; after a restart the
  page is read again; highlights are unaffected (AC-1)
- Single-page mode, zoom and fit width: the layer follows the page box like F-008's
- The book was relocated (F-030): its highlights on OCR pages move with it and keep working (own
  `rects` and `text`). The OCR cache is not moved; it is made again for the new path, so until
  OCR finishes again the pages have no text layer and search counts them as "not read yet"
  (nothing to build)
- After a restore from a backup (F-031): `ocr\` is not in a backup, so scanned pages are read
  again; highlights are unaffected and are drawn before the page is recognized again
- An install with a stored `"ocr": "off"` (decision 1): no OCR layer and the "off" search notes,
  until the reader picks "Automatically" in Settings
- An OCR highlight in F-017's export: its `text` is exported like any other (no change)

## Test plan
Every e2e test that needs recognition seeds `ocr: 'auto'` itself (the default was Off until F-020).
Once the default is `'auto'`, every other e2e test that opens a scanned fixture (F-009, F-014,
F-019 AC-2, F-024's scanned checks, the memory runs) pins `ocr` itself (`'off'` unless it tests
recognition), so OCR never starts in a test that doesn't expect it. The expectations of those
tests don't change.
AC-1 and AC-5 press `N` and `Delete` straight after `H`, with no click in between (ADV-25).
Optional, only if cheap: AC-1's e2e also checks that F-017's export holds S1 within the CER limit.
Unit: the `ocr` field default is `'auto'` and a stored `'off'` is kept; search over 30 pages leaves
the cache with at most the window's pages and `workerAlive` false. The planner confirms S3's second
part is on page 3 of `ocr-text.pdf` (else the last line of S2 and the first of page 3).
F-019's results are made by a real run (or, for AC-4, a cache file written by the test with the
book's identity before launch).

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (span layout from rects: rotation, scale; selection text from spans in line order) + e2e (drag S1 and `H`; highlight selected, then `N` opens its note with no click; boxes vs `ocrLayerBoxes`; stored rect vs `fixture-spec.mjs`; clipboard; S2 two rects; S4 rotated; relaunch with `ocr\` deleted; both directions) | ocr-text.pdf (F-019) |
| AC-2 | e2e (cursor; drag from a word vs from the margin; area highlight; click selects; drag from a word across a highlight selects text; slowed recognition then layer appears; drag across the moment it appears) | mixed-scanned.pdf |
| AC-3 | unit (`searchNote` table; OCR words → F-014 items and map) + e2e (S2 in capitals; `mixed-scanned.pdf` all pages; held queue; `ocr: 'off'` notes; `scanned.pdf` off sentence; `scanned.pdf` on `auto` with the queue held: "none has been read yet" sentence) | ocr-text.pdf, mixed-scanned.pdf, scanned.pdf |
| AC-5 | e2e (S3 across pages 2-3, both directions: read the file, `panelRows()`, `Delete` straight after `H` with no click, then Undo; `mixed-scanned.pdf` text + OCR; held page: one single highlight, no toast; selection kept when the other page's result arrives) + unit (selection split per layer) | ocr-text.pdf, mixed-scanned.pdf |
| AC-4 | e2e (cache file with the markup word written before launch; DOM check; `__xss`; request log; search `main.log`) | scanned.pdf |

## Open questions
None. (Round 1: decided at Gate 1, 2026-11-21, `docs/releases/v0.5.md` open question 4. Round 2: the
three questions of `docs/reviews/spec-review-F-020-2026-11-28.md` are decided above, "Decisions
(Fable for the learner, 2026-11-28)".)
