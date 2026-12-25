import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

// Playwright drives the built Electron app (`npm run test:e2e` builds first).
// Tests tagged @slow (the every-book render run of F-002) run only with BOOK_READER_FULL=1.
// Tests tagged @package (F-018's packaged smoke test) run only when `npm run package` has built
// release\win-unpacked\Book Reader.exe (the release gate; its windows are visible).
// They are filtered here, never skipped inside the test, so check-ac still counts them.
const filtered: string[] = []
if (process.env.BOOK_READER_FULL !== '1') filtered.push('@slow')
if (!existsSync(join(__dirname, 'release', 'win-unpacked', 'Book Reader.exe'))) filtered.push('@package')
const pattern = (tags: string[]): RegExp | undefined => (tags.length === 0 ? undefined : new RegExp(tags.join('|')))

// Two workers (chore e2e-refine, 2026-11-27). Every launch has its own temporary user-data
// folder, so two apps never share files or the single-instance lock. Tests that measure time or
// memory, or use the shared test registry root, are tagged @serial (e2e/helpers/serial.ts) and run
// in the `serial` project, one at a time; at most one `parallel` test runs next to them.
// `BOOK_READER_E2E_WORKERS=1` runs everything one by one, as before.
export default defineConfig({
  // One run at a time on this PC, and never without a fresh build (scripts/e2e-guard.mjs).
  globalSetup: './scripts/e2e-guard.mjs',
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  timeout: 30_000,
  workers: Number(process.env.BOOK_READER_E2E_WORKERS ?? 2),
  reporter: 'list',
  projects: [
    { name: 'parallel', grepInvert: pattern([...filtered, '@serial']) },
    { name: 'serial', grep: /@serial/, grepInvert: pattern(filtered), workers: 1 }
  ]
})
