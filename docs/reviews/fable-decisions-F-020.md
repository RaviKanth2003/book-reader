# Fable decisions: F-020 spec review round 2

2026-11-28. Decided in the learner's place (learner, 2026-11-28: "if I need to review something, let
Fable handle it"; `docs/orchestration.md`). Sources: `docs/features/F-020-text-on-ocr-pages.md`
(status `draft`, restored by the learner today) and
`docs/reviews/spec-review-F-020-2026-11-28.md` (29eb12e), "Findings that need a decision".

No ROADMAP decision is changed. The learner's decision of 2026-11-28 stands as given: the `ocr`
default returns to `'auto'` when F-020 ships, and a saved choice is kept. The spec stays `draft`;
only the learner sets `ready`.

## Decisions

All three follow the review's recommendation.

1. **An install with an explicit saved `"ocr": "off"` stays Off after F-020.** The reader picks
   "Automatically" once in Settings.
   **Reason:** the learner said saved choices are kept, and a stored Off can't be told from a chosen
   Off without a new saved field; that would be a schema change the learner didn't ask for.
   What it costs: an install that ran F-019 and wrote Off without the reader choosing it (the
   learner's own, if `settings.json` holds the field) keeps Off until that one click.

2. **Click versus drag over OCR words: no change.** F-008's rule holds over OCR words: a click on a
   highlight selects it; a drag selects text, also when it starts on a word and crosses a highlight.
   **Reason:** one rule for text pages and scanned pages, so the reader doesn't learn a second one,
   and nothing new is built. AC-2 gains one sentence.

3. **A cross-page pair whose second page isn't recognized yet: stay silent.** The selection is the
   first page's text only and `H` makes one single highlight; no toast, no note.
   **Reason:** a toast is new scope nobody asked for, and the state fixes itself: once the page is
   read, the same drag makes the pair. AC-5 says so in one clause.

## Applied to the spec

Commit "F-020: apply spec review and Fable decisions":

- F-020: a "Decisions (Fable for the learner, 2026-11-28)" list; every no-decision finding of the
  review (1 to 12): the OCR container's class `textLayer`, trailing `.endOfContent` and
  `data-testid="ocr-text-layer"`; ADV-25 in AC-1 (`N` right after `H`) and AC-5 (`Delete` with no
  click); F-014's scanned-only sentence and a new AC-3 case for a wholly scanned book that hasn't
  been read yet; the two search files and the split counter; edge cases for F-030 relocate and F-031
  restore; other e2e tests on scanned fixtures pin `ocr`; a "Saved data" section (no new fields);
  a "Changes to earlier specs" section for the planner; Open questions now "None"
- F-019: the two places that state the default now say Off as F-019 ships, `'auto'` once F-020
  ships; "F-020 is dropped" is gone
- F-022: not edited. Its spec has no `ocr` text (F-019 adds the control)
- No code, test, release doc, backlog or F-014 spec edit: those are lines in F-020's "Changes to
  earlier specs" for the planner

## One thing written that the review left open

Finding 4 asked what the search box says for a wholly scanned book with `ocr: 'auto'` and no page
read yet, without giving the words. The spec now says: "This book has only scanned pages, and none
has been read yet. Search again in a moment." This is a wording choice inside F-020's own scope (a
note it already owns); the learner can change the sentence at Gate 1.

## Left open

- Gate 1: the learner (or the main session for them) sets `ready`. Build order stays after F-031.
- The review says F-014's own spec already holds the "Turn on ..." sentence; it doesn't (it has the
  shipped "can't be searched yet" text). F-020's "Changes to earlier specs" covers it either way.
- Whether the learner's `settings.json` really holds `"ocr": "off"` wasn't checked (real user data);
  decision 1 holds in both cases.
