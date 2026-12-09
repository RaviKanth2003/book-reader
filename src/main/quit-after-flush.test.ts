import { describe, expect, it, vi } from 'vitest'
import { QUIT_FLUSH_TIMEOUT_MS, quitAfterFlush } from './quit-after-flush'

/** One macrotask: every promise that can settle has settled. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

function setup(flushes: Record<string, Promise<void>>) {
  const timer = { ms: -1, callback: (): void => undefined, cancelled: false }
  const exit = vi.fn<(code: number) => void>()
  const warn = vi.fn<(message: string) => void>()
  const result = quitAfterFlush({
    flushes,
    setTimer: (callback, ms) => {
      timer.ms = ms
      timer.callback = callback
      return () => {
        timer.cancelled = true
      }
    },
    warn,
    exit
  })
  return { timer, exit, warn, result }
}

describe('quitAfterFlush', () => {
  it('quitAfterFlush_allSettleExitsOnceWithoutWarning', async () => {
    expect(QUIT_FLUSH_TIMEOUT_MS).toBe(3000)
    const w = setup({ 'settings.json': Promise.resolve(), 'session.json': Promise.resolve() })

    expect(await w.result).toBe('flushed')

    expect(w.exit).toHaveBeenCalledTimes(1)
    expect(w.exit).toHaveBeenCalledWith(0)
    expect(w.warn).not.toHaveBeenCalled()
    expect(w.timer.ms).toBe(3000)
    expect(w.timer.cancelled).toBe(true)
    // A late timer callback changes nothing.
    w.timer.callback()
    await settle()
    expect(w.exit).toHaveBeenCalledTimes(1)
    expect(w.warn).not.toHaveBeenCalled()
  })

  it('quitAfterFlush_neverSettlingFlushWarnsOnceNamingOnlyPendingFileThenExits', async () => {
    let finishSession!: () => void
    const session = new Promise<void>((resolve) => {
      finishSession = resolve
    })
    const w = setup({ 'settings.json': Promise.resolve(), 'session.json': session })
    await settle()
    expect(w.exit).not.toHaveBeenCalled() // still waiting for session.json

    w.timer.callback() // 3000 ms pass
    expect(await w.result).toBe('timeout')

    expect(w.warn).toHaveBeenCalledTimes(1)
    const line = String(w.warn.mock.calls[0]?.[0])
    expect(line).toContain('session.json')
    expect(line).not.toContain('settings.json')
    expect(w.exit).toHaveBeenCalledTimes(1)
    expect(w.exit).toHaveBeenCalledWith(0)

    // The flush finishing afterwards never causes a second exit.
    finishSession()
    await settle()
    expect(w.exit).toHaveBeenCalledTimes(1)
    expect(w.warn).toHaveBeenCalledTimes(1)
  })

  it('quitAfterFlush_rejectedFlushCountsAsSettled', async () => {
    const w = setup({
      'settings.json': Promise.reject(new Error('disk full')),
      'session.json': Promise.resolve()
    })

    expect(await w.result).toBe('flushed')

    expect(w.exit).toHaveBeenCalledTimes(1)
    expect(w.warn).not.toHaveBeenCalled()
    expect(w.timer.cancelled).toBe(true)
  })

  it('quitAfterFlush_noFlushesExitsOnce', async () => {
    const w = setup({})
    expect(await w.result).toBe('flushed')
    expect(w.exit).toHaveBeenCalledTimes(1)
  })
})
