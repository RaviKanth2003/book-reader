import { describe, expect, it } from 'vitest'
import { createCrashPolicy } from './crash-policy'

describe('createCrashPolicy', () => {
  it('F023_AC6_crashPolicyReloadThenAskWithin60s', () => {
    let now = 5_000_000
    const policy = createCrashPolicy({ now: () => now })

    // A clean exit is never a crash and does not start the 60 s window.
    expect(policy.onGone('clean-exit')).toBe('ignore')

    expect(policy.onGone('crashed')).toBe('reload')
    now += 59_999
    expect(policy.onGone('killed')).toBe('ask')

    // 60 000 ms after the last unexpected exit: a fresh start.
    now += 60_000
    expect(policy.onGone('oom')).toBe('reload')
  })

  it('F023_AC6_crashPolicyCleanExitDoesNotResetTheWindow', () => {
    let now = 1_000
    const policy = createCrashPolicy({ now: () => now })
    expect(policy.onGone('crashed')).toBe('reload')
    now += 10_000
    expect(policy.onGone('clean-exit')).toBe('ignore')
    now += 10_000
    expect(policy.onGone('launch-failed')).toBe('ask')
  })
})
