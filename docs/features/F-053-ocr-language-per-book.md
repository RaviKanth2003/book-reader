---
id: F-053
title: OCR language per book
release: none
status: dropped
depends_on: [F-019, F-020, F-022, F-012, F-018, F-046]
---

> **Dropped (learner, 2026-12-26).** "Okay after this version 12. whatever features you have I think you
> can remove I don't require. Rather than adding new ideas or feature." Not built and no longer planned.
> The file is kept as history; nothing below is a plan. What follows v0.12 is the closing version,
> `docs/releases/v1.0-closing.md`.

**Parked by the learner's v0.12 choice, 2026-12-25.**

**Margin note, 2026-12-26** (product-owner agent): Margin is the only look (F-067). The choice
lives on the Settings **screen** of F-064, not in the old dialog (`settings-dialog.tsx` in the
file list below is that screen's file now), and "both looks" under UI means Light, Sepia and
Dark in Margin. Nothing else changes; the ACs are not rewritten while the spec is parked.

## User story
As a reader of scanned books that aren't in English, I want to tell Book Reader which language a
book is in, so that its scanned pages are read correctly and I can search and highlight them
(learner's scope 2026-12-10, `docs/backlog.md`: "OCR in more languages: pick the book's language
in Settings or per book (for example Hindi, Telugu, Japanese, German)"; F-019 Out "Languages other
than English; choosing the language per book"; product spec principle 4: everything stays on my
PC).

This spec covers languages written **left to right with spaces between words**: German, Hindi and
Telugu (Question 1). Japanese and right-to-left languages need changes to the text layer and come
in F-054.

## Build order / shared files
- **After F-046** (it changes `OcrPage`, `src/main/ocr/ocr-rules.ts` and the OCR queue). F-054
  builds on this spec.
- Files this spec changes: `vite-plugins/ocr-assets.ts`, `features/ocr/engine.ts`,
  `features/ocr/index.ts`, `features/ocr/ocr-queue.ts`, `src/main/ocr/ocr-rules.ts`,
  `src/main/book-state/book-state.ts` (one new field and setter), `src/shared/ipc.ts` and the
  preload (own block), `features/settings/settings-dialog.tsx`, `package.json`, `docs/stack.md`,
  `scripts/generate-fixtures.mjs`, `e2e/packaged.spec.ts`.
- Shared with the other v0.12 lanes: `book-state.ts`, `src/shared/ipc.ts` and the preload only
  (each adds its own field or block).

## Where the language data comes from (hard rules 1 to 3)
- **No download by the app, ever.** Each language is one file, `<lang>.traineddata.gz`, taken at
  build time from an npm package of the same family as today's English data and copied into
  `out/renderer/ocr/` by `ocrAssets`, exactly like `eng.traineddata.gz` (F-019). The engine loads
  it from the app's own files; F-019 AC-5's request-log check stays.
- **New packages (each needs the learner's approval, Question 1), dev dependencies, pinned
  exactly.** Sizes are the `4.0.0_best_int` file the app would ship, read from the package file
  lists on 2026-12-25:

  | Package | Version | Licence (package.json) | File shipped | Size |
  |---|---|---|---|---|
  | `@tesseract.js-data/eng` (today) | 1.0.0 | MIT | `eng.traineddata.gz` | 2.95 MB |
  | `@tesseract.js-data/deu` | 1.0.0 | MIT | `deu.traineddata.gz` | 1.33 MB |
  | `@tesseract.js-data/hin` | 1.0.0 | MIT | `hin.traineddata.gz` | 1.39 MB |
  | `@tesseract.js-data/tel` | 1.0.0 | MIT | `tel.traineddata.gz` | 1.74 MB |

  **Size cost of this spec: about 4.5 MB** more in the package (the app is about 150 MB, D2).
  `docs/stack.md` records the data itself as Apache-2.0 for `eng`; the same is expected for the
  others but **not verified** (spike S5 reads each package's licence file).
- **Test fixtures:** the German fixture needs no new font (Helvetica has ä ö ü ß). Hindi and
  Telugu fixtures each need one font for the generator, dev only, never shipped:
  `@fontsource/noto-sans-devanagari` 5.3.2 and `@fontsource/noto-sans-telugu` 5.3.1 (both
  OFL-1.1, versions read from the registry on 2026-12-25; Question 2).

## Scope
In:
- **Step 0, a measuring spike** (below)
- A saved language per book, default English; the choice in Settings
- The engine reads a book in its language; one worker, one language at a time
- The OCR cache follows the book's language; pages read in another language are read again
- The language data in the package, and the packaged check
- New fixtures `ocr-deu.pdf`, `ocr-hin.pdf`, `ocr-tel.pdf`
Out (goes to docs/backlog.md):
- Japanese, Hebrew and other right-to-left or no-space scripts (F-054)
- Two languages in one book (`eng+hin`); guessing the language automatically
- A default language for new books in Settings (Question 3)
- Adding a language from a file the reader fetched by hand; any download from inside the app
- Keeping one cache per language side by side (one cache per page; switching back reads again)
- The meaning popup (F-036) and web search (F-035) in other languages

## Step 0: measuring spike (planner, before the plan is final)
Throw-away harness on a spike branch, measured on the learner's PC with the quiet test windows,
report in `docs/reports/F-053-ocr-languages-spike.md`. The spike may install the three data
packages on its branch only after Question 1 is answered.

| # | Question | Threshold to go on |
|---|---|---|
| S1 | Character error rate on `ocr-deu.pdf`, `ocr-hin.pdf` and `ocr-tel.pdf` (same measure as F-019 S4, after F-014's `normalizeText`) | ≤ 2% German; Hindi and Telugu: the spike proposes the number, the product owner sets it in AC-3 |
| S2 | Can the fixture generator draw correct Hindi and Telugu (conjuncts, vowel signs) with `@cantoo/pdf-lib` + `@cantoo/fontkit` and the two fonts? | Yes, checked against a reference image; if not, the page images are made another way and the spike says how |
| S3 | Do Hindi and Telugu words select, copy, highlight and search correctly in F-020's text layer (`lib/ocr-layout.ts`: word, space, word)? | Yes, with no change to the layer; otherwise that language moves to F-054 |
| S4 | Worker start time and added working set per language; F-019 AC-4's memory check with German | Within F-019 AC-4's 1.2 GB |
| S5 | The licence file inside each data package | Free and open source (hard rule 2) |

If a threshold fails, the main session stops and brings the report to the product owner.

## Acceptance criteria
- AC-1 (choose and read): Given `ocr-deu.pdf` (new: 4 scanned pages of German with ä, ö, ü and ß;
  page 2 holds the sentences G1 and G2) opened for the first time with `ocr: 'auto'`, then its
  pages are read in English and its cache files hold `lang: 'eng'`. When I open Settings and
  choose "German" under "Language of this book", then within 2 s reading starts again from the
  shown pages, the chip counts from 0 of 4, and when it is done `getOcrPage(2)` holds G1 and G2
  with a character error rate of at most 2% after `normalizeText` (umlauts and ß included),
  `ocr\<key>\page-1.json` to `page-4.json` hold `lang: 'deu'`, and `books\<key>.json` holds
  `ocrLanguage: 'deu'`.
- AC-2 (remembered per book): Given AC-1's book, when the app restarts and reopens it, then
  Settings shows "German", no page is read again (`ocrState().recognitions` stays 0) and
  `getOcrPage(2)` resolves within 1 s. Given `ocr-text.pdf` opened next, then it is read in
  English and its own cache files are untouched by AC-1. When I switch AC-1's book back to
  "English", its pages are read again and the files hold `lang: 'eng'`. A cache file whose `lang`
  is not the book's language is never used and is overwritten by the new result. After F-031's
  back up and restore, and after F-030's relocate (the steps of their own e2e tests), the book
  still shows "German".
- AC-3 (Hindi and Telugu): Given `ocr-hin.pdf` and `ocr-tel.pdf` (new: 2 scanned pages each with
  known sentences) set to "Hindi" and "Telugu", when their pages are read, then the character
  error rate of the known sentences is at most the spike's number; `Ctrl+F` for one known word of
  each finds it on its page; and a highlight made by selecting one known sentence stores that
  sentence's text.
- AC-4 (offline, package, memory): Given AC-1's and AC-3's runs, then the request log shows 0
  blocked requests and no `http:` or `https:` URL; the page's Content-Security-Policy is exactly
  `CLAUDE.md`'s production policy; at no moment are two OCR workers alive; and with German
  chosen, F-019 AC-4's memory check on `javabook.pdf` (`forceOcr` on pages 1 to 60) stays below
  1.2 GB. The packaged app (`@package`) holds exactly `eng`, `deu`, `hin` and `tel`
  `.traineddata.gz`, one of each and no other language, and reads `ocr-deu.pdf` page 2 in German
  (the cache file with `lang: 'deu'` appears).
- AC-5 (rules of the saved choice): `book-state:set-ocr-language(bookKey, language)` rejects a
  non-string or unknown `bookKey`, a book that is not the loaded one, a language that is not in
  the list (`'fra'`, `'../eng'`, `''`, a number), and a read-only book file; each refusal changes
  nothing and writes one log line (field and reason). `ocr:save` rejects a page whose `lang` is
  not the loaded book's language. A stored `ocrLanguage` that is not in the list reads as
  `'eng'`. A book whose saved data is `changed` (F-007 AC-4) reads in English until I choose
  again.
- AC-6 (states): Given no book open, a book without scanned pages, or `ocr: 'off'`, then the
  "Language of this book" control is disabled and its hint says why (UI). Given a language whose
  data file can't be loaded (test hook), then the toast `Couldn't load German for reading scanned
  pages. Everything else works as before.` appears once per session, no page is saved under that
  language, and the choice is kept. Given I change the language while a page is being read, then
  that page's result is dropped (not saved, not shown) and the page is read again in the new
  language.

## Data and interfaces
- **Language list** (one shared constant in `src/shared/`): `OCR_LANGUAGES = [{ code: 'eng', name:
  'English' }, { code: 'deu', name: 'German' }, { code: 'hin', name: 'Hindi' }, { code: 'tel',
  name: 'Telugu' }]`. Main, the renderer and the Vite plugin all read this one list, so the
  package can never hold a language the app doesn't offer, or the other way round.
- **`books\<key>.json`:** new field `ocrLanguage` (default `'eng'`, valid = a code in the list). A
  new field with a default: no `schemaVersion` bump. Because it lives in the book's file, backup,
  restore (F-031) and relocate (F-030) carry it with no change.
- **IPC:** `book-state:set-ocr-language(bookKey: unknown, language: unknown) → { ocrLanguage,
  readOnly }`, built like `book-state:set-direction` (F-021): sender check, loaded-book check,
  per-book queue, `patch`. `book-state:load`'s result gains `ocrLanguage`.
- **Engine:** `startEngine(options, language)` → `createWorker(language, OEM.LSTM_ONLY, …)` with
  the same local paths; `ENGINE_NAME` becomes a function of the language. A language change ends
  the worker and starts one for the new language (F-019's lifecycle: never two).
- **Cache:** `ocr\<key>\page-<n>.json` keeps `format: 1`; `lang` is the book's language.
  `parseOcrFile` (main) takes the expected language where it has `'eng'` today; `ocr:pages` lists
  only pages whose file matches. An older app version reads a `deu` file as "no result" and reads
  the page again in English: accepted.
- **Search (F-020):** the book's OCR text index is dropped and rebuilt when the language changes.
- **Highlights** made on OCR text keep their saved text and rects when the page is read again.
- **Logging:** `[ocr] <key first 8>: language deu`; never text (D10).
- **Test hooks:** `ocrState()` gains `language`; `setOcrFailure` gains `{ language?: boolean }`.

## UI
- **Settings (F-022), "Scanned pages" group**, under "Read text on scanned pages": a labelled
  select "Language of this book" with the list's names (English first, then A to Z). Hint in
  `--text-xs` `--text-muted`: "Book Reader reads this book's scanned pages again when you change
  it." Disabled with the hint "Open a book with scanned pages to choose its language." (no book,
  or no scanned page) or "Turn on reading scanned pages first." (`ocr: 'off'`).
- The chip (F-019) is unchanged; its tooltip gains the language when it isn't English: "…reading
  the text on scanned pages (German)…".
- States: loading (the chip), empty (no scanned pages: disabled control), error (AC-6's toast),
  success (the chip disappears). Three themes, both looks, keyboard, focus ring.
- Follows the `ui-design` skill.

## Edge cases
- A text book (no scanned page): nothing is read; the control is disabled.
- `mixed-scanned.pdf`: only its image pages are read again on a language change.
- A page turned by hand (F-044, F-046): read again in the new language at its turn; the `turn`
  field F-046 adds to the page file stays.
- The same PDF in two places is two books (D4): each has its own language.
- The language is changed twice in a row: only the last one is read; no page is saved under the
  middle one.
- Right-to-left book (`rtl.pdf` direction) with one of these three languages: the page order of
  reading is by page number (F-019), unchanged.
- Very large scanned books: switching the language reads every scanned page again, in the
  background, shown pages first (F-019's order); no AC on total time.
- Wrong language chosen (German book read as Hindi): poor text, as with English today; choosing
  again fixes it.

## Test plan
`ocr-deu.pdf`, `ocr-hin.pdf` and `ocr-tel.pdf` are **new generated fixtures**: the planner adds
them to `scripts/generate-fixtures.mjs`, `scripts/lib/fixture-spec.mjs` and
`test-fixtures/FIXTURES.md` (synthetic text only, pages rendered to grayscale JPEG at 200 dpi like
`ocr-text.pdf`). No real book is needed.

| AC | Test type | Fixture |
|---|---|---|
| AC-1 | unit (engine options per language; cache name and `lang`) + e2e | ocr-deu.pdf (new) |
| AC-2 | unit (`parseOcrFile` with another `lang`) + e2e (restart, second book, switch back, backup/restore, relocate) | ocr-deu.pdf (new), ocr-text.pdf |
| AC-3 | e2e (`@slow`) | ocr-hin.pdf (new), ocr-tel.pdf (new) |
| AC-4 | e2e (request log, CSP, worker count; memory `@slow`) + packaged smoke (`@package`) | ocr-deu.pdf (new), javabook.pdf |
| AC-5 | unit (setter refusals, stored value) + e2e (refusals through the preload) | ocr-deu.pdf (new), highlight-text.pdf |
| AC-6 | unit (control state) + e2e (disabled states, data failure hook, change mid-run) | two-pages.pdf, scanned.pdf, ocr-deu.pdf (new) |

## Open questions
1. **Which languages, and may their data packages be added?** (learner: new dependencies)
   Recommended: **German, Hindi and Telugu** here (`@tesseract.js-data/deu`, `hin`, `tel`, 1.0.0,
   about 4.5 MB together), Japanese in F-054. They are the learner's own examples; each further
   language costs 0.6 to 2.1 MB and one fixture.
2. **May the two fixture fonts be added as dev dependencies?** (learner: new dependencies)
   `@fontsource/noto-sans-devanagari` 5.3.2 and `@fontsource/noto-sans-telugu` 5.3.1, OFL-1.1,
   never shipped in the app. Recommended: yes; without them Hindi and Telugu would ship with no
   automated accuracy test.
3. **A default language for new books in Settings?** Recommended: not now. Every book starts in
   English and one choice per book fixes it; a default is one more setting and a backlog line.
4. **Where does the choice live?** Recommended: in Settings, as written, not a new toolbar button:
   it is set once per book and the toolbar must stay on one row at 640 px. (Advice needed:
   `advisor`.)

Advice needed before Gate 1: `planner` (is the spike's size right; can F-053 run beside the
Library lane), `advisor` (Question 4), `code-reviewer` (does `parseOcrFile` really reject another
`lang` today, as `ocr-rules.ts` line 148 reads).
