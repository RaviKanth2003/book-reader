# Code review: C-002 Generate the test fixtures

## Round 1 — 2026-11-20
Verdict: APPROVED (0 blocking, 7 non-blocking)

Reviewed: `git diff main...HEAD` on `chore/C-002-fixtures` (commit 8d37ac6). I checked it against
`docs/chores/C-002-generate-fixtures.md` (8 requirements), the definitions in
`test-fixtures/FIXTURES.md`, what F-000 to F-004 expect from each fixture, `CLAUDE.md` and
`docs/process.md` §5. I did not open the real books in `test-fixtures/books/`.

### Checks
| Check | Result |
|---|---|
| typecheck | pass (node + web projects, exit 0) |
| lint | pass (exit 0). The new scripts are linted too: `eslint scripts/... --max-warnings 0` is clean |
| unit (`npm test`) | pass (4 files, 21 tests) |
| e2e (`npm run test:e2e`) | pass (1 test: `C001_smoke_windowTitleAndNoConsoleErrors`) |
| check-pins | pass (all dependencies exact, including `pdfjs-dist` 6.5.438 in `dependencies`) |
| check-ac | not applicable (chore) |
| `npm run verify-fixtures` on the committed files | pass: 117 checks, 0 failed, 1207 KB in total |
| `npm run fixtures`, then `verify-fixtures` again | pass. 19 of 21 output files are byte-identical to the committed ones. Only `password.pdf` and `owner-password.pdf` differ, because AES uses random salts and IVs. I restored the committed files afterwards with `git checkout`, so the tree is clean |
| Extra: independent spot checks | My own script, outside the repo, used PDF.js 6.5.438 with the app's options, plus `@cantoo/pdf-lib` as a second parser that doesn't depend on PDF.js. Results are in "Spot checks" below |
| Extra: real books not used | No script mentions `test-fixtures/books/`. The only files read are the two npm font files and `pdfjs-dist/cmaps/UniGB-UTF16-H.bcmap`. Nothing new under `test-fixtures/` is tracked outside `generated/`. The generated files contain no user paths and no Producer or date metadata |

#### Spot checks (independent of the verifier)
- **corrupt.pdf:** `getDocument` with the app's options rejects with `InvalidPDFException`
  ("Invalid PDF structure."), also with `stopAtErrors: true`. PDF.js's recovery (indexing all
  objects) runs and still fails, because no trailer with `/Root` survives. pdf-lib rejects it
  too. The tail really is a damaged xref table plus `<< /Size 12 /Ro#`.
- **not-a-pdf.pdf:** `InvalidPDFException`.
- **password.pdf:** `/Encrypt` is `/V 5 /R 6`, `/AESV3`, 256-bit (real AES-256). With no password
  it rejects with `PasswordException` code 1 (need password). A wrong password gives code 2. It
  opens with both `reader-test` and `owner-test`.
- **owner-password.pdf:** same AES-256 R6. It opens without a password, and `getPermissions()`
  grants only `COPY_FOR_ACCESSIBILITY`.
- **broken-page.pdf:** `getPage(7)` and its viewport work, so F-002's `getPageSizes` reads all
  10 pages. Rendering page 7 rejects with `UnknownErrorException: Illegal character: 41`. It
  rejects the same way twice in a row, after other pages, and with `stopAtErrors: true`. Pages 1,
  6, 8 and 10 render with 17–19% ink. `getTextContent()` on page 7 also rejects (useful later for
  F-008).
- **cjk.pdf:** the font is `/Type0`, `/Encoding /UniGB-UTF16-H`, no `/ToUnicode`. With the app's
  options all three lines are extracted and render correctly (I checked the image). Without
  `cMapUrl` the text is empty and 0% of pixels are inked, with the warning "Ensure that the
  `cMapUrl` API parameter is provided". So the font really needs the cMap files. Ink share with
  cMaps: 1.83% of pixels at scale 1 and 1.63% at 1000 px tall (see finding 1).
- **non-embedded-fonts.pdf:** pdf-lib finds only `/Type1 /Helvetica` and `/Type1 /Times-Roman`,
  with no `/FontDescriptor` and no `/FontFile*` anywhere. With the app's options (local
  `standardFontDataUrl`) the pages render with 4.7% and 5.8% ink. I also confirmed why the
  verifier leaves out `standardFontDataUrl`: with it, PDF.js substitutes its bundled font data
  and reports `missingFile: false`. Without it, `missingFile: true`. The verifier's approach is
  therefore valid; see finding 4 for what it leaves unchecked.
- **scripted.pdf:** the catalog's `/OpenAction` is `<< /S /JavaScript /JS (app.alert("SCRIPT
  RAN"); this.getField("probe").value = "SCRIPT RAN";) >>`. The field `probe` has the value
  "untouched" and an appearance stream, so it shows "untouched" when rendered (checked in the
  image). `getAnnotations()` shows a Widget with `fieldValue` "untouched".
- **rotated.pdf / rotated-ref:** `/Rotate` is 0, 90, 180 and 270 on 300 × 400 pt pages. At 300 px
  wide the viewports are 300 × 400, 300 × 225, 300 × 400 and 300 × 225, which match the PNGs. I
  looked at all four references: arrow up, TOP readable (not mirrored), and 1–4 squares.
- **rtl.pdf:** `/ViewerPreferences` gives `Direction: R2L`. Text items are extracted in logical
  order with `dir: "rtl"`. The rendered page is right-aligned (ink centred at x = 0.67), and I
  checked the Hebrew visually: words and letters are in the correct order.
- **links.pdf:** page 1 links to page 3 (Fit), page 5 (Fit) and `https://example.com/`. Pages 3
  and 5 link back to page 1.
- **scanned / two-up-scan / mixed-scanned:** image pages have 0 text items. `two-up-scan.pdf` is
  1333 × 1000 px at 1000 px tall, with two book pages and a spine shadow. On `mixed-scanned.pdf`,
  page 2 has 33 text items and page 3 has none.
- **Fingerprints:** all 14 openable fixtures have distinct PDF.js fingerprints, and none has page
  labels.

### AC coverage
Chore: the 8 brief requirements stand in for ACs.

| Req | Implemented | Test(s) | Notes |
|---|---|---|---|
| 1. Generator | yes | `npm run fixtures` | Writes all 17 PDFs and 4 PNGs. Running it twice gives files that behave the same (verified). The only output that differs between runs is the two encrypted files; the brief allows that. Documenting it is suggested in finding 5 |
| 2. Synthetic content | yes | grep + code reading | Lorem-ipsum words from a seeded PRNG, Hebrew and Chinese sentences written for the fixtures, vector shapes, and renders of those. The books folder is never read |
| 3. Verifier | yes | `npm run verify-fixtures` (117 checks) | Every bullet in the brief is covered. It uses the same pdfjs-dist version, but the `legacy` build, because Node 24 lacks `Uint8Array.prototype.toHex` (I confirmed this); the app will use the modern build. Gaps that could let a wrong fixture pass are in finding 4 |
| 4. Rotated references | yes | verifier `rotated()` | 300 px wide, device pixel ratio 1. The upright check is independent of PDF.js (red arrow near the top, centred), and there is a stale-reference check against a fresh render |
| 5. Tools | yes | check-pins; licence review | All new packages are MIT, Apache-2.0 (pdfjs-dist), OFL-1.1 (fonts) or 0BSD (tslib, existing). None has an install script. The fonts come from npm `@fontsource` packages (OFL). All five are listed in the `CLAUDE.md` stack table with their purpose. The deviations are reasonable: original pdf-lib can't encrypt, and Hebrew is allowed by the brief. See findings 2, 3 and 6 |
| 6. Commit-friendly | yes | verifier `totalSize()` | 1207 KB in total, under the 2 MB budget. Nothing added under `test-fixtures/books/` |
| 7. FIXTURES.md | yes | — | "Still missing" is all ticked, and a "Generated fixtures" table has been added. Small inaccuracies are in finding 5 |
| 8. Everything passes | yes | see Checks | All 7 commands pass |

### Findings
1. **cjk.pdf leaves little headroom for F-002 AC-3's "at least 1% of pixels differ"** (non-blocking)
   - Where: `scripts/lib/synthetic-text.mjs:76` (only 3 short lines),
     `scripts/generate-fixtures.mjs:508-515`, `scripts/verify-fixtures.mjs:319-330`
   - Problem: F-002 AC-3 requires at least 1% of each page's pixels to differ from the
     background for `cjk.pdf`. Measured with PDF.js and Skia, the pages have 1.83% non-white
     pixels at scale 1 and 1.63% at 1000 px tall. That passes, but the margin is narrow. A
     different render size, Chromium's glyph anti-aliasing or a future theme background could
     bring it close to 1%. The verifier checks something different ("more than 1000 dark
     pixels"), so it wouldn't notice the margin shrinking. Changing the fixture after F-002's
     tests are written costs more than changing it now.
   - Suggested fix: add more Chinese lines, or make the text larger, so that each page is
     clearly above the threshold (around 4–5%). Have the verifier assert the AC's own measure:
     the share of pixels that differ from the background, at the AC's render size, with a
     safety margin.

2. **@napi-rs/canvas 1.1.1 was published 8 days ago; an older exact version does the same job** (non-blocking)
   - Where: `package.json:25`
   - Problem: 1.1.1 was released on 2026-11-12. It ships prebuilt native binaries (38 MB for
     win32-x64) that run with the learner's full user rights whenever `fixtures` or
     `verify-fixtures` runs. The first days after a release are when a hijacked publish is most
     likely to go unnoticed. On the other hand: the publisher is the napi-rs maintainer, there
     are no install scripts, the lockfile pins integrity hashes, and it's tooling only. So the
     risk is low, but there's no need to take it. `pdfjs-dist` 6.5.438 declares
     `"@napi-rs/canvas": "^1.0.13"`, so 1.0.13 (2026-10-21, the floor PDF.js itself declares) or
     1.1.0 (2026-10-30) would satisfy it and dedupe the same way.
   - Suggested fix: pin 1.0.13 (or 1.1.0), reinstall, run `fixtures` + `verify-fixtures`. If
     the PNG references change, regenerate them. If 1.1.1 is truly needed, record why in the
     `CLAUDE.md` stack table.

3. **@napi-rs/canvas is in the production dependency tree, not dev-only** (non-blocking; for the backlog)
   - Where: `package-lock.json:748` (`node_modules/@napi-rs/canvas` has no `"dev": true`), caused
     by `pdfjs-dist`'s `optionalDependencies`
   - Problem: the `CLAUDE.md` stack table calls it tooling. However, because `pdfjs-dist` (a
     runtime dependency, as the brief requires) lists it as optional, npm treats it as a
     production package. When electron-builder packages production `node_modules` in v0.4, the
     38 MB win32 binary would go into the portable exe for nothing (the renderer uses the
     browser canvas). This isn't caused by the builder's choice of package, and it doesn't
     affect anything today.
   - Suggested fix: add a `docs/backlog.md` → Technical item for v0.4: exclude `@napi-rs/canvas*`
     from the packaged app (electron-builder `files` exclusions, or omit optional dependencies
     when packaging). Also add a note to the stack table row.

4. **Ways the verifier could pass while a fixture is wrong** (non-blocking)
   - Where: `scripts/verify-fixtures.mjs:114-120` (corrupt), `:285-310` (non-embedded fonts),
     `:367-380` (links)
   - Problem: today the fixtures are correct (spot checks above), but these checks are weaker
     than what the features rely on:
     - `corrupt.pdf` only checks that loading rejects with some error. F-002 AC-6 maps the error
       class to `damaged` versus `password`. If a regenerated file came out as a
       `PasswordException` or a generic error, the verifier would still pass.
     - `non-embedded-fonts.pdf` is checked only without `standardFontDataUrl`. That's correct for
       proving non-embedding, but F-002 AC-3 renders it with the app's local font data, and that
       path is never exercised.
     - `links.pdf`: FIXTURES.md promises back links from pages 3 and 5 to page 1, but they
       aren't checked. Only page 1's links are.
   - Suggested fix: assert `error.name === 'InvalidPDFException'` for `corrupt.pdf` (and for
     `not-a-pdf.pdf`). Add a render of `non-embedded-fonts.pdf` with the app's options that must
     produce ink. A structural "no `/FontFile`, `/FontFile2`, `/FontFile3`" check would also help.
     Check that pages 3 and 5 of `links.pdf` each have a link to page 1.

5. **Small inaccuracies and gaps in FIXTURES.md** (non-blocking)
   - Where: `test-fixtures/FIXTURES.md:103-104` and `:113`
   - Problem:
     - "page *n* has the heading 'Page *n*'" doesn't hold everywhere. In `scanned.pdf` the source
       heading is "Scanned page *n*", in `two-up-scan.pdf` it's "Book page *n*", page 1 of
       `links.pdf` is "Contents", and `non-embedded-fonts.pdf` uses "Page *n*: Helvetica
       heading". A test that searches for "Page 1" in `links.pdf` would fail.
     - `password.pdf` is also fully restricted (`/P -3904`: no print, copy, modify, annotate or
       forms), and this isn't written down.
     - `password.pdf` and `owner-password.pdf` get new bytes, and so a new `/ID` and fingerprint,
       on every `npm run fixtures`. That shows up as git changes, and a test must never hard-code
       their hash or fingerprint.
   - Suggested fix: reword the heading sentence, or list the exceptions. Add the restrictions to
     the `password.pdf` row. Add one line saying the two encrypted files differ on every run
     (random AES salts) and that the other 19 files are byte-identical.

6. **Apache-2.0 attribution in bcmap.mjs is incomplete** (non-blocking)
   - Where: `scripts/lib/bcmap.mjs:7-8`
   - Problem: the header names the source file and "Apache-2.0", which is good. But Apache-2.0
     §4 also asks a derivative to keep the original copyright notice (the pdfjs-dist files carry
     "Copyright … Mozilla Foundation") and to state that the file was changed. It should also
     point to the licence text. Legal risk today is small, because the repo is local-only and
     the script isn't shipped in the app, but the file is easy to fix.
   - Suggested fix: add the Mozilla Foundation copyright line from `binary_cmap.js`, a "Licensed
     under the Apache License, Version 2.0" line with the licence URL (or a pointer to
     `node_modules/pdfjs-dist/LICENSE`), and one sentence saying it's a modified port: read-only,
     CID mappings only.

7. **The app's PDF.js options are now defined twice** (non-blocking; for F-002's plan)
   - Where: `scripts/lib/pdfjs-node.mjs:24-31`
   - Problem: `APP_OPTIONS` copies the options from `CLAUDE.md`'s PDF.js rules. When F-002 builds
     `src/renderer/src/pdf/`, the two lists can drift apart (for example if F-002 adds
     `useSystemFonts: false` or changes `cMapPacked`). The verifier would then prove fixtures
     under options the app no longer uses. The scripts also use the `legacy` build, while the app
     will use the modern one. Same version and the same core, so that's acceptable, but it's
     worth remembering if a fixture behaves differently in the app.
   - Suggested fix: when F-002 is planned, either have the scripts import the options from a
     shared plain module, or have the plan name `scripts/lib/pdfjs-node.mjs` as a file to keep
     in sync. A one-line comment pointing at the future `pdf/` wrapper would help in the
     meantime.

### Fixed since the previous round
- First round.
