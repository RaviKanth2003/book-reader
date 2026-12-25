# Book Reader — instructions for Claude

A local Windows desktop PDF reader that shows books as two-page spreads, with reading themes and
highlights. It is built by a team of Claude Code agents as a learning project.

## Read first

| File | What it holds |
|---|---|
| `ROADMAP.md` | Decisions D1–D20, agent team, releases, progress. Check it to see the current step |
| `docs/product-spec.md` | Why the app exists, principles, success criteria, storage and identity rules (§8.1) |
| `docs/process.md` | Roles, feature lifecycle, Gate 1 (Ready), Gate 2 (Done), handoff files, git, testing |
| `docs/features/F-XXX-*.md` | The spec being worked on: the source of truth for behavior |
| `test-fixtures/FIXTURES.md` | Test books and their properties; which book to use for which test |

The spec is the source of truth. If code and spec disagree, or the spec is unclear or wrong,
**stop and report it**; don't quietly change either.

## Working with the learner

- The learner writes or approves the specs and the agent system (`CLAUDE.md`, agents, skills,
  hooks). Agents write most of the app code; the learner reviews it.
- Explain the intent of every design choice: the problem it solves, why it was chosen, the
  trade-off, and what breaks without it. Use ASCII diagrams where they help.
- Keep to the current step in `ROADMAP.md`; mention later work as "comes in F-XXX / vN".
- Only the learner sets a spec's `status` to `ready` or `done`.
- After a step is done, help write a short "What I learned" note and tick the step in `ROADMAP.md`.

## Working as an agent

- **Main session:** the orchestration rules (who runs when, pace, model tiers, gates, teams, fast lane,
  checking the app, token budget) are in `docs/orchestration.md`. Read it at session start. Other agents
  don't need it.
- **Read only what you need** (learner, 2026-11-28: whole-file reads were two-thirds of what agents put in
  their context, about 9k tokens each, re-read on every later step). For a file over about 300 lines, Grep
  for the part first and Read it with offset and limit. Don't Read a file again unless it changed.
  `CLAUDE.md` and your agent brief are already in your context.
- **Quiet test output:** `npm test -- --reporter=dot` and
  `npm run test:e2e -- <specs> --reporter=dot`; read full output only for a failing test.
- **Don't run Prettier.** The repo has no Prettier config; its defaults (double quotes, semicolons)
  rewrite whole files in a foreign style. ESLint (`npm run lint`) is the style check.
- **Helpers (learner, 2026-11-27):** a working agent may hand narrow, independent pieces to up to 3 Sonnet
  helper subagents. Helpers don't own the work: the agent keeps the plan, decisions, commits and report,
  and reviews their changes. Helpers never commit, never run the full e2e suite, never weaken a test.
  When a test run fails and the cause isn't obvious from the dot output, give the "run these specs, find
  why they fail" loop to one helper and take back only the failing names, first error lines and cause.
- Stage summaries: plain words, at most 150 words; details go in the files you write.
- **Before you report, wait for or stop any background work you started** (test runs, helpers). A
  branch must not change after its report (learner, 2026-11-28: a fixer and git-keeper reported while
  their own runs were still going).

## Hard rules

1. **Local only.** No network calls from the app. No `git push`, no remotes, no GitHub, no cloud
   services. External links in PDFs follow D15 (ask, then open in the system browser).
2. **Free only.** Open-source dependencies; no paid services, keys or signing.
3. **Exact versions.** No `^` or `~` in `package.json`. Add a dependency only when the plan names
   it, and pin it exactly.
4. **Don't open the real books** in `test-fixtures/books/` with Read or similar tools;
   `FIXTURES.md` describes them. Tests may load them.
5. **Never weaken a test** to make it pass. If a test is wrong, report it.
6. **Never commit** `test-fixtures/books/`.
7. **Never use `git stash`.** The stash is shared by every worktree and team; set work aside with a
   WIP commit instead. A PreToolUse hook (`.claude/hooks/no-git-stash.mjs`, set in
   `.claude/settings.json`; learner 2026-11-27, process report R6) refuses any command with
   `git stash` in it.

## Stack

Electron 45.4.1, electron-vite 6, React 19, TypeScript 6.0.3 (not 7: typescript-eslint),
pdfjs-dist 6.5.438, Tailwind 4, Zustand 5, Vitest 5, Playwright 1.65, electron-log 5, electron-builder
26.18.0. Full table, roles, pin reasons and packages left out on purpose: `docs/stack.md` (read it
before adding or changing a dependency). `package.json` is the source of truth.

## Commands (created when the app is scaffolded, Step 8)

| Command | Does |
|---|---|
| `npm start` | Build, then start the built app: no dev server, no test mode (C-003) |
| `npm run launch` | Start the already-built app without rebuilding; asks for `npm start` if `out/` is missing |
| `npm run shortcut` | Writes `Book Reader.lnk` on the desktop (starts the built app). Writes outside the project: run by hand only |
| `npm run package` | Builds `release\win-unpacked\Book Reader.exe` (F-018). It shares one single-instance lock with `npm start`: close the packaged app before testing a build |
| `npm run icon` | Renders `build/icon.svg` into `build/icon.ico` (16 to 256 px); run it after changing the SVG and commit both |
| `npm run dev` | Start the app; a code change reloads the whole page (no Fast Refresh) |
| `npm run build` | Production build |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | End-to-end tests (Playwright + Electron). The test windows are quiet (C-005); to watch a run: `$env:BOOK_READER_E2E_SHOW='1'; npm run test:e2e` in PowerShell |
| `npm run test:regression` | Builds, then runs the regression suite (`e2e/regression.json`, about 4 minutes): the main check of every feature and merge |
| `npm run regression:add -- F-XXX <test> "<what it protects>"` | Runs the test 3 times and adds it to the regression suite only if all pass |
| `npm run check-suites` | Fails if a built feature has no regression case, or an AC has no test |
| `npm run test:full` | `check-suites`, then the full e2e suite. Only when the learner says so |
| `npm run typecheck` | TypeScript check, no output files |
| `npm run lint` | ESLint |
| `npm run check-pins` | Fails on `^`, `~` or any range in `package.json` (dependencies and `overrides`) |
| `npm run fixtures` | Regenerates the synthetic test files in `test-fixtures/generated/` (C-002) |
| `npm run verify-fixtures` | Fails if a generated fixture lacks a property listed in `FIXTURES.md` |
| `npm run check-ac -- F-XXX` | Fails if an AC of the feature has no test with its id in the name. Skipped, `fixme`, `fail`, `todo` and commented-out tests don't count |

Before reporting a feature finished: `typecheck`, `lint`, `test` (all unit tests), and the
feature's own e2e specs plus any spec that covers code it changed:
`npm run test:e2e -- e2e/<name>.spec.ts ...`, plus the regression suite. End-to-end runs wait for each
other on this PC (`scripts/e2e-guard.mjs`): let a waiting run wait. The **full** e2e suite
runs only when the learner says so (2026-12-25), after several features have merged, never per
feature or merge. Before it starts, the suite must already hold the tests of every new feature.
The slow `BOOK_READER_FULL=1` run stays part of the release gate.
F-018's packaged smoke test (`@package`, `e2e/packaged.spec.ts`) runs only when
`release\win-unpacked\Book Reader.exe` exists: at the release gate, after `npm run package`. Its
windows are visible (the shipped app has no test mode), so warn the learner first.

## Architecture

```
┌─────────────── main process (Node) ───────────────┐
│ src/main/                                          │
│   storage/   F-000: load/save JSON, migrations     │
│   ipc/       handlers; validate every input        │
│   notebook/  F-050: reads all highlights, no writes│
│   window.ts  window creation + security settings   │
└──────────────┬─────────────────────────────────────┘
               │ IPC, typed contracts in src/shared/ipc.ts
┌──────────────▼──────────── preload ────────────────┐
│ src/preload/  contextBridge: a small typed API only │
└──────────────┬─────────────────────────────────────┘
┌──────────────▼──────── renderer (React) ───────────┐
│ src/renderer/src/                                  │
│   features/<name>/  UI and state for one feature   │
│   pdf/              the only place that uses PDF.js│
│   lib/              pure functions: no DOM, no I/O │
│   stores/           Zustand stores                 │
└────────────────────────────────────────────────────┘
src/shared/   types used by more than one process
```

- **Logic is separate from drawing.** Spreads, navigation, size math, page labels and migrations
  live in `lib/` (or `main/storage/`) as pure functions with unit tests.
- **Page numbers are 1-based** everywhere (PDF.js does the same). Reading position is always a
  page number, never a spread index (D16).
- Only `src/renderer/src/pdf/` imports `pdfjs-dist`.

## Electron security baseline (every window)

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`
- The preload exposes only named functions through `contextBridge`; never `ipcRenderer` itself
- Main validates every IPC argument (type, path, size) before using it
- `will-navigate` → `preventDefault()`; `setWindowOpenHandler` → `{ action: 'deny' }`
- No native menu bar (D18): `Menu.setApplicationMenu(null)`; shortcuts are handled in the app
- Content-Security-Policy in production: `default-src 'self'; script-src 'self' 'wasm-unsafe-eval';
  style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:;
  connect-src 'self'; object-src 'none'; base-uri 'none'` (dev may also allow the Vite dev
  server)
- `session.webRequest` blocks every request that isn't to the app's own files; tests use the
  same block to prove "no network calls"
- `app.on('web-contents-created')` guards every webContents (navigation and new windows denied)
- Permission requests and checks are denied for every permission; a spec may open one by name
- Every IPC handler accepts only the main window's `webContents` as sender (check `fromPage`), or the link-question layer, for its two answers (`link-dialog:get` and `link-dialog:decide` accept only the dialog view's webContents, frame and page URL; F-028)
- `shell.openExternal` only from the D15 confirmation flow (only `http:` and `https:` URLs), or from
  F-035's `search:open` with an `https:` URL that main builds from its fixed search templates (D15 as
  amended, learner 2026-12-07)

## PDF.js rules

- PDF.js runs with `useWasm: true` (fast JPEG 2000 / JBIG2 decoding), which is why the CSP allows
  `'wasm-unsafe-eval'` (F-024, learner decision 2026-11-21)
- Always load documents through the `pdf/` wrapper, which sets `enableScripting: false`,
  `isEvalSupported: false`, and local `cMapUrl`, `standardFontDataUrl` and worker paths. In
  pdfjs-dist 6.5 the first two are no longer read; the real protection is that the scripting
  sandbox is never shipped and PDF.js 6 doesn't use eval. Keep setting them anyway
- Cancel a render task before starting another on the same canvas
- Destroy a document when its book is closed

## Input map

The keyboard and mouse controls are defined in `docs/features/F-004-navigation.md` ("Input
map"). F-006 adds zoom and panning to the same table. A feature that uses a key, the wheel or a
mouse gesture must check that table and update it in its spec.

## Conventions

- TypeScript `strict`; no `any` (use `unknown` and narrow it)
- File names in kebab-case; React components in PascalCase
- Every saved file goes through `main/storage` (F-000) and has a `schemaVersion`
- Saved files are read and written only through F-023's `createSavedFile` (`patch`, never a
  whole file). Adding a field with a default needs no `schemaVersion` bump; renaming or removing
  a field, or changing its type, does (with an F-000 migration)
- User-facing text is plain and friendly; error messages name the file and the reason
- Logs never contain book text or highlight text (D10)

## Tests

- Unit tests sit next to the code as `*.test.ts`; end-to-end tests in `e2e/*.spec.ts`
- Every test that proves an acceptance criterion has the feature and AC id in its name:
  `F003_AC2_oddLastPageNotRepeated`
- Layout and navigation tests run in both reading directions; visual tests in all themes
  (once F-005 exists)
- A bug fix starts with a failing test that reproduces it
- e2e tests use one app test hook, `window.__bookReaderTest` (defined in F-001), present only
  when `BOOK_READER_E2E=1`. F-002's render harness page has its own `window.__renderHarness`,
  only on that page (`#render-harness`) and only in test mode
- In test mode the main window is quiet (C-005, `src/main/quiet-window.ts`): opacity 0, not in
  the taskbar, clicks pass through, never focused (not focusable; `show`/`focus`/`restore` don't
  activate), no background throttling. Its bounds and maximized/minimized state are real.
  Playwright drives the page over the DevTools protocol, so tests don't need OS focus.
  `BOOK_READER_E2E_SHOW=1` turns it off to watch a run. Normal runs are unchanged

## Git (local only)

- `main` always works. One branch per feature: `feature/F-XXX-short-name`
- Commit before each agent run; commit messages start with the feature id: `F-003: ...`
- Merge to `main` only after Gate 2
