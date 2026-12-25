// Usage: npm run check-ac -- F-003
// Reads docs/features/F-003-*.md, collects the AC ids (lines starting "- AC-n:" or "- AC-n (note):") and fails,
// listing every AC that has no test whose name contains "F003_ACn_" in src/**/*.test.ts or
// e2e/**/*.spec.ts. Only tests that run and are expected to pass count: see lib/test-names.mjs.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { findAcIds } from './lib/ac-ids.mjs'
import { collectTestNames, missingAcs } from './lib/ac-tests.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))

const featureId = process.argv[2]
if (featureId === undefined || !/^F-\d{3}$/.test(featureId)) {
  console.error('Usage: npm run check-ac -- F-XXX   (for example: npm run check-ac -- F-003)')
  process.exit(2)
}

const featuresDir = join(root, 'docs', 'features')
const specName = readdirSync(featuresDir).find(
  (name) => name.startsWith(`${featureId}-`) && name.endsWith('.md')
)
if (specName === undefined) {
  console.error(`No spec found for ${featureId} in docs/features/ (expected ${featureId}-*.md).`)
  process.exit(2)
}

const spec = readFileSync(join(featuresDir, specName), 'utf8')
const acIds = findAcIds(spec)
if (acIds.length === 0) {
  console.error(`No acceptance criteria ("- AC-n:" lines) found in docs/features/${specName}.`)
  process.exit(2)
}

const prefix = featureId.replace('-', '')
const missing = missingAcs(featureId, acIds, collectTestNames(root))

if (missing.length > 0) {
  console.error(`${featureId}: ${missing.length} of ${acIds.length} ACs have no test:`)
  for (const n of missing) console.error(`  AC-${n} (expected a test name containing ${prefix}_AC${n}_)`)
  process.exit(1)
}

console.log(`${featureId}: all ${acIds.length} ACs have a test.`)
