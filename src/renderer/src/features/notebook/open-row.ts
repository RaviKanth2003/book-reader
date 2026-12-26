// F-051: a row opens its book at its highlight. Every dependency is injected.
//
//   the row's book is open ──────────────────────────────► wait for highlights ─► jump
//   else: missing / network ─► toast
//         library:open (allow) ─► the opener (as a Library card) ─► wait ───────► jump
//
// The newest click wins: after every wait, an older one stops.
import type { OpenOutcome } from '../../../../shared/e2e'
import type { NotebookBook } from '../../../../shared/ipc'
import { isSameBookPath } from '../../lib/book-file'
import { cantOpenMessage, HIGHLIGHT_GONE, networkRowMessage } from '../../lib/notebook-messages'

export interface RowTarget {
  path: string
  fileName: string
  place: NotebookBook['place']
  highlightId: string
}

export interface RowOpenerDeps {
  openBookPath(): string | null
  /** library:open: main accepts only a path it handed out. */
  allow(path: string): Promise<boolean>
  open(path: string): Promise<OpenOutcome>
  /** Resolves once no highlights are loading; true when they are `path`'s. */
  highlightsReady(path: string): Promise<boolean>
  has(id: string): boolean
  jump(id: string): void
  hideLibrary(): void
  toast(message: string): void
}

export function createRowOpener(deps: RowOpenerDeps): { openRow(target: RowTarget): Promise<void> } {
  let latest = 0
  return {
    async openRow({ path, fileName, place, highlightId }) {
      const mine = ++latest
      const stale = (): boolean => mine !== latest
      const isOpen = (): boolean => isSameBookPath(path, deps.openBookPath())

      if (isOpen()) {
        // Nothing to open, but an open still under way (an earlier click) must not replace the book.
        void deps.open(path)
      } else {
        if (place === 'missing') return deps.toast(cantOpenMessage(fileName, path))
        if (place === 'network') return deps.toast(networkRowMessage(fileName))
        const allowed = await deps.allow(path).catch(() => false)
        if (stale()) return
        if (!allowed) return deps.toast(cantOpenMessage(fileName, path))
        const outcome = await deps.open(path)
        // A failed open has said why already (F-001).
        if (stale() || (outcome !== 'opened' && outcome !== 'unchanged') || !isOpen()) return
      }

      const ready = await deps.highlightsReady(path)
      if (stale() || !isOpen()) return
      if (ready && deps.has(highlightId)) return deps.jump(highlightId)
      deps.hideLibrary()
      deps.toast(HIGHLIGHT_GONE)
    }
  }
}
