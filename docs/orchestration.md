# Orchestration (main session only)

How the main session runs the agent team. Moved out of `CLAUDE.md` on 2026-11-28 (learner, workflow
maintenance): every agent loads `CLAUDE.md` into every step, and only the main session needs these
rules. The main session reads this file at the start of every session.

## Main-session budget (learner, 2026-11-28)

Measured 2026-10-27 to 11-27: the main session was 34% of all tokens. Each of its steps re-reads its
whole context (about 300k tokens late in a session), and 670 of its 1,929 steps were git look-ups (357),
polls of run output (148) and board writes (121). So:

- **Fresh session at each natural break** (after a gate, a merge wave, or each morning). Before ending,
  update the memory resume list; the next session starts from it. Don't carry a session past one day.
  After each merge: update the resume list and the Build Board in one write each, then tell the learner
  it is a good time for a new session (workflow review 2026-12-25, learner). If a run is going, say what
  opening a new session would do to it.
- **No polling.** A Workflow run and a background agent send a notice when they finish: wait for it.
  Don't read journals or output files mid-run, don't SendMessage an agent for status, and don't use
  Monitor loops to watch a run. Check a run early only when the learner asks.
- **Branch state in one call:** `node scripts/team-status.mjs` (worktrees, branches, ahead/behind
  main, last commits, uncommitted files) instead of separate git commands.
- **Build Board:** one batched `ArtifactData` write per event (a run starts, a merge, a gate, a pause),
  never one write per stage.
- **Models:** fixers, chores and reviews run on Sonnet by default; Opus for the hard tier, and for any
  review of changes to `src/main` or `src/preload` (IPC, saved data, security). An ad-hoc chore agent
  gets Sonnet unless its brief says why it needs Opus.
- **Briefs are short** (learner, 2026-11-28): the task, the facts the agent can't find itself (commits,
  what already ran, what is paused), the checks to run and the report format, plus "follow CLAUDE.md"
  for the rules. Don't repeat CLAUDE.md rules and don't paste file contents an agent can read.

## Who runs what

The learner doesn't start agents by hand. The main session starts them at the right moment, in
order, passes file paths between them, and reports results in plain words. The learner only
steps in at the two gates, or when they ask for a run.

| When this happens | The main session runs |
|---|---|
| A feature spec is drafted or changed | `spec-reviewer` on that spec, then applies nothing: reports findings for the learner to decide |
| The learner accepts review findings | Updates the spec, then `spec-reviewer` again until READY FOR APPROVAL |
| The learner sets a spec to `ready` | `planner` → `tester` (failing AC tests) → `builder` (makes them pass) → `code-reviewer`; loops builder ↔ code-reviewer until no blockers |
| Code review has no blockers | Reports to the learner for the click-through (Gate 2); the learner sets `done` |
| A release's last feature is `done`, or a batch of specs is written | `gap-analyst`; findings go to the learner to decide |
| A bug or idea is reported | `triage` (once it exists) |
| A team's branch is approved (or accepted by the main session), a team starts or retires, work must be paused, or branch state is needed | `git-keeper` (Opus, medium effort; learner 2026-11-27): merges main into the branch, resolves doc-only conflicts by its rules, runs the checks, merges `--no-ff`, rebuilds; creates and retires worktrees safely; WIP commits on pause. It stops on any code or test conflict |
| The learner asks for advice on the app as it is ("advisor run", "walk through the app") | `advisor` (Fable): uses the built app like a reader with quiet Playwright windows and reads no code; it reads the feature list, backlog, click-through list and earlier advice so it doesn't repeat them (learner, 2026-11-26), then writes `docs/reviews/advice-YYYY-MM-DD.md`; the main session drops items already in the backlog or roadmap, the learner picks, and the main session turns them into backlog `→ fast lane` lines or spec drafts |
| The learner wants a new look, a redesign of one part, or an experiment; or a screen with an approved drawing is about to be announced | `ui-designer` (Opus; learner, 2026-12-25: "need a ui designer agent whenever I want a new look or experiment"): pitches 2 or 3 drawn options, or one quick experiment, or compares the built screen with its drawing. It writes only in `docs/design/`. The main session looks at the pictures itself, puts them on the learner's private design canvas and asks which one; after the choice the designer writes the build notes and the `product-owner` turns them into a spec. Nothing is built before the learner has picked |
| The builder of a big screen reports (learner, 2026-12-25) | The main session: while the review runs, take quiet pictures of the built app, look at them beside the drawing and send them to the learner, marked as not reviewed yet. The team doesn't wait for an answer |
| A feature is about to get its spec or start its build | `product-owner` checks whether to split it: only if the parts are each useful alone, two teams can build them without touching the same files, or one part is risky and should be tried first. Otherwise keep it whole: every piece pays for its own plan, tests, review and final runs |

- **`session-analyst` is not part of the workflow.** Run it only when the learner asks to wrap
  up, close or end a session, or asks for progress or time spent.
- **Pace (learner, 2026-11-21): working product first, enhancements later.** Plans stay lean
  (tests for every AC and for error branches that could lose data or weaken security; no
  exhaustive extras). Non-blocking review findings go to `docs/backlog.md` by default, except
  findings about the pipeline's own tools (`scripts/check-*`, `.claude/workflows/`,
  `.advisor/kit/`, Playwright config): the main session fixes those itself before it starts the
  next pipeline run (process report R8, 2026-11-27: the check-ac gap sat 18 h and stopped F-029); a polish
  round happens only for blockers or when the learner asks. Gate 2 reports are short.
- **Build first (learner, 2026-11-21): shipping the app is the goal, not studying the process.**
  Cut any step that doesn't change the result:
  - Models follow the feature's difficulty (workflow arg `tier`):

    | Tier | Planner | Builder | Reviewer | Broken-code spot-check |
    |---|---|---|---|---|
    | hard: F-008, F-019, F-020, F-025, F-018, F-028, F-029 | Opus | Opus | Opus | yes |
    | ordinary: F-006, F-009, F-010, F-011, F-014, F-016, F-027 | Sonnet | Sonnet | Sonnet (Opus when the plan changes src/main or src/preload; 2026-11-28) | yes (learner, 2026-12-21) |
    | simple: F-012, F-013, F-017, F-021, F-022 | Sonnet | Sonnet | Sonnet (same rule) | no |

    Tester, spec-reviewer and drafting of simple specs run on Sonnet. Move a feature up a tier
    when its plan shows a risk.
  - **Process review (learner, 2026-12-25: "yes to recommendations";
    `docs/reviews/process-review-2026-12-25.md`), built into `feature-pipeline.js`:**
    after a test-only change only the specs it can affect run again, once the builder has run them all
    (the merge still runs the related specs and the regression suite); the tester tries the 5 to 8 breaks
    that matter most, in groups, before the first review (ordinary and hard tiers); a blocker that is only a weak test
    closes when its named broken version makes the test fail, without a new review round; a spec
    question that doesn't affect the build goes to the product-owner while the builder works.
    Take the narrow re-run back if two merges fail on something it missed.
    Overnight runs were not approved: ask each time.
  - **Lighter testing (learner, 2026-12-25: "this will be most probably for my personal use. I want to relax
    with test cases which are very rare or those gaps which are fine for me"):** strict for saved data,
    security, normal use, likely mistakes and the regression suite. Rare cases whose worst result is a small
    glitch get no test: planner, tester and reviewer list them in the plan's "Accepted gaps", and the
    product-owner confirms them into `docs/accepted-gaps.md` at Gate 2. A weak test blocks a review only
    when it is about something in the strict list. Existing tests stay, and no test is weakened. A glitch the
    learner meets becomes a fix, with a test if it is worth one. Pipeline args: `planOnly` plans a feature
    while others use the test slot; `builtAlready` starts at the broken-code check.
  - **Speed first (learner, 2026-12-25: "skip breaking feature. it's fine for me"; "pushing this version as
    quickly as possible. QA team will make sure if there are any gaps we have left we'll put that in the
    backlog"):** the broken-code check is off unless `brokenCodeCheck: true`. A weak or missing test blocks a
    review only when it is about saved data or security; every other one is a line in the plan's "Gaps for
    the QA team", which the product-owner copies to the backlog as `→ QA team` at Gate 2. Real bugs, the
    unit tests, the feature's own specs and the regression suite still decide a merge. Plans for the next
    features are made (`planOnly`) while one is being built. The QA lane takes the lines when the learner says so.
  - **No second run without new code (learner, 2026-12-25: "yes make that the rule"):** before a merge, the
    feature's specs and the regression suite run again only when code changed since their last full pass on the
    branch: `git diff --stat <commit that passed> HEAD -- src e2e scripts package.json package-lock.json
    *.config.ts` shows more than new cases in `e2e/regression.json` (each passed 3 times when added). If only
    docs changed, that pass counts: name its commit in the merge message. When main brought in another
    feature's code, both run again. The quick checks (typecheck, lint, unit, pins, suites) always run.
  - **Fix first, then run only what the fix touches (learner, 2026-12-26):** make all the fixes, then run the
    failing tests and the ones that check the changed code, by name (`-g`). If one fails, fix it and run only
    that one again. Nothing that passed since the last code change runs twice. The regression suite runs **once**,
    on the merged branch before the merge; a red test there is fixed and run again with its neighbours, not the
    whole suite. Put this in every builder, fixer and reviewer brief.
  - **Pipeline lessons (learner, 2026-11-22), built into the workflow:** checks run once per change
    (a cheap Sonnet verifier, not a builder re-run, confirms the tester's test fixes; the reviewer
    reads the latest check output and re-runs only to confirm a doubt); packages the plan names are
    installed by the workflow (exact pins, free licence, at least 14 days old), never asked of the
    learner; test-only backlog items go to the backlog fast lane, not into a feature; plans hold one
    test per AC plus data-loss and security branches, no extras; new timing-sensitive e2e tests run
    with `--repeat-each=3`; agents read CLAUDE.md once (workflow review 2026-12-25: 74 of 79 didn't have it); stage
    summaries stay under 150 words.
  - Spec review: one pass. The main session applies fixes that need no decision itself; no
    re-review loop. Only real decisions go to the learner.
  - At most 2 review fix rounds, then the main session decides.
  - **Gate 2 is batched per release (learner, 2026-11-21).** A feature whose review is approved
    merges into `main` at once and is marked `done (review)`; the next feature starts right away.
    **Click-throughs are deferred (learner, 2026-11-21):** releases close after the automated gate
    (full e2e, slow run, gap report) without waiting for the learner. Every feature's click-through
    items go into `docs/click-through.md`; the `advisor` (Fable) works through them module by module
    (learner, 2026-11-27; see "Checking the app"), and anything wrong there becomes a fix.
  - `docs/agent-log.md`: one short entry per release (plus one when an agent does something
    notably wrong), not one per feature.
- **Stop and ask the learner** only at: Gate 1 approval (`ready`), accepting or declining review findings, and anything that would change a decision
  in `ROADMAP.md` or the scope.
- **Product owner (learner, 2026-12-20):** the `product-owner` agent (Fable, `.claude/agents/product-owner.md`) now makes the decisions below: specs from learner requests, Gate 1, spec questions, review findings, backlog order and Gate 2 product acceptance, writing `docs/reviews/po-decisions-<topic>.md`. The rules below still set its limits.
- **Responsibility and advice (learner, 2026-12-20: "the agents need to have responsibility. Even
  making decision it can take the advice of the agents it needs").** Every agent file has a "Your
  responsibility" section naming what it owns. The product-owner owns the business rules (specs,
  kept true after each merge); spec-reviewer their clarity; planner where they live in the code;
  tester their tests; builder code that passes them; code-reviewer that what merges matches them;
  git-keeper that `main` works; gap-analyst release completeness; advisor the reader's experience.
  An agent that needs another's view lists **Advice needed** (`<agent>: <question>`) in its report:
  the main session runs those agents and resumes the asker with the answers (SendMessage). Product
  questions go to the product-owner; only the product-owner asks the learner. After each merge the
  main session runs the product-owner to update older specs the feature changed.
- **Fable reviews for the learner (learner, 2026-11-28: "if I need to review something, let Fable
  handle it").** Where the learner would review or decide (Gate 1 `ready`, spec questions, review
  findings, batch decisions), a Fable agent (model `fable`) decides in the learner's place, guided by
  `docs/product-spec.md`, the ROADMAP decisions and the learner's earlier choices (stable product
  first, local only, lean). It writes `docs/reviews/fable-decisions-<topic>.md` with each decision and
  its reason; the main session applies them and tells the learner in a few lines. Still the learner's:
  new scope the learner didn't ask for, changing a ROADMAP decision (D1-D20), and anything that opens
  visible windows on the laptop (warn first).
- Commit before each agent run.
- **Quiet test output** (saves time and tokens): `npm test -- --reporter=dot` and
  `npm run test:e2e -- <specs> --reporter=dot`; read full output only for a failing test.
- **Measure risks first:** a plan lists risks that could need a learner decision as spike checks;
  the workflow measures them before tests and build, so decisions come before the work.
- **Don't run Prettier.** The repo has no Prettier config; its defaults (double quotes,
  semicolons) rewrite whole files in a foreign style. ESLint (`npm run lint`) is the style check.
- **Teams (learner: two on 2026-11-21, chore C-004; Team C added 2026-11-26).** Each team works in its own git worktree under
  `.claude/worktrees/team-<x>` on its own `feature/F-XXX-*` branch (local only), with
  `node_modules` as a junction to the main folder and `test-fixtures/books` as a real folder of
  hard links to the main books (a junction fails: the app resolves links and refuses paths outside
  the worktree's `test-fixtures`). A feature runs with
  the saved workflow `.claude/workflows/feature-pipeline.js`
  (args `{ feature, worktree, team, tier, skipPlan?, runSpikes?, decisions?, notes? }`): planner → tester → builder ⇄
  code-reviewer, a commit after each stage, stopping at learner decisions, a builder that changed
  tests, or Gate 2. The main session merges `main` into a team branch before Gate 2 and merges
  the branch `--no-ff` after it. **Regression suite and full e2e
  (learner, 2026-12-25):** each feature runs its own and related specs plus the regression suite
  (`npm run test:regression`, `e2e/regression.json`), and before Gate 2 adds one to three of its own
  tests with `npm run regression:add`, which adds a test only after 3 passes in a row. Every merge
  runs `check-suites` and the regression suite on the merged branch. The **full** suite runs only when
  the learner says so, after several features have merged, always as `npm run test:full`: it stops when a
  built feature has no regression case or an AC has no test. A red run: the failing specs name the
  feature; its tester updates or its builder fixes, then those specs run again.
  **One end-to-end run at a time on this PC:** `scripts/e2e-guard.mjs` makes the next run wait, in every
  worktree and copy, and refuses to start without a fresh build. Two workers is the default; the timing
  tests run alone.
  **Several failures (learner, 2026-12-25):** run once and list the failures. One subagent per separate
  cause diagnoses; they fix in parallel only when the files differ. Repeat only the failed tests, then
  run the suite once. Workflow agents can't start subagents, so the pipeline script does this split
  itself. Rare testing work runs in the QA lane (`.claude/workflows/qa-lane.js`), only on the learner's
  word.
  Features that change the same files never run at the same time;
  slow timing and memory e2e runs happen only at the release gate, one team at a time.
- **Backlog fast lane (learner, 2026-11-22):** small backlog items run through
  `.claude/workflows/backlog-lane.js` (args `{ worktree, team, batch, avoid?, maxItems? }`) on a
  `chore/backlog-<batch>` branch, which the main session creates from `main` before the run
  (`git -C <worktree> switch -c chore/backlog-<batch> main`; the lane never switches branches, and
  batch-17 ran on batch-16's branch when this was skipped): one triage, one fixer per group of items that share files (a
  behaviour fix still starts with a failing test; fixers may add tests, never weaken one), one
  verify, one review (Opus only for src/main, src/preload or risky groups; 2026-11-28), at most one fix round. Before verify the batch merges `main` in; a red
  verify goes to a fixer before the review, and a fixer commits a behaviour item's failing
  test before its fix (process report R2, R5). The main session merges approved batches like a
  feature and asks the learner the batch's decisions in one question.
- **Checking the app (learner, 2026-11-27).** (1) After each merged backlog batch, and as part of
  every release gate, the `advisor` (Fable) does a quick reader pass; its new items go to the
  learner as before. (2) Click-throughs are done by the `advisor` in click-through mode, one module
  (a section of `docs/click-through.md`) per run, kept short; failures become fast-lane items.
  From v0.4 the advisor does every gate and click-through check, the packaged exe included; no
  manual learner checks; a check it already passed isn't redone. Packaged-exe checks are one
  advisor run per release, after `npm run package` (visible windows: warn the learner once).
  The advisor kit enforces its screenshot budget (process report R10).
  (3) At most two build teams at once; when a team finishes its
  task while three are running, that team is retired (worktree removed) instead of starting new work.
- **Helpers (learner, 2026-11-27):** agents started by the main session may hand narrow, independent
  pieces to up to 3 Sonnet helpers, who never commit, never run the full e2e suite and never weaken a
  test. Agents inside a workflow can't start any.
- If an agent file in `.claude/agents/` isn't loaded in the current session (the session was
  started outside `book-reader/`), run a general-purpose agent with that file as its exact
  instructions and the agent's `model`.

## Tooling notes (moved from the `CLAUDE.md` commands table)

- `npm run shortcut` is a developer tool now (the reader uses the packaged exe). WScript.Shell expands
  `%VAR%` in the target path and saves only names in the Windows ANSI code page.
- `npm run package`: no download, asar, fuses, icon and version info. Zip `release\win-unpacked` with
  PowerShell `Compress-Archive` to carry it. With the packaged app open, `npm start` builds, then its
  window never appears and the running (older) app opens the request (same `productName`, one lock).
