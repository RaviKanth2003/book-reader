# Test fixtures

Real books copied from `D:\Books` on 2026-11-20 (PDFs only), stored in `books/`.
They are copyrighted and personal: keep them local, and add `test-fixtures/books/` to `.gitignore`.

Properties were measured with PDF.js 6.5.438. "Text" = sampled pages (up to 12, spread evenly)
that have a real text layer.

| File | Pages | Odd | Outline entries | Text (sampled) | Orientation | Page sizes |
|---|---|---|---|---|---|---|
| 1i3kWDCzNEnyAfXUTYnSbp.pdf | 411 | yes | 26 | 10/12 | portrait | 1 |
| 9780140449464.pdf | 320 | no | 11 | 9/12 | portrait | 1 |
| America Against America.pdf | 349 | yes | 13 | 12/12 | portrait | 1 |
| Atomic Habits by James Clear.pdf | 285 | yes | 16 | 11/12 | portrait | 1 |
| buffalo-nationalism-1.pdf | 239 | yes | 0 | 11/12 | 237 portrait + 2 landscape | 2 |
| Build+Your+API+with+Spring.pdf | 106 | no | 69 | 12/12 | portrait | 1 |
| DeepWork.pdf | 190 | no | 11 | 10/12 | portrait | 1 |
| Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf | 65 | yes | 13 | 12/12 | portrait | 1 |
| Effective Java (2017, Addison-Wesley).pdf | 413 | yes | 22 | 11/12 | portrait | 1 |
| I Will Teach You To Be Rich.pdf | 314 | no | 15 | 11/12 | portrait | 1 |
| java precisely.pdf | 119 | yes | 1 | 11/12 | portrait | 1 |
| Java SE 17 BOOK.pdf | 243 | yes | 13 | 11/12 | portrait | 1 |
| javabook.pdf | 1313 | yes | 13 | 11/12 | portrait | 2 |
| Robert_Glover_-_No_More_Mr_Nice_Guy.pdf | 155 | yes | 13 | 12/12 | portrait | 1 |
| THE-INTELLIGENT-INVESTOR.pdf | 641 | yes | 13 | 11/12 | portrait | 1 |
| TheReignoftheStoics_10033347.pdf | 253 | yes | 0 | 9/12 | portrait | 2 |
| toaz.info-alla-prima-ii-…traduzido-pr_5da25b….pdf | 329 | yes | 0 | 12/12 | all landscape | 20 |

## Roles: which file to use for which test

| Role | File |
|---|---|
| Small, quick text book | Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf (65 pages) |
| Even page count | Build+Your+API+with+Spring.pdf (106) |
| Odd page count | java precisely.pdf (119) |
| Rich table of contents | Build+Your+API+with+Spring.pdf (69 entries) |
| No table of contents | buffalo-nationalism-1.pdf |
| Mixed orientation in one book | buffalo-nationalism-1.pdf (2 landscape pages) |
| Mixed page sizes | TheReignoftheStoics_10033347.pdf, javabook.pdf |
| All landscape, many sizes | the alla-prima PDF (329 pages, 20 sizes) |
| Large book (performance) | javabook.pdf (1313 pages, 38 MB) |
| Large file size | the alla-prima PDF (61 MB) |
| Some pages without text (likely image pages) | 9780140449464.pdf, TheReignoftheStoics_10033347.pdf (9/12) |
| Name with spaces and punctuation | Effective Java (2017, Addison-Wesley).pdf |
| Printed page labels | Effective Java (2017, Addison-Wesley).pdf |
| No page labels | DeepWork.pdf |
| Labels equal to page numbers | java precisely.pdf |
| Labels with no "1" | Java SE 17 BOOK.pdf |

## Page details (measured 2026-11-20 with PDF.js 6.5.438)

- **Landscape pages:** `buffalo-nationalism-1.pdf` pages 168 and 185; the alla-prima PDF, all 329
  pages. No other book has landscape pages.
- **Portrait pairs with different sizes:** `TheReignoftheStoics_10033347.pdf` pages 18–19
  (2101 × 3468 and 2072 × 3468) and `javabook.pdf` pages 4–5 (530 × 657 and 531 × 657). Both have
  the same height, so different *heights* need the generated `mixed-sizes.pdf`.
- **Page labels** (all unique within each book):

  | Book | Labels |
  |---|---|
  | Effective Java (2017, Addison-Wesley).pdf | page 1 "Cover", pages 2–21 "i"–"xx" (page 12 "xi", page 13 "xii"), pages 22–413 "1"–"392" |
  | Java SE 17 BOOK.pdf | page 1 "Cover", pages 2–23 "i"–"xxii", …, page 243 "1803"; no page labelled "1" |
  | javabook.pdf | page 1 "Cover", pages 2–… roman, first "1" on page 36, page 1313 "1278" |
  | java precisely.pdf | labels present but equal to the page numbers |
  | every other book | none |

## Still missing (to generate before building)

None of the books is fully scanned, password-protected or broken. Generate these in
`test-fixtures/generated/`, with a small script kept in the repo so they can be rebuilt:

- [x] `scanned.pdf`: a fully image-only book (pages of a text book rendered to images)
- [x] `mixed-scanned.pdf`: text pages and image-only pages in one file
- [x] `password.pdf`: needs a user password to open
- [x] `owner-password.pdf`: opens without a password but has an owner password (restrictions)
- [x] `corrupt.pdf`: must fail reliably in PDF.js: keep the `%PDF-` header, cut the file in the
      middle of an object and damage the cross-reference table and trailer. Check that
      `loadDocument` rejects it before using it
- [x] `not-a-pdf.pdf`: a text file renamed to `.pdf`
- [x] `rtl.pdf`: a right-to-left book (Arabic or Hebrew text), at least 10 pages, with
      `/ViewerPreferences /Direction /R2L`
- [x] `one-page.pdf` and `two-pages.pdf`: smallest spread edge cases
- [x] `rotated.pdf`: 4 portrait pages with `/Rotate` 0, 90, 180 and 270; each page shows an arrow
      and the word TOP. Reference images of the correct upright result in
      `test-fixtures/generated/rotated-ref/page-1.png` … `page-4.png`, each 300 px wide (height
      from the page's ratio after rotation), rendered at device pixel ratio 1
- [x] `mixed-sizes.pdf`: 6 portrait pages where pages 2 and 3 have different heights
      (for example 600 × 800 and 500 × 700)
- [x] `links.pdf`: internal links to other pages and an external `https://` link
- [x] `outline.pdf`: 8 pages with page labels and a nested outline (broken, web and named-destination entries), for F-013
- [x] `two-up-scan.pdf`: a scan where each PDF page already holds two book pages side by side
- [x] `non-embedded-fonts.pdf`: uses standard PDF fonts (Helvetica, Times) without embedding them
- [x] `cjk.pdf`: Chinese, Japanese or Korean text that needs PDF.js cMaps
- [x] `scripted.pdf`: an open action that calls `app.alert("SCRIPT RAN")` and sets the text field
      `probe` from "untouched" to "SCRIPT RAN"; proves that scripts never run
- [x] `broken-page.pdf`: 10 pages; page 7's content stream is damaged so that rendering it
      fails; the other pages are valid

## Generated fixtures

Made by `npm run fixtures` (`scripts/generate-fixtures.mjs`, chore C-002) from synthetic content
only: placeholder text, vector shapes, and images rendered from those. Proven by
`npm run verify-fixtures` with PDF.js 6.5.438 and the app's options. The shared numbers (pages,
passwords, sizes) live in `scripts/lib/fixture-spec.mjs`. Text books are 432 × 648 pt (6 × 9 in).
In most of them page *n* has the heading "Page *n*" (Helvetica Bold), as extractable text. The
exceptions:
- `scanned.pdf` shows "Scanned page *n*" and `two-up-scan.pdf` "Book page *n*", as pixels only;
  the image pages of `mixed-scanned.pdf` show "Page *n*" as pixels only
- page 1 of `links.pdf` is "Contents" (pages 2–5 are "Page *n*")
- `outline.pdf` has "Page *n*" headings on all 8 pages (its outline titles are not on the pages)
- `non-embedded-fonts.pdf` has "Page *n*: Helvetica heading"
- `rtl.pdf` has "פרק א", "פרק ב", …; `cjk.pdf` "中文测试页面"; `scripted.pdf` "Scripts must
  never run"; `rotated.pdf` has no heading

The files are committed; about 1.2 MB in total.

`password.pdf` and `owner-password.pdf` get new bytes on every `npm run fixtures`, because AES
uses random salts and IVs, so their `/ID` and PDF.js fingerprint change too and they show up as
git changes. Tests must never hard-code their hash or fingerprint. The other 20 files are
byte-identical on every run.

| File | Pages | What it's for | How it's made |
|---|---|---|---|
| `one-page.pdf` | 1 | Smallest spread edge case | Text page, standard fonts; no title inside (F-027) |
| `two-pages.pdf` | 2 | Smallest spread edge case | Text pages, standard fonts; no title inside (F-027) |
| `scanned.pdf` | 6 | Fully image-only book (no text layer) | Text pages rendered by PDF.js to JPEG (90 dpi), one image per page |
| `mixed-scanned.pdf` | 6 | Text and image-only pages in one file | Pages 3, 4, 6 are images; 1, 2, 5 are text |
| `two-up-scan.pdf` | 4 | Each landscape page (864 × 648 pt) holds two book pages | Two rendered pages side by side with a spine shadow, as one JPEG |
| `password.pdf` | 3 | Needs a password | AES-256; user password `reader-test`, owner password `owner-test`. Opened with the user password it is fully restricted (`/P -3904`): no printing, copying, modifying, annotating, form filling or page assembly |
| `owner-password.pdf` | 3 | Opens without a password, but restricted | AES-256, owner password `owner-test`; only "copy for accessibility" allowed |
| `corrupt.pdf` | – | Must fail to load | Valid PDF cut in the middle of page 2's object, then a damaged xref table and a trailer without `/Root`; keeps `%PDF-` |
| `not-a-pdf.pdf` | – | Not a PDF at all | Plain UTF-8 text |
| `rtl.pdf` | 12 | Right-to-left book | Hebrew (Noto Sans Hebrew, subset), right-aligned; heading "פרק א", "פרק ב", …; `/ViewerPreferences /Direction /R2L`; title "ספר בדיקה" (F-027) |
| `rotated.pdf` | 4 | `/Rotate` handling | 300 × 400 pt pages with `/Rotate` 0, 90, 180, 270; red arrow, block letters TOP and *n* small squares, drawn so each page is upright when rotation is applied |
| `rotated-ref/page-1…4.png` | – | Expected upright result | PDF.js render at device pixel ratio 1, 300 px wide: 300 × 400 (pages 1, 3) and 300 × 225 (pages 2, 4) |
| `mixed-sizes.pdf` | 6 | Different page heights in one spread | 600×800, 600×800, 500×700, 600×800, 550×750, 600×800 pt |
| `links.pdf` | 5 | Internal and external links | Page 1 links to pages 3 and 5 and to `https://example.com/`; pages 3 and 5 link back to page 1 |
| `outline.pdf` | 8 | F-013: table of contents and page labels | 432 × 648 pt, "Page *n*" headings. Page labels: page 1 "Cover", pages 2–3 "i"–"ii", pages 4–8 "1"–"5". Outline: "Preface" → page 2; "Part One" → page 4 with children "Chapter 1 Lantern" → page 4 and "Chapter 2 Orchid" → page 6 (child "Section 2.1" → page 7); "Broken entry" → named destination `missing` (not in `/Names /Dests`); "Website" → URI `https://example.com/`; "Part Two" → named destination `part-two` (page 8). Entries are in `OUTLINE` in `scripts/lib/fixture-spec.mjs` |
| `highlight-text.pdf` | 4 | F-008: sentences at known places | 432 × 648 pt, Helvetica 11 pt. Page 1 "Cover"; page 2 S1 (one line), S2 (two lines) and the first part of S3 near the bottom; page 3 the second part of S3 at the top; page 4 is `/Rotate 90` and holds S4. Line boxes are in `HIGHLIGHT_TEXT` in `scripts/lib/fixture-spec.mjs` |
| `ocr-text.pdf` | 4 | F-019: scanned pages with known words | `highlight-text.pdf`'s pages rendered by PDF.js to grayscale JPEG (200 dpi), one image per page, no text layer; page 4 keeps `/Rotate 90`. The words and their line boxes are `HIGHLIGHT_TEXT` in `scripts/lib/fixture-spec.mjs` (page 2 holds S1 and S2, page 4 holds S4) |
| `non-embedded-fonts.pdf` | 2 | Standard fonts that aren't embedded | Helvetica and Times-Roman, no font files |
| `cjk.pdf` | 2 | Text that needs PDF.js cMaps | Eight lines of Chinese at 24 pt (heading "中文测试页面"; about 5% of each page inked) in an embedded Noto Sans SC subset with the predefined CMap `UniGB-UTF16-H` and no `/ToUnicode`: without the cMap files it neither renders nor extracts; title "中文测试书" (F-027) |
| `bad-title.pdf` | 1 | F-027: a title the sensible-title rule rejects | Text page; Info title "Microsoft Word - report.docx" |
| `long-title.pdf` | 1 | F-027: the longest title the rule keeps | Text page; Info title of exactly 120 characters (`LONG_TITLE` in `scripts/lib/fixture-spec.mjs`) |
| `scripted.pdf` | 1 | Scripts must never run | JavaScript open action `app.alert("SCRIPT RAN")` that would set the text field `probe` from "untouched" to "SCRIPT RAN" |
| `broken-page.pdf` | 10 | One bad page in a good book | Page 7's content stream object is overwritten (same length, xref still valid); rendering page 7 fails, pages 1–6 and 8–10 render |

## Checksums

The books are not committed, so a swapped or changed file would go unnoticed. These are the first
16 hex characters of each file's SHA-256 (PowerShell: `Get-FileHash <file> -Algorithm SHA256`).
A test setup script can check them before tests run.

| File | SHA-256 (first 16) |
|---|---|
| 1i3kWDCzNEnyAfXUTYnSbp.pdf | `1755d720fd9698c4` |
| 9780140449464.pdf | `2a28ee8bc14fb919` |
| America Against America.pdf | `fc56f00caf245325` |
| Atomic Habits by James Clear.pdf | `96369e43aff90e81` |
| buffalo-nationalism-1.pdf | `dac7c1f4726f1806` |
| Build+Your+API+with+Spring.pdf | `3a9eabf3d0523607` |
| DeepWork.pdf | `92a5dcd6f747e833` |
| Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf | `5e32ed5f1d66eb4d` |
| Effective Java (2017, Addison-Wesley).pdf | `85a82bd13ee11a62` |
| I Will Teach You To Be Rich.pdf | `e42d4a6c6de98820` |
| java precisely.pdf | `53e62cd7a5e73ad8` |
| Java SE 17 BOOK.pdf | `387fa285335921b5` |
| javabook.pdf | `6c1a214326116ffb` |
| Robert_Glover_-_No_More_Mr_Nice_Guy.pdf | `9cea9b5493e5cb97` |
| THE-INTELLIGENT-INVESTOR.pdf | `81ffad807e1adaaf` |
| TheReignoftheStoics_10033347.pdf | `24e46f33a404c46e` |
| toaz.info-alla-prima-ii-…traduzido-pr_5da25b….pdf | `a3bb23c17cdb5ebc` |
