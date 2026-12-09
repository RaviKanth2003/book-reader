import { defineConfig } from '@playwright/test'

// Advisor walkthroughs (.claude/agents/advisor.md). Not tests: tools for looking at the app.
// Run: npx playwright test -c .advisor/kit/playwright.advisor.config.ts --reporter=dot [file]
export default defineConfig({
  testDir: '../walks',
  testMatch: '**/*.walk.ts',
  outputDir: '../pw-out',
  workers: 1,
  timeout: 600_000,
  reporter: 'dot'
})
