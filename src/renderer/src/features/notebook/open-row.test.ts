// F-051: opening a row. Two quick clicks, and a book opened by something else in between.
import { describe, expect, it, vi } from 'vitest'
import { createRowOpener, type RowTarget } from './open-row'

const A = 'D:\\Books\\a.pdf'
const B = 'D:\\Books\\b.pdf'
const OTHER = 'D:\\Books\\other.pdf'
const target = (path: string, highlightId: string): RowTarget => ({
  path,
  fileName: path.split('\\').pop() as string,
  place: 'ok',
  highlightId
})

function setup() {
  let current: string | null = null
  const opens: Array<{ path: string; finish(nowOpen?: string): void }> = []
  const jump = vi.fn<(id: string) => void>()
  const toast = vi.fn<(message: string) => void>()
  const opener = createRowOpener({
    openBookPath: () => current,
    allow: () => Promise.resolve(true),
    open: (path) =>
      new Promise((resolve) => {
        opens.push({
          path,
          finish: (nowOpen = path) => {
            current = nowOpen
            resolve('opened')
          }
        })
      }),
    highlightsReady: (path) => Promise.resolve(current === path),
    has: () => true,
    jump,
    hideLibrary: vi.fn(),
    toast
  })
  return { opener, opens, jump, toast, setCurrent: (path: string) => (current = path) }
}

describe('notebook row opener', () => {
  it('F051_AC3_secondRowClickWins', async () => {
    for (const firstToFinish of [0, 1]) {
      const w = setup()
      const first = w.opener.openRow(target(A, 'h-a'))
      await vi.waitFor(() => expect(w.opens).toHaveLength(1))
      const second = w.opener.openRow(target(B, 'h-b'))
      await vi.waitFor(() => expect(w.opens).toHaveLength(2))
      // Whichever open ends first, the book on screen is the second click's.
      w.opens[firstToFinish]!.finish(firstToFinish === 0 ? A : B)
      w.opens[1 - firstToFinish]!.finish(B)
      await Promise.all([first, second])
      expect(w.jump.mock.calls, `first to finish: ${firstToFinish}`).toEqual([['h-b']])
      expect(w.toast).not.toHaveBeenCalled()
    }

    // Another book is on screen by the time the open ends: no jump into it, no toast about it.
    const w = setup()
    const done = w.opener.openRow(target(A, 'h-a'))
    await vi.waitFor(() => expect(w.opens).toHaveLength(1))
    w.opens[0]!.finish(OTHER)
    await done
    expect(w.jump).not.toHaveBeenCalled()
    expect(w.toast).not.toHaveBeenCalled()
  })
})
