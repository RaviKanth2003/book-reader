export const meta = {
  name: 'feature-pipeline',
  description: 'Book Reader team pipeline: planner, tester, builder and code-reviewer for one ready feature in a team worktree; stops before Gate 2',
  whenToUse: 'A spec is `ready` and a team worktree exists. args: { feature: "F-005", worktree: "<absolute path>", team: "A", tier?: "hard"|"ordinary"|"simple", skipPlan?: true, runSpikes?: true, fullE2E?: true, decisions?: "text", notes?: "text" }',
  phases: [
    { title: 'Plan', detail: 'planner writes docs/plans/F-XXX-plan.md' },
    { title: 'Spike', detail: 'builder measures risky numbers before tests (only when the plan lists spike checks)' },
    { title: 'Test', detail: 'tester writes failing tests' },
    { title: 'Build', detail: 'builder makes the tests pass' },
    { title: 'Full e2e', detail: 'the whole e2e suite once on the branch; older tests the feature changed go to the tester' },
    { title: 'Review', detail: 'code-reviewer, then fix rounds until no blockers (max 2)' },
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
  'Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\n' +
  'Claude-Session: https://claude.ai/code/session_01EBxpUNbmuTGc1fjqa7aoMB'

// Every agent works only inside the team's worktree, follows its agent file there, and never
// touches the main folder or another team's worktree.
// Helpers (learner, 2026-11-27): an agent may hand narrow, independent pieces to up to 3 Sonnet
// subagents; it keeps the plan, the decisions, every commit and the report.
const HELPERS =
  'You may use up to 3 helper subagents (Agent tool, model "sonnet") for narrow, independent pieces ' +
  '(exact files each, no overlap between helpers). They are helpers, not owners: you keep the plan, the decisions, ' +
  'every commit and your report, and you review their changes before you commit. Tell each helper: work only in this ' +
  'worktree, never commit, never run git stash, never run the full e2e suite, never weaken a test. ' +
  // Workflow maintenance (learner, 2026-11-28): test output and logs stay out of the owner's context.
  'When a test run fails and the cause is not obvious from the dot output, give the "run these specs, find why they fail" ' +
  'loop to one helper and ask it for only the failing test names, the first error lines and the likely cause.'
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
  HELPERS +
  READS

// Process report R4 (2026-11-27): a tester's test fix runs typecheck and lint too (F-027 round 2
// lost a builder run to a lint error in a test), and failures that all name test files go to the tester.
const TESTER_CHECKS = ' Before committing, run `npm run typecheck` and `npm run lint` and fix what they report in files you changed.'
const namesTestFile = (failure) => /(^|[\s'"`(/\\])(e2e[/\\]|test-utils[/\\])|\.test\.(ts|mjs)\b|\.spec\.ts\b/.test(failure)

const agentFile = (name) =>
  `Your exact instructions are in \`${WT}\\.claude\\agents\\${name}.md\`: read that file first and follow it, ` +
  `then do the task. CLAUDE.md is already in your context: don't read it again.`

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
      items: { type: 'object', properties: { title: { type: 'string' }, detail: { type: 'string' }, needsFailingTest: { type: 'boolean' }, inTestFile: { type: 'boolean', description: 'true when the fix belongs in a test file or test helper (the tester fixes it, never the builder)' } }, required: ['title', 'detail', 'needsFailingTest', 'inTestFile'] },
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
    checks: { type: 'string', description: 'one line per check with its result' },
  },
  required: ['allPass', 'failures', 'checks'],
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
      `${full ? '`npm run test:e2e -- --reporter=dot` (the WHOLE e2e suite: no spec list, and don\'t set BOOK_READER_FULL)' : `\`npm run test:e2e -- ${specs} --reporter=dot\``}, ` +
      `\`npm run check-ac -- ${F}\`, npm run check-pins. allPass only if every one passes. For a failure give its file path ` +
      `(e.g. e2e/<name>.spec.ts or src/.../<name>.test.ts), the test name and its first assertion line; for a lint or ` +
      `typecheck error, the file path; read full output only for failing tests.`,
    { label, phase: phaseName, schema: VERIFY, model: 'sonnet', effort: 'low' },
  )

const results = { feature: F, team: TEAM, tier: TIER, worktree: WT }
const done = (status, more) => ({ ...results, status, ...more })

// ---- Plan ---------------------------------------------------------------------------------------
phase('Plan')
let plan
if (A.skipPlan) {
  plan = await agent(
    `${WHERE}\nRead \`docs/plans/${F}-plan.md\` in the worktree and return its e2e spec list (the feature's own specs plus ` +
      `existing specs covering code it changes), its plan path and a one-line summary. learnerDecisions is empty: they were ` +
      `decided already${A.decisions ? ` (${A.decisions})` : ''}. spikeChecks: ` +
      (A.runSpikes ? `copy the plan's spike checks (risk, measure, limit).` : `empty.`),
    { label: `${F} read plan`, schema: PLAN, effort: 'low', model: 'sonnet' },
  )
} else {
  plan = await agent(
    `${WHERE}\nYou are the \`planner\`. ${agentFile('planner')}\nTask: write \`docs/plans/${F}-plan.md\` for the spec ` +
      `\`docs/features/${F}-*.md\` (status \`ready\`). Read the release doc it belongs to in \`docs/releases/\` and the specs it ` +
      `depends on. Handle or defer every backlog item tagged \`→ ${F}\`; an item that only changes tests or test tooling is ` +
      `deferred: retag it \`→ fast lane\` in docs/backlog.md (lesson: test-only items cost F-018 two review rounds). Keep it ` +
      `lean: one test per AC (both directions or all themes inside that test where CLAUDE.md asks) plus tests for error ` +
      `branches that could lose data or weaken security; no extras. If the spec is unclear or conflicts ` +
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
    log(`${F}: the spike found a limit that needs a learner decision; stopping before tests.`)
    return done('needs-learner-decisions', { stage: 'spike', plan, spike })
  }
}

// ---- Test ---------------------------------------------------------------------------------------
phase('Test')
const tests = A.skipTests ? { summary: 'tests already written and committed', problems: [], failingForRightReason: true } : await agent(
  `${WHERE}\nYou are the \`tester\`. ${agentFile('tester')}\nTask: write the failing tests for ${F}. Spec ` +
    `\`docs/features/${F}-*.md\`, plan \`${plan.planPath}\` (section 5 is your work list; write only those tests, no extras)` +
    `${A.decisions ? `. Learner decisions already recorded: ${A.decisions}` : ''}. Show each new test fails for the right reason ` +
    `(a feature assertion; for a unit test of a module the plan creates, "Cannot find module" is the right reason too: ` +
    `say so in summary, not in problems — F-031 stopped on this, 2026-11-28). In your summary, next to each AC test, name the one wrong implementation it catches (a few ` +
    `words each; this list may take the summary past 150 words). Change only tests, test helpers and shared test-contract types the plan assigns to you. ` +
    `Run build, typecheck, lint, npm test and \`npm run test:e2e -- ${E2E}\`.` + selfCommit(`${F}: failing tests (Team ${TEAM} tester)`),
  { label: `${F} tester`, schema: TESTS, model: 'sonnet' },
)
if (!tests) return done('failed', { stage: 'test', plan })
if (tests.problems.length) {
  log(`${F}: the tester reported spec/plan problems; stopping for the main session.`)
  return done('needs-main-session', { stage: 'test', plan, tests })
}

// ---- Build --------------------------------------------------------------------------------------
phase('Build')
const buildPrompt = (task) =>
  `${WHERE}\nYou are the \`builder\`. ${agentFile('builder')}\n${task}\n${A.notes ? 'Notes from the tester and main session: ' + A.notes + '\n' : ''}Never change test files (*.test.ts, *.test.mjs, e2e/**, ` +
  `test-utils/**, **/test-support/**); if a test looks wrong, set status "stopped" and list it in testProblems. If you hit a ` +
  `plan risk or a limit you can't meet, stop and report with numbers (never raise a limit, add retries or waits). Run the ` +
  `feature's new timing-sensitive e2e tests with --repeat-each=3; one that fails only sometimes goes in testProblems as flaky. Run build, ` +
  `typecheck, lint, npm test, \`npm run test:e2e -- ${E2E}\`, \`npm run check-ac -- ${F}\`, check-pins. Don't commit.`

let build = await agent(
  buildPrompt(`Task: implement ${F}. Spec \`docs/features/${F}-*.md\`, plan \`${plan.planPath}\` (steps in order). Make the tester's failing tests pass.`),
  { label: `${F} builder`, phase: 'Build', schema: BUILD, model: M.builder },
)
if (!build) return done('failed', { stage: 'build', plan, tests })

// Tests the builder believes are wrong go to the tester, then the builder retries (up to 2 rounds;
// lesson from F-008 and F-011: tests written before the feature exists often need a fix round).
for (let fixRound = 1; fixRound <= 2 && build && build.status === 'stopped' && build.testProblems.length; fixRound++) {
  await commit(`${F}: build in progress (Team ${TEAM} builder)`, `${F} commit wip ${fixRound}`)
  const fixed = await agent(
    `${WHERE}\nYou are the \`tester\`. ${agentFile('tester')}\nThe builder believes these ${F} tests are wrong:\n- ` +
      `${build.testProblems.join('\n- ')}\nCheck each against the spec. Fix the ones that are really wrong without weakening ` +
      `what they assert; for any that is right, explain why in problems. Change only tests. Before committing, run npm ` +
      `test and ALL of \`npm run test:e2e -- ${E2E}\`, not only the tests you changed: a fix must not break another test. ` +
      `Run a changed timing-sensitive test with --repeat-each=3.` + TESTER_CHECKS +
      selfCommit(`${F}: test fixes from the builder's report, round ${fixRound} (Team ${TEAM} tester)`),
    { label: `${F} tester fixes ${fixRound}`, phase: 'Build', schema: TESTS, model: 'sonnet' },
  )
  if (fixed && fixed.problems.length) return done('needs-main-session', { stage: 'build', plan, tests, build, fixed })
  let v = await verify(`${F} verify ${fixRound}`, 'Build')
  // R4: when every remaining failure names a test file, the tester fixes it, not the builder (who
  // may not change tests and could only answer "stopped").
  if (v && !v.allPass && v.failures.length && v.failures.every(namesTestFile)) {
    const testFix = await agent(
      `${WHERE}\nYou are the \`tester\`. ${agentFile('tester')}\nAfter your test fixes for ${F}, these checks still fail, all ` +
        `in test files:\n- ${v.failures.join('\n- ')}\nFix them without weakening what any test asserts; one that is right ` +
        `(the feature code is wrong) or that you can't explain goes in problems. Change only tests. Before committing, run ` +
        `npm test and ALL of \`npm run test:e2e -- ${E2E}\`. Run a changed timing-sensitive test with --repeat-each=3.` +
        TESTER_CHECKS +
        selfCommit(`${F}: test fixes for failing checks, round ${fixRound} (Team ${TEAM} tester)`),
      { label: `${F} tester fixes ${fixRound}b`, phase: 'Build', schema: TESTS, model: 'sonnet' },
    )
    if (testFix && testFix.problems.length) return done('needs-main-session', { stage: 'build', plan, tests, build, fixed, testFix })
    v = await verify(`${F} verify ${fixRound}b`, 'Build')
  }
  if (v && v.allPass) {
    build = { ...build, status: 'done', testProblems: [], checks: v.checks,
      summary: `${build.summary} (The tester fixed the reported tests; the verifier re-ran every check: all pass.)` }
    break
  }
  build = await agent(buildPrompt(`Task: finish ${F}; the tester fixed the tests you reported. Still failing: ` +
    `${v ? v.failures.join('; ') : 'unknown (verifier failed)'}. Make all tests pass.`),
    { label: `${F} builder (${fixRound + 1})`, phase: 'Build', schema: BUILD, model: M.builder })
}
if (!build || build.status === 'stopped') {
  await commit(`${F}: build stopped (Team ${TEAM} builder)`, `${F} commit stopped build`)
  return done('needs-main-session', { stage: 'build', plan, tests, build })
}
const built = await commit(`${F}: build (Team ${TEAM} builder); status in-review`, `${F} commit build`,
  `first change the spec's front matter line \`status: ready\` to \`status: in-review\` in docs/features/${F}-*.md, then `)
if (built && built.testFilesChanged.length) {
  log(`${F}: the builder changed test files: ${built.testFilesChanged.join(', ')}`)
  return done('needs-main-session', { stage: 'build', reason: 'builder changed test files', plan, tests, build, built })
}

// ---- Full e2e once on the branch (process report R3, learner 2026-11-27) -------------------------
// F-027 silently broke 22 older tests that only the merge's full run found. The whole suite runs
// here, where the tester can update older tests the feature changed; results.fullE2E tells the
// merge brief whether the branch had a full run.
phase('Full e2e')
let lastChecks = build.checks || 'not reported'
// Learner 2026-12-21 (option 1): the full suite runs once per merge wave on the wave's last branch, not in each
// pipeline (30 min a run). Pipelines run the plan's e2eSpecs (own + specs covering changed code). args.fullE2E: true
// brings the branch run back for one feature.
const full = !A.fullE2E ? null : await verify(`${F} full e2e`, 'Full e2e', '', true)
if (!A.fullE2E) {
  results.fullE2E = 'not run on the branch (runs once per merge wave, learner 2026-12-21)'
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
      `${M.mutationCheck ? 'spot-check that key tests fail for the right reason against broken code in a temp copy outside the repo, ' : 'skip the broken-code spot-check (simple tier), '}` +
      `read each AC test's assertions and say for any that would still pass with the behaviour wrong (a blocker), ` +
      `The checks already ran after the last change: ${lastChecks}. Don't re-run the full suite; run one test or check only ` +
      `to confirm a doubt from the diff (a failing reported check is a blocker). ` +
      `Blocking = spec not met, bug, rule broken, failing check; keep non-blocking few. For each blocker say whether a failing ` +
      `test should be written first. Never fix code.` +
      selfCommit(`${F}: code review round ${round} (verdict in the subject: APPROVED or CHANGES_REQUESTED)`),
    { label: `${F} review ${round}`, phase: 'Review', schema: REVIEW, model: plan && plan.touchesMain ? 'opus' : M.reviewer },
  )
  if (!review) return done('failed', { stage: 'review', round, plan, tests, build, rounds })
  rounds.push({ round, verdict: review.verdict, blocking: review.blocking.map((b) => b.title) })
  if (review.verdict === 'APPROVED') break
  if (round > MAX_FIX_ROUNDS) {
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
        `test file, fix the test without weakening what it asserts. For one marked as needing a failing test, write a test that ` +
        `reproduces it and confirm it fails on the current code for the right reason. Change only tests. Run a changed ` +
        `timing-sensitive test with --repeat-each=3.` + TESTER_CHECKS +
        selfCommit(`${F}: test changes for review round ${round} (Team ${TEAM} tester)`),
      { label: `${F} tester round ${round}`, phase: 'Review', schema: TESTS, model: 'sonnet' },
    )
  }
  if (!builderItems.length) {
    const v = await verify(`${F} verify review ${round}`, 'Review')
    lastChecks = v ? v.checks : 'verifier failed'
    continue
  }
  const fix = await agent(
    buildPrompt(`Task: fix the blockers from code review round ${round} of ${F} (see the review file):\n${list(builderItems)}`),
    { label: `${F} builder fix ${round}`, phase: 'Review', schema: BUILD, model: M.builder },
  )
  if (!fix || fix.status === 'stopped') {
    await commit(`${F}: review fix stopped (Team ${TEAM} builder)`, `${F} commit stopped fix ${round}`)
    return done('needs-main-session', { stage: 'review-fix', round, plan, tests, build, review, fix, rounds })
  }
  lastChecks = fix.checks || 'not reported'
  const fixedCommit = await commit(`${F}: review round ${round} fixes (Team ${TEAM} builder)`, `${F} commit fix ${round}`)
  if (fixedCommit && fixedCommit.testFilesChanged.length) {
    return done('needs-main-session', { stage: 'review-fix', reason: 'builder changed test files', round, rounds, fixedCommit })
  }
}

log(`${F}: approved after ${rounds.length} review round(s); ready for the learner's Gate 2.`)
return done('ready-for-gate-2', {
  plan: { planPath: plan.planPath, summary: plan.summary, e2eSpecs: plan.e2eSpecs },
  tests: tests.summary,
  build: { summary: build.summary, deviations: build.deviations || [], checks: build.checks || '' },
  review: { file: review.reviewFile, nonBlocking: review.nonBlocking, summary: review.summary },
  rounds,
})
