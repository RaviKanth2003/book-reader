// Writes "Book Reader.lnk" on the current user's desktop (C-003): `npm run shortcut`.
// The shortcut starts the built app with electron.exe, no console window, no dev server.
// Run it by hand only: it writes outside the project. Running it again replaces the shortcut.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { builtEntryPath } from './lib/launch-env.mjs'
import { buildShortcutCommand, DESKTOP_FOLDER_COMMAND, shortcutPlan } from './lib/shortcut.mjs'

if (process.platform !== 'win32') {
  console.error('npm run shortcut only works on Windows.')
  process.exit(1)
}

const projectDir = fileURLToPath(new URL('..', import.meta.url))

/** @param {string} command */
function runPowerShell(command) {
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], {
    encoding: 'utf8',
    windowsHide: true
  })
}

const desktopDir = runPowerShell(DESKTOP_FOLDER_COMMAND).trim()
if (desktopDir === '' || !existsSync(desktopDir)) {
  console.error(`Could not find your desktop folder (Windows reported "${desktopDir}").`)
  process.exit(1)
}

const plan = shortcutPlan(projectDir, desktopDir)
if (!existsSync(plan.targetPath)) {
  console.error(`Electron is missing (${plan.targetPath}). Run npm install first.`)
  process.exit(1)
}

try {
  runPowerShell(buildShortcutCommand(plan))
} catch (error) {
  console.error(`Could not write the shortcut ${plan.shortcutPath}.`)
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
}

console.log(`Wrote ${plan.shortcutPath}`)
if (!existsSync(builtEntryPath(projectDir))) {
  console.log('The app is not built yet: run npm start once before using the shortcut.')
}
