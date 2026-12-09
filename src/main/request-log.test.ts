import { describe, expect, it } from 'vitest'
import { createRequestLog } from './request-log'

describe('createRequestLog', () => {
  it('F002_AC3_requestLogCountsBlocked', () => {
    const log = createRequestLog({ limit: 10, keepAllowed: false })
    log.recordBlocked('https://a.example/1')
    log.recordBlocked('https://a.example/2')
    log.recordBlocked('https://a.example/3')
    expect(log.snapshot().blocked).toEqual([
      'https://a.example/1',
      'https://a.example/2',
      'https://a.example/3'
    ])

    // The limit keeps the newest entries.
    const limited = createRequestLog({ limit: 2, keepAllowed: false })
    for (const n of [1, 2, 3]) limited.recordBlocked(`https://a.example/${n}`)
    expect(limited.snapshot().blocked).toEqual(['https://a.example/2', 'https://a.example/3'])

    // A very long URL (a data: URL, say) is cut to 200 characters.
    const long = createRequestLog({ limit: 10, keepAllowed: true })
    long.recordBlocked('data:text/plain,' + 'x'.repeat(5000))
    expect(long.snapshot().blocked[0]).toHaveLength(200)

    // Allowed requests are kept only when asked for.
    log.recordAllowed('file:///a')
    expect(log.snapshot().allowed).toEqual([])
    const keeping = createRequestLog({ limit: 10, keepAllowed: true })
    keeping.recordAllowed('file:///a')
    expect(keeping.snapshot().allowed).toEqual(['file:///a'])
    expect(keeping.snapshot().blocked).toEqual([])
  })

  it('F002_AC3_requestLogSnapshotIsACopy', () => {
    const log = createRequestLog({ limit: 10, keepAllowed: true })
    log.recordBlocked('https://a.example/1')
    const snapshot = log.snapshot()
    snapshot.blocked.push('tampered')
    expect(log.snapshot().blocked).toEqual(['https://a.example/1'])
  })

  it('F018_AC1_blockedCountNotCapped', () => {
    const log = createRequestLog({ limit: 500, keepAllowed: false })
    for (let n = 0; n < 600; n += 1) log.recordBlocked(`https://a.example/${n}`)
    expect(log.snapshot().blocked).toHaveLength(500)
    expect(log.blockedCount()).toBe(600)
    expect(createRequestLog({ limit: 5, keepAllowed: true }).blockedCount()).toBe(0)
  })
})
