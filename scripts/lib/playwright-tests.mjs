// Runs Playwright for the regression scripts and reads its JSON list of tests. The list is used
// instead of the source text because some test names are built from templates.
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

/** A copy of the environment without BOOK_READER_FULL, which would bring the @slow tests in. */
export const childEnv = (env) =>
  Object.fromEntries(Object.entries(env).filter(([key]) => key.toUpperCase() !== 'BOOK_READER_FULL'))

/** `playwright test <args>`, with the extra variables in `env`. */
export function playwright(root, args, { env = {}, ...options } = {}) {
  const cli = join(root, 'node_modules', '@playwright', 'test', 'cli.js')
  return spawnSync(process.execPath, [cli, 'test', ...args], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: { ...childEnv(process.env), ...env },
    ...options
  })
}

/** The tests of a JSON list: { name, project, status } (status is the expected one). */
export function testsOfReport(report) {
  const tests = []
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) {
        tests.push({ name: spec.title, project: test.projectName, status: test.expectedStatus })
      }
    }
    for (const child of suite.suites ?? []) walk(child)
  }
  for (const suite of report.suites) walk(suite)
  return tests
}

/** Every test that doesn't open a visible window by its tag (@package). Throws if Playwright can't list. */
export function listTests(root) {
  const run = playwright(root, ['--list', '--reporter=json', '--grep-invert', '@package'])
  if (run.status !== 0) throw new Error(`Playwright could not list the tests:\n${run.stdout}\n${run.stderr}`)
  return testsOfReport(JSON.parse(run.stdout))
}
