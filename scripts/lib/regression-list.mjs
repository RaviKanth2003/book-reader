// Pure rules of the regression suite, used by scripts/run-regression.mjs and check-suites.mjs.
// The list is e2e/regression.json:
//   { "F-047": { "<test name>": "<what it protects>" }, "F-099": "<why it can't have a case>" }
// A test (from Playwright's JSON list, see playwright-tests.mjs) is { name, project, status }.

/** Tests that start the app without test mode, so a window shows on the learner's screen. */
export const VISIBLE_WINDOW_TESTS = ['testMode_offInNormalRun', 'F023_AC3_testFieldsAbsentInNormalRun']

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** A Playwright --grep pattern that matches exactly the named tests, not longer names. */
export const namePattern = (names) => `(^|\\s)(${names.map(escape).join('|')})(\\s|$)`

const hasCases = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

/** The cases of one feature; none when the feature has a reason (text) instead. */
export const casesOf = (value) => (hasCases(value) ? value : {})

/** Names of the listed tests, of the whole list or of one feature. */
export const listedNames = (list, feature) =>
  (feature === undefined ? Object.values(list) : [list[feature]]).flatMap((value) => Object.keys(casesOf(value)))

/** The feature a test name belongs to by its prefix ("F047_AC1_x" is F-047), if it has one. */
function featureOfName(name) {
  const match = /^([FC])(\d{3})_/.exec(name)
  return match === null ? undefined : `${match[1]}-${match[2]}`
}

/** Every problem in the list, as one message each. */
export function checkList(list, tests) {
  const problems = []
  const seen = new Set()
  for (const [feature, value] of Object.entries(list)) {
    if (!/^[FC]-\d{3}$/.test(feature)) problems.push(`"${feature}" is not a feature id like F-047.`)
    if (typeof value === 'string') {
      if (value.trim() === '') problems.push(`${feature}: the reason for having no case is empty.`)
      continue
    }
    if (!hasCases(value) || Object.keys(value).length === 0) {
      problems.push(`${feature} has no regression case and no reason.`)
      continue
    }
    for (const [name, protects] of Object.entries(value)) {
      const at = `${feature}: ${name}`
      const found = tests.filter((test) => test.name === name)
      const owner = featureOfName(name)
      if (VISIBLE_WINDOW_TESTS.includes(name)) {
        problems.push(`${at} can't be listed: it starts the app without test mode, so it shows a window.`)
      }
      if (owner !== undefined && owner !== feature) problems.push(`${at} must be listed under ${owner}.`)
      if (found.length === 0) {
        problems.push(`${at}: no test in e2e/ has this name. If it was renamed, fix e2e/regression.json.`)
      }
      if (found.length > 1) problems.push(`${at} is the name of ${found.length} tests.`)
      if (found.some((test) => test.status !== 'passed')) {
        problems.push(`${at} is skipped or expected to fail, so it protects nothing.`)
      }
      if (seen.has(name)) problems.push(`${at} is listed twice.`)
      if (typeof protects !== 'string' || protects.trim() === '') problems.push(`${at} doesn't say what it protects.`)
      seen.add(name)
    }
  }
  return problems
}

/** A copy of the list with one more case, features in order. A reason (text) is replaced by the case. */
export function withCase(list, feature, name, protects) {
  if (!feature || !name || !protects?.trim()) {
    throw new Error('Usage: npm run regression:add -- F-XXX <testName> "<what it protects>"')
  }
  if (listedNames(list).includes(name)) throw new Error(`${name} is already in the regression suite.`)
  const next = { ...list, [feature]: { ...casesOf(list[feature]), [name]: protects } }
  return Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b)))
}

/** The Playwright projects a case can be in, with their workers: ordinary tests, then timing ones alone. */
const PROJECTS = [
  ['parallel', 2],
  ['serial', 1]
]

/**
 * Runs the named tests project by project and returns every problem. `runProject(project, names,
 * workers)` does one Playwright run and returns its problems and how many tests ran. Nothing to
 * run, a name in no project, or a total other than every name `times` times is a problem too: a
 * run that starts nothing must never pass.
 */
export function runGroups(names, tests, times, runProject) {
  if (names.length === 0) return ['No test to run: e2e/regression.json names none.']
  const inProject = (name, project) => tests.some((test) => test.name === name && test.project === project)
  const problems = names
    .filter((name) => !PROJECTS.some(([project]) => inProject(name, project)))
    .map((name) => `${name} is in no project that the runner runs, so it would not run.`)
  let ran = 0
  for (const [project, workers] of PROJECTS) {
    const own = names.filter((name) => inProject(name, project))
    if (own.length === 0) continue
    const result = runProject(project, own, workers)
    problems.push(...result.problems)
    ran += result.ran
  }
  if (ran !== names.length * times) problems.push(`${ran} tests ran instead of ${names.length * times}.`)
  return problems
}

/** How many times a test ran in a Playwright JSON report. */
export function ranCount(report) {
  const count = (suite) =>
    (suite.specs ?? []).reduce((sum, spec) => sum + spec.tests.length, 0) +
    (suite.suites ?? []).reduce((sum, child) => sum + count(child), 0)
  return (report.suites ?? []).reduce((sum, suite) => sum + count(suite), 0)
}

/**
 * Problems of one Playwright run, from its JSON report: every named test must have run `times`
 * times and passed each time. A skipped test counts as a failure, and so does one that calls
 * test.fail(): Playwright reports its failure as `expected`.
 */
export function runProblems(report, names, times = 1) {
  const outcomes = new Map(names.map((name) => [name, []]))
  const problems = (report.errors ?? []).map((error) => `Playwright error: ${error.message}`)
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) {
      const own = outcomes.get(spec.title)
      if (own === undefined) problems.push(`${spec.title} ran but is not one of the chosen tests.`)
      else own.push(...spec.tests)
    }
    for (const child of suite.suites ?? []) walk(child)
  }
  for (const suite of report.suites ?? []) walk(suite)
  for (const [name, runs] of outcomes) {
    const statuses = runs.map((run) => run.status)
    if (statuses.includes('skipped')) problems.push(`${name} was skipped.`)
    else if (statuses.some((status) => status !== 'expected')) problems.push(`${name} failed.`)
    else if (runs.some((run) => run.expectedStatus !== 'passed')) problems.push(`${name} is expected to fail.`)
    else if (statuses.length !== times) problems.push(`${name} ran ${statuses.length} times instead of ${times}.`)
  }
  return problems
}

/**
 * Why the build can't be trusted, or undefined. `outputs` are the built entry files (mtime null
 * when missing), `inputs` the files they are built from. The oldest output counts: a build that
 * failed half way leaves some new and some old.
 */
export function staleReason(outputs, inputs) {
  const missing = outputs.find((output) => output.mtime === null)
  if (missing !== undefined) return `The app is not built (${missing.path} is missing). Run: npm run build`
  const oldest = outputs.reduce((a, b) => (b.mtime < a.mtime ? b : a))
  const newer = inputs.find((input) => input.mtime > oldest.mtime)
  if (newer !== undefined) {
    return `The build is stale: ${newer.path} is newer than ${oldest.path}. Run: npm run build`
  }
  return undefined
}
