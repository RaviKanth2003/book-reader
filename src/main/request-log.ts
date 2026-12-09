import type { RequestLogSnapshot } from '../shared/e2e'

/** URLs longer than this are cut (a data: URL can be megabytes). */
const MAX_URL_LENGTH = 200

export interface RequestLog {
  recordBlocked(url: string): void
  recordAllowed(url: string): void
  /** Copies of both lists, oldest first. */
  snapshot(): RequestLogSnapshot
  /** F-018: every request blocked in this run (not capped at `limit`). */
  blockedCount(): number
}

/**
 * An in-memory record of the requests the request policy blocked (and, when `keepAllowed`, the
 * ones it allowed), keeping the newest `limit` of each. Tests use it to prove the app made no
 * network request. `onBlocked` (F-023: the log file) gets each blocked URL, already cut to 200
 * characters.
 */
export function createRequestLog(options: {
  limit: number
  keepAllowed: boolean
  onBlocked?: (url: string) => void
}): RequestLog {
  const blocked: string[] = []
  const allowed: string[] = []
  let blockedTotal = 0
  const push = (list: string[], url: string): void => {
    list.push(url.slice(0, MAX_URL_LENGTH))
    if (list.length > options.limit) list.splice(0, list.length - options.limit)
  }
  return {
    recordBlocked: (url) => {
      blockedTotal += 1
      push(blocked, url)
      try {
        options.onBlocked?.(url.slice(0, MAX_URL_LENGTH))
      } catch {
        // The log is a convenience; the in-memory record above is what tests rely on.
      }
    },
    recordAllowed: (url) => {
      if (options.keepAllowed) push(allowed, url)
    },
    snapshot: () => ({ blocked: [...blocked], allowed: [...allowed] }),
    blockedCount: () => blockedTotal
  }
}
