// Branch state of every team in one call (learner, 2026-11-28, workflow maintenance): the main
// session used ~357 separate git look-ups in four days, each re-reading its whole context.
// Usage: node scripts/team-status.mjs   (read-only: runs only git look-up commands)
import { execFileSync } from 'node:child_process'

const git = (cwd, ...args) => {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trimEnd()
  } catch {
    return ''
  }
}

const root = git(process.cwd(), 'rev-parse', '--show-toplevel') || process.cwd()
const blocks = git(root, 'worktree', 'list', '--porcelain').split(/\r?\n\r?\n/).filter(Boolean)
for (const block of blocks) {
  const path = /^worktree (.+)$/m.exec(block)?.[1] ?? '?'
  const branch = /^branch refs\/heads\/(.+)$/m.exec(block)?.[1] ?? '(detached)'
  const name = path.replace(/\\/g, '/').match(/worktrees\/([^/]+)$/)?.[1] ?? 'main folder'
  const head = git(path, 'log', '-1', '--format=%h %s (%cr)')
  const [behind, ahead] = branch === 'main' ? ['0', '0'] : git(path, 'rev-list', '--left-right', '--count', `main...${branch}`).split(/\s+/)
  const dirty = git(path, 'status', '--porcelain', '--untracked-files=normal').split(/\r?\n/).filter(Boolean)
  console.log(`${name}: ${branch}${branch === 'main' ? '' : `  ahead ${ahead ?? '?'}, behind ${behind ?? '?'}`}`)
  console.log(`  last: ${head}`)
  if (dirty.length) console.log(`  uncommitted: ${dirty.length} (${dirty.slice(0, 5).map((l) => l.slice(3)).join(', ')}${dirty.length > 5 ? ', ...' : ''})`)
}
const open = git(root, 'branch', '--no-merged', 'main', '--format=%(refname:short)  %(committerdate:relative)')
console.log(`branches not merged into main:${open ? '\n  ' + open.split(/\r?\n/).join('\n  ') : ' none'}`)
