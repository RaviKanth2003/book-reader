// Starts the already-built app (C-003): `npm run launch`, and the second half of `npm start`.
// Production mode only: no dev server, no test mode. See scripts/lib/launch-env.mjs.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import electronPath from 'electron'
import { builtEntryPath, launchEnv, NOT_BUILT_MESSAGE } from './lib/launch-env.mjs'

const projectDir = fileURLToPath(new URL('..', import.meta.url))

if (!existsSync(builtEntryPath(projectDir))) {
  console.error(NOT_BUILT_MESSAGE)
  process.exit(1)
}

// Same as `electron .`, with the dev-server and test-mode variables removed from the environment.
const child = spawn(electronPath, ['.'], {
  cwd: projectDir,
  env: launchEnv(process.env),
  stdio: 'inherit'
})

child.on('error', (error) => {
  console.error(`Could not start Electron (${electronPath}): ${error.message}`)
  process.exit(1)
})
child.on('exit', (code) => {
  process.exit(code ?? 0)
})
