// Pure helpers for scripts/launch.mjs (C-003). No I/O here, so they can be unit-tested.
import { join } from 'node:path'

/**
 * Variables removed before starting the built app:
 * - ELECTRON_RENDERER_URL: set by `electron-vite dev`; if present, main loads the dev server.
 * - BOOK_READER_E2E: turns on test mode (test hooks, fixture loading).
 * - ELECTRON_RUN_AS_NODE: makes electron.exe behave as plain Node instead of opening the app.
 */
export const STRIPPED_ENV_VARS = ['ELECTRON_RENDERER_URL', 'BOOK_READER_E2E', 'ELECTRON_RUN_AS_NODE']

/**
 * A copy of `env` without the variables that would turn on the dev server, test mode or
 * Node mode, so the launched app is always the production build reading its own files.
 * @param {Record<string, string | undefined>} env
 * @returns {Record<string, string | undefined>}
 */
export function launchEnv(env) {
  const copy = { ...env }
  for (const name of Object.keys(copy)) {
    // Windows environment variable names are case-insensitive.
    if (STRIPPED_ENV_VARS.includes(name.toUpperCase())) delete copy[name]
  }
  return copy
}

/**
 * The built main-process entry (package.json "main"). If it is missing, nothing was built yet.
 * @param {string} projectDir
 */
export function builtEntryPath(projectDir) {
  return join(projectDir, 'out', 'main', 'index.js')
}

export const NOT_BUILT_MESSAGE =
  'Book Reader has not been built yet (no out/ folder). Run npm start once first.'
