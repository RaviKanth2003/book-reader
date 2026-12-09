import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { RecentBook } from '../../../../shared/ipc'

const refreshLibrary = vi.fn(async () => undefined)
vi.mock('./index', () => ({ refreshLibrary: () => refreshLibrary() }))
vi.mock('../../app-log', () => ({ warn: vi.fn() }))
vi.mock('../../pdf', () => ({
  loadDocument: async () => ({ fingerprint: 'fp', pageCount: 2, destroy: async () => undefined })
}))

const { relocateBook } = await import('./relocate-book')

const recent = { path: 'C:/Books/old.pdf', fileName: 'old.pdf' } as RecentBook
const refused = (field: string, reason: string): Error =>
  new Error(`Error invoking remote method 'book:relocate': Error: book:relocate was refused: "${field}" (${reason}).`)

function stubBridge(relocateBook: () => Promise<never>): void {
  vi.stubGlobal('window', {
    bookReader: {
      relocateDialog: async () => 'C:/Books/new.pdf',
      readBook: async () => ({
        ok: true,
        path: 'C:/Books/new.pdf',
        fileName: 'new.pdf',
        bytes: new Uint8Array(3)
      }),
      relocateBook
    }
  })
}

describe('relocateBook, rejected by main', () => {
  beforeEach(() => refreshLibrary.mockClear())
  afterEach(() => vi.unstubAllGlobals())

  test.each(['not-missing', 'not-recent'])('a %s refusal refreshes the library so the cards are current', async (reason) => {
    stubBridge(async () => {
      throw refused('oldPath', reason)
    })
    await relocateBook(recent)
    expect(refreshLibrary).toHaveBeenCalledTimes(1)
  })

  test('a write failure does not refresh the library', async () => {
    stubBridge(async () => {
      throw new Error("Couldn't save x.json.")
    })
    await relocateBook(recent)
    expect(refreshLibrary).not.toHaveBeenCalled()
  })
})
