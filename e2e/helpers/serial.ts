// Tests that measure time or memory run in the `serial` project of playwright.config.ts: never
// two of them at once, so one timing test can't slow another down. Every other test runs in the
// `parallel` project (two workers).
export const SERIAL = { tag: '@serial' } as const
