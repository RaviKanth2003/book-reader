export const meta = {
  name: 'qa-lane',
  description: 'Book Reader QA lane: the QA agents measure the tests, improve them, and prove nothing was lost; stops before merge. Rare: only when the learner asks for better or faster testing',
  whenToUse: 'Only when the learner asks to improve verification or testing itself; never for a feature or a backlog batch. args: { worktree: "<absolute path>", team: "QA", name: "regression-suite", goal: "text", approved?: ["learner decisions already accepted"], notes?: "text", mayRunFullE2E?: false }',
  phases: [
    { title: 'Analyse', detail: 'qa-analyst measures and proposes; removals and looser limits wait for the learner' },
    { title: 'Improve', detail: 'qa-engineer makes the proposals that need no decision' },
    { title: 'Prove', detail: 'qa-analyst re-measures and breaks the app in a copy; at most two fix rounds, the second rechecks only its blockers' },
    { title: 'Review', detail: 'code-reviewer reads the diff once; at most two fix rounds, the second rechecks only its blockers' },
  ],
}

// QA lane (learner, 2026-12-25): for the rare times when testing itself needs work. The agent that
// makes a change never judges it, and no test is removed or loosened without the learner's yes.

const A = args || {}
for (const key of ['worktree', 'name', 'goal']) if (!A[key]) throw new Error(`qa-lane needs args.${key}`)
const WT = A.worktree
const NAME = A.name
const APPROVED = A.approved || []
const REPORT = `docs/reviews/qa-${NAME}.md`
const ATTRIBUTION = 'Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>'
const selfCommit = (message) =>
  ` When you are done, run \`git add -A\` and commit with this exact message (subject, blank line, attribution line):\n\n` +
  `${message}\n\n${ATTRIBUTION}\n\nNever push; there is no remote.`

const NO_FULL_E2E =
  'Never run the full e2e suite (`npm run test:full`, or `npm run test:e2e` or `playwright test` without naming spec files). '
const FULL_E2E_ONCE =
  'You may run the full e2e suite once, only as `npm run test:full` (it runs check-suites first); if that check fails, ' +
  'no full run. Never start it another way. '
const where = (fullE2E) =>
  `You work in Book Reader's QA lane "${NAME}". Work ONLY inside the git worktree \`${WT}\` (run every shell command there); ` +
  `other teams use the other project folders. \`node_modules\` and \`test-fixtures/books\` are shared: never modify them, and ` +
  `don't open the real books with Read. Don't switch branches. Read \`${WT}\\CLAUDE.md\` once, first (the project rules), unless its text is already in your context. ` +
  `Never run \`git stash\` or Prettier. Never run tests tagged @package (visible windows): add \`--grep-invert @package\` to any ` +
  `broad run. ${fullE2E}Another team ` +
  `may run tests on this PC: say so next to any timing. Read only what you need: for a file over about 300 lines, Grep first and ` +
  `Read the part. Summaries: plain words, at most 150 words.\nGoal from the learner: ${A.goal}\n` +
  `${A.notes ? `Notes from the main session: ${A.notes}\n` : ''}` +
  `Decisions the learner already approved: ${APPROVED.length ? APPROVED.join('; ') : 'none'}.`
const WHERE = where(NO_FULL_E2E)
const agentFile = (name) =>
  `You are the \`${name}\`. Read \`${WT}\\.claude\\agents\\${name}.md\` first and follow it, then do the task.`
const COPY =
  `Break the app only in a copy in your temp folder (tracked files with \`git archive HEAD\`; plus its own \`node_modules\` and ` +
  `\`test-fixtures/books\`), never in the worktree. Link only ` +
  `node_modules, as a junction. test-fixtures/books must be a real folder with a hard link per book, or a real copy, never a junction: the test reader ` +
  `refuses books behind one. Build with \`npm run build && <test command>\`, so no test starts ` +
  `without a build and a failed build is seen. When done, remove the junctions first (\`cmd //c rmdir <link>\`), check they are ` +
  `gone, and only then delete the copy: a recursive delete through a junction would empty the shared folder. `

// ---- schemas ------------------------------------------------------------------------------------
const strings = (description) => ({ type: 'array', items: { type: 'string' }, description })
const ANALYSIS = {
  type: 'object',
  properties: {
    measurements: { type: 'string', description: 'the numbers before any change' },
    proposals: {
      type: 'array',
      description: 'changes that need no decision, most useful first',
      items: {
        type: 'object',
        properties: { title: { type: 'string' }, detail: { type: 'string' }, files: strings('files to change'), gain: { type: 'string' } },
        required: ['title', 'detail', 'files', 'gain'],
      },
    },
    learnerDecisions: {
      type: 'array',
      description: 'every removed or merged test and looser limit not approved yet (empty if none)',
      items: { type: 'object', properties: { question: { type: 'string' }, stillCoveredBy: { type: 'string' }, recommendation: { type: 'string' } }, required: ['question', 'stillCoveredBy', 'recommendation'] },
    },
    summary: { type: 'string' },
  },
  required: ['measurements', 'proposals', 'learnerDecisions', 'summary'],
}
const CHANGE = {
  type: 'object',
  properties: {
    done: strings('proposals or blockers done'),
    notDone: strings('not done, each with the reason'),
    existingTestsChanged: strings('existing tests changed, each with why'),
    checks: { type: 'string', description: 'one line per check with its result' },
    summary: { type: 'string' },
  },
  required: ['done', 'notDone', 'existingTestsChanged', 'checks', 'summary'],
}
const VERDICT = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['APPROVED', 'CHANGES_REQUESTED'] },
    blocking: strings('each blocker with file, line and what to do'),
    nonBlocking: strings('few'),
    appFaults: strings('faults of the app itself, for the product-owner'),
    measurements: { type: 'string', description: 'before and after' },
    summary: { type: 'string' },
  },
  required: ['verdict', 'blocking', 'nonBlocking', 'appFaults', 'measurements', 'summary'],
}

const results = { name: NAME, worktree: WT, report: REPORT }
const done = (status, more) => {
  log(`QA ${NAME}: ${status}.`)
  return { ...results, status, ...more }
}

// ---- Analyse ------------------------------------------------------------------------------------
phase('Analyse')
const analysis = await agent(
  `${WHERE}\n${agentFile('qa-analyst')}\nTask: Analyse. Write the measurements, proposals and decisions to \`${REPORT}\`.` +
    selfCommit(`QA ${NAME}: analysis`),
  { label: `${NAME} analyse`, phase: 'Analyse', schema: ANALYSIS, model: 'opus' },
)
if (!analysis) return done('failed', { stage: 'analyse' })
log(`QA ${NAME}: ${analysis.proposals.length} proposal(s), ${analysis.learnerDecisions.length} decision(s) for the learner.`)
if (!analysis.proposals.length) {
  return done(analysis.learnerDecisions.length ? 'needs-learner-decisions' : 'nothing-to-do', { analysis })
}

// ---- Improve ------------------------------------------------------------------------------------
phase('Improve')
const waiting = analysis.learnerDecisions.length
  ? `Do NOT do these; they wait for the learner:\n- ${analysis.learnerDecisions.map((d) => d.question).join('\n- ')}\n`
  : ''
const change = await agent(
  `${WHERE}\n${agentFile('qa-engineer')}\nTask: make these proposals of the qa-analyst (details in \`${REPORT}\`):\n` +
    analysis.proposals.map((p) => `- ${p.title}: ${p.detail} (files: ${p.files.join(', ')})`).join('\n') +
    `\n${waiting}` +
    selfCommit(`QA ${NAME}: changes`),
  { label: `${NAME} improve`, phase: 'Improve', schema: CHANGE, model: 'sonnet' },
)
if (!change) return done('failed', { stage: 'improve', analysis })
if (!change.done.length) return done('needs-main-session', { stage: 'improve', reason: 'nothing was done', analysis, change })

// ---- Prove, then review: each may send the work back once ----------------------------------------
// Workflow review 2026-12-25, C (learner): blockers of round 2 get one more fix, and round 3 looks at those only. Still open
// after that: the main session gives them an owner (status needs-main-session).
const judge = async (phaseName, prompt, model) => {
  phase(phaseName)
  let result = null
  let open = []
  for (let round = 1; round <= 3; round++) {
    const full = A.mayRunFullE2E && phaseName === 'Prove' && round === 1
    result = await agent(`${full ? where(FULL_E2E_ONCE) : WHERE}\n${prompt(round)}${round === 3 ? `\nThis is the last round: check ONLY that these blockers of round 2 are really fixed, and that their fixes broke nothing:\n- ${open.join('\n- ')}` : ''}`, { label: `${NAME} ${phaseName.toLowerCase()} ${round}`, phase: phaseName, schema: VERDICT, model })
    if (!result || result.verdict === 'APPROVED' || round === 3) return result
    open = result.blocking
    const fix = await agent(
      `${WHERE}\n${agentFile('qa-engineer')}\nTask: fix these blockers, and nothing else:\n- ${result.blocking.join('\n- ')}` +
        selfCommit(`QA ${NAME}: fixes after ${phaseName.toLowerCase()} round ${round}`),
      { label: `${NAME} fix after ${phaseName.toLowerCase()} ${round}`, phase: phaseName, schema: CHANGE, model: 'sonnet' },
    )
    if (!fix || !fix.done.length) return result
  }
  return result
}

const proof = await judge(
  'Prove',
  (round) =>
    `${agentFile('qa-analyst')}\nTask: Prove, round ${round}. Another agent made the changes in \`git diff main..HEAD\`; its report: ` +
    `${change.summary} Not done: ${change.notDone.join('; ') || 'nothing'}. Measurements before: ${analysis.measurements}\n${COPY}` +
    `Also run npm run build, typecheck, lint, \`npm test -- --reporter=dot\` and check-pins. Add the results to \`${REPORT}\`.` +
    selfCommit(`QA ${NAME}: proof round ${round}`),
  'opus',
)
if (!proof || proof.verdict !== 'APPROVED') return done('needs-main-session', { stage: 'prove', analysis, change, proof })

const review = await judge(
  'Review',
  (round) =>
    `${agentFile('code-reviewer')}\nTask: round ${round} review of the QA change \`git diff main..HEAD\`. There is no spec or plan: the ` +
    `goal above and \`${REPORT}\` are the requirements. The qa-analyst already proved it by breaking the app; don't repeat that. ` +
    `Blocking: a removed or loosened assertion without an approved decision, app code changed, a retry, skip or longer timeout that ` +
    `hides a failure, a bug in a script, a broken rule. Write docs/reviews/code-review-qa-${NAME}.md. Never fix code.` +
    selfCommit(`QA ${NAME}: code review round ${round}`),
  'sonnet',
)
return done(review && review.verdict === 'APPROVED' ? 'ready-to-merge' : 'needs-main-session', { analysis, change, proof, review })
