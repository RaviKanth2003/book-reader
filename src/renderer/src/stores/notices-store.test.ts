import { afterEach, describe, expect, it, vi } from 'vitest'
import { createNoticesStore } from './notices-store'

describe('notices store', () => {
  it('F001_AC7_noticesNewestFirstUntilDismissed', () => {
    const store = createNoticesStore()
    expect(store.getState().notices).toEqual([])

    const a = store.getState().push('storage', 'Message A')
    const b = store.getState().push('error', 'Message B')
    expect(a).not.toBe(b)

    const [top, below] = store.getState().notices
    expect(top).toEqual({ id: b, tone: 'error', message: 'Message B' })
    expect(below).toEqual({ id: a, tone: 'storage', message: 'Message A' })
    expect(store.getState().notices).toHaveLength(2)

    // Nothing removes a notice but dismiss: it stays however the store is read.
    expect(store.getState().notices.map((n) => n.id)).toEqual([b, a])

    store.getState().dismiss(9999)
    expect(store.getState().notices.map((n) => n.id)).toEqual([b, a])

    store.getState().dismiss(b)
    expect(store.getState().notices).toEqual([{ id: a, tone: 'storage', message: 'Message A' }])

    const c = store.getState().push('storage', 'Message C')
    expect(store.getState().notices.map((n) => n.id)).toEqual([c, a])
    expect(new Set([a, b, c]).size).toBe(3)
  })
})

describe('notices store: info tone, action and timeout (F-008)', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('F008_AC4_noticeActionAndTimeout', () => {
    vi.useFakeTimers()
    const store = createNoticesStore()
    const run = vi.fn<() => void>()

    // An info notice with an action button and a timeout of its own.
    const id = store.getState().push('info', 'Highlight deleted.', { action: { label: 'Undo', run }, timeoutMs: 10_000 })
    const [notice] = store.getState().notices
    expect(notice).toMatchObject({ id, tone: 'info', message: 'Highlight deleted.' })
    expect(notice.action?.label).toBe('Undo')
    notice.action?.run()
    expect(run).toHaveBeenCalledTimes(1)

    // It closes by itself at its timeout, not before.
    vi.advanceTimersByTime(9_999)
    expect(store.getState().notices).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(store.getState().notices).toEqual([])

    // Dismissed earlier: the timer doesn't remove a later notice.
    const first = store.getState().push('info', 'First', { timeoutMs: 1_000 })
    store.getState().dismiss(first)
    const second = store.getState().push('storage', 'Second')
    vi.advanceTimersByTime(5_000)
    expect(store.getState().notices.map((n) => n.id)).toEqual([second])
  })

  it('F008_AC4_otherNoticesStillStayUntilDismissed', () => {
    vi.useFakeTimers()
    const store = createNoticesStore()
    store.getState().push('error', 'An error')
    store.getState().push('storage', 'A storage notice')
    store.getState().push('info', 'Info without a timeout')
    vi.advanceTimersByTime(10 * 60_000)
    expect(store.getState().notices.map((n) => n.message)).toEqual([
      'Info without a timeout',
      'A storage notice',
      'An error'
    ])
  })
})

describe('notices store: repeats, cap and hold (batch-6)', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('batch6_repeatRefreshesInsteadOfPiling', () => {
    vi.useFakeTimers()
    const store = createNoticesStore()
    const a = store.getState().push('error', 'Same', { timeoutMs: 8_000 })
    store.getState().push('error', 'Other')
    vi.advanceTimersByTime(5_000)
    const again = store.getState().push('error', 'Same', { timeoutMs: 8_000 })
    expect(again).toBe(a)
    expect(store.getState().notices.map((n) => n.message)).toEqual(['Same', 'Other'])
    // The timer restarted: still there 5 s after the repeat (10 s after the first push).
    vi.advanceTimersByTime(5_000)
    expect(store.getState().notices.map((n) => n.message)).toEqual(['Same', 'Other'])
    vi.advanceTimersByTime(3_000)
    expect(store.getState().notices.map((n) => n.message)).toEqual(['Other'])
  })

  it('batch6_atMostThreeShown', () => {
    const store = createNoticesStore()
    for (const m of ['1', '2', '3', '4']) store.getState().push('error', m)
    expect(store.getState().notices.map((n) => n.message)).toEqual(['4', '3', '2'])
  })

  it('batch6_holdPausesTimeoutReleaseRestartsIt', () => {
    vi.useFakeTimers()
    const store = createNoticesStore()
    const id = store.getState().push('error', 'Held', { timeoutMs: 8_000 })
    store.getState().hold(id)
    vi.advanceTimersByTime(20_000)
    expect(store.getState().notices).toHaveLength(1)
    store.getState().release(id)
    vi.advanceTimersByTime(7_999)
    expect(store.getState().notices).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(store.getState().notices).toEqual([])
  })

  it('batch17_adv01_sameGroupReplacesTheEarlierNotice', () => {
    vi.useFakeTimers()
    const store = createNoticesStore()
    store.getState().push('info', 'Saved 1 highlight to "a.md".', { group: 'export', timeoutMs: 10_000 })
    store.getState().push('error', 'Other')
    store.getState().push('info', 'Saved 2 highlights to "b.md".', { group: 'export', timeoutMs: 10_000 })
    expect(store.getState().notices.map((n) => n.message)).toEqual(['Saved 2 highlights to "b.md".', 'Other'])
    // the replaced notice's timer is gone: the new one runs its full time
    vi.advanceTimersByTime(9_999)
    expect(store.getState().notices).toHaveLength(2)
    vi.advanceTimersByTime(1)
    expect(store.getState().notices.map((n) => n.message)).toEqual(['Other'])
  })
})
