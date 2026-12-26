export const meta = {
  name: 'feature-pipeline',
  description: 'Book Reader team pipeline: planner, tester, builder and code-reviewer for one ready feature in a team worktree; stops before Gate 2',
  whenToUse: 'A spec is `ready` and a team worktree exists. args: { feature: "F-005", worktree: "<absolute path>", team: "A", tier?: "hard"|"ordinary"|"simple", planOnly?: true, skipPlan?: true, runSpikes?: true, builtAlready?: "results of the checks after the build", brokenCodeCheck?: true (off by default since 2026-12-25), sweepDone?: "result of a broken-code check done outside this run", fullE2E?: true, decisions?: "text", notes?: "text" (builder and planner), testerNotes?: "text", skipTests?: true, sweepScope?: "what the broken-code check covers" }',
  phases: [
    { title: 'Plan', detail: 'planner writes docs/plans/F-XXX-plan.md' },
    { title: 'Spike', detail: 'builder measures risky numbers before tests (only when the plan lists spike checks)' },
    { title: 'Test', detail: 'tester writes failing tests' },
    { title: 'Build', detail: 'builder makes the tests pass' },
    { title: 'Broken-code check', detail: 'tester tries the 5 to 8 breaks that matter most and strengthens the tests that miss them (not for the simple tier)' },
    { title: 'Full e2e', detail: 'the whole e2e suite once on the branch; older tests the feature changed go to the tester' },
    { title: 'Review', detail: 'code-reviewer, then fix rounds until no blockers (max 2); test-only blockers close on proof' },
    { title: 'Regression cases', detail: 'tester adds one to three proven cases to the regression suite' },
  ],
}

// ---- inputs ---------------------------------------------------------------------------------
const A = args || {}
if (!A.feature || !A.worktree) throw new Error('feature-pipeline needs args.feature and args.worktree')
const F = A.feature
const WT = A.worktree
// The main folder holds the shared node_modules; worktrees sit at <main>/.claude/worktrees/team-x.
const MAIN = WT.replace(/[\\/]\.claude[\\/]worktrees[\\/][^\\/]+[\\/]?$/, '')
const TEAM = A.team || '?'
const MAX_FIX_ROUNDS = 2
// Build-first pace (learner, 2026-11-21): the model follows the feature's difficulty. Workflow
// maintenance (learner, 2026-11-28): reviews ran on Opus 64 times out of 81; now only the hard tier
// and plans that change src/main or src/preload (IPC, saved data, security) get an Opus reviewer.
const TIER = A.tier || 'ordinary'
const TIERS = {
  hard: { planner: 'opus', builder: 'opus', reviewer: 'opus', mutationCheck: true },
  // Lesson 2026-11-22: the simple tier (Sonnet builder) was the cheapest and cleanest run (F-021),
  // so ordinary features build on Sonnet too; a plan that shows a risk moves the feature to hard.
  // Learner 2026-12-21: ordinary features get the broken-code spot-check too (check-ac only proves a test name exists).
  ordinary: { planner: 'sonnet', builder: 'sonnet', reviewer: 'sonnet', mutationCheck: true },
  simple: { planner: 'sonnet', builder: 'sonnet', reviewer: 'sonnet', mutationCheck: false },
}
if (!TIERS[TIER]) throw new Error(`unknown tier ${TIER}`)
const M = TIERS[TIER]
// Stages other than the builder commit their own work (saves a commit agent per stage); the
// builder never commits, and a separate commit agent checks its commits touch no test file.
const selfCommit = (message) =>
  ` When you are done, run \`git add -A\` and commit with this exact message (subject, blank line, attribution lines):

` +
  `${message}

${ATTRIBUTION}

Never push; there is no remote.`
const ATTRIBUTION =
  'Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>'

// Every agent works only inside the team's worktree, follows its agent file there, and never
// touches the main folder or another team's worktree.
// Workflow agents can't start subagents (blocked in every run so far), so this script splits work itself: see diagnose().
// Workflow maintenance (learner, 2026-11-28): whole-file reads were two-thirds of what agents pulled
// into their context (about 9k tokens each), and every later step re-reads it.
const READS =
  ' Read only what you need: for a file over about 300 lines, Grep for the part first and Read it with offset and limit; ' +
  "don't Read a file you already read unless it changed."

const WHERE =
  `You are on Book Reader Team ${TEAM}. Work ONLY inside the git worktree \`${WT}\` ` +
  `(run every shell command with that folder as the working directory). Never read from or write to ` +
  `any other folder of the project (other teams work there). \`node_modules\` and \`test-fixtures/books\` ` +
  `in the worktree are shared with the main folder: never modify them. Don't switch branches. ` +
  `Don't open the real books in test-fixtures/books with Read. Another team may run tests on this PC ` +
  `at the same time: report a timing-only failure as such, never weaken a test for it. ` +
  `Run tests quietly to save time and tokens: \`npm test -- --reporter=dot\` and \`npm run test:e2e -- <specs> --reporter=dot\`; ` +
  `look at full output only for a failing test. Never run Prettier (the repo has no Prettier config). ` +
  `Never run \`git stash\` (hard rule 7: the stash is shared by every team; set work aside with a WIP commit). ` +
  `A failure your change can't have caused: report the test name as 'outside my change'; don't prove it. ` +
  `A test run may print that it waits for another run on this PC: let it wait. Start a run that can take over 8 minutes, or that ` +
  `waits, in the background and read its result when it ends. You can't start subagents here (ignore "Helpers" in CLAUDE.md). ` +
  READS

// Learner, 2026-12-25: "this will be most probably for my personal use. I want to relax with test cases which are very
// rare or those gaps which are fine for me". The product-owner confirms the gaps at Gate 2.
const TESTING =
  ' How much to test (learner, 2026-12-25: the app is for one reader, so rare harmless gaps are fine). MUST be tested: anything ' +
  'that could lose or damage books, highlights, notes, reading positions or other saved data; security; the normal use of the ' +
  'feature; mistakes a reader is likely to make. LEAVE OUT rare cases whose worst result is a small glitch that goes away by ' +
  'itself, by repeating the action or by reopening the book. Every AC still has at least one test. List what is left out in the ' +
  "plan's section \"Accepted gaps\", one line each: the case and the worst that can happen. When in doubt whether data is at risk, test it. "

// Process report R4 (2026-11-27): a tester's test fix runs typecheck and lint too (F-027 round 2
// lost a builder run to a lint error in a test), and failures that all name test files go to the tester.
const TESTER_CHECKS = ' Before committing, run `npm run typecheck` and `npm run lint` and fix what they report in files you changed.'
const namesTestFile = (failure) => /(^|[\s'"`(/\\])(e2e[/\\]|test-utils[/\\])|\.test\.(ts|mjs)\b|\.spec\.ts\b/.test(failure)

// Workflow review 2026-12-25: 74 of 79 workflow agents never had CLAUDE.md in their context, because the session starts
// one folder above the project. They are told to read it.
const RULES = `Read \`${WT}\\CLAUDE.md\` once, first (the project rules), unless its text is already in your context. `
const agentFile = (name) =>
  `${RULES}Your exact instructions are in \`${WT}\\.claude\\agents\\${name}.md\`: read that file next and follow it, ` +
  `then do the task.`

// ---- schemas ----------------------------------------------------------------------------------
const PLAN = {
  type: 'object',
  properties: {
    planPath: { type: 'string' },
    steps: { type: 'number' },
    tests: { type: 'number' },
    e2eSpecs: { type: 'array', items: { type: 'string' }, description: 'e2e spec files to run: the feature\'s own plus specs covering code it changes' },
    dependencies: { type: 'array', items: { type: 'string' }, description: 'npm packages the plan adds, as name@exact-version plus (dev) or (prod); empty if none' },
    learnerDecisions: {
      type: 'array',
      description: 'spec problems the learner must decide before testing can start (empty if none)',
      items: { type: 'object', properties: { id: { type: 'string' }, question: { type: 'string' }, proposal: { type: 'string' } }, required: ['question', 'proposal'] },
    },
    spikeChecks: {
      type: 'array',
      description: 'plan risks that could need a learner decision and can be measured in ~15 minutes before tests exist (memory, timing, pixel accuracy, library limits); empty if none',
      items: { type: 'object', properties: { risk: { type: 'string' }, measure: { type: 'string' }, limit: { type: 'string' } }, required: ['risk', 'measure', 'limit'] },
    },
    touchesMain: { type: 'boolean', description: 'true if the plan changes any file under src/main or src/preload' },
    summary: { type: 'string', description: 'plain words, at most 150 words; details belong in the files you wrote' },
  },
  required: ['planPath', 'e2eSpecs', 'learnerDecisions', 'spikeChecks', 'summary'],
}
const TESTS = {
  type: 'object',
  properties: {
    filesChanged: { type: 'array', items: { type: 'string' } },
    newTests: { type: 'number' },
    failingForRightReason: { type: 'boolean' },
    questions: { type: 'array', items: { type: 'string' }, description: 'spec questions whose answer changes neither what the builder builds nor any test result (e.g. a wrong example in the wording); the product-owner answers them while the builder works. A question that could change either goes in problems.' },
    problems: { type: 'array', items: { type: 'string' }, description: 'ONLY problems that stop the builder: the spec contradicts itself or built code, an AC cannot be tested, a learner decision is needed. Extra tests, adjusted old tests and hints for the builder go in summary, not here. Usually empty.' },
    summary: { type: 'string', description: 'plain words, at most 150 words; details belong in the files you wrote' },
  },
  required: ['failingForRightReason', 'problems', 'summary'],
}
const BUILD = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['done', 'stopped'], description: 'stopped = hit a plan risk, a limit it can\'t meet, a spec problem, or a test it believes is wrong' },
    testProblems: { type: 'array', items: { type: 'string' }, description: 'tests the builder believes are wrong, with the reason and a suggested fix' },
    stopReason: { type: 'string' },
    deviations: { type: 'array', items: { type: 'string' } },
    ranAllChecks: { type: 'boolean', description: 'true only if every check and every listed e2e spec ran to the end once, and after a fix the tests it touches ran again (failing tests are fine, unrun ones are not)' },
    checks: { type: 'string', description: 'results of build, typecheck, lint, unit, e2e, check-ac, check-pins' },
    summary: { type: 'string', description: 'plain words, at most 150 words; details belong in the files you wrote' },
  },
  required: ['status', 'testProblems', 'summary'],
}
const REVIEW = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['APPROVED', 'CHANGES_REQUESTED'] },
    blocking: {
      type: 'array',
      items: { type: 'object', properties: { title: { type: 'string' }, detail: { type: 'string' }, needsFailingTest: { type: 'boolean' }, inTestFile: { type: 'boolean', description: 'true when the fix belongs in a test file or test helper (the tester fixes it, never the builder)' }, brokenVersion: { type: 'string', description: 'for a test that is too weak: the exact wrong implementation that passes today (file, line, change). The blocker closes when this version makes the test fail' } }, required: ['title', 'detail', 'needsFailingTest', 'inTestFile'] },
    },
    nonBlocking: { type: 'array', items: { type: 'string' } },
    reviewFile: { type: 'string' },
    summary: { type: 'string', description: 'plain words, at most 150 words; details belong in the files you wrote' },
  },
  required: ['verdict', 'blocking', 'nonBlocking', 'summary'],
}
const COMMIT = {
  type: 'object',
  properties: {
    sha: { type: 'string' },
    testFilesChanged: { type: 'array', items: { type: 'string' }, description: 'test files in this commit (*.test.ts, *.test.mjs, e2e/**, test-utils/**, **/test-support/**)' },
    nothingToCommit: { type: 'boolean' },
  },
  required: ['testFilesChanged'],
}

const VERIFY = {
  type: 'object',
  properties: {
    allPass: { type: 'boolean' },
    failures: { type: 'array', items: { type: 'string' }, description: 'each failing check or test: name and first assertion line' },
    causes: { type: 'array', items: { type: 'string' }, description: 'when there are 2 or more failures: one entry per likely separate cause, naming its failures (same error or same broken part = one cause); else empty' },
    checks: { type: 'string', description: 'one line per check with its result' },
  },
  required: ['allPass', 'failures', 'checks'],
}
// Process review 2026-12-25 (R3, R7; learner: "yes to recommendations").
const SWEEP = {
  type: 'object',
  properties: {
    rules: { type: 'array', items: { type: 'object', properties: { rule: { type: 'string' }, brokenVersion: { type: 'string' }, test: { type: 'string' }, result: { type: 'string', enum: ['caught', 'strengthened', 'not caught'] } }, required: ['rule', 'brokenVersion', 'result'] } },
    filesChanged: { type: 'array', items: { type: 'string' } },
    appFaults: { type: 'array', items: { type: 'string' }, description: 'faults in the app code itself, seen while strengthening a test (empty if none)' },
    summary: { type: 'string', description: 'plain words, at most 150 words' },
  },
  required: ['rules', 'filesChanged', 'appFaults', 'summary'],
}
const RULING = {
  type: 'object',
  properties: { needsLearner: { type: 'boolean' }, decision: { type: 'string', description: 'plain words, at most 100 words' } },
  required: ['needsLearner', 'decision'],
}
const CASES = {
  type: 'object',
  properties: {
    added: { type: 'array', items: { type: 'string' }, description: 'test names added to the regression suite' },
    checkSuitesOk: { type: 'boolean', description: 'true only if `npm run check-suites` ended with OK' },
    problems: { type: 'array', items: { type: 'string' } },
  },
  required: ['added', 'checkSuitesOk', 'problems'],
}
const PROOF = {
  type: 'object',
  properties: {
    allProven: { type: 'boolean', description: 'true only if, for every blocker, the test fails on the broken version and passes on the real code' },
    items: { type: 'array', items: { type: 'string' }, description: 'one line per blocker: broken version, test, how it failed' },
  },
  required: ['allProven', 'items'],
}
const ANSWERS = {
  type: 'object',
  properties: {
    affectsBuild: { type: 'boolean', description: 'true if any answer changes what the builder must build or what a committed test asserts' },
    answers: { type: 'array', items: { type: 'string' } },
  },
  required: ['affectsBuild', 'answers'],
}
const DEPS = {
  type: 'object',
  properties: {
    installed: { type: 'array', items: { type: 'string' } },
    problems: { type: 'array', items: { type: 'string' }, description: 'a package that is not free/open source or has no release at least 14 days old' },
  },
  required: ['installed', 'problems'],
}

// ---- helpers ----------------------------------------------------------------------------------
// The main session's git duties, done by a cheap agent: commit after every stage ("commit before
// each agent run"), report which test files a commit touched (the builder must never change them).
const commit = (message, label, extra = '') =>
  agent(
    `${WHERE}\nIn the worktree: ${extra}run \`git add -A\` and commit with this exact message (two parts: the subject line, ` +
      `a blank line, then the attribution lines):\n\n${message}\n\n${ATTRIBUTION}\n\n` +
      `If there is nothing to commit, say so. Then list the test files in that commit (paths matching *.test.ts, *.test.mjs, ` +
      `e2e/**, test-utils/**, **/test-support/**). Never push; there is no remote. Don't change any file content yourself.`,
    { label, phase: 'Commit', schema: COMMIT, effort: 'low', model: 'sonnet' },
  )

// Lesson 2026-11-22: the same checks ran 4-6 times per feature, and an Opus builder re-ran only to
// confirm the tester's test fixes. A cheap verifier runs the checks once instead; the reviewer gets
// its output and doesn't re-run the suite. (E2E is set after the plan, before any verify call.)
let E2E = ''
// specs: the e2e spec list to run (default: the plan's); '' with full = true runs the whole suite.
const verify = (label, phaseName, specs = E2E, full = false) =>
  agent(
    `${WHERE}\nRun these checks in the worktree and report the results; change no file and don't commit: npm run build, ` +
      `npm run typecheck, npm run lint, \`npm test -- --reporter=dot\`, ` +
      `${full ? '`npm run test:full -- --reporter=dot` (the WHOLE e2e suite: no spec list, and don\'t set BOOK_READER_FULL)' : `\`npm run test:e2e -- ${specs} --reporter=dot\``}, ` +
      `\`npm run check-ac -- ${F}\`, npm run check-pins. allPass only if every one passes. For a failure give its file path ` +
      `(e.g. e2e/<name>.spec.ts or src/.../<name>.test.ts), the test name and its first assertion line; for a lint or ` +
      `typecheck error, the file path; read full output only for failing tests.`,
    { label, phase: phaseName, schema: VERIFY, model: 'sonnet', effort: 'low' },
  )

// Process review R2 (learner, 2026-12-25): after a test-only change the app is the same, so only the specs the change
// can affect run again. The verifier checks that itself and runs every spec if any app file changed.
// since: the subject the last fully checked commit starts with.
const verifyTestEdit = (label, phaseName, since) =>
  agent(
    `${WHERE}\nOnly tests should have changed since the newest commit whose subject starts with "${since}". Check it: ` +
      `\`git diff --name-only <that commit>..HEAD\`. If anything outside tests (*.test.ts, *.test.mjs, e2e/**, test-utils/**, ` +
      `**/test-support/**), docs/** and .claude/** changed, or you can't find that commit, the e2e list is: ${E2E}. Otherwise it is every ` +
      `changed e2e/*.spec.ts plus every e2e/*.spec.ts that imports a changed helper, directly or through another helper (none ` +
      `changed: skip e2e). Run and report; change no file and don't commit: npm run build, npm run typecheck, npm run lint, ` +
      `\`npm test -- --reporter=dot\`, \`npm run test:e2e -- <list> --reporter=dot\`, \`npm run check-ac -- ${F}\`. Say in checks ` +
      `which e2e specs ran and why. allPass only if every one passes. For a failure give its file path, the test name and its ` +
      `first assertion line.`,
    { label, phase: phaseName, schema: VERIFY, model: 'sonnet', effort: 'low' },
  )

// Broken versions are tried in a copy, never in the worktree. The copy links to the shared node_modules, so a careless
// delete would empty it for every team.
const BROKEN_COPY =
  `Try broken versions only in a copy of the worktree in your temp folder (copy tracked files with \`git archive HEAD\`; link ` +
  `node_modules as a junction; make test-fixtures/books a real folder with a hard link per book, because the app refuses books ` +
  `behind a junction), never in the worktree. Run tests there only as \`npm run build && <test command>\`, so a failed build ` +
  `never starts a test. When done, remove the junction first (\`cmd //c rmdir <link>\`), check it is gone, and only then delete the copy: a recursive delete through a junction would ` +
  `empty the shared folder. `

const results = { feature: F, team: TEAM, tier: TIER, worktree: WT }
const done = (status, more) => ({ ...results, status, ...more })

// ---- Plan ---------------------------------------------------------------------------------------
phase('Plan')
let plan
if (A.skipPlan) {
  plan = await agent(
    `${WHERE}\nRead \`docs/plans/${F}-plan.md\` in the worktree and return its e2e spec list (the feature's own specs plus ` +
      `existing specs covering code it changes), its plan path, its dependencies still missing from package.json, touchesMain and a one-line summary. learnerDecisions is empty: they were ` +
      `decided already${A.decisions ? ` (${A.decisions})` : ''}. spikeChecks: ` +
      (A.runSpikes ? `copy the plan's spike checks (risk, measure, limit).` : `empty.`),
    { label: `${F} read plan`, schema: PLAN, effort: 'low', model: 'sonnet' },
  )
} else {
  plan = await agent(
    `${WHERE}\nYou are the \`planner\`. ${agentFile('planner')}\nTask: write \`docs/plans/${F}-plan.md\` for the spec ` +
      `\`docs/features/${F}-*.md\` (status \`ready\`). ${A.notes ? `Notes from the main session: ${A.notes} ` : ''}Read the release doc it belongs to in \`docs/releases/\` and the specs it ` +
      `depends on. Handle or defer every backlog item tagged \`→ ${F}\`; an item that only changes tests or test tooling is ` +
      `deferred: retag it \`→ fast lane\` in docs/backlog.md (lesson: test-only items cost F-018 two review rounds). Keep it ` +
      `lean: one test per AC (both directions or all themes inside that test where CLAUDE.md asks) plus tests for error ` +
      `branches that could lose data or weaken security; no extras.${TESTING}If the spec is unclear or conflicts ` +
      `with built code, list it under "Spec problems" in the plan; put in learnerDecisions only product behaviour, scope or ` +
      `ROADMAP decisions the learner must make (each with your proposal). Packages to install, tooling and who runs what are ` +
      `not learner decisions: list packages in dependencies (exact versions) and the workflow installs them. In spikeChecks list only risks that could force a learner decision and can be measured quickly ` +
      `before tests exist (what to measure, the limit); they run before any test or build work. Docs only: no code; the only ` +
      `command you run is the commit.` +
      selfCommit(`${F}: plan (Team ${TEAM} planner)`),
    { label: `${F} planner`, schema: PLAN, model: M.planner },
  )
  if (plan && plan.learnerDecisions.length) {
    log(`${F}: the plan needs ${plan.learnerDecisions.length} learner decision(s); stopping before tests.`)
    return done('needs-learner-decisions', { plan })
  }
}
if (!plan) return done('failed', { stage: 'plan' })
// planOnly: a head start while another feature still uses the test slot; start again later with skipPlan and runSpikes.
if (A.planOnly) return done('planned', { plan })
E2E = plan.e2eSpecs.join(' ')

// ---- Dependencies: installed by the workflow, not asked of the learner (lesson from F-018) ---------
if (plan.dependencies && plan.dependencies.length) {
  const deps = await agent(
    `${WHERE}\nInstall the npm packages ${F}'s plan names, in the worktree (this one step may add packages to the shared ` +
      `node_modules; never remove or upgrade any): ${plan.dependencies.join(', ')}. Skip a package already in package.json at ` +
      `that exact version. For each: confirm the licence is free/open source and the version was published at least 14 days ` +
      `ago (\`npm view <pkg> time --json\`); if it is younger, use the newest release at least 14 days old and say so in ` +
      `installed. The worktree's node_modules is a junction to the main folder's; a plain npm install in the worktree ` +
      `replaces the junction with a real folder and main loses the package (F-019 lesson). So: (1) in the worktree run ` +
      `\`npm install --save-exact --package-lock-only <pkg>@<version>\` (add --save-dev for tooling and test packages), ` +
      `which changes only package.json and package-lock.json; (2) in the MAIN folder \`${MAIN}\` run ` +
      `\`npm install --no-save <pkg>@<version>\`, which puts it in the shared node_modules without changing main's package ` +
      `files; (3) check the worktree's node_modules is still a junction (\`cmd //c dir /AL\` in the worktree lists it as ` +
      `<JUNCTION>); if not, stop and report it as a problem. Then in the worktree run npm run check-pins and npm run ` +
      `typecheck. Record what was installed in the plan under "Dependencies installed".` +
      selfCommit(`${F}: install dependencies (Team ${TEAM})`),
    { label: `${F} dependencies`, phase: 'Plan', schema: DEPS, model: 'sonnet', effort: 'low' },
  )
  if (!deps) return done('failed', { stage: 'dependencies', plan })
  if (deps.problems.length) return done('needs-main-session', { stage: 'dependencies', plan, deps })
}

// ---- Spike: measure risky numbers before tests and build exist (lesson from F-006 and F-008) ----
const SPIKE = {
  type: 'object',
  properties: {
    results: { type: 'array', items: { type: 'object', properties: { risk: { type: 'string' }, value: { type: 'string' }, limit: { type: 'string' }, pass: { type: 'boolean' }, options: { type: 'string', description: 'if it fails: the choices for the learner, with a recommendation' } }, required: ['risk', 'value', 'limit', 'pass'] } },
    summary: { type: 'string' },
  },
  required: ['results', 'summary'],
}
if ((!A.skipPlan || A.runSpikes) && plan.spikeChecks && plan.spikeChecks.length) {
  phase('Spike')
  const checks = plan.spikeChecks.map((c) => `- ${c.risk}: measure ${c.measure}; limit ${c.limit}`).join('\n')
  const spike = await agent(
    `${WHERE}
You are the \`builder\` doing a quick measuring spike for ${F} before any test or feature code is written. ` +
      `${agentFile('builder')}
Plan \`${plan.planPath}\`. Measure each risk with the smallest prototype or a scratch script ` +
      `(keep scratch files outside the repo, in your temp folder):
${checks}
Report each number against its limit. For a ` +
      `failing one, give the learner's options with a recommendation. Spend at most ~15 minutes. Leave the worktree exactly ` +
      `as you found it (\`git status\` clean); don't commit.`,
    { label: `${F} spike`, phase: 'Spike', schema: SPIKE, model: M.builder },
  )
  if (spike && spike.results.some((r) => !r.pass)) {
    // Workflow review 2026-12-25: F-052's spike stopped for the learner, but the product-owner could settle it.
    const ruling = await agent(
      `${WHERE}\nYou are the \`product-owner\`. ${agentFile('product-owner')}\nThe spike of ${F} missed a limit. Results:\n- ` +
        `${spike.results.map((r) => `${r.risk}: ${r.value} (limit ${r.limit}, ${r.pass ? 'pass' : 'FAIL'})${r.options ? `; options: ${r.options}` : ''}`).join('\n- ')}\n` +
        `Decide it if you may under your instructions: correct the spec \`docs/features/${F}-*.md\`, add a "Spike result" section to ` +
        `\`${plan.planPath}\` with what changes in the plan, and record the decision in docs/reviews/po-decisions-*.md of its release. ` +
        `needsLearner: true when it changes the scope, a ROADMAP decision or a hard rule; then change nothing. Docs only.` +
        selfCommit(`${F}: product-owner decision after the spike`),
      { label: `${F} product-owner spike`, phase: 'Spike', schema: RULING, model: 'fable' },
    )
    if (!ruling || ruling.needsLearner) {
      log(`${F}: the spike result needs a learner decision; stopping before tests.`)
      return done('needs-learner-decisions', { stage: 'spike', plan, spike, ruling })
    }
    log(`${F}: the product-owner settled the spike result: ${ruling.decision}`)
  }
}

// ---- Test ---------------------------------------------------------------------------------------
// Process review R2: when the builder ran everything, the tester and the verifier run only what the test fix can affect.
const affectedSpecs = 'every spec you changed and every spec that imports a helper you changed (`npm run test:e2e -- <those specs> --reporter=dot`)'
// Workflow review 2026-12-25, B (learner): before the build only new and changed specs run; the builder runs all related
// specs afterwards; the regression suite runs once, at the merge (learner, 2026-12-26).
phase('Test')
const tests = A.skipTests || A.builtAlready ? { summary: 'tests already written and committed', problems: [], failingForRightReason: true } : await agent(
  `${WHERE}\nYou are the \`tester\`. ${agentFile('tester')}\nTask: write the failing tests for ${F}. Spec ` +
    `\`docs/features/${F}-*.md\`, plan \`${plan.planPath}\` (section 5 is your work list; write only those tests, no extras).${TESTING}` +
    `${A.decisions ? `Learner decisions already recorded: ${A.decisions}. ` : ''}${A.testerNotes ? `Notes from the main session: ${A.testerNotes} ` : ''}Show each new test fails for the right reason ` +
    `(a feature assertion; for a unit test of a module the plan creates, "Cannot find module" is the right reason too: ` +
    `say so in summary, not in problems — F-031 stopped on this, 2026-11-28). In your summary, next to each AC test, name the one wrong implementation it catches (a few ` +
    `words each; this list may take the summary past 150 words). Change only tests, test helpers and shared test-contract types the plan assigns to you. ` +
    `Run build, typecheck, lint, npm test and ${affectedSpecs}. Don't run the other related specs: the builder runs them all ` +
    `after the build. List in summary every existing spec you expect the feature to change but didn't run.` + selfCommit(`${F}: failing tests (Team ${TEAM} tester)`),
  { label: `${F} tester`, schema: TESTS, model: 'sonnet' },
)
if (!tests) return done('failed', { stage: 'test', plan })
if (tests.problems.length) {
  log(`${F}: the tester reported spec/plan problems; stopping for the main session.`)
  return done('needs-main-session', { stage: 'test', plan, tests })
}

// ---- Build --------------------------------------------------------------------------------------
phase('Build')
// again: a fix round. Learner, 2026-12-26: fix everything first, then run only the tests the fixes touch.
const buildPrompt = (task, again = false) =>
  `${WHERE}\nYou are the \`builder\`. ${agentFile('builder')}\n${task}\n${A.notes ? 'Notes from the tester and main session: ' + A.notes + '\n' : ''}Never change test files (*.test.ts, *.test.mjs, e2e/**, ` +
  `test-utils/**, **/test-support/**); if a test looks wrong, set status "stopped" and list it in testProblems. If you hit a ` +
  `plan risk or a limit you can't meet, stop and report with numbers (never raise a limit, add retries or waits). Run the ` +
  `feature's new timing-sensitive e2e tests with --repeat-each=3; one that fails only sometimes goes in testProblems as flaky. ${again
    ? 'Make all the fixes first, then run only the e2e tests they touch, by name with -g: the failing ones and those that check the code you changed. If one fails, fix it and run only that one again.'
    : `Run \`npm run test:e2e -- ${E2E}\` once; if some fail, fix them all, then run only those and the tests your fix touches, by name with -g.`} ` +
  `Don't run the regression suite: it runs once, at the merge. Never repeat a test that passed since your last change. Also run build, typecheck, lint, npm test, ` +
  `\`npm run check-ac -- ${F}\`, check-pins. Don't commit.`

// Learner, 2026-12-25: several failures with separate causes are diagnosed side by side, one agent per cause. They only
// read (test runs are never overlapped); one owner then fixes with the diagnoses in hand.
const diagnose = async (v, label) => {
  const causes = (v && v.causes) || []
  if (causes.length < 2) return ''
  if (causes.length > 5) log(`${F}: ${causes.length} separate causes; diagnosing the first 5.`)
  const found = await parallel(causes.slice(0, 5).map((cause, i) => () => agent(
    `${WHERE}\n${RULES}Checks of ${F} fail. Diagnose ONE cause, nothing else: ${cause}\nSpec \`docs/features/${F}-*.md\`; changes ` +
      `\`git diff main..HEAD\`. Only read: run no tests or builds, change nothing. In at most 80 words: the cause (file:line), ` +
      `whether the app or the test is wrong according to the spec, and the smallest fix.`,
    { label: `${label} cause ${i + 1}`, phase: 'Build', model: 'sonnet' },
  )))
  const lines = found.filter(Boolean)
  return lines.length ? `\nDiagnoses by other agents (check each before you use it):\n- ${lines.join('\n- ')}\n` : ''
}

const questions = tests.questions || []
// builtAlready: the build is committed and checked; the run starts at the broken-code check.
const [firstBuild, answers] = await parallel([
  () => A.builtAlready ? Promise.resolve({ status: 'done', testProblems: [], summary: 'built in an earlier run', checks: A.builtAlready }) : agent(
    buildPrompt(`Task: implement ${F}. Spec \`docs/features/${F}-*.md\`, plan \`${plan.planPath}\` (steps in order). Make the tester's failing tests pass.`),
    { label: `${F} builder`, phase: 'Build', schema: BUILD, model: M.builder },
  ),
  // Process review R7: a question that doesn't affect the build doesn't stop it; the review waits for the answer.
  () => !questions.length ? Promise.resolve({ affectsBuild: false, answers: [] }) : agent(
    `${WHERE}\nYou are the \`product-owner\`. ${agentFile('product-owner')}\nThe tester of ${F} asks:\n- ${questions.join('\n- ')}\n` +
      `Decide each, correct the spec \`docs/features/${F}-*.md\` and record the decisions in docs/reviews/po-decisions-*.md of its ` +
      `release. The builder is working in this worktree right now: change only those docs, run no tests, and commit only your own ` +
      `files by name (never \`git add -A\`) with the subject "${F}: PO answers during the build" and the line ` +
      `"${ATTRIBUTION}". affectsBuild: true if an answer changes what is built or what a committed test asserts.`,
    { label: `${F} product-owner answers`, phase: 'Build', schema: ANSWERS, model: 'fable' },
  ),
])
let build = firstBuild
if (!build) return done('failed', { stage: 'build', plan, tests })
if (!answers || answers.affectsBuild) {
  await commit(`${F}: build so far (Team ${TEAM} builder)`, `${F} commit build before PO answer`)
  return done('needs-main-session', { stage: 'build', reason: answers ? 'a product-owner answer changes the build' : 'the product-owner questions are unanswered', plan, tests, build, questions, answers })
}

// Tests the builder believes are wrong go to the tester, then the builder retries (up to 2 rounds;
// lesson from F-008 and F-011: tests written before the feature exists often need a fix round).
for (let fixRound = 1; fixRound <= 2 && build && build.status === 'stopped' && build.testProblems.length; fixRound++) {
  const wip = `${F}: build in progress ${fixRound} (Team ${TEAM} builder)`
  const wipCommit = await commit(wip, `${F} commit wip ${fixRound}`)
  const narrow = build.ranAllChecks === true && !!wipCommit && !wipCommit.nothingToCommit
  const testerRuns = narrow ? affectedSpecs : `ALL of \`npm run test:e2e -- ${E2E}\`, not only the tests you changed`
  const recheck = (label) => (narrow ? verifyTestEdit(label, 'Build', wip) : verify(label, 'Build'))
  const fixed = await agent(
    `${WHERE}\nYou are the \`tester\`. ${agentFile('tester')}\nThe builder believes these ${F} tests are wrong:\n- ` +
      `${build.testProblems.join('\n- ')}\nCheck each against the spec. Fix the ones that are really wrong without weakening ` +
      `what they assert; for any that is right, explain why in problems. Change only tests. Before committing, run npm ` +
      `test and ${testerRuns}: a fix must not break another test. ` +
      `Run a changed timing-sensitive test with --repeat-each=3.` + TESTER_CHECKS +
      selfCommit(`${F}: test fixes from the builder's report, round ${fixRound} (Team ${TEAM} tester)`),
    { label: `${F} tester fixes ${fixRound}`, phase: 'Build', schema: TESTS, model: 'sonnet' },
  )
  if (fixed && fixed.problems.length) return done('needs-main-session', { stage: 'build', plan, tests, build, fixed })
  let v = await recheck(`${F} verify ${fixRound}`)
  // R4: when every remaining failure names a test file, the tester fixes it, not the builder (who
  // may not change tests and could only answer "stopped").
  if (v && !v.allPass && v.failures.length && v.failures.every(namesTestFile)) {
    const testFix = await agent(
      `${WHERE}\nYou are the \`tester\`. ${agentFile('tester')}\nAfter your test fixes for ${F}, these checks still fail, all ` +
        `in test files:\n- ${v.failures.join('\n- ')}\n${await diagnose(v, `${F} verify ${fixRound}`)}Fix them without weakening what any test asserts; one that is right ` +
        `(the feature code is wrong) or that you can't explain goes in problems. Change only tests. Before committing, run ` +
        `npm test and ${testerRuns}. Run a changed timing-sensitive test with --repeat-each=3.` +
        TESTER_CHECKS +
        selfCommit(`${F}: test fixes for failing checks, round ${fixRound} (Team ${TEAM} tester)`),
      { label: `${F} tester fixes ${fixRound}b`, phase: 'Build', schema: TESTS, model: 'sonnet' },
    )
    if (testFix && testFix.problems.length) return done('needs-main-session', { stage: 'build', plan, tests, build, fixed, testFix })
    v = await recheck(`${F} verify ${fixRound}b`)
  }
  if (v && v.allPass) {
    build = { ...build, status: 'done', testProblems: [], checks: narrow ? `builder: ${build.checks}. After the test fix: ${v.checks}` : v.checks,
      summary: `${build.summary} (The tester fixed the reported tests; the verifier re-ran every check: all pass.)` }
    break
  }
  build = await agent(buildPrompt(`Task: finish ${F}; the tester fixed the tests you reported. Still failing: ` +
    `${v ? v.failures.join('; ') : 'unknown (verifier failed)'}.${await diagnose(v, `${F} verify ${fixRound}b`)} Make all tests pass.`, true),
    { label: `${F} builder (${fixRound + 1})`, phase: 'Build', schema: BUILD, model: M.builder })
}
if (!build || build.status === 'stopped') {
  await commit(`${F}: build stopped (Team ${TEAM} builder)`, `${F} commit stopped build`)
  return done('needs-main-session', { stage: 'build', plan, tests, build })
}
const built = A.builtAlready ? null : await commit(`${F}: build (Team ${TEAM} builder); status in-review`, `${F} commit build`,
  `first change the spec's front matter line \`status: ready\` to \`status: in-review\` in docs/features/${F}-*.md, then `)
// e2e/regression.json isn't a test: `regression:add` puts a case in it only after 3 passing runs (F-058 stopped here for nothing).
const changedTests = (c) => (c ? c.testFilesChanged.filter((p) => !/regression\.json$/.test(p)) : [])
if (changedTests(built).length) {
  log(`${F}: the builder changed test files: ${built.testFilesChanged.join(', ')}`)
  return done('needs-main-session', { stage: 'build', reason: 'builder changed test files', plan, tests, build, built })
}

// Learner, 2026-12-25: every feature adds its own regression cases, each tested 3 times before it is added. Normally after
// the approval; before a full run, because `test:full` starts only when the feature has a case.
const addCases = () => agent(
  `${WHERE}\nYou are the \`tester\`. ${agentFile('tester')}\nTask: ${F} is built. Pick the one to three of its e2e tests that best ` +
    `show the feature works for the reader (saved data and security first; not a test that depends on tight timing). Add each with ` +
    `\`npm run regression:add -- ${F} <testName> "<what it protects, plain words>"\`: it runs the test 3 times and adds it only when ` +
    `all pass. Then run \`npm run check-suites\`. If a test fails there, don't add it: name it in problems and try another. Change ` +
    `nothing but e2e/regression.json.` + selfCommit(`${F}: regression cases (Team ${TEAM} tester)`),
  { label: `${F} regression cases`, phase: 'Regression cases', schema: CASES, model: 'sonnet' },
)
let cases = null
const casesOk = () => !!cases && cases.added.length > 0 && cases.checkSuitesOk
if (A.fullE2E) {
  cases = await addCases()
  if (!casesOk()) return done('needs-main-session', { stage: 'regression-cases', plan, tests, build, cases })
}

// ---- Full e2e once on the branch (process report R3, learner 2026-11-27) -------------------------
// F-027 silently broke 22 older tests that only the merge's full run found. The whole suite runs
// here, where the tester can update older tests the feature changed; results.fullE2E tells the
// merge brief whether the branch had a full run.
phase('Full e2e')
let lastChecks = build.checks || 'not reported'
// Learner 2026-12-25: the full suite runs only when the learner says so. Pipelines run the plan's e2eSpecs (own + specs
// covering changed code); the regression suite runs once, at the merge. args.fullE2E: true only on the learner's word, for one feature.
const full = !A.fullE2E ? null : await verify(`${F} full e2e`, 'Full e2e', '', true)
if (!A.fullE2E) {
  results.fullE2E = 'not run (only when the learner says so, 2026-12-25)'
} else if (!full) {
  results.fullE2E = 'not run (verifier failed)'
} else if (full.allPass) {
  results.fullE2E = 'pass'
  lastChecks = full.checks
} else {
  const ownSpecs = plan.e2eSpecs.map((s) => s.replace(/\\/g, '/').split('/').pop())
  const outside = full.failures.filter((f) => namesTestFile(f) && !ownSpecs.some((s) => f.replace(/\\/g, '/').includes(s)))
  let updated = null
  if (outside.length) {
    updated = await agent(
      `${WHERE}\nYou are the \`tester\`. ${agentFile('tester')}\nThe whole e2e suite ran on the ${F} branch. These tests ` +
        `outside the feature's own specs fail:\n- ${outside.join('\n- ')}\nThe feature changed what these tests assert; ` +
        `update them to the new behaviour (spec \`docs/features/${F}-*.md\`), never weaker. One you can't explain goes in ` +
        `problems. Change only tests. Before committing, run every spec you changed plus ` +
        `\`npm run test:e2e -- ${E2E}\`; run a changed timing-sensitive test with --repeat-each=3.` + TESTER_CHECKS +
        selfCommit(`${F}: update older tests to the feature's behaviour after the full e2e run (Team ${TEAM} tester)`),
      { label: `${F} tester full e2e`, phase: 'Full e2e', schema: TESTS, model: 'sonnet' },
    )
    if (!updated) return done('failed', { stage: 'full-e2e', plan, tests, build, full })
    if (updated.problems.length) return done('needs-main-session', { stage: 'full-e2e', plan, tests, build, full, updated })
  }
  const changedSpecs = ((updated && updated.filesChanged) || []).filter((p) => /\.spec\.ts$/.test(p) && !E2E.includes(p))
  const after = await verify(`${F} verify after full e2e`, 'Full e2e', [E2E, ...changedSpecs].join(' ').trim())
  if (!after || !after.allPass) {
    results.fullE2E = 'red'
    return done('needs-main-session', { stage: 'full-e2e', plan, tests, build, full, updated, after })
  }
  results.fullE2E = `red first (${full.failures.length} failure(s), ${outside.length} outside the feature's specs); ` +
    `${updated ? 'the tester updated older tests; ' : ''}the feature's specs${changedSpecs.length ? ' and the updated specs' : ''} ` +
    `then passed (the whole suite was not re-run)`
  lastChecks = after.checks
}
log(`${F}: full e2e on the branch: ${results.fullE2E}.`)

// ---- Broken-code check (process review R3, learner 2026-12-25) -------------------------------------
// All 9 blockers of F-045 and F-038 were tests that passed with the feature broken, and they came one round at a time
// because each review sampled other rules. The tester breaks the code before the first review. Learner, 2026-12-25: only the
// breaks that matter most. F-048 took 53 minutes for 36 breaks; F-041 had 77 planned, and its tests missed 2 of about 60 tried.
// Learner, 2026-12-25 (later): "skip breaking feature. it's fine for me" and "pushing this version as quickly as possible. QA team
// will make sure if there are any gaps we have left we'll put that in the backlog". So it runs only with args.brokenCodeCheck.
let sweep = null
const sweepFile = `docs/reviews/broken-code-${F}.md`
if (M.mutationCheck && (A.brokenCodeCheck || A.sweepDone)) {
  phase('Broken-code check')
  sweep = A.sweepDone ? { rules: [], filesChanged: [], appFaults: [], summary: A.sweepDone } : await agent(
    `${WHERE}\nYou are the \`tester\`. ${agentFile('tester')}\nTask: the short broken-code check of ${F}, now that it is built. ` +
      `Choose the 5 to 8 breaks that would hurt the reader most, from the spec \`docs/features/${F}-*.md\`: saved data lost or damaged ` +
      `and security first, then the normal use of the feature. Go over 8 only for saved data. Not chosen: exact looks, wording, timing ` +
      `limits and rare cases. For each, make the smallest change to the app code that breaks it and name the test that should notice (a ` +
      `unit test where one covers it, else one e2e test). Put breaks that DIFFERENT tests should notice, in different code paths, into ` +
      `one build, so that one to three builds are enough, and run only the named tests. A break counts as caught only when its own test ` +
      `fails with the message about its own rule; one that isn't caught is tried once more alone. Breaks only unit tests notice need no ` +
      `build. ${BROKEN_COPY}` +
      `Where a test still passes, strengthen it in the worktree until the broken version fails and the real code passes. ${A.sweepScope ? `Scope of this check, set by the product-owner: ${A.sweepScope} ` : ''}Aim for 15 ` +
      `minutes in all: don't look for more breaks when these are done. A test that measures time gets the SERIAL tag. Change only tests. If ` +
      `the real code breaks a rule, leave the code, list it in appFaults. Write the table (rule, broken version, test, result) to ` +
      `${sweepFile}.` + TESTER_CHECKS + selfCommit(`${F}: broken-code check (Team ${TEAM} tester)`),
    { label: `${F} broken-code check`, phase: 'Broken-code check', schema: SWEEP, model: 'sonnet' },
  )
  if (!sweep) return done('failed', { stage: 'broken-code-check', plan, tests, build })
  if (A.sweepDone || sweep.filesChanged.some(namesTestFile)) {
    const v = await verifyTestEdit(`${F} verify broken-code check`, 'Broken-code check', `${F}: build (Team ${TEAM} builder)`)
    lastChecks = `${lastChecks}. After the broken-code check: ${v ? v.checks : 'verifier failed'}`
  }
  log(`${F}: broken-code check: ${sweep.rules.length} rules, ${sweep.rules.filter((x) => x.result === 'strengthened').length} test(s) strengthened, ${sweep.appFaults.length} app fault(s).`)
}
const sweepNote = !sweep
  ? `no broken-code check ran (speed first). Try at most 2 broken versions yourself, only where saved data or security looks untested. ${BROKEN_COPY}`
  : `the tester already tried the breaks that matter most (table in \`${sweepFile}\`; a rule missing from it is not a finding). Try at most 2 ` +
    `OTHER broken versions yourself, only where saved data, security or normal use looks untested. ${BROKEN_COPY}` +
    `${sweep.appFaults.length ? `App faults the tester reports (judge each): ${sweep.appFaults.join('; ')}. ` : ''}`

// ---- Review loop --------------------------------------------------------------------------------
phase('Review')
let review = null
const rounds = []
for (let round = 1; round <= MAX_FIX_ROUNDS + 1; round++) {
  review = await agent(
    `${WHERE}\nYou are the \`code-reviewer\`. ${agentFile('code-reviewer')}\nTask: round ${round} review of ${F}. Spec ` +
      `\`docs/features/${F}-*.md\`, plan \`${plan.planPath}\`, changes \`git diff main..HEAD\` in the worktree. ` +
      `${round > 1 ? 'Verify the previous round\'s blockers are fixed and add a "Round ' + round + '" section. ' : 'Write docs/reviews/code-review-' + F + '.md. '}` +
      `Check the builder's commits changed no test file, ` +
      `${sweepNote}` +
      `${answers.answers.length ? `Product-owner answers given during the build: ${answers.answers.join('; ')}. ` : ''}` +
      `Read each AC test's assertions.${TESTING}A test that would still pass with the behaviour wrong is a blocker only when it is about ` +
      `saved data or security (give its brokenVersion, and list every one you find now, not one per round). Any other missing or weak test ` +
      `goes as one line in the plan's section "Gaps for the QA team" (add the section), or in "Accepted gaps" when it is rare and harmless; ` +
      `neither is a finding. ` +
      `The checks already ran after the last change: ${lastChecks}. Don't re-run the full suite; run one test or check only ` +
      `to confirm a doubt from the diff (a failing reported check is a blocker). ` +
      `Blocking = a real bug, a risk to saved data or security, normal use that doesn't follow the spec, a hard rule broken, a failing check; keep non-blocking few. For each blocker say whether a failing ` +
      `test should be written first. Never fix code.` +
      selfCommit(`${F}: code review round ${round} (verdict in the subject: APPROVED or CHANGES_REQUESTED)`),
    { label: `${F} review ${round}`, phase: 'Review', schema: REVIEW, model: plan && plan.touchesMain ? 'opus' : M.reviewer },
  )
  if (!review) return done('failed', { stage: 'review', round, plan, tests, build, rounds })
  rounds.push({ round, verdict: review.verdict, blocking: review.blocking.map((b) => b.title) })
  if (review.verdict === 'APPROVED') break
  // Process review R3: blockers that are only about a weak test close when the named broken version makes the test fail.
  // needsFailingTest doesn't matter here: the proof is exactly that failing test (workflow review 2026-12-25, F-047).
  const testOnly = review.blocking.length > 0 && review.blocking.every((b) => b.inTestFile && b.brokenVersion)
  if (round > MAX_FIX_ROUNDS && !testOnly) {
    log(`${F}: still blocked after ${MAX_FIX_ROUNDS} fix rounds; stopping for the main session.`)
    return done('needs-main-session', { stage: 'review', plan, tests, build, review, rounds })
  }

  const list = (items) => items.map((b) => `- ${b.title}: ${b.detail}`).join('\n')
  const blockers = list(review.blocking)
  // A blocker in a test file is the tester's (the builder may never change tests); a blocker that
  // needs a failing test first goes to the tester too, then to the builder.
  const testerItems = review.blocking.filter((b) => b.inTestFile || b.needsFailingTest)
  const builderItems = review.blocking.filter((b) => !b.inTestFile)
  if (testerItems.length) {
    await agent(
      `${WHERE}\nYou are the \`tester\`. ${agentFile('tester')}\nCode review round ${round} of ${F} found these blockers ` +
        `(details in ${review.reviewFile || 'docs/reviews/code-review-' + F + '.md'}):\n${list(testerItems)}\nFor a blocker in a ` +
        `test file, fix the test without weakening what it asserts; a weak test must fail on the broken version the review names (it passes on the current code). For one marked as needing a failing test, write a test that ` +
        `reproduces it and confirm it fails on the current code for the right reason. Change only tests. Run a changed ` +
        `timing-sensitive test with --repeat-each=3.` + TESTER_CHECKS +
        selfCommit(`${F}: test changes for review round ${round} (Team ${TEAM} tester)`),
      { label: `${F} tester round ${round}`, phase: 'Review', schema: TESTS, model: 'sonnet' },
    )
  }
  if (!builderItems.length) {
    const v = await verifyTestEdit(`${F} verify review ${round}`, 'Review', `${F}: code review round ${round}`)
    lastChecks = `${lastChecks}. After the test changes of round ${round}: ${v ? v.checks : 'verifier failed'}`
    if (testOnly && v && v.allPass) {
      const proof = await agent(
        `${WHERE}\nCode review round ${round} of ${F} found only tests that were too weak; the tester has changed them. For each blocker, ` +
          `apply the broken version and run the test:\n${review.blocking.map((b) => `- ${b.title}: ${b.brokenVersion}`).join('\n')}\n` +
          `It is proven only if the test fails on the broken version with the assertion about that rule, and passes on the real code. ` +
          `${BROKEN_COPY}Change no test and no app code. Add a section "Closed on proof, round ${round}" with one line per blocker to ` +
          `${review.reviewFile || 'docs/reviews/code-review-' + F + '.md'}.` + selfCommit(`${F}: review round ${round} blockers checked against broken versions`),
        { label: `${F} proof ${round}`, phase: 'Review', schema: PROOF, model: 'sonnet' },
      )
      if (proof && proof.allProven) {
        rounds.push({ round, verdict: 'APPROVED on proof', blocking: [] })
        review = { ...review, verdict: 'APPROVED', blocking: [], summary: `${review.summary} All blockers were weak tests and closed on proof: ${proof.items.join('; ')}` }
        break
      }
    }
    if (round > MAX_FIX_ROUNDS) return done('needs-main-session', { stage: 'review', reason: 'test blockers not proven closed', plan, tests, build, review, rounds })
    continue
  }
  const fix = await agent(
    buildPrompt(`Task: fix the blockers from code review round ${round} of ${F} (see the review file):\n${list(builderItems)}`, true),
    { label: `${F} builder fix ${round}`, phase: 'Review', schema: BUILD, model: M.builder },
  )
  if (!fix || fix.status === 'stopped') {
    await commit(`${F}: review fix stopped (Team ${TEAM} builder)`, `${F} commit stopped fix ${round}`)
    return done('needs-main-session', { stage: 'review-fix', round, plan, tests, build, review, fix, rounds })
  }
  lastChecks = fix.checks || 'not reported'
  const fixedCommit = await commit(`${F}: review round ${round} fixes (Team ${TEAM} builder)`, `${F} commit fix ${round}`)
  if (changedTests(fixedCommit).length) {
    return done('needs-main-session', { stage: 'review-fix', reason: 'builder changed test files', round, rounds, fixedCommit })
  }
}

// ---- Regression cases ----------------------------------------------------------------------------------------------------
if (!cases) cases = await addCases()
if (!casesOk()) return done('needs-main-session', { stage: 'regression-cases', plan, tests, build, review, rounds, cases })

log(`${F}: approved after ${rounds.length} review round(s); ready for Gate 2.`)
return done('ready-for-gate-2', {
  plan: { planPath: plan.planPath, summary: plan.summary, e2eSpecs: plan.e2eSpecs },
  tests: tests.summary,
  brokenCodeCheck: sweep ? { file: sweepFile, rules: sweep.rules.length, strengthened: sweep.rules.filter((x) => x.result === 'strengthened').map((x) => x.rule), summary: sweep.summary } : 'not run (off by default, learner 2026-12-25)',
  build: { summary: build.summary, deviations: build.deviations || [], checks: build.checks || '' },
  review: { file: review.reviewFile, nonBlocking: review.nonBlocking, summary: review.summary },
  rounds,
  regressionCases: cases,
  acceptedGaps: `proposed in ${plan.planPath}, section "Accepted gaps"; the product-owner confirms them at Gate 2 and moves "Gaps for the QA team" to the backlog`,
})
