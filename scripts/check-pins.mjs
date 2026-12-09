// Fails if any dependency or override in package.json is not pinned to an exact version
// (no ^, ~, ranges, tags, URLs). See CLAUDE.md hard rule 3.
import { readFileSync } from 'node:fs'
import { findUnpinned } from './lib/pins.mjs'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const problems = findUnpinned(pkg)

if (problems.length > 0) {
  console.error('These dependencies are not pinned to an exact version:')
  console.error(problems.map((line) => `  ${line}`).join('\n'))
  console.error('Use an exact version like "1.2.3" (no ^, ~ or ranges).')
  process.exit(1)
}

console.log('All dependencies in package.json are pinned to exact versions.')
