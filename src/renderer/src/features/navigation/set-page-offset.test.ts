import { describe, expect, it, vi } from 'vitest'
import type { BookPageOffsetResult } from '../../../../shared/ipc'
import { setPageOffsetFlow } from './set-page-offset'

const KEY = 'k'.repeat(32)

function make(call?: (key: string, offset: number) => Promise<BookPageOffsetResult>) {
  const setBookPageOffset = vi.fn(
    call ?? ((_key: string, offset: number) => Promise.resolve({ pageOffset: offset, readOnly: false }))
  )
  const setStoreOffset = vi.fn<(n: number) => void>()
  const warn = vi.fn<(message: string) => void>()
  const deps = { bookKey: KEY as string | null, setBookPageOffset, setStoreOffset, warn }
  return { deps, setBookPageOffset, setStoreOffset, warn }
}

describe('setPageOffsetFlow (F-040)', () => {
  // Catches: a flow that sends an invalid number to main (or has its own range rule), one that
  // shows a different message than the spec's, or one that touches the store on a refused input.
  it('F040_AC8_invalidInputSendsNothing', async () => {
    const w = make()
    for (const bad of ['3', '0', '-1', '1.5', 'abc', '', '  ']) {
      expect(await setPageOffsetFlow(bad, 2, w.deps), JSON.stringify(bad)).toEqual({
        ok: false,
        message: 'Enter a whole number from 1 to 2.'
      })
    }
    expect(await setPageOffsetFlow('500', 1500, w.deps)).toEqual({
      ok: false,
      message: 'Enter a whole number from 501 to 1500.'
    })
    expect(w.setBookPageOffset).not.toHaveBeenCalled()
    expect(w.setStoreOffset).not.toHaveBeenCalled()
  })

  // Catches: the offset sent as the printed number (not pdfPage - printed), a store that keeps
  // the old value when the file is read-only (session-only change), "Use PDF page numbers" that
  // does not send 0, and a rejection that is swallowed or changes the store.
  it('F040_AC8_setPageOffsetFlowRejects', async () => {
    const ok = make()
    expect(await setPageOffsetFlow('2', 4, ok.deps)).toEqual({ ok: true })
    expect(ok.setBookPageOffset).toHaveBeenCalledWith(KEY, 2)
    expect(ok.setStoreOffset).toHaveBeenCalledWith(2)

    // the clear button: null sends 0 whatever the page
    const clear = make()
    expect(await setPageOffsetFlow(null, 3, clear.deps)).toEqual({ ok: true })
    expect(clear.setBookPageOffset).toHaveBeenCalledWith(KEY, 0)
    expect(clear.setStoreOffset).toHaveBeenCalledWith(0)

    // entering the PDF page's own number is offset 0
    const same = make()
    expect(await setPageOffsetFlow('2', 2, same.deps)).toEqual({ ok: true })
    expect(same.setBookPageOffset).toHaveBeenCalledWith(KEY, 0)

    // a read-only file: the store still gets the value (session only)
    const readOnly = make((_key, offset) => Promise.resolve({ pageOffset: offset, readOnly: true }))
    expect(await setPageOffsetFlow('1', 3, readOnly.deps)).toEqual({ ok: true })
    expect(readOnly.setStoreOffset).toHaveBeenCalledWith(2)

    // the store takes the number main answered
    const answered = make(() => Promise.resolve({ pageOffset: 7, readOnly: false }))
    await setPageOffsetFlow('1', 3, answered.deps)
    expect(answered.setStoreOffset).toHaveBeenCalledWith(7)

    // a rejecting call: the message, the store untouched, one warning without text of the error
    const failing = make(() =>
      Promise.reject(Object.assign(new Error('secret-text'), { name: 'RefusedError' }))
    )
    expect(await setPageOffsetFlow('1', 3, failing.deps)).toEqual({
      ok: false,
      message: "Couldn't set the page numbers."
    })
    expect(failing.setStoreOffset).not.toHaveBeenCalled()
    for (const [line] of failing.warn.mock.calls as string[][]) expect(line).not.toContain('secret')

    // no book key (the load failed): nothing is sent, nothing changes
    const noKey = make()
    noKey.deps.bookKey = null
    expect((await setPageOffsetFlow('1', 3, noKey.deps)).ok).toBe(false)
    expect(noKey.setBookPageOffset).not.toHaveBeenCalled()
    expect(noKey.setStoreOffset).not.toHaveBeenCalled()
  })
})
