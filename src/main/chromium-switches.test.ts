import { describe, expect, it } from 'vitest'
import { FORBIDDEN_SWITCHES, chromiumSwitches } from './chromium-switches'

describe('chromiumSwitches', () => {
  it('F032_Security_switchListPinned', () => {
    // S2 chose no switch (learner, 2026-11-29): the list is exactly empty. A switch added later
    // must change this test on purpose.
    expect(chromiumSwitches()).toEqual([])
    // The names no list may ever hold (each weakens the sandbox or the web security baseline).
    expect([...FORBIDDEN_SWITCHES].sort()).toEqual(
      ['disable-gpu-sandbox', 'disable-web-security', 'in-process-gpu', 'no-sandbox'].sort()
    )
    for (const entry of chromiumSwitches()) {
      const name = entry.name.replace(/^-+/, '')
      expect(FORBIDDEN_SWITCHES).not.toContain(name)
    }
  })
})
