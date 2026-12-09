// Finds dependencies in a package.json object that are not pinned to an exact version
// (no ^, ~, ranges, tags, URLs). Used by scripts/check-pins.mjs. See CLAUDE.md hard rule 3.

const EXACT = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/
const SECTIONS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']

/** Returns one line per unpinned dependency, e.g. `dependencies: react "^19.0.0"`. */
export function findUnpinned(pkg) {
  const problems = []
  for (const section of SECTIONS) {
    for (const [name, version] of Object.entries(pkg[section] ?? {})) {
      if (typeof version !== 'string' || !EXACT.test(version)) {
        problems.push(`${section}: ${name} "${version}"`)
      }
    }
  }

  // npm overrides may nest: { "a": "1.0.0", "b": { ".": "2.0.0", "c": "3.0.0" } }.
  // A "$name" value reuses the version of a direct dependency, which is checked above.
  const direct = { ...pkg.dependencies, ...pkg.devDependencies }
  const checkOverrides = (overrides, path) => {
    for (const [name, value] of Object.entries(overrides)) {
      const where = path === '' ? name : `${path} > ${name}`
      if (value !== null && typeof value === 'object') {
        checkOverrides(value, where)
      } else if (typeof value === 'string' && value.startsWith('$')) {
        if (!(value.slice(1) in direct)) problems.push(`overrides: ${where} "${value}"`)
      } else if (typeof value !== 'string' || !EXACT.test(value)) {
        problems.push(`overrides: ${where} "${value}"`)
      }
    }
  }
  if (pkg.overrides !== null && typeof pkg.overrides === 'object') checkOverrides(pkg.overrides, '')

  return problems
}
