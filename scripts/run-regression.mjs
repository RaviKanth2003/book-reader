// The regression suite (learner, 2026-12-25): a short list of end-to-end tests, at least one for
// each built feature, that runs for every feature and before every merge. The list is
// e2e/regression.json; the tests stay in their own spec files.
//
//   npm run test:regression                     build, then run the whole list
//   npm run test:regression -- --feature F-047  only that feature's cases
//   npm run regression:add -- F-047 <testName> "<what it protects>"
//       build, run the test 3 times, and add it to the list only when all 3 runs pass
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildProblem } from './lib/build-freshness.mjs'
import { listTests, playwright } from './lib/playwright-tests.mjs'
import {
  checkList,
  listedNames,
  namePattern,
  ranCount,
  runGroups,
  runProblems,
  withCase
} from './lib/regression-list.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const listPath = join(root, 'e2e', 'regression.json')
const LIMIT_MINUTES = 5

const stop = (message) => {
  console.error(message)
  process.exit(2)
}

// Without a build Electron shows its own visible "Error" window for every test (F-052, 2026-12-25).
const stale = buildProblem(root)
if (stale !== undefined) stop(stale)

/** Runs the named tests: the ordinary ones first, then the timing ones alone. Returns the problems. */
function run(names, tests, { times = 1, extra = [] } = {}) {
  const temp = mkdtempSync(join(tmpdir(), 'book-reader-regression-'))
  try {
    return runGroups(names, tests, times, (project, own, workers) => {
      const reportPath = join(temp, `${project}.json`)
      const result = playwright(
        root,
        [
          `--project=${project}`,
          // A case that is being added runs with one worker, so its 3 runs are one after another.
          `--workers=${times > 1 ? 1 : workers}`,
          '--grep',
          namePattern(own),
          '--grep-invert',
          '@package',
          ...extra,
          `--repeat-each=${times}`,
          '--retries=0',
          '--reporter=list,json'
        ],
        { stdio: 'inherit', env: { PLAYWRIGHT_JSON_OUTPUT_NAME: reportPath } }
      )
      if (!existsSync(reportPath)) return { problems: [`The ${project} run wrote no report.`], ran: 0 }
      const report = JSON.parse(readFileSync(reportPath, 'utf8'))
      const problems = runProblems(report, own, times)
      if (result.status !== 0 && problems.length === 0) problems.push(`The ${project} run ended with an error.`)
      return { problems, ran: ranCount(report) }
    })
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

const args = process.argv.slice(2)
const readList = () => JSON.parse(readFileSync(listPath, 'utf8'))
const list = readList()
let tests
try {
  tests = listTests(root)
} catch (error) {
  stop(error.message)
}

if (args[0] === '--add') {
  const [, feature, name, protects, ...rest] = args
  if (rest.length > 0) {
    stop(`Too many arguments (${rest.join(' ')}). Put the reason in quotes: npm run regression:add -- F-XXX <testName> "<what it protects>"`)
  }
  let next
  try {
    next = withCase(list, feature, name, protects)
  } catch (error) {
    stop(error.message)
  }
  const problems = checkList(next, tests)
  if (problems.length > 0) stop(problems.join('\n'))
  const failures = run([name], tests, { times: 3 })
  if (failures.length > 0) {
    console.error([...failures, `Not added: ${name} did not pass 3 times in a row.`].join('\n'))
    process.exit(1)
  }
  // Read again: the 3 runs take a while, and a case added meanwhile must not be lost.
  try {
    next = withCase(readList(), feature, name, protects)
  } catch (error) {
    stop(error.message)
  }
  writeFileSync(listPath, `${JSON.stringify(next, null, 2)}\n`)
  console.log(`Added to the regression suite: ${feature} ${name}`)
} else {
  const problems = checkList(list, tests)
  if (problems.length > 0) stop(problems.join('\n'))
  const at = args.indexOf('--feature')
  const only = at === -1 ? undefined : args[at + 1]
  if (at !== -1) {
    if (list[only] === undefined) stop(`No regression cases for ${only ?? '(no feature given)'}.`)
    if (typeof list[only] === 'string') {
      console.log(`${only} has no regression case: ${list[only]}`)
      process.exit(0)
    }
  }
  const names = listedNames(list, only)
  const start = Date.now()
  const failures = run(names, tests, { extra: at === -1 ? args : args.toSpliced(at, 2) })
  const minutes = (Date.now() - start) / 60_000
  if (failures.length > 0) console.error(failures.join('\n'))
  console.log(
    `Regression suite: ${names.length} tests, ${failures.length === 0 ? 'all passed' : 'FAILED'}, ${minutes.toFixed(1)} min.`
  )
  if (only === undefined && minutes > LIMIT_MINUTES) {
    console.log(`Over the ${LIMIT_MINUTES}-minute goal: a QA run should make it shorter.`)
  }
  process.exit(failures.length === 0 ? 0 : 1)
}
