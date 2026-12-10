import { describe, expect, it } from 'vitest'
import { createRateLimiter } from './rate-limit'

describe('createRateLimiter (F-035)', () => {
  // Catches: a window counted from the check instead of from the opened search, a window that is
  // not 1,000 ms exactly (999 passes, 1,000 is refused), and a limiter that starts before markOpened.
  it('F035_AC6_rateLimitTooSoon', () => {
    const limiter = createRateLimiter(1000)
    expect(limiter.check(5000)).toBe(true)
    expect(limiter.check(5001)).toBe(true) // checking alone starts nothing
    limiter.markOpened(5000)
    expect(limiter.check(5000)).toBe(false)
    expect(limiter.check(5999)).toBe(false)
    expect(limiter.check(5999)).toBe(false) // a refused check does not move the window
    expect(limiter.check(6000)).toBe(true)
    limiter.markOpened(6000)
    expect(limiter.check(6500)).toBe(false)
    expect(limiter.check(7000)).toBe(true)
  })
})
