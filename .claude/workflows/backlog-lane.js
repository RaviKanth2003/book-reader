export const meta = {
  name: 'backlog-lane',
  description: 'Book Reader backlog fast lane: triage docs/backlog.md, fix one batch of small items group by group in a team worktree, one verify, one review; stops before merge',
  whenToUse: 'Small backlog items, not features. args: { worktree: "<absolute path>", team: "B", batch: "batch-1", avoid?: "areas/files another team is changing", focus?: "text", maxItems?: 15 }',
  phases: [
    { title: 'Triage', detail: 'sort every open item; pick one batch of non-overlapping groups' },
    { title: 'Fix', detail: 'one agent per group: failing test first for behaviour fixes, then the fix' },
    { title: 'Verify', detail: 'merge main in, one cheap check run over the whole batch; if red, one fixer and one re-check' },
    { title: 'Review', detail: 'one review of a green batch (Opus only for src/main, src/preload or risky groups); at most one fix round' },
  ],
}

// Backlog fast lane (learner, 2026-11-22): small items don't need planner → tester → builder ⇄
// reviewer per item. One triage, one agent per group of items that touch the same files, one check
// run, one review per batch. The rules that protect quality stay: a behaviour fix starts with a
// failing test, no test is weakened, the reviewer is Opus, nothing merges without the main session.

const A = args || {}
if (!A.worktree) throw new Error('backlog-lane needs args.worktree')
const WT = A.worktree
const TEAM = A.team || '?'
const BATCH = A.batch || 'batch'
const MAX_ITEMS = A.maxItems || 15
const ATTRIBUTION =
  'Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\n' +
  'Claude-Session: https://claude.ai/code/session_01EBxpUNbmuTGc1fjqa7aoMB'
const selfCommit = (message) =>
  ` When you are done, run \`git add -A\` and commit with this exact message (subject, blank line, attribution lines):\n\n` +
  `${message}\n\n${ATTRIBUTION}\n\nNever push; there is no remote.`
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
  `You are on Book Reader Team ${TEAM}, backlog fast lane ${BATCH}. Work ONLY inside the git worktree \`${WT}\` ` +
  `(run every shell command there). Never read or write any other folder of the project (other teams work there). ` +
  `\`node_modules\` and \`test-fixtures/books\` are shared: never modify them. Don't switch branches. Don't open the real ` +
  `books in test-fixtures/books with Read. CLAUDE.md is already in your context: don't read it again. Another team may run ` +
  `tests on this PC: report a timing-only failure as such, never weaken a test for it. Run tests quietly: ` +
  `\`npm test -- --reporter=dot\`, \`npm run test:e2e -- <specs> --reporter=dot\`. Never run Prettier. Never run \`git stash\` ` +
  `(hard rule 7: the stash is shared by every team; set work aside with a WIP commit). A failure your change can't have ` +
  `caused: report the test name as 'outside my change'; don't prove it. Summaries: plain words, at most 150 words. ` +
  HELPERS +
  READS

// ---- schemas ------------------------------------------------------------------------------------
const TRIAGE = {
  type: 'object',
  properties: {
    counts: { type: 'string', description: 'how many open items per category' },
    groups: {
      type: 'array',
      description: `this batch: at most ${MAX_ITEMS} items in groups whose files don't overlap; behaviour and small fixes first`,
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          items: { type: 'array', items: { type: 'string' }, description: 'each item: the first ~80 characters of its backlog line, exactly as written' },
          kind: { type: 'string', enum: ['behaviour', 'small', 'docs'] },
          files: { type: 'array', items: { type: 'string' } },
          e2eSpecs: { type: 'array', items: { type: 'string' }, description: 'existing e2e specs covering these files (may be empty)' },
          model: { type: 'string', enum: ['sonnet', 'opus'], description: 'opus only for risky code (security, saved data, rendering memory)' },
        },
        required: ['name', 'items', 'kind', 'files', 'e2eSpecs', 'model'],
      },
    },
    decisions: {
      type: 'array',
      description: 'items only the learner can decide (product behaviour, looks, scope)',
      items: { type: 'object', properties: { item: { type: 'string' }, question: { type: 'string' }, options: { type: 'string' }, recommendation: { type: 'string' } }, required: ['item', 'question', 'recommendation'] },
    },
    drop: { type: 'array', items: { type: 'string' }, description: 'items already done or no longer true, with a short reason each' },
    later: { type: 'string', description: 'what stays for later batches and why (one paragraph)' },
  },
  required: ['counts', 'groups', 'decisions', 'drop', 'later'],
}
const FIX = {
  type: 'object',
  properties: {
    done: { type: 'array', items: { type: 'string' }, description: 'items fixed' },
    notDone: { type: 'array', items: { type: 'string' }, description: 'items not fixed, with the reason' },
    testsAdded: { type: 'array', items: { type: 'string' } },
    testsChanged: { type: 'array', items: { type: 'string' }, description: 'existing tests changed, each with why (only when an item changes behaviour or text they assert)' },
    summary: { type: 'string' },
  },
  required: ['done', 'notDone', 'testsAdded', 'testsChanged', 'summary'],
}
const VERIFY = {
  type: 'object',
  properties: {
    allPass: { type: 'boolean' },
    failures: { type: 'array', items: { type: 'string' } },
    checks: { type: 'string', description: 'one line per check with its result' },
  },
  required: ['allPass', 'failures', 'checks'],
}
const REVIEW = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['APPROVED', 'CHANGES_REQUESTED'] },
    blocking: { type: 'array', items: { type: 'object', properties: { group: { type: 'string', description: 'exactly one of the group names listed in the prompt, copied in full' }, title: { type: 'string' }, detail: { type: 'string' } }, required: ['group', 'title', 'detail'] } },
    nonBlocking: { type: 'array', items: { type: 'string' } },
    summary: { type: 'string' },
  },
  required: ['verdict', 'blocking', 'nonBlocking', 'summary'],
}
const MERGE = {
  type: 'object',
  properties: {
    merged: { type: 'boolean', description: 'true when main is now in the branch (also when it already was)' },
    conflicts: { type: 'array', items: { type: 'string' }, description: 'conflicting files (empty if none)' },
    summary: { type: 'string' },
  },
  required: ['merged', 'conflicts', 'summary'],
}

const verify = (specs, label) =>
  agent(
    `${WHERE}\nRun these checks and report the results; change no file, don't commit: npm run build, npm run typecheck, ` +
      `npm run lint, \`npm test -- --reporter=dot\`, ` +
      `${specs.length ? `\`npm run test:e2e -- ${specs.join(' ')} --reporter=dot\`, ` : ''}npm run check-pins. allPass only if ` +
      `every one passes. For a failure give the test name and its first assertion line.`,
    { label, phase: 'Verify', schema: VERIFY, model: 'sonnet', effort: 'low' },
  )

// ---- Triage -------------------------------------------------------------------------------------
phase('Triage')
const triage = await agent(
  `${WHERE}\nRead-only task: triage \`docs/backlog.md\`. Skip items marked done or won't do, and items tagged for a feature ` +
    `not built yet (→ F-013, F-014, F-015, F-016, F-017, F-019, F-020: their planners handle them). For each other item, look at ` +
    `the code it names and sort it: behaviour fix (the app does something wrong today; needs a failing test first), small ` +
    `fix (code or style change existing tests cover), docs (docs or comments only), decision (only the learner can choose: ` +
    `product behaviour, looks, scope), drop (already done or no longer true), later (big, risky, or needs a feature). ` +
    `${A.avoid ? `Another team is changing these areas right now; leave out every item that touches them: ${A.avoid}. ` : ''}` +
    `Items tagged \`→ fast lane\` were decided by the learner or the main session: put them in this batch first (their tag ` +
    `says what to do) unless the tag says to wait. ${A.focus ? `Main session: ${A.focus} ` : ''}` +
    `Leave out items that need a visible app window or the packaged exe. Then pick this batch: at most ${MAX_ITEMS} items, ` +
    `grouped so that items in one group touch the same files and no two groups share a file. Change nothing; don't commit.`,
  { label: `${BATCH} triage`, phase: 'Triage', schema: TRIAGE, model: 'sonnet' },
)
if (!triage) return { status: 'failed', stage: 'triage' }
if (!triage.groups.length) return { status: 'nothing-to-do', triage }
log(`${BATCH}: ${triage.groups.length} group(s), ${triage.groups.reduce((n, g) => n + g.items.length, 0)} item(s); ${triage.decisions.length} decision(s) for the learner.`)

// ---- Fix: one agent per group, in sequence (one worktree, one build folder) ---------------------
phase('Fix')
const fixPrompt = (g, extra) =>
  `${WHERE}\nYou are the fixer for group "${g.name}" (${g.kind}). Backlog items (full text in docs/backlog.md):\n- ` +
  `${g.items.join('\n- ')}\nFiles: ${g.files.join(', ')}.\n` +
  (g.kind === 'behaviour'
    ? `For each item: first write a test that reproduces it (unit test next to the code, or e2e when only the app shows ` +
      `it), run it and confirm it fails for the right reason; commit the failing test alone first (message ` +
      `\`${BATCH}: failing test for <item>\`, with the failing assertion line in the body, plus the attribution lines below); ` +
      `then fix the code; then it passes. A test for a look fix runs in every theme and direction the item names and uses ` +
      `an input only the new code handles (a bar under 1% for a minimum width). `
    : g.kind === 'small'
      ? `Make each change; the existing tests must still pass. Add a test only when nothing covers the changed behaviour. `
      : `Change docs or comments only. `) +
  `Follow the ui-design skill for any UI. Never weaken or delete an existing assertion; change an existing test only when ` +
  `an item changes the behaviour or text it asserts, and list it in testsChanged with why. If an item turns out bigger or ` +
  `riskier than it looks, or needs a learner decision, leave it in notDone with the reason. ${extra || ''}Run typecheck, ` +
  `lint, npm test${g.e2eSpecs.length ? ` and \`npm run test:e2e -- ${g.e2eSpecs.join(' ')}\`` : ''}. In docs/backlog.md ` +
  `prefix each fixed item's text with "(done in ${BATCH})".` +
  selfCommit(`${BATCH}: ${g.name} (Team ${TEAM} fast lane)`)

const fixes = []
for (const g of triage.groups) {
  const r = await agent(fixPrompt(g), { label: `${BATCH} fix: ${g.name}`, phase: 'Fix', schema: FIX, model: g.model })
  fixes.push({ group: g.name, result: r })
}

let checks = null
let review = null
const done = (status, more) => {
  log(`${BATCH}: ${status}.`)
  return {
    status,
    batch: BATCH,
    worktree: WT,
    triage: { counts: triage.counts, decisions: triage.decisions, drop: triage.drop, later: triage.later },
    groups: fixes.map((f) => ({ group: f.group, done: f.result ? f.result.done : [], notDone: f.result ? f.result.notDone : ['agent failed'], testsChanged: f.result ? f.result.testsChanged : [] })),
    checks: checks ? checks.checks : 'not run',
    review: review ? { verdict: review.verdict, blocking: review.blocking, nonBlocking: review.nonBlocking, summary: review.summary } : null,
    ...more,
  }
}

// ---- Verify once over the batch, on top of today's main ------------------------------------------
// Process report R2 (learner, 2026-11-27): catch up with main before the checks, so drift from main
// shows here and not at the merge; a red check gets one fixer, and a branch still red never goes to
// the review.
phase('Verify')
const merge = await agent(
  `${WHERE}\nIn the worktree run \`git merge --no-edit main\` (bring today's main into this batch branch). ` +
    // Learner 2026-11-28 (batch-11 stopped here): docs/backlog.md is edited by nearly every batch.
    `If the only conflicting file is \`docs/backlog.md\`, resolve it by keeping both sides' edits (lines marked done or ` +
    `dropped on either side stay marked; lines added on either side stay), then \`git add docs/backlog.md\` and commit the ` +
    `merge; set merged true and conflicts empty. Any other conflict: run \`git merge --abort\` at once, list the ` +
    `conflicting files in conflicts and set merged false; resolve nothing. Change no other file.`,
  { label: `${BATCH} merge main`, phase: 'Verify', schema: MERGE, model: 'sonnet', effort: 'low' },
)
if (!merge || !merge.merged || merge.conflicts.length) {
  return done('needs-main-session', { stage: 'merge-main', conflicts: merge ? merge.conflicts : ['merge agent failed'], merge: merge ? merge.summary : null })
}
const specs = [...new Set(triage.groups.flatMap((g) => g.e2eSpecs))]
checks = await verify(specs, `${BATCH} verify`)
if (!checks) return done('needs-main-session', { stage: 'verify', reason: 'verifier failed' })
if (!checks.allPass) {
  const redFix = await agent(
    `${WHERE}\nYou are a fixer for backlog ${BATCH}. These checks fail after this batch (main was merged in just before):\n- ` +
      `${checks.failures.join('\n- ')}\nFix the cause. Never weaken or delete an assertion; change a test only when a batch ` +
      `item changed the behaviour or text it asserts, and list it in testsChanged with why. A failure the batch can't have ` +
      `caused: say so in notDone ('outside my change') and stop; don't try to prove it. List each failure you fixed in done. ` +
      `Then run typecheck, lint, npm test and the failing tests again.` +
      selfCommit(`${BATCH}: fix failing checks (Team ${TEAM} fast lane)`),
    { label: `${BATCH} fix red checks`, phase: 'Verify', schema: FIX, model: 'sonnet' },
  )
  if (!redFix || !redFix.done.length) return done('needs-main-session', { stage: 'verify', reason: 'checks red; the fixer fixed nothing', redFix })
  checks = await verify(specs, `${BATCH} verify (after fix)`)
  if (!checks || !checks.allPass) return done('needs-main-session', { stage: 'verify', reason: 'checks still red after one fix; no review spent', redFix })
}

// ---- Review once; at most one fix round -----------------------------------------------------------
phase('Review')
const groupNames = triage.groups.map((g) => `"${g.name}"`).join(', ')
const reviewPrompt = (round) =>
  `${WHERE}\nYou are the \`code-reviewer\` for backlog ${BATCH}, round ${round}. Your instructions: ` +
  `\`${WT}\\.claude\\agents\\code-reviewer.md\` (read it; this is a batch of small backlog fixes, not a feature: there is no ` +
  `spec or plan, the backlog items are the requirements). Changes: \`git diff main..HEAD\`. Groups and items:\n` +
  triage.groups.map((g) => `- ${g.name} (${g.kind}): ${g.items.join(' | ')}`).join('\n') +
  `\nThe group names are: ${groupNames}. For each blocker, copy exactly one of these names in full into \`group\` ` +
  `(the fixer for that group gets it; a shortened name reaches no fixer).` +
  `\nChecks already ran after the last change: ${checks ? checks.checks : 'not run'}. Don't re-run the full suite; run one ` +
  `test only to confirm a doubt. Blocking = an item claimed done but not done, a bug, a broken rule, a weakened or deleted ` +
  `assertion, a behaviour fix without a test that failed first, a failing check. Keep non-blocking few. Write ` +
  `docs/reviews/code-review-${BATCH}.md (add a "Round ${round}" section on round 2). Never fix code.` +
  selfCommit(`${BATCH}: code review round ${round} (verdict in the subject: APPROVED or CHANGES_REQUESTED)`)

// Process report R1: a blocker matches its group by the exact name, by a name that starts with the
// reviewer's text plus a space, or by reviewer text that starts with the name. Blockers that match no
// group go to one extra fixer; a fix round in which no fixer ran stops at once.
const matchesGroup = (g, b) => {
  const bg = (b.group || '').trim()
  return bg !== '' && (g.name === bg || g.name.startsWith(bg + ' ') || bg.startsWith(g.name))
}
const blockerLine = (b) => `- ${b.title}: ${b.detail}`
// Workflow maintenance (learner, 2026-11-28): Sonnet reviews by default; Opus only when the batch
// touches the main process or preload (IPC, saved data, security) or a group was triaged as risky.
const REVIEW_MODEL = triage.groups.some(
  (g) => g.model === 'opus' || g.files.some((f) => /(^|[\\/])src[\\/](main|preload)[\\/]/.test(f)),
)
  ? 'opus'
  : 'sonnet'
review = await agent(reviewPrompt(1), { label: `${BATCH} review 1`, phase: 'Review', schema: REVIEW, model: REVIEW_MODEL })
if (review && review.verdict !== 'APPROVED') {
  const matched = new Set()
  let fixersRun = 0
  for (const g of triage.groups) {
    const items = review.blocking.filter((b) => matchesGroup(g, b))
    if (!items.length) continue
    items.forEach((b) => matched.add(b))
    await agent(
      fixPrompt(g, `Code review round 1 found these blockers; fix them (details in docs/reviews/code-review-${BATCH}.md):\n` +
        items.map(blockerLine).join('\n') + '\n'),
      { label: `${BATCH} fix round: ${g.name}`, phase: 'Review', schema: FIX, model: g.model },
    )
    fixersRun++
  }
  const unmatched = review.blocking.filter((b) => !matched.has(b))
  if (unmatched.length) {
    await agent(
      `${WHERE}\nYou are a fixer for backlog ${BATCH}. Code review round 1 found these blockers that name no group of the ` +
        `batch (details in docs/reviews/code-review-${BATCH}.md):\n` +
        unmatched.map((b) => `- [group "${b.group || ''}"] ${b.title}: ${b.detail}`).join('\n') +
        `\nThe batch's groups and items:\n` +
        triage.groups.map((g) => `- ${g.name} (${g.kind}; files ${g.files.join(', ')}): ${g.items.join(' | ')}`).join('\n') +
        `\nFix each blocker. A behaviour bug starts with a test that fails for the right reason (commit it alone first). Never ` +
        `weaken or delete an existing assertion; change a test only when an item changes the behaviour or text it asserts, ` +
        `and list it in testsChanged with why. Follow the ui-design skill for any UI. One that needs a learner decision or ` +
        `is bigger than it looks goes in notDone with the reason. Run typecheck, lint, npm test and the e2e specs covering ` +
        `the files you changed.` +
        selfCommit(`${BATCH}: review round 1 fixes outside the groups (Team ${TEAM} fast lane)`),
      { label: `${BATCH} fix round: other blockers`, phase: 'Review', schema: FIX, model: 'sonnet' },
    )
    fixersRun++
  }
  if (!fixersRun) return done('needs-main-session', { stage: 'review', reason: 'changes requested but no fixer ran' })
  checks = await verify(specs, `${BATCH} verify 2`)
  if (!checks || !checks.allPass) return done('needs-main-session', { stage: 'review-fix', reason: 'checks red after the fix round; no second review spent' })
  review = await agent(reviewPrompt(2), { label: `${BATCH} review 2`, phase: 'Review', schema: REVIEW, model: REVIEW_MODEL })
}

return done(review && review.verdict === 'APPROVED' ? 'ready-to-merge' : 'needs-main-session')
