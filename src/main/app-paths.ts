// Where the app keeps its files (F-000 §8.1, F-023). Its own module so both the storage
// (app-storage.ts) and the log (log.ts) can use it without importing each other.
import { app } from 'electron'
import { join } from 'node:path'
import { appTestMode } from './test-mode'

/**
 * Normal: %APPDATA%\BookReader\ (product spec §8.1). Under e2e tests, or when started with
 * `--user-data-dir` (only tests do that; F-023 edge case, learner decision 2026-11-21): a
 * BookReader folder inside the user-data folder, so tests never touch the reader's real data.
 */
export function storageDir(
  paths: { appData: string; userData: string },
  testMode: boolean,
  userDataSwitch = false
): string {
  return join(testMode || userDataSwitch ? paths.userData : paths.appData, 'BookReader')
}

/** The app's storage folder for this run (after `app` can answer getPath). */
export function appStorageDir(): string {
  return storageDir(
    { appData: app.getPath('appData'), userData: app.getPath('userData') },
    appTestMode(),
    app.commandLine.hasSwitch('user-data-dir')
  )
}
