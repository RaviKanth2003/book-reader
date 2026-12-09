// The allow-list of book paths the user chose (F-001). Pure: no Electron, no disk.
//
// Main reads a book only if its path came from the user: the file dialog, a drop reported by the
// preload, or a second launch (and, in test mode only, the test hook). A compromised page can ask
// `book:read` for any path, but it can't add one to this list, so it can't read other files.
import { win32 } from 'node:path'
import type { Outbox } from './ipc/outbox'

/** win32.resolve(path).toLowerCase(): the F-001 identity key (full D4 rules come with F-007). */
export function bookPathKey(path: string): string {
  return win32.resolve(path).toLowerCase()
}

export interface BookAccess {
  allow(path: string): void
  isAllowed(path: string): boolean
}

/** Keeps the newest `limit` chosen paths; the oldest drops out first. */
export function createBookAccess(limit = 200): BookAccess {
  // A Set keeps insertion order; re-allowing a path moves it to the newest end.
  const keys = new Set<string>()
  return {
    allow(path) {
      const key = bookPathKey(path)
      keys.delete(key)
      keys.add(key)
      while (keys.size > limit) {
        const oldest = keys.values().next().value
        if (oldest === undefined) break
        keys.delete(oldest)
      }
    },
    isAllowed(path) {
      return keys.has(bookPathKey(path))
    }
  }
}

/** An outbox that allows every path pushed through it (second launch), then passes it on. */
export function allowingOutbox(outbox: Outbox<string>, access: BookAccess): Outbox<string> {
  return {
    push(path) {
      access.allow(path)
      outbox.push(path)
    },
    attach: (target) => outbox.attach(target),
    detach: () => outbox.detach()
  }
}
