// F-019's in-memory OCR results for the open book (moved here from index.ts by F-020), and the
// read-only path F-020's search uses.
//
//   the queue / the OCR layer ──► remember(page) ──► window pages + the latest 10 kept
//   search ──► readOcrPageFrom(memory, fetch, page) ──► memory hit, else the cache; never remembered
//
// Search may read hundreds of pages; if each read were remembered, memory would hold the latest 10
// plus whatever search happened to read last, and the shown pages' results could be pushed out.
import type { OcrPage } from '../../../../shared/ipc'

export interface OcrMemory {
  /** The kept result, without changing its age. */
  get(page: number): OcrPage | undefined
  /** F-019's rule: keeps the render window's pages and the latest `latest` others. */
  remember(page: number, result: OcrPage): void
  clear(): void
  size(): number
}

export function createOcrMemory(deps: { windowPages(): readonly number[]; latest: number }): OcrMemory {
  /** page → result; insertion order = newest last. */
  const memory = new Map<number, OcrPage>()
  return {
    get: (page) => memory.get(page),
    remember(page, result) {
      memory.delete(page)
      memory.set(page, result)
      const windowPages = new Set(deps.windowPages())
      const others = [...memory.keys()].filter((n) => !windowPages.has(n))
      for (const n of others.slice(0, Math.max(0, others.length - deps.latest))) memory.delete(n)
    },
    clear: () => memory.clear(),
    size: () => memory.size
  }
}

/** Memory first, else fetch; never remembers, never starts anything; a rejection → null. */
export async function readOcrPageFrom(
  memory: Pick<OcrMemory, 'get'>,
  fetch: (page: number) => Promise<OcrPage | null>,
  page: number
): Promise<OcrPage | null> {
  const kept = memory.get(page)
  if (kept !== undefined) return kept
  try {
    return await fetch(page)
  } catch {
    return null
  }
}
