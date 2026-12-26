// Which ACs of a feature spec have a test, shared by scripts/check-ac.mjs and check-suites.mjs.
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { findAcIds } from './ac-ids.mjs'
import { findTestNames } from './test-names.mjs'
import { casesOf } from './regression-list.mjs'

/** Recursively lists files under dir whose name ends with suffix. */
export function listFiles(dir, suffix) {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return []
  }
  return entries.flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return listFiles(path, suffix)
    return entry.name.endsWith(suffix) ? [path] : []
  })
}

/** The tests that count, in src/**\/*.test.ts and e2e/**\/*.spec.ts: see test-names.mjs. */
export function collectTestNames(root) {
  return [
    ...listFiles(join(root, 'src'), '.test.ts'),
    ...listFiles(join(root, 'e2e'), '.spec.ts')
  ].flatMap((file) =>
    findTestNames(readFileSync(file, 'utf8')).map((name) => ({ name, file: relative(root, file) }))
  )
}

/** The AC numbers of a feature that no test name has. */
export function missingAcs(featureId, acIds, testNames) {
  const prefix = featureId.replace('-', '')
  return acIds.filter((n) => !testNames.some((t) => t.name.includes(`${prefix}_AC${n}_`)))
}

/** The "status:" value in a spec's front matter, or undefined. */
export function specStatus(spec) {
  const front = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(spec)?.[1]
  return /^status:[ \t]*(\S.*?)[ \t]*\r?$/m.exec(front ?? '')?.[1]
}

/** true for a built feature, false for one that is not built yet, undefined for any other status. */
export function isBuilt(status) {
  if (/^(done|in-review|in-progress)(?![\w-])/.test(status ?? '')) return true
  if (/^(draft|ready|dropped)(?![\w-])/.test(status ?? '')) return false
  return undefined
}

/**
 * What stops a full e2e run, for the feature specs ({ id, text }): a built feature with no
 * regression case and no reason, or with an AC without a test, a status nobody knows, and a
 * `draft`, `ready` or `dropped` spec that already has AC tests (its status was probably not updated). A
 * `retired` feature is no longer in the app: nothing is asked of it, whatever tests are left.
 */
export function suiteProblems(specs, list, testNames) {
  const problems = []
  for (const { id, text } of specs) {
    const status = specStatus(text)
    if (/^retired(?![\w-])/.test(status ?? '')) continue
    const built = isBuilt(status)
    if (built === undefined) {
      problems.push(`${id}: unknown status "${status ?? '(none)'}" (use draft, ready, in-progress, in-review, done, retired or dropped).`)
    }
    const acTest = new RegExp(`${id.replace('-', '')}_AC\\d+_`)
    if (built === false && testNames.some((t) => acTest.test(t.name))) {
      problems.push(`${id}: status "${status}", but it already has AC tests. Set its status to what it really is.`)
    }
    if (!built) continue
    const value = list[id]
    const hasReason = typeof value === 'string' && value.trim() !== ''
    if (!hasReason && Object.keys(casesOf(value)).length === 0) {
      problems.push(`${id}: no regression case. Add one with: npm run regression:add -- ${id} <testName> "<what it protects>"`)
    }
    const acIds = findAcIds(text)
    if (acIds.length === 0) problems.push(`${id}: no acceptance criteria ("- AC-n:" lines) found.`)
    const missing = missingAcs(id, acIds, testNames)
    if (missing.length > 0) problems.push(`${id}: no test for ${missing.map((n) => `AC-${n}`).join(', ')}.`)
  }
  return problems
}
