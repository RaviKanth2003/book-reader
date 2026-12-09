# Chore C-003: Launcher

Status: done 2026-11-21 (review approved in round 2)

## Why
The app only starts with `npm run dev` in a terminal, which also turns on the dev server and its
network allowance while reading. The learner wants to start Book Reader with one command or a
double-click, until the portable exe arrives in F-018 (v0.4).

## Do
1. `npm start`: builds the app (`electron-vite build`) and then launches the built app with
   Electron (`electron .`), with no dev server: `ELECTRON_RENDERER_URL` is not set and
   `BOOK_READER_E2E` is not set. Check in `src/main/index.ts` that this path loads the built
   renderer from files.
2. `npm run launch`: launches the already-built app without rebuilding (fast start). Fails with
   a clear message if `out/` doesn't exist ("Run npm start once first").
3. `npm run shortcut`: a Node script (`scripts/create-shortcut.mjs`) that writes a Windows
   shortcut `Book Reader.lnk` on the current user's desktop. It starts the built app with no
   console window: target `node_modules\electron\dist\electron.exe`, argument the project folder,
   working directory the project folder. Use the Windows Script Host COM object through a
   `powershell.exe -NoProfile -Command` call (built in, free); no new npm dependency. Print the
   path it wrote. Running it twice replaces the shortcut. The script must not run on install or
   from any other script.
4. Update `CLAUDE.md` "Commands" with the three commands.

## Rules
- No new dependencies. CSP and security baseline unchanged. Test-only code stays behind
  `BOOK_READER_E2E=1`.
- Don't run `npm run shortcut` yourself: it writes outside the project. The main session runs it
  after the review, with the learner's approval already given.

## Check
- `npm start` opens the app; while it runs, the main-process request log (or a quick manual
  check) shows no request to a dev-server URL.
- `npm run launch` starts it without a build; with `out/` removed it prints the message.
- A unit test for the shortcut script's pure part (building the PowerShell command and the paths
  from a project folder and a desktop folder, with quoting for spaces like
  `System Design Practise`); the COM call itself is not run in tests.
- `typecheck`, `lint`, `npm test`, and `npm run test:e2e -- e2e/app.spec.ts e2e/test-mode-off.spec.ts`.
