# Code review: C-003 Launcher

## Round 2 — 2026-11-21
Verdict: APPROVED (0 blocking, 1 non-blocking carried to the backlog)

### Checks
| Check | Result |
|---|---|
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass (39 files, 335 tests; +2) |
| e2e | not re-run: only `scripts/lib/shortcut.mjs` and its test changed (`git diff c70d1d5..HEAD`) |
| Scratch-folder COM round trip (not the desktop) | `Bob’s Books`, `x’+’y`, `O'Brien`, `$HOME`, a backtick: written, and target, arguments and working folder read back exactly. `‘` and `‚` also write and read back correctly. Only `‛` fails at `Save()` ("Unable to save shortcut", nothing written). All five characters round-trip exactly as PowerShell string literals |

### Findings
No new findings. The builder's note that `‘ ‚ ‛` folder names make `Save()` fail is only partly right: only `‛` (not in the ANSI code page) fails, loudly. That case belongs to finding 2 below, which stays in the backlog.

### Fixed since the previous round
- 1 `psQuote` typographic quotes: **fixed**. `scripts/lib/shortcut.mjs` doubles `'` and U+2018–U+201B (code points checked in the source, not lookalikes). The new tests in `shortcut.test.mjs` check the exact quoted output, so they fail on the old code. The `x’+’y` breakout no longer changes `$path`.
- 2 WScript.Shell `%VAR%` / non-ANSI limits: still open (non-blocking, backlog).

## Round 1 — 2026-11-21
Verdict: CHANGES REQUESTED (1 blocking, 1 non-blocking)

### Checks
| Check | Result |
|---|---|
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass (39 files, 333 tests) |
| e2e (`e2e/app.spec.ts e2e/test-mode-off.spec.ts`) | pass (2/2) |
| check-pins | pass |
| check-ac | n/a (chore) |
| PowerShell quoting, real COM run into a scratch folder (not the desktop) | spaces, `$VAR`, `$(...)`, backticks, `'`, `; & ^ ()`, `100%`, `é`: written and read back exactly. Typographic apostrophe: **breaks out of the string** (finding 1). `%VAR%`: silently expanded; CJK: COM error (finding 2) |

### Brief coverage
| Item | Implemented | Test(s) | Notes |
|---|---|---|---|
| 1 `npm start` = build + launch, no dev server, no test mode | yes | `launch-env.test.mjs` (3) | `launchEnv` drops `ELECTRON_RENDERER_URL`, `BOOK_READER_E2E`, `ELECTRON_RUN_AS_NODE`, case-insensitively, without changing the input. `src/main/index.ts:23` + `window.ts:37-40`: with no URL, main uses `loadFile` and the request policy has no dev-server allowance. Both are also ignored by main under test mode, so they can't leak in from either side |
| 2 `npm run launch`, clear message without `out/` | yes | (code read) | Checks `out/main/index.js`; message says "Run npm start once first" |
| 3 `npm run shortcut` | yes | `shortcut.test.mjs` (8) | electron.exe target (GUI, no console), quoted project folder as argument, working dir, deletes then recreates only `<desktop>\Book Reader.lnk` (`-LiteralPath`, fixed name, desktop folder asked from Windows). `-NonInteractive` added. Not run on install: no `pre/postinstall`/`prepare` script, nothing else calls it |
| 4 `CLAUDE.md` Commands | yes | — | Three rows added |
| Rules: no new deps, CSP/baseline unchanged | yes | — | `package.json` only gains scripts; `src/` untouched |

### Findings
1. **`psQuote` doesn't escape typographic single quotes, so a folder name can break out of the PowerShell string** (blocking)
   - Where: `scripts/lib/shortcut.mjs:35` (used for every value at lines 48-54)
   - Problem: PowerShell treats `‘ ’ ‚ ‛` (U+2018–U+201B) as single quotes too. `psQuote` only doubles the ASCII `'`, so its comment ("nothing inside is expanded") is false. Tried in a scratch folder: a desktop folder named `x’+’y` made `$path` become `...\xy\Book Reader.lnk`, a different path than the one Node planned, which shows the folder name ran as PowerShell code (it could just as well be a command). A plain `Bob’s Books` folder (the apostrophe Word and phones insert) makes the script fail with a parse error. The risk on this machine is low because the user picks the paths, but this is exactly the quoting guarantee the script depends on, and the fix is small.
   - Suggested fix: in `psQuote`, double each of `'`, U+2018, U+2019, U+201A and U+201B (doubling any of them is a valid escape; checked: a value with all four plus `$` and a backtick round-trips exactly through `powershell.exe -Command`). Add a unit test with `’` in a folder name.

2. **WScript.Shell expands `%VAR%` in the target and can't take non-ANSI characters** (non-blocking, backlog)
   - Where: `scripts/lib/shortcut.mjs:51-54`; `scripts/create-shortcut.mjs:32`
   - Problem: tried in a scratch folder. A project folder containing `%USERNAME%` gives a shortcut whose target is `...\<user>\...`: it points somewhere else with no error, although the `existsSync(plan.targetPath)` check passed for the literal path. A folder with a CJK character fails with "Value does not fall within the expected range" (loud, nothing written). Neither applies to the current paths.
   - Suggested fix: refuse with a clear message when the project path contains `%` or characters outside the ANSI code page, or note the limitation in the script comment. The portable exe (F-018) replaces this anyway.

Notes (no action): the shortcut starts electron.exe with Explorer's environment, so it doesn't strip variables the way `launch.mjs` does. That only matters if someone sets `ELECTRON_RENDERER_URL` or `BOOK_READER_E2E` as a permanent user variable, which nobody does on purpose. `ELECTRON_OVERRIDE_DIST_PATH` could point `npm run launch` at another Electron; that's the electron package's own behavior, which `electron-vite` and Playwright share.
