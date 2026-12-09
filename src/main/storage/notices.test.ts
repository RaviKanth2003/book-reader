import { describe, expect, it, vi } from 'vitest'
import type { StorageNotice } from '../../shared/ipc'
import { createOutbox, type MessageTarget, type Outbox } from '../ipc/outbox'
import { createNoticeSink, makeNotice } from './notices'

describe('notice sink', () => {
  it('F000_AC3_noticesAlsoWrittenToConsole', () => {
    const lines: string[] = []
    const push = vi.fn()
    const outbox: Outbox<StorageNotice> = { push, attach: vi.fn(), detach: vi.fn() }
    const notify = createNoticeSink({ outbox, log: (line) => lines.push(line) })

    const first = makeNotice('recovered', 'settings.json', 'settings.corrupt-20261120-143005.json')
    const second = makeNotice('save-failed', 'settings.json')
    notify(first)
    notify(second)

    expect(lines).toEqual([
      `[storage] recovered: ${first.message}`,
      `[storage] save-failed: ${second.message}`
    ])
    expect(push.mock.calls).toEqual([[first], [second]])
  })
})

describe('notice sink that cannot deliver (finding 5)', () => {
  const notice = makeNotice('save-failed', 'settings.json')

  it('F000_AC3_sinkNeverThrowsWhenOutboxThrows', () => {
    const outbox: Outbox<StorageNotice> = {
      push: () => {
        throw new Error('send failed')
      },
      attach: vi.fn(),
      detach: vi.fn()
    }
    const notify = createNoticeSink({ outbox, log: () => {} })
    expect(() => notify(notice)).not.toThrow()
  })

  it('F000_AC3_sinkNeverThrowsWhenLogThrows', () => {
    const push = vi.fn()
    const outbox: Outbox<StorageNotice> = { push, attach: vi.fn(), detach: vi.fn() }
    const notify = createNoticeSink({
      outbox,
      log: () => {
        throw new Error('console closed')
      }
    })
    expect(() => notify(notice)).not.toThrow()
    expect(push).toHaveBeenCalledWith(notice)
  })

  it('F000_AC3_undeliveredNoticeStaysQueuedAndArrivesLater', () => {
    const outbox = createOutbox<StorageNotice>('storage:notice')
    let failing = true
    const sent: unknown[] = []
    const target: MessageTarget = {
      send: (_channel, payload) => {
        if (failing) throw new Error('send failed')
        sent.push(payload)
      },
      isDestroyed: () => false
    }
    try {
      outbox.attach(target)
    } catch {
      // ignored
    }
    const notify = createNoticeSink({ outbox, log: () => {} })
    expect(() => notify(notice)).not.toThrow()
    expect(sent).toEqual([])

    failing = false
    outbox.attach(target)
    expect(sent).toEqual([notice])
  })
})
