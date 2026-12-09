// F-018 AC-1: the packaged smoke test has no test hook, so it learns that a book's first page was
// drawn from one fixed log line. Main accepts 'info' through `log:write` only for this exact text.
import { FIRST_PAGE_DRAWN } from '../../../../shared/ipc'

/**
 * Returns a function that sends FIRST_PAGE_DRAWN the first time it sees each document object;
 * later renders of the same document send nothing. A WeakSet, so closed documents are freed.
 */
export function createFirstDrawReporter(send: (message: string) => void): (doc: object) => void {
  const seen = new WeakSet<object>()
  return (doc) => {
    if (seen.has(doc)) return
    seen.add(doc)
    send(FIRST_PAGE_DRAWN)
  }
}
