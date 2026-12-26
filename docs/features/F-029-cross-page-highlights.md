---
id: F-029
title: Cross-page highlights
release: v0.4
status: done (gate v0.4 passed 2026-11-28; Fable for the learner)
depends_on: [F-007, F-008, F-010, F-016, F-017]
---

## User story
As a reader who highlights one sentence that runs from one page onto the next, I want it to count
and behave as one highlight, so that the panel and the export show what I marked and a note, a
colour or a delete applies to the whole sentence (advisor ADV-17; principle 3).

## Scope
In:
- One selection across two pages becomes one highlight for the reader: one panel row, one count,
  one export quote, one note and colour, one delete with one Undo
- Saved as a linked pair: two items as today, each with the same `groupId` (learner decision,
  option (b); no `schemaVersion` bump, an older app version shows two ordinary highlights)
- **Changes** F-008 AC-3 ("two highlights are made"), F-010 AC-1 (rows), F-016 (colour and note
  apply to the whole), F-017 (one quote), F-007's `restore` and `remove` contracts, and the
  `groupId` contract, recorded in `docs/releases/v0.4.md` (Highlight table, IPC table, "Earlier
  specs these features change", build order and exit criteria) and `ROADMAP.md` (v0.4 list)
- Single-item calls keep working: F-007, F-008, F-010, F-016 and F-017 tests that call `restore` or `remove` with one
  item are updated only for the new array and result shapes, none weakened
Out (goes to docs/backlog.md):
- Merging highlights the reader already made as two (old files keep them as two)
- Selections over more than two pages (the shown spread has two pages)
- Joining two separate highlights by hand
- The alternative of one item with a list of parts (needs a migration; not chosen)

## Acceptance criteria
- AC-1 (saved data): Given `highlight-text.pdf` showing [2, 3], when I select S3 across pages 2
  and 3 and press `H`, in both reading directions, then the file holds two items, on page 2 and
  page 3, each with its own part of S3 (the two texts joined with one space equal S3) and the same
  `groupId` (a UUID), written in one save; a highlight on one page has no `groupId`;
  `schemaVersion` is still 1. On a `changed` book the old file is kept aside once before the save;
  on a read-only file nothing is saved.
- AC-2 (count and panel): Given two single-page highlights and the S3 highlight made by me (3
  highlights), when the panel is open, then its header says "Highlights (3)", S3 is one row
  labelled "Pages 2–3" (F-010's page labels rule applies to both numbers) with the whole
  sentence, a click on the row goes to page 2 and selects both parts, and the highlight layer
  draws both parts as selected.
- AC-3 (acts on the pair): Given the S3 highlight selected from either page, including from
  page 3 shown alone (single-page mode; in highlight-text.pdf page 4 is rotated and always alone), when I choose a colour, add a note, or delete, then both
  parts change in one save (F-016 patch; F-007 remove), the note is shown once (its badge, and
  the floating controls, on the first visible part) and saved on both items, one Undo toast
  restores both parts, and after a restart nothing is half done. If the pair's two colours
  differ (an older build changed one half), both parts are drawn in the first part's colour and
  the panel row uses it.
  (Changed by F-067, 2026-12-26: "the controls" means the pill: the pill stands on the first
  visible part, and its last button, Delete, stays inside the window; in a small window a button
  may stand beside the page.)
- AC-4 (export): Given the same book, when I export, then the file says "3 highlights", S3 is
  one quote with the whole sentence under the first page's heading, with its colour and its note
  once.
- AC-5 (never half): Given a stored `groupId` that only one item has (a half removed by an older
  app or by hand), an invalid half, an invalid `groupId` (not a UUID), a `groupId` shared by 3
  items, or two items whose pages are not consecutive (n and n+1), then each item is shown as an
  ordinary single highlight, the file is left unchanged, and deleting or recolouring one of them
  changes exactly that item (deleting one item of a three-item group removes exactly that item;
  an invalid half is never deleted or edited).
- AC-6 (limit): Given 4,999 highlights, when I make a two-page highlight, then nothing is saved
  (still 4,999 items) and F-007's limit toast shows once.

## Data and interfaces
- **The pair rule (one function, `src/shared/`):** `isLinkedPair(items)`: `groupId` is a UUID,
  exactly two items carry it, both pass `isHighlight`, both are kind `text`, and their pages are
  consecutive (n and n+1). **Main and the renderer both use this function**, so the two can never
  disagree about what is a pair. Both call it on the **valid items** only (main on `validItems(entry)`, the list `load` sends), so an invalid half is never counted or touched. `add` with one item returns one `Highlight`; with two it returns both, in page order. Anything else is a single (aligned at merge 2026-11-27)
- **Shared type:** `Highlight` and `NewHighlight` gain an optional `groupId?: string`
  (F-007's lenient reading: `isHighlight` accepts any string; the pair rule above decides)
- **Main** (`src/main/highlights/`):
  - `add(bookKey, input)` takes one item or an array of two that main gives one new `groupId`;
    like F-007's add it runs `keepAside` once on a `changed` book and refuses a read-only file,
    before one `patch` with `rejectOnSaveFailure: true`, so both are saved or neither; the 5,000
    limit counts the set (a pair that would pass it is refused whole)
  - `update` and `remove` use `isLinkedPair`: only when the item's `groupId` forms a valid pair
    are both items changed in one patch; otherwise only the item itself
  - `remove` returns `Highlight[]` (every item removed, one or two)
  - `restore(bookKey, items: unknown[])` takes 1 or 2 items: all per-item checks (F-007's, plus
    F-016's 32,768-character cap on each), all ids absent, the limit counted for the set, one
    patch; refused whole on any failure. The renderer never chooses a `groupId`
- **Renderer:** a pure `lib/highlight-groups.ts`: `groupHighlights(highlights) → HighlightRow[]`
  (a row holds one or two items; display text = parts joined with one space, in page order;
  colour and note come from the first part), one pass with a map by `groupId` (F-010 AC-6: 5,000
  highlights), unit-tested; F-008's selection and `selectedId` select the group; the store's
  `restore(items)` takes what `remove` returned; F-010's `sortHighlights` and `rowLabel` work on a
  row (pages joined "Pages 2–3", or "xii–xiii · pages 13–14" with labels); F-017's export folds
  rows the same way. Each part keeps up to 2,000 characters, so a pair's joined text can be 4,000:
  the panel and the export use the joined text with no new cap
- **IPC and preload:** `highlights:add` accepts one or two items; `highlights:update` keeps its
  signature and returns every item changed; `highlights:remove` returns `Highlight[]`;
  `highlights:restore` takes `(bookKey, items: unknown[])`
- **Test hooks:** `panelRows()` returns one entry per group with `ids`; `getHighlights()` keeps
  returning items
- **Logging:** counts only, never text (D10)

### `groupId` contract (to be recorded in `docs/releases/v0.4.md` and `ROADMAP.md`)
`groupId`: optional string, a UUID written only by main's pair `add`; shared by exactly the two
items of one cross-page highlight; kept unchanged by every update and restore (unknown-key rule);
read by the pair rule `isLinkedPair` in `src/shared/`, which both processes use.

## UI
- Panel row: the page line reads "Pages 2–3" (labels as F-010); the snippet is the joined text on
  two lines with an ellipsis; "Delete highlight" removes both
- Highlight layer: both parts get the selected look together; the note badge and the floating
  colour, note and delete controls anchor to the first visible part
- No new controls. Follows the `ui-design` skill; states unchanged

## Edge cases
- Selections ending in whitespace on page 3 only, or touching page 3 with an empty part: F-008's
  rules make one single-page highlight
- A selection across a wide page or in single-page mode: one page only, so a single highlight
- Right-to-left spread: the pages are the same two numbers, "Pages 2–3" is still page order
- Only one half on screen (page 3 shown alone in single-page mode): the controls anchor to the visible part (AC-3)
- Existing files with the old split pairs stay as two highlights (Out)
- A group whose halves are far apart in the list after sorting: the row uses the first page
- Export of a changed or read-only book: unchanged (F-017 AC-3)
- Undo after the book changed: F-008 already closes the toast
- Notes edited on one half by an older app: the first part's note wins in the panel and export;
  colours differ: the first part's colour wins (AC-3)

## Test plan
| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (main `add` pair in one patch; failed save saves neither; changed book: one `keepAside`, both items in the fresh file; read-only: refused, nothing saved) + e2e (S3 across pages 2 and 3, read the file, both directions) | highlight-text.pdf |
| AC-2 | unit (`groupHighlights`, `rowLabel` for two pages) + e2e (header count, one row, jump, both parts selected) | highlight-text.pdf, Effective Java (2017, Addison-Wesley).pdf (labels) |
| AC-3 | unit (`groupHighlights` with differing colours and notes; main `update`, `remove` and `restore` of a pair, all or none) + e2e (colour, note, delete and Undo from either half and from page 3 only; restart) | highlight-text.pdf |
| AC-4 | unit (`highlightsToMarkdown` with a pair) + e2e (export file) | highlight-text.pdf |
| AC-5 | unit (`isLinkedPair` and `groupHighlights` table: lone half, invalid half, bad id, three items, non-consecutive pages; main `remove` and `update` of one item of a three-item group touch only it) | none |
| AC-6 | unit (limit on a pair: refused whole) + e2e (4,999 items, toast once) | none |

## Learner decisions (2026-11-26, after spec review)
Option (b) linked pair (shared groupId, no schema bump); export under the first page's heading;
the note is saved on both parts; pairs made before F-029 stay as two. The spec review's findings
are applied (round 1), including the must: main's `remove` and `update` use the same pair test as
the renderer.

## Changed by F-065 (2026-12-26)
In the Margin look while note margins show (F-065), a linked pair has one slip, in the outer margin of its first shown part's page; pointing at the slip or focusing it outlines both parts, and a click selects the pair.

## Changed by F-066 (2026-12-26)
In the Margin look while note margins show, a linked pair has one note editor, in the slip of its first shown part's page (F-066); a mouse click on the slip selects the pair and opens it.
