# Stack

Moved out of CLAUDE.md on 2026-11-22 (every agent loads CLAUDE.md; this reference table
is read only when a dependency is added or checked). `package.json` is the source of truth for
versions.

## Versions (recorded 2026-11-20)

| Package | Version | Role |
|---|---|---|
| Node.js | 24.x (installed) | Runtime |
| electron | 45.4.1 | Desktop shell |
| electron-vite | 6.0.0 | Build tool |
| vite | 8.3.8 | Bundler / dev server |
| react | 19.3.1 | UI |
| typescript | 6.0.3 | Types. Not 7.0.2: typescript-eslint 8.73.0 (latest) supports only `typescript <6.1.0` |
| pdfjs-dist | 6.5.438 | PDF parsing and rendering |
| tailwindcss | 4.3.5 | Styling |
| @tailwindcss/vite | 4.3.5 | Tailwind's Vite plugin |
| zustand | 5.1.0 | App state |
| @fontsource-variable/nunito | 5.3.0 | UI font, bundled for offline use |
| @fontsource-variable/atkinson-hyperlegible-next | 5.3.1 | Margin look UI font (F-058), OFL-1.1, bundled |
| @fontsource-variable/atkinson-hyperlegible-mono | 5.3.1 | Margin look page numbers and counts (F-058), OFL-1.1, bundled |
| lucide-react | 1.70.0 | Icons (ISC), first used by F-002's page error placeholder. The newest release at least 2 weeks old when pinned (2026-11-06; 1.77.0 is from 2026-11-20) |
| electron-log | 5.4.4 | Local log files (v0.1b) |
| tesseract.js | 7.0.0 | OCR of scanned pages (F-019, Apache-2.0). devDependency: Vite bundles its API into the renderer and `vite-plugins/ocr-assets.ts` copies its `dist/worker.min.js` into `out/renderer/ocr/` |
| tesseract.js-core | 7.0.0 | The OCR WebAssembly engine (F-019, Apache-2.0). devDependency: only the `relaxedsimd-lstm` and `simd-lstm` builds are copied into `out/renderer/ocr/` |
| @tesseract.js-data/eng | 1.0.0 | English OCR data (F-019, MIT; data Apache-2.0). devDependency: only `4.0.0_best_int/eng.traineddata.gz` is copied into `out/renderer/ocr/` |
| vitest | 5.1.1 | Unit tests |
| @playwright/test | 1.65.1 | End-to-end tests (drives Electron) |
| eslint | 10.15.0 | Linting |
| @eslint/js | 10.0.1 | ESLint recommended rules |
| typescript-eslint | 8.73.0 | ESLint for TypeScript |
| eslint-plugin-react-hooks | 7.1.1 | ESLint rules for React hooks |
| @types/node, @types/react, @types/react-dom | 24.19.2, 19.3.0, 19.3.0 | Type definitions |
| electron-builder | 26.18.0 | `npm run package`: the unpacked `release\win-unpacked` folder (`dir` target) and its fuses, offline (F-018) |
| rcedit | 5.0.2 | Tooling: stamps the icon and version info into `Book Reader.exe` in the after-pack hook with its bundled `rcedit-x64.exe`, no download (F-018). The newest release at least 2 weeks old when pinned (2025-11-24) |
| @cantoo/pdf-lib | 2.11.1 | Tooling: builds the generated test PDFs, including AES-256 encryption (C-002) |
| @cantoo/fontkit | 2.0.12 | Tooling: font subsetting for @cantoo/pdf-lib and `cjk.pdf` (C-002) |
| @napi-rs/canvas | 1.1.0 | Tooling: canvas for PDF.js in Node: scan images, rotated reference images, fixture checks (C-002). Not 1.1.1: published 2026-11-12, under 2 weeks old when pinned; 1.1.0 (2026-10-30) satisfies pdfjs-dist's `^1.0.13` and gives byte-identical fixtures |
| @fontsource/noto-sans-hebrew | 5.3.0 | Tooling: Hebrew font (OFL) for `rtl.pdf` (C-002) |
| @fontsource/noto-sans-sc | 5.3.1 | Tooling: Chinese font (OFL) for `cjk.pdf` (C-002) |

Left out on purpose (don't add them without revisiting the reason):
- `eslint-plugin-react`: its latest (7.37.5) supports only ESLint 9, not ESLint 10. TypeScript
  already checks JSX; `eslint-plugin-react-hooks` covers the hooks rules.
- `@vitejs/plugin-react`: Vite builds the TSX without it. Its React Refresh preamble is an
  inline script, which the dev CSP (`script-src 'self'`) blocks. Cost: no Fast Refresh; an edit
  reloads the whole page in `npm run dev`.

## Data sets (not npm packages)

### WordNet 3.1 (F-036, the offline dictionary behind "Meaning")

Spikes S1 and S2 were run by the builder on 2026-12-11. No npm dependency is added.

- **Release:** Princeton WordNet **3.1**, the database files only (`dict/`: `index.*`, `data.*`, `*.exc`).
- **Download address:** `https://wordnetcode.princeton.edu/wn3.1.dict.tar.gz` (the publisher's own server; no mirror).
- **Archive:** 16,358,468 bytes, SHA-256 `3f7d8be8ef6ecc7167d39b10d66954ec734280b5bdcd57f7d9eafe429d11c22a`.
  Unpacked `dict/` is 53 MB (limit 60 MB). The `*.exc` word-form tables (`noun.exc`, `verb.exc`, `adj.exc`,
  `adv.exc`, `cousin.exc`) are in it. The SHA-256 of each file the builder reads is in `scripts/build-dictionary.mjs`.
- **Licence:** the publisher's licence page (`wordnet.princeton.edu/license-and-commercial-use`) sat behind a
  bot challenge and could not be fetched. The licence text is the header (lines 1-29) of every `data.*` file in the
  publisher's archive and is copied unchanged into `resources/dictionary/WORDNET-LICENSE.txt`. In short:
  "Permission to use, copy, modify and distribute this software and database and its documentation for any purpose
  and without fee or royalty is hereby granted", provided the copyright notice ("WordNet 3.1 Copyright 2011 by
  Princeton University. All rights reserved.") and the disclaimer appear on ALL copies, including modifications,
  and the name of Princeton University is not used in advertising or publicity. **Compatible with shipping a derived
  index inside the MIT-licensed project:** yes. The notice to include: `resources/dictionary/WORDNET-LICENSE.txt`,
  shipped beside `wordnet.idx` (`electron-builder.yml` `extraResources`), and the popup shows the credit "WordNet".
- **S2 numbers** (`npm run dictionary`, Node, this PC): index 12.4 MB (limit 15 MB); cold lookup (open, read the
  word table, one entry) 6 ms (limit 150 ms); working-set growth after it 3.9 MB (limit 20 MB). Test words: `run`
  (more than 4 senses; its first 12 are all nouns, the verb senses come after), `children` -> `child`, `walked` ->
  `walk`, `running` (own entry), `florbish` (none), `look up` (one verb sense).
- **Rebuild:** unpack the archive to `dictionary-src/` (git-ignored) so that `dictionary-src/dict/index.noun` exists,
  then `npm run dictionary`. The script checks each file's SHA-256 first.
