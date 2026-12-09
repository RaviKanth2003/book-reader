# Code review: C-001 Scaffold the Electron app

## Round 2 — 2026-11-20
Verdict: APPROVED (0 blocking, 1 non-blocking)

Reviewed: `git diff main...HEAD` on `chore/C-001-scaffold`, focusing on the builder's fix commit
9b83eb2, against `docs/chores/C-001-scaffold.md`, `CLAUDE.md`, `docs/process.md` §5 and round 1.
Findings 5 and the rest of 6 are deferred to `docs/backlog.md` → "Technical". That's an
accepted decision, so they aren't counted as open.

### Checks
| Check | Result |
|---|---|
| typecheck | pass (node + web projects, exit 0) |
| lint | pass (exit 0, 0 problems; includes the new `scripts/**/*.mjs`) |
| unit (`npm test`) | pass (4 files, 21 tests: request-policy 10, test-mode 1, pins 3, test-names 8) |
| e2e (`npm run test:e2e`) | pass (1 test: `C001_smoke_windowTitleAndNoConsoleErrors`) |
| check-pins | pass (all 19 dependencies exact; no `overrides`) |
| check-ac -- F-000 | exits 1 and lists AC-1 to AC-7 as missing, which requirement 10 expects |
| Extra: request policy in Node | Ran `isAllowedRequest` directly on 24 inputs: encoded `\` and `/` (`%5C`, `%2F`, `..%2f`), `%2e%2e`, a sibling `renderer-evil`, UNC (`file://host/...`, `file:////host/...`), another drive, the root folder itself, a malformed dev server URL, and empty or garbage strings. None threw. All outside-the-root cases returned false. Inside-root files returned true, also with a different drive-letter case and `file://localhost/`, which is correct on Windows |
| Extra: request policy in Electron | Launched the built app with Playwright. From main, I loaded each malicious URL in a hidden window: encoded backslash, encoded slash, UNC, sibling folder, `https://example.com/`. Each failed quickly with `ERR_BLOCKED_BY_CLIENT` (60–70 ms, no hang), no `uncaughtException`, and the main window stayed alive. `out/renderer/index.html` still loaded |
| Extra: test mode | With `ELECTRON_RENDERER_URL=http://localhost:59999` set: under `BOOK_READER_E2E=1` the window loaded `out/renderer/index.html`. Without the flag it loaded the dev URL. So the flag now changes main's behavior as round 1 finding 3 suggested |
| Extra: check-ac in a scratch copy | A fake F-999 spec with 13 ACs. Top-level `test.fixme`, `test.fail`, `it.skip`, commented-out tests and `test.describe.skip` groups are now reported missing. `it.each(...)(...)`, `test.concurrent` and plain tests count. Gaps that remain are listed under finding 1 below |

### AC coverage
Chore: the 11 brief requirements stand in for ACs. Only the rows that changed since round 1 are
listed. The others are unchanged and still met.

| Req | Implemented | Test(s) | Notes |
|---|---|---|---|
| 4. Security baseline | Yes | `request-policy.test.ts` (10 cases, including the 3 new hostile inputs and a malformed dev URL) | `isAllowedRequest` now wraps the whole decision in try/catch (`src/main/request-policy.ts:18-26`), and its doc comment says why. `spellcheck: false` was added (`src/main/window.ts:21-22`) |
| 7. Test mode via `BOOK_READER_E2E=1` | Yes | `test-mode.test.ts` | `testMode` is imported and used in `src/main/index.ts:4,12`. Checked at runtime (see Checks) |
| 8. Commands | Yes | `scripts/lib/pins.test.mjs`, `scripts/lib/test-names.test.mjs` | The logic moved into testable `scripts/lib/` modules, and Vitest now includes `scripts/**/*.test.mjs`. check-pins covers nested `overrides` and `$name` references. check-ac uses a small scanner that strips comments and skipped `describe` blocks |
| 11. CLAUDE.md updated | Yes | n/a | "Left out on purpose" notes for `eslint-plugin-react` and `@vitejs/plugin-react`. The `dev`, `check-pins` and `check-ac` rows were reworded to match the new behavior |

### Findings
1. **check-ac still counts tests that are skipped at runtime or by a conditional modifier** (non-blocking)
   - Where: `scripts/lib/test-names.mjs:86` (`SKIPPED_BLOCK`) and `:106` (`TEST_START`). Also
     `CLAUDE.md:108` ("Skipped … tests don't count")
   - Problem: I confirmed each of these in a scratch copy. They are all reported as covering their AC:
     - (a) `test('F999_AC5_x', async () => { test.skip(cond, 'book missing') })`, a Playwright
       runtime skip in the body
     - (b) `test.describe('g', () => { test.fixme(); test('F999_AC6_x', …) })`, which marks the
       whole group as fixme
     - (c) `describe.skipIf(true)('g', () => { it('F999_AC9_x', …) })` (Vitest; same for
       `describe.runIf`)
     - (d) a `test("F999_…")` that sits inside a string literal

     (d) is contrived. (a) is the realistic one: the real books in `test-fixtures/books/`
     are never committed, so an e2e builder may well write "skip if the book isn't there". That
     AC would then pass check-ac but never run. A static scanner can't fully solve this, and
     the file header already documents its limits. Still, `CLAUDE.md:108` now promises that
     skipped tests don't count, which is a bit stronger than what the script does.
   - Suggested fix: pick one, all small:
     - (1) Make the scanner treat `describe.skipIf`/`runIf` blocks like `describe.skip`. Also
       have it flag (not count) a test whose body or group calls `test.skip(` / `test.fixme(`.
     - (2) Soften the `CLAUDE.md` wording to "statically skipped" and add a rule that AC tests
       must not skip themselves at runtime.
     - (3) Add the e2e run's "skipped" count to the Gate 2 checks.

     This is fine to do when F-001 adds the first real e2e tests.

### Fixed since the previous round
- 1. Request policy can throw inside `onBeforeRequest` (blocking): **fixed**. Checked in Node and
  inside Electron (see Checks). Encoded `\`/`/`, UNC and sibling-prefix URLs are refused without
  throwing or hanging. Unit cases were added for all three, plus a malformed dev server URL.
- 2. check-ac counts `fixme`/`fail` tests (blocking): **fixed**. Only `test`/`it` with `.only`,
  `.serial`, `.concurrent` or `.each` count. `fixme`, `fail`, `fails`, `skip`, `skipIf` and `todo`
  don't, which I confirmed in a scratch copy. A remaining edge case (runtime skips) is new
  non-blocking finding 1.
- 3. Test mode not wired in; e2e honors `ELECTRON_RENDERER_URL`: **fixed**. `testMode` is used in
  `index.ts`, and I checked at runtime that the variable is ignored under `BOOK_READER_E2E=1`.
- 4. `isTestMode` test in the wrong file: **fixed** (moved to `src/main/test-mode.test.ts`).
- 5. Blocked requests aren't recorded: **deferred, accepted**. It is in `docs/backlog.md` →
  Technical, for F-001's plan or F-023.
- 6. Optional hardening: **partly fixed, rest deferred and accepted**. `spellcheck: false` is
  added. The `web-contents-created` guard and the deny-all permission handler are in
  `docs/backlog.md` → Technical.
- 7. CLAUDE.md doesn't record the plugins left out: **fixed** ("Left out on purpose" section, and
  the `npm run dev` row now says it reloads the whole page).
- 8. check-ac edge cases: **fixed** for comments, `describe.skip`/`test.describe.skip`/`fixme`/
  `xdescribe` blocks, `.each` and `.concurrent`, all covered by unit tests. The remaining gaps are
  new finding 1.
- 9. check-pins ignores `overrides`: **fixed** (nested overrides and `$name` references checked,
  with unit tests).

## Round 1 — 2026-11-20
Verdict: CHANGES REQUESTED (2 blocking, 7 non-blocking)

Reviewed: `git diff main...HEAD` on `chore/C-001-scaffold` (commit c76e701), against
`docs/chores/C-001-scaffold.md` (11 requirements), `CLAUDE.md`, `docs/process.md` §5 and the
ui-design skill + `tokens.md`.

### Checks
| Check | Result |
|---|---|
| typecheck | pass (node + web projects, 0 errors) |
| lint | pass (0 problems) |
| unit (`npm test`) | pass (1 file, 6 tests) |
| e2e (`npm run test:e2e`) | pass (1 test: `C001_smoke_windowTitleAndNoConsoleErrors`) |
| check-pins | pass (all 19 dependencies exact) |
| check-ac -- F-000 | exits 1 and lists AC-1 to AC-7 as missing, which is what requirement 10 expects |
| Extra: dev mode | Ran `electron-vite dev --rendererOnly` and launched the built main against it with Playwright: page loads from `http://localhost:5173`, title "Book Reader", toolbar 48 px, Nunito applied, HMR websocket connects, no console errors. A deliberate `fetch('https://example.com/')` was refused by the CSP |
| Extra: lockfile | `package-lock.json` root and installed versions match `package.json`; every `resolved` URL is registry.npmjs.org |
| Extra: built output | `out/renderer` has only local assets (5 Nunito woff2 files, CSS `url(./...)` only); the only URLs in the JS are XML namespaces and React's error-text link |

### AC coverage
Chore: the 11 brief requirements stand in for ACs.

| Req | Implemented | Test(s) | Notes |
|---|---|---|---|
| 1. Project root, existing files kept, no demo content | Yes | n/a | `.gitignore` already covered `node_modules/`, `out/`, `test-results/`, `playwright-report/`, so leaving it untouched is right. No template leftovers |
| 2. Exact versions, no pdfjs/electron-log/electron-builder, `.npmrc` | Yes | check-pins | All stack versions match; react-dom = react 19.3.1; `@tailwindcss/vite` 4.3.5 = tailwindcss. TypeScript 6.0.3 is justified (see deviations) |
| 3. Folder layout + `.gitkeep` | Yes | n/a | All folders from the Architecture block exist. `request-policy.ts` and `test-mode.ts` sit in `src/main/`, which is a reasonable place |
| 4. Security baseline | Mostly | `request-policy.test.ts` (unit) | All four webPreferences, `will-navigate`, deny handler, `Menu.setApplicationMenu(null)` and the exact production CSP are in place. The request block has an unhandled-exception path (finding 1) |
| 5. Design tokens, Tailwind mapping, light default, Nunito once | Yes | n/a | Compared every value against `tokens.md`: all 18 color/shadow/filter tokens × 3 themes match (case only differs), plus type sizes, weights, line heights, radii, the 4 px spacing scale, the 48 px toolbar, motion. `--color-*: initial` removes Tailwind's raw palette, which enforces "tokens only" |
| 6. Minimal UI | Yes | e2e (title, heading) | Measured the toolbar at 48 px in dev; reading area uses `bg-reading-bg`. No theme screenshots, but there's no theme switch yet (comes in F-005) |
| 7. Test mode via `BOOK_READER_E2E=1` | Partly | `isTestMode` unit test | The function exists and is tested, but nothing in main imports it, so the built `out/main/index.js` has no reference to the variable (finding 3) |
| 8. Commands | Yes | ran all | Names match `CLAUDE.md`. check-pins is correct on `^`, `~`, `latest`, `1.x`, `>=`, `npm:` aliases (tested in a scratch copy). check-ac counts tests that never run (finding 2) |
| 9. Smoke tests | Yes | unit: 6 request-policy/test-mode tests; e2e: title + no console errors | The e2e test listens to main and renderer console and `pageerror`, and reloads to catch a full load. It can fail |
| 10. Everything passes; check-ac F-000 reports 7 missing | Yes | see Checks | |
| 11. CLAUDE.md updated | Yes | n/a | TypeScript reason recorded; added packages listed. Omitted plugins aren't explained (finding 7) |

### Builder deviations
| Deviation | Verdict | Why |
|---|---|---|
| TypeScript 6.0.3, not 7.0.2 | Acceptable | Confirmed: `typescript-eslint` 8.73.0 and `@typescript-eslint/parser` peer `typescript >=4.8.4 <6.1.0`. The brief allows this fallback, and it's recorded in `CLAUDE.md` |
| Only `eslint-plugin-react-hooks` for React lint | Acceptable | `eslint-plugin-react` 7.37.5 (latest) has peer `eslint ^9.7`, so it doesn't support ESLint 10. react-hooks 7.1.1 supports `^10.0.0`. TypeScript already checks JSX correctness |
| No `@vitejs/plugin-react` (no Fast Refresh) | Acceptable | Vite/Rolldown builds the TSX without it (the build and dev mode both work). Leaving it out also keeps the dev CSP strict, because its React Refresh preamble is an inline script that `script-src 'self'` would block. Cost: editing a component reloads the whole page instead of keeping state. Should be recorded (finding 7) |
| Added `@types/node`, `@types/react`, `@types/react-dom` | Acceptable | Needed for strict TypeScript (React 19 ships no types). Pinned, and listed in the stack table. `@types/node` 24.x matches Node 24 |
| `vitest.config.mts` in a CommonJS package | Acceptable | Vitest 5 needs an ESM config. Keeping the package CommonJS is the safer choice, because sandboxed preload scripts must be CommonJS |
| Dev uses the production CSP | Acceptable, and better than required | Checked in dev mode: no CSP errors. Vite's client is served from `'self'` and the HMR websocket is allowed by `connect-src 'self'` (same host and port) |

### Findings
1. **Request policy can throw inside the `onBeforeRequest` listener** (blocking)
   - Where: `src/main/request-policy.ts:24-25`, called from `src/main/index.ts:17-19`
   - Problem: `isAllowedRequest` catches errors from `new URL()` but not from `fileURLToPath()`.
     On Windows, `fileURLToPath` throws `ERR_INVALID_FILE_URL_PATH` for any `file:` URL with an
     encoded `\` or `/` (for example `file:///C:/app/out/renderer/a%5C..%5Cmain%5Cindex.js`;
     I confirmed this in Node). `new URL()` accepts that URL, so the throw escapes the listener.
     Then `callback` is never called, so the request hangs. The error also becomes an uncaught
     exception in the main process, which Electron by default shows as an error dialog. I didn't
     reproduce this inside Electron. This is the app's network boundary, and a malformed URL
     should be refused quietly, not crash it. The unit tests don't cover this input.
   - Suggested fix: treat a `file:` URL that can't be turned into a path as not allowed (catch
     and return false). Add unit cases for an encoded backslash, a sibling folder that shares the
     prefix (`out/renderer-evil/x`), and a UNC host (`file://host/share/x`).

2. **check-ac counts tests that never run, or are expected to fail** (blocking)
   - Where: `scripts/check-ac.mjs:48-49` (`TEST_CALL` accepts `.fixme` and `.fail`)
   - Problem: Playwright's `test.fixme` is a skip: the test body never runs. `test.fail` runs
     but passes only when the assertions fail. In a scratch copy, an AC covered only by
     `test.fixme('F999_AC3_...')` or `test.fail('F999_AC4_...')` was reported as covered. The
     comment says skipped tests are excluded, so this contradicts the script's own intent. It
     also contradicts Gate 2 ("at least one automated test" per AC): the one automated
     AC-coverage check could pass with an AC that has no running test.
   - Suggested fix: count only `test`, `it`, `test.only`/`it.only` (and `test.serial` if you
     want it). Treat `fixme`, `fail`, `skip` and `todo` as not covering.

3. **Test mode isn't wired into the main process; e2e still honors `ELECTRON_RENDERER_URL`** (non-blocking)
   - Where: `src/main/test-mode.ts:9`, `src/main/index.ts:6-10`
   - Problem: `testMode` is never imported, so the bundler drops it and the running main
     process never reads `BOOK_READER_E2E` (requirement 7 says main "knows it is under test").
     Separately, `devServerUrl` comes from `ELECTRON_RENDERER_URL` whenever the app isn't
     packaged, and that includes e2e runs (the e2e test passes its whole `process.env`
     through). If that variable is ever set in the shell, e2e would test the dev page and the
     dev request policy instead of the production one.
   - Suggested fix: import `testMode` in `index.ts` and use it, for example to ignore
     `ELECTRON_RENDERER_URL` under test. That meets requirement 7 literally and gives the flag
     a real job.

4. **`isTestMode` test lives in the request-policy test file** (non-blocking)
   - Where: `src/main/request-policy.test.ts:43-49`
   - Problem: `CLAUDE.md` puts unit tests next to the code they test. A `test-mode.test.ts`
     would be found where people look for it.
   - Suggested fix: move the `describe('isTestMode')` block to `src/main/test-mode.test.ts`.

5. **Blocked requests aren't recorded anywhere** (non-blocking; can come with F-001)
   - Where: `src/main/index.ts:17-19`
   - Problem: `CLAUDE.md` says "tests use the same block to prove 'no network calls'", and
     Gate 2 needs "the test run's network block reports nothing". Today a blocked request
     leaves no trace that a test could check, so nothing proves it yet.
   - Suggested fix: in test mode, collect blocked URLs so the F-001 test hook can expose them
     and e2e tests can assert the list is empty.

6. **Optional hardening beyond the baseline** (non-blocking)
   - Where: `src/main/window.ts:18-24`, `src/main/window.ts:39-42`, `src/main/index.ts:12`
   - Problem: the guards are attached only to the window `createMainWindow` makes. Electron's
     security checklist also recommends an app-wide `web-contents-created` guard (it covers any
     future window or webview), a deny-all permission request handler, and `spellcheck: false`.
     I couldn't confirm whether Chromium fetches spellcheck dictionaries on Windows for
     languages the OS checker lacks; turning spellcheck off removes the question.
   - Suggested fix: consider these when F-001 adds real content. This is not required by the
     brief.

7. **CLAUDE.md doesn't record the plugins left out on purpose** (non-blocking)
   - Where: `CLAUDE.md:86` (stack table), `CLAUDE.md:94` (`npm run dev` "hot reload")
   - Problem: a later builder could add `eslint-plugin-react` (breaks on ESLint 10) or
     `@vitejs/plugin-react` (its inline preamble breaks the dev CSP) without knowing why they
     were left out. "Hot reload" also suggests state-keeping Fast Refresh, but edits reload the
     whole page.
   - Suggested fix: add one line each to the stack notes explaining the omission, and say "full
     page reload on change" for `npm run dev`.

8. **check-ac edge cases** (non-blocking)
   - Where: `scripts/check-ac.mjs:49`
   - Problem: a commented-out `// test('F000_AC1_...')` counts as coverage (confirmed in a
     scratch copy), and so does a test inside `describe.skip`/`test.describe.skip`. In the
     other direction, `it.each(...)('F000_AC1_...')` and `test.concurrent(...)` aren't
     recognized, so check-ac would wrongly report those ACs as missing.
   - Suggested fix: strip comments before matching. Decide whether `describe.skip` blocks
     should be excluded. Recognize `.each` and `.concurrent`, or document that AC tests must use
     plain `test`/`it`.

9. **check-pins doesn't look at `overrides`** (non-blocking)
   - Where: `scripts/check-pins.mjs:6`
   - Problem: an `overrides` entry with `^` would slip past hard rule 3. None exist today.
   - Suggested fix: add `overrides` to the sections checked (nested objects included).

### Fixed since the previous round
- None (first round).
