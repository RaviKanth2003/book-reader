// F-032 (Security): the Chromium command-line switches main applies before `ready`. Spike S2
// (2026-11-29) chose no GPU-memory lever, so the list is empty; a switch added later must be a
// memory-budget switch only, pinned by chromium-switches.test.ts and listed in docs/stack.md.

/** Switches no list may ever hold: each weakens the sandbox or the web security baseline. */
export const FORBIDDEN_SWITCHES: readonly string[] = [
  'no-sandbox',
  'disable-gpu-sandbox',
  'in-process-gpu',
  'disable-web-security'
]

/** The exact switches (name without dashes, and value) for every launch, quiet test window included. */
export function chromiumSwitches(): ReadonlyArray<{ name: string; value: string }> {
  return []
}
