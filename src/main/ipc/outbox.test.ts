import { describe, expect, it } from 'vitest'
import { createOutbox, type MessageTarget } from './outbox'

function stubTarget(destroyed = false): MessageTarget & { sent: [string, unknown][] } {
  const sent: [string, unknown][] = []
  return {
    sent,
    send: (channel, payload) => {
      sent.push([channel, payload])
    },
    isDestroyed: () => destroyed
  }
}

describe('outbox', () => {
  it('F000_AC3_noticesQueuedUntilRendererSubscribes', () => {
    const outbox = createOutbox<string>('storage:notice')
    const target = stubTarget()
    outbox.push('n1')
    outbox.push('n2')
    outbox.push('n3')
    expect(target.sent).toEqual([])
    outbox.attach(target)
    expect(target.sent).toEqual([
      ['storage:notice', 'n1'],
      ['storage:notice', 'n2'],
      ['storage:notice', 'n3']
    ])
    outbox.push('n4')
    expect(target.sent).toHaveLength(4)
    expect(target.sent[3]).toEqual(['storage:notice', 'n4'])
  })

  it('F000_AC7_outboxQueuesAgainAfterDetach', () => {
    const outbox = createOutbox<string>('book:open-path')
    const first = stubTarget()
    outbox.attach(first)
    outbox.detach()
    outbox.push('after-reload')
    expect(first.sent).toEqual([])
    const second = stubTarget()
    outbox.attach(second)
    expect(second.sent).toEqual([['book:open-path', 'after-reload']])

    const dead = stubTarget(true)
    const outbox2 = createOutbox<string>('book:open-path')
    outbox2.attach(dead)
    outbox2.push('x')
    expect(dead.sent).toEqual([])
  })
})

describe('outbox delivery failures (finding 5)', () => {
  it('F000_AC3_failedDeliveryKeepsNoticeQueued', () => {
    const outbox = createOutbox<string>('storage:notice')
    let failing = true
    const sent: unknown[] = []
    const target: MessageTarget = {
      send: (_channel, payload) => {
        if (failing) throw new Error('send failed')
        sent.push(payload)
      },
      isDestroyed: () => false
    }
    outbox.push('n1')
    outbox.push('n2')
    try {
      outbox.attach(target) // the send throws: whether this throws or not is not the point
    } catch {
      // ignored
    }
    try {
      outbox.push('n3')
    } catch {
      // ignored
    }
    expect(sent).toEqual([])

    failing = false
    outbox.attach(target)
    expect(sent).toEqual(['n1', 'n2', 'n3']) // none lost, none doubled, same order
  })
})
