/** Where an outbox sends messages: in the app, a window's webContents. */
export interface MessageTarget {
  send(channel: string, payload: unknown): void
  isDestroyed(): boolean
}

/**
 * Holds messages for one channel until a page subscribes, then sends them in order.
 * Main can produce messages (storage notices, open-path requests) before the renderer has
 * loaded or after it reloads; without the queue those messages would be lost.
 */
export interface Outbox<T> {
  /** Sends now if attached to a live target, otherwise queues. */
  push(message: T): void
  /** Flushes the queue in order to `target`, then sends live. */
  attach(target: MessageTarget): void
  /** Later messages queue again (for example while the page reloads). */
  detach(): void
}

export function createOutbox<T>(channel: string): Outbox<T> {
  const queue: T[] = []
  let target: MessageTarget | null = null

  const live = (): MessageTarget | null => (target !== null && !target.isDestroyed() ? target : null)

  /**
   * Sends the queue in order. A message leaves the queue only after its send succeeded; if a
   * send throws, it and everything after it stay queued (in order) for the next push or attach.
   */
  const flush = (): void => {
    const current = live()
    if (current === null) return
    while (queue.length > 0) {
      try {
        current.send(channel, queue[0])
      } catch {
        // The payload isn't logged: it can hold a file path.
        console.warn(`[outbox] Couldn't send on ${channel}; ${queue.length} message(s) kept queued.`)
        return
      }
      queue.shift()
    }
  }

  return {
    push(message) {
      queue.push(message)
      flush()
    },
    attach(next) {
      target = next
      flush()
    },
    detach() {
      target = null
    }
  }
}
