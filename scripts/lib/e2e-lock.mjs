// One end-to-end run at a time on this PC, across the main folder, the team worktrees and temporary
// copies. The lock is a Windows named pipe: only one process can own it, and Windows frees it when
// that process ends, also after a crash, so no stale lock file can block the next run.
import { createServer } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'

export const E2E_PIPE = '\\\\.\\pipe\\book-reader-e2e'

/** Owns the pipe and returns its release function; null when another process owns it. */
export function tryLock(pipe) {
  return new Promise((resolve, reject) => {
    const server = createServer((socket) => socket.destroy())
    server.once('error', (error) => {
      if (error.code === 'EADDRINUSE') resolve(null)
      else reject(error)
    })
    server.listen(pipe, () => {
      server.unref()
      resolve(() => new Promise((released) => server.close(() => released())))
    })
  })
}

/** Waits for the lock; `onWait` is called once, when another run has it. */
export async function waitForLock(pipe, { onWait = () => undefined, pollMs = 2000 } = {}) {
  for (let first = true; ; first = false) {
    const release = await tryLock(pipe)
    if (release !== null) return release
    if (first) onWait()
    await sleep(pollMs)
  }
}
