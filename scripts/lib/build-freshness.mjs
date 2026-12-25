// Whether out/ holds a build of the current source. Used by the regression runner and by the guard
// that starts every Playwright run (e2e-guard.mjs).
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { staleReason } from './regression-list.mjs'

const OUTPUTS = [
  'out/main/index.js',
  'out/preload/index.js',
  'out/preload/link-dialog.js',
  'out/renderer/index.html',
  'out/renderer/link-dialog.html'
]
const INPUTS = ['src', 'electron.vite.config.ts', 'vite-plugins', 'resources', 'package.json']

const mtime = (path) => (existsSync(path) ? statSync(path).mtimeMs : null)

/** The file itself, or every file under the folder. */
function filesOf(path) {
  if (!existsSync(path)) return []
  if (!statSync(path).isDirectory()) return [path]
  return readdirSync(path, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
}

/** Why the build in `root` can't be tested; undefined when it is complete and newer than the source. */
export const buildProblem = (root) =>
  staleReason(
    OUTPUTS.map((path) => ({ path, mtime: mtime(join(root, path)) })),
    INPUTS.flatMap((input) => filesOf(join(root, input)))
      .filter((file) => !file.endsWith('.test.ts'))
      .map((file) => ({ path: relative(root, file), mtime: mtime(file) }))
  )
