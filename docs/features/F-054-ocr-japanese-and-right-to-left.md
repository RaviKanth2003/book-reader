---
id: F-054
title: OCR for Japanese and right-to-left books
release: none
status: dropped
depends_on: [F-053, F-020, F-021]
---

> **Dropped (learner, 2026-12-26).** "Okay after this version 12. whatever features you have I think you
> can remove I don't require. Rather than adding new ideas or feature." Not built and no longer planned.
> The file is kept as history; nothing below is a plan. What follows v0.12 is the closing version,
> `docs/releases/v1.0-closing.md`.

**Parked by the learner's v0.12 choice, 2026-12-25.**

## User story
As a reader of scanned Japanese books and of scanned right-to-left books, I want their pages read
in their own language and their text to select, copy, highlight and search the way it reads, so
that these books work like my other scanned books (learner's scope 2026-12-10: "for example
Hindi, Telugu, Japanese, German"; feature idea 8: "including the right-to-left books the reader
already supports"; D12).

F-053 makes the language a per-book choice. This spec adds the languages whose writing F-020's
text layer can't hold today: that layer lays a line out as word, space, word from left to right
(`lib/ocr-layout.ts`), which is wrong for Japanese (no spaces) and for Hebrew (right to left).

## Build order / shared files
- **After F-053**, same team (same files). Not beside F-053.
- Files: `lib/ocr-layout.ts`, `lib/ocr-result.ts`, `features/ocr/ocr-text-layer.tsx`, the OCR
  part of F-020's search text, the shared `OCR_LANGUAGES` list, `vite-plugins/ocr-assets.ts`,
  `package.json`, `docs/stack.md`, `scripts/generate-fixtures.mjs`, `e2e/packaged.spec.ts`.

## Where the language data comes from (hard rules 1 to 3)
As in F-053: npm packages copied into the app at build time, never downloaded by the app. Sizes
of the `4.0.0_best_int` file, read from the package file lists on 2026-12-25:

| Package | Version | Licence (package.json) | Size | In this spec |
|---|---|---|---|---|
| `@tesseract.js-data/jpn` | 1.0.0 | MIT | 2.03 MB | yes |
| `@tesseract.js-data/heb` | 1.0.0 | MIT | 0.58 MB | yes (Question 2) |
| `@tesseract.js-data/jpn_vert` | 1.0.0 | not read | 2.02 MB | only if Question 3 says so |

**Size cost: about 2.6 MB** (4.6 MB with vertical Japanese). The Japanese fixture needs one font
for the generator, dev only: `@fontsource/noto-sans-jp` 5.3.2 (OFL-1.1, read from the registry on
2026-12-25). The Hebrew fixture uses `@fontsource/noto-sans-hebrew`, already a dev dependency.
**Not verified:** the licence of the data inside these packages (spike S5), and whether the
engine needs `jpn_vert` for vertical pages (spike S3).

## Scope
In:
- **Step 0 spike** (below)
- Japanese and Hebrew in F-053's language list, with their data in the package
- The OCR text layer, copy, highlight text and search for a script without spaces
- The OCR text layer, copy, highlight text and search for a right-to-left script
- New fixtures `ocr-jpn.pdf` and `ocr-heb.pdf`
Out (goes to docs/backlog.md):
- Vertical Japanese text (Question 3); furigana
- Arabic, Urdu, Chinese, Korean (each is one more data file and fixture once this spec works)
- Changing the book's reading direction from its OCR language (F-021's toggle stays the way)
- Word breaking inside Japanese text (the meaning popup and double-click "word" selection)

## Step 0: measuring spike (planner)
Report in `docs/reports/F-054-ocr-scripts-spike.md`, on the learner's PC, quiet windows.

| # | Question | Threshold to go on |
|---|---|---|
| S1 | Character error rate on `ocr-jpn.pdf` and `ocr-heb.pdf` (F-019 S4's measure) | The spike proposes each number; the product owner sets AC-1 and AC-3 |
| S2 | What does the engine return as a "word" for Japanese (one character, a run) and in which order for a Hebrew line (visual or reading order)? | Written down; decides the layer rules in the plan |
| S3 | Does a vertical Japanese page give usable text with `jpn` alone, and with `jpn_vert`? | Answers Question 3 with numbers |
| S4 | Does selection in the layer follow the reading order for Hebrew, with one clean rect per line (F-020's rule)? | Yes |
| S5 | The licence file inside each data package | Free and open source |

## Acceptance criteria
- AC-1 (Japanese is read): Given `ocr-jpn.pdf` (new: 2 scanned pages of horizontal Japanese with
  the known sentences J1 and J2 on page 1) set to "Japanese", when its pages are read, then
  `getOcrPage(1)` holds J1 and J2 with a character error rate of at most the spike's number, and
  the cache files hold `lang: 'jpn'`.
- AC-2 (no spaces added): Given AC-1's page, when I select all of J1 and press `Ctrl+C`, then the
  clipboard holds J1 with no space that isn't on the page; a highlight made from that selection
  stores the same text; `Ctrl+F` for a 4-character run of J1 that crosses two engine "words"
  finds it and marks only those characters' boxes.
- AC-3 (Hebrew is read in reading order): Given `ocr-heb.pdf` (new: `rtl.pdf`'s pages as images,
  page 1 holds the heading "פרק א" and the known line H1) set to "Hebrew", when its pages are
  read, then `getOcrPage(1)` holds H1 with a character error rate of at most the spike's number;
  selecting the whole line and copying gives H1 in reading order (first word first); a highlight
  made from it stores H1; and `Ctrl+F` for two neighbouring words of H1 finds them.
- AC-4 (selection looks right): Given AC-3's page, when I drag from the right end of H1 to its
  left end, then the selection grows from the first word to the last with one rect per line
  (F-020's check), and the saved highlight's rects are within 4 PDF units of H1's line box in
  `fixture-spec.mjs`. Given a Hebrew line with a number or Latin word in it, then the copied text
  keeps reading order and holds no bidirectional override or isolate character (F-019's cleaning
  stays).
- AC-5 (package and offline): Given AC-1's and AC-3's runs, then the request log shows 0 blocked
  requests and no `http:` or `https:` URL; the packaged app (`@package`) holds exactly one
  `.traineddata.gz` per language in the list and no other; and the list in Settings shows the
  languages by name, English first, then A to Z.
- AC-6 (nothing else changes): Given `ocr-text.pdf` (English) and `ocr-deu.pdf` (German), then
  F-020's selection, copy and search tests and F-053 AC-1 pass unchanged: a space-separated
  left-to-right language keeps word, space, word.

## Data and interfaces
- **`OCR_LANGUAGES`** gains `{ code: 'jpn', name: 'Japanese', spaces: false }` and `{ code: 'heb',
  name: 'Hebrew', rtl: true }`; the two flags default to "spaces, left to right". The text layer,
  the copy text and the search text read the flags from the book's language; nothing guesses a
  script from the characters.
- **Layer rules** (pure, `lib/ocr-layout.ts`, unit-tested): `spaces: false` → no space spans
  between words and no space joined into copy, highlight or search text; `rtl: true` → a line's
  words are placed and ordered in reading order (right to left), `dir="rtl"` on the line.
- **No change** to the cache format, `ocr:save`'s limits or F-019's character cleaning.
- **Test hooks:** none new.

## UI
- Settings: two more names in F-053's "Language of this book" select. No other control.
- States as F-053. Follows the `ui-design` skill.

## Edge cases
- A Japanese page with Latin words or numbers: spaces between two Latin words are lost in the
  copied text (the language has `spaces: false`); accepted and written in the release notes.
- Vertical Japanese: per Question 3; with the recommended answer the page is read as it comes and
  no AC covers its accuracy.
- A Hebrew book whose reading direction is still left to right: the language doesn't change the
  direction (F-021); the reader sets it with the toggle.
- A page turned by hand (F-044, F-046): the same rules after the turn.
- `two-up-scan.pdf`-style pages with two columns: the engine's line order decides (F-019).
- Highlights made before the language was chosen keep their old text.

## Test plan
`ocr-jpn.pdf` and `ocr-heb.pdf` are **new generated fixtures** (synthetic text, pages as
grayscale JPEG at 200 dpi), added by the planner to the generator, `fixture-spec.mjs` and
`FIXTURES.md`.

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | e2e (`@slow`) | ocr-jpn.pdf (new) |
| AC-2 | unit (layout without spaces; search across words) + e2e | ocr-jpn.pdf (new) |
| AC-3 | unit (right-to-left line order) + e2e (`@slow`) | ocr-heb.pdf (new) |
| AC-4 | unit (rects, cleaning) + e2e (drag selection) | ocr-heb.pdf (new) |
| AC-5 | e2e (request log) + packaged smoke (`@package`) | ocr-jpn.pdf (new), ocr-heb.pdf (new) |
| AC-6 | the existing F-020 and F-053 tests | ocr-text.pdf, ocr-deu.pdf (F-053) |

## Open questions
1. **May `@tesseract.js-data/jpn` (data, 2.03 MB) and `@fontsource/noto-sans-jp` (fixture font,
   dev only) be added?** (learner: new dependencies) Recommended: yes; Japanese is one of the
   learner's four examples.
2. **Hebrew too?** (learner: new dependency `@tesseract.js-data/heb`, 0.58 MB; it widens "OCR in
   more languages" to right-to-left) Recommended: yes. The app already has right-to-left books
   and a Hebrew fixture font, the data is the smallest of all, and without one right-to-left
   language the right-to-left rule can't be tested. If no: AC-3 and AC-4 leave this spec.
3. **Vertical Japanese?** Recommended: not in this spec (Out, backlog line). It would add
   `jpn_vert` (2.02 MB) and a vertical text layer, which is a feature of its own; the spike's S3
   numbers go with the backlog line.

Advice needed before Gate 1: `planner` (size after the spike; is one run enough or does Hebrew
need its own), `code-reviewer` (which parts of F-020 assume a space between OCR words).
