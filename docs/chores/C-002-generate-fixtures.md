---
id: C-002
title: Generate the test fixtures
roadmap_step: 0c
status: done
---

# Chore C-002: Generate the test fixtures

## Goal
Every file listed under "Still missing" in `test-fixtures/FIXTURES.md` exists in
`test-fixtures/generated/`, is produced by a script in the repo, and is proven by a second script
to have exactly the properties `FIXTURES.md` describes. The v0.1a feature tests depend on these
files behaving as described.

## Requirements
1. **Generator:** `scripts/generate-fixtures.mjs`, run with `npm run fixtures`, writes every
   fixture into `test-fixtures/generated/`. Running it twice gives files that behave the same
   (byte-identical output is welcome but not required).
2. **Content is synthetic.** Never use the real books in `test-fixtures/books/` (copyrighted and
   not committed) as input, and never open them. Generate your own text, shapes and images.
3. **Verifier:** `scripts/verify-fixtures.mjs`, run with `npm run verify-fixtures`, loads each
   fixture with PDF.js (the same version the app uses) and fails with a clear message if any
   property in `FIXTURES.md` doesn't hold. At least:
   - `corrupt.pdf`: `getDocument` rejects; `not-a-pdf.pdf`: doesn't start with `%PDF-`
   - `password.pdf`: rejects with a password error without a password, opens with it;
     `owner-password.pdf`: opens without a password
   - `rotated.pdf`: 4 pages with `/Rotate` 0, 90, 180, 270; the reference images exist at the
     size `FIXTURES.md` gives
   - `mixed-sizes.pdf`: 6 pages; pages 2 and 3 have different heights
   - `one-page.pdf` / `two-pages.pdf`: 1 and 2 pages
   - `rtl.pdf`: at least 10 pages, `/ViewerPreferences /Direction /R2L`, right-to-left text that
     PDF.js extracts
   - `two-up-scan.pdf`: every page landscape and image-only (no text)
   - `scanned.pdf`: every page image-only; `mixed-scanned.pdf`: some pages with text, some without
   - `non-embedded-fonts.pdf`: uses standard fonts that are not embedded
   - `cjk.pdf`: CJK text whose font needs a cMap (renders correctly only with the cMap files)
   - `scripted.pdf`: has the open action and the text field `probe` with value "untouched"
   - `broken-page.pdf`: 10 pages; rendering page 7 fails, the others render
   - `links.pdf`: at least one internal link and one `https://` link
4. **Rotated reference images:** `test-fixtures/generated/rotated-ref/page-1.png` …
   `page-4.png`, rendered at device pixel ratio 1, 300 px wide, showing each page upright.
5. **Tools:** free, open-source packages only, as `devDependencies` with exact versions, except
   `pdfjs-dist` 6.5.438, which goes into `dependencies` at that exact version (F-002 uses it).
   Prefer few packages. Fonts for Arabic/Hebrew and CJK text must come from npm packages with an
   open font license (for example OFL); no downloads outside the npm registry. Add every new
   package to the stack table in `CLAUDE.md` (tooling) with its purpose.
6. **Commit-friendly:** the generated files are small (aim for under 2 MB in total) and are
   committed, so tests run without regenerating. Add nothing under `test-fixtures/books/`.
7. **`FIXTURES.md`:** tick each item in "Still missing", and add a short "Generated fixtures"
   table (file, pages, what it's for, how it's made).
8. **Everything passes:** `npm run fixtures`, `npm run verify-fixtures`, `typecheck`, `lint`,
   `test`, `test:e2e`, `check-pins`.

## Out of scope
Any app feature. If a fixture can't be made with free tools (for example a specific encryption
type), stop and report it instead of substituting something weaker.
