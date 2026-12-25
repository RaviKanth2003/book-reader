// Playwright's globalSetup: runs once before any test, however the run was started.
//  - waits until no other end-to-end run is going on this PC (workflow review, 2026-12-25: two teams
//    tested at once for 58 of 187 test minutes, which slowed tests and made some fail by chance);
//  - then stops when out/ is missing or older than the source: without a build Electron opens a
//    visible "Error" window for every test (F-052, 2026-12-25).
// Playwright calls the returned function after the last test.
import { fileURLToPath } from 'node:url'
import { buildProblem } from './lib/build-freshness.mjs'
import { E2E_PIPE, waitForLock } from './lib/e2e-lock.mjs'

export default async function guard() {
  const release = await waitForLock(E2E_PIPE, {
    onWait: () => console.log('Another end-to-end run is going on this PC. Waiting for it to finish...')
  })
  const problem = buildProblem(fileURLToPath(new URL('..', import.meta.url)))
  if (problem !== undefined) {
    await release()
    throw new Error(problem)
  }
  return release
}
