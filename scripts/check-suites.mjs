// Usage: npm run check-suites (also the first step of npm run test:full).
// Before a full e2e run: fails and names every built feature (status in docs/features/*.md) with
// no regression case and no reason, or with an AC without a test, and every problem in
// e2e/regression.json. It proves that a named test exists, not that the test is strong.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { collectTestNames, suiteProblems } from './lib/ac-tests.mjs'
import { listTests } from './lib/playwright-tests.mjs'
import { checkList, listedNames } from './lib/regression-list.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const featuresDir = join(root, 'docs', 'features')

let list
let tests
try {
  list = JSON.parse(readFileSync(join(root, 'e2e', 'regression.json'), 'utf8'))
  tests = listTests(root)
} catch (error) {
  console.error(error.message)
  process.exit(2)
}

const specs = readdirSync(featuresDir).flatMap((name) => {
  const id = /^(F-\d{3})-.*\.md$/.exec(name)?.[1]
  return id === undefined ? [] : [{ id, text: readFileSync(join(featuresDir, name), 'utf8') }]
})

const problems = [...suiteProblems(specs, list, collectTestNames(root)), ...checkList(list, tests)]
if (problems.length > 0) {
  console.error(`check-suites: ${problems.length} problem(s).`)
  for (const problem of problems) console.error(`  ${problem}`)
  process.exit(1)
}
console.log(`check-suites: OK. ${listedNames(list).length} regression cases; every built feature is covered.`)
