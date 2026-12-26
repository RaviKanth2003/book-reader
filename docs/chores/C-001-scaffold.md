---
id: C-001
title: Scaffold the Electron app
roadmap_step: 8
status: done
---

# Chore C-001: Scaffold the Electron app

(Changed by F-067, 2026-12-26: the first screen is Margin's empty Library (`Your shelf is empty.`)
with the rail, not a 48 px toolbar reading "Book Reader". The window title is still "Book
Reader".)

## Goal
An empty but complete Electron + React + TypeScript app in the project root that starts, follows
every rule in `CLAUDE.md`, and has all the commands the agents rely on. No features yet.

## Requirements
1. **Project root is `book-reader/`.** Existing files (`docs/`, `.claude/`, `test-fixtures/`,
   `CLAUDE.md`, `ROADMAP.md`, `.gitignore`, `.gitattributes`) stay; merge into `.gitignore`
   instead of replacing it. Remove any demo content a template creates (sample components,
   logos, demo IPC).
2. **Exact versions** from the stack table in `CLAUDE.md` for: electron, electron-vite, vite,
   react (+ react-dom at the same version), typescript, tailwindcss (+ its Vite plugin at a
   matching version), zustand, @fontsource-variable/nunito, vitest, @playwright/test. Add ESLint
   (with TypeScript and React support) at exact current versions. Do **not** add pdfjs-dist,
   electron-log or electron-builder yet; their features add them. If TypeScript 7.0.2 breaks a
   tool, use the latest 6.x and say so. `.npmrc` with `save-exact=true`. No `^` or `~` anywhere
   in `package.json`.
3. **Folder layout** exactly as in `CLAUDE.md` → Architecture: `src/main/` (with `window.ts`),
   `src/preload/`, `src/renderer/src/` (`features/`, `pdf/`, `lib/`, `stores/`,
   `components/ui/`), `src/shared/ipc.ts`. Empty folders get a `.gitkeep`.
4. **Security baseline** from `CLAUDE.md`, all of it, in window creation and app startup:
   `contextIsolation`, `sandbox`, `nodeIntegration: false`, `webSecurity`; `will-navigate`
   blocked; `setWindowOpenHandler` denies; `Menu.setApplicationMenu(null)`; the production
   Content-Security-Policy (dev may also allow the Vite dev server); `session.webRequest` blocks
   every request that isn't to the app's own files or, in dev, the dev server.
5. **Design tokens** from `.claude/skills/ui-design/tokens.md` as CSS variables for all three
   themes on `html[data-theme=...]`, mapped into Tailwind's theme so classes like `bg-surface`
   work. Default theme `light`. Nunito imported once in the renderer entry.
6. **Minimal UI:** a 48 px toolbar showing "Book Reader" and an empty reading area on
   `--reading-bg`. Window title "Book Reader". Nothing else.
7. **Test mode:** when the environment variable `BOOK_READER_E2E=1` is set, the main process
   knows it is under test (later features use this for the test hook and harness). No hook yet.
8. **Commands** (names exactly as in `CLAUDE.md` → Commands): `dev`, `build`, `test` (Vitest,
   run once), `test:e2e` (Playwright driving Electron), `typecheck`, `lint`, `check-pins`, and
   `check-ac`.
   - `check-pins`: a small Node script that fails if any dependency in `package.json` uses `^`
     or `~` (or any range).
   - `check-ac -- F-XXX`: a small Node script that reads `docs/features/F-XXX-*.md`, collects
     the AC ids (lines starting `- AC-n:`), and fails listing every AC that has no test whose
     name contains `F XXX_ACn_` (written as `FXXX_ACn_`, for example `F003_AC2_`) in
     `src/**/*.test.ts` or `e2e/**/*.spec.ts`.
9. **Smoke tests:** one unit test, and one e2e test that launches the app and checks the window
   title is "Book Reader" and that no console errors occurred.
10. **Everything passes:** `typecheck`, `lint`, `test`, `test:e2e`, `check-pins`. `check-ac`
    runs and, for `F-000`, correctly reports all 7 ACs as missing (no feature tests exist yet).
11. Update the stack table and commands in `CLAUDE.md` if any version or command name had to
    differ, and say why.

## Out of scope
Any feature behavior (storage, opening files, PDF.js, spreads, navigation), packaging, logging.
