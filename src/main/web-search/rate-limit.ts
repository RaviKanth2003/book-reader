// F-035: at most one opened search per window. Time is passed in.
export interface RateLimiter {
  check(now: number): boolean
  markOpened(now: number): void
}

export function createRateLimiter(windowMs: number): RateLimiter {
  let last: number | null = null
  return {
    check: (now) => last === null || now - last >= windowMs,
    markOpened: (now) => {
      last = now
    }
  }
}
