import { describe, expect, it, vi } from 'vitest'
import type { HighlightChanges } from '../../../../shared/ipc'
import { createNoteDraft, NOTE_SAVE_DELAY_MS, type NoteDraftDeps } from './note-draft'

const KEY = 'a'.repeat(32)
const ID = '00000000-0000-4000-8000-000000000001'

function later<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}
const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

/** A draft over a fake clock: `advance(ms)` runs the timers that are due. */
function setup(initial: string | null = null, save?: NoteDraftDeps['save']) {
  let now = 0
  let nextHandle = 1
  const timers = new Map<number, { at: number; fn: () => void }>()
  const saves = vi.fn<NoteDraftDeps['save']>(save ?? (() => Promise.resolve({})))
  const states: Array<{ text: string; notSaved: boolean }> = []
  const draft = createNoteDraft({
    bookKey: KEY,
    id: ID,
    initial,
    save: saves,
    setTimer: (fn, ms) => {
      const handle = nextHandle++
      timers.set(handle, { at: now + ms, fn })
      return handle
    },
    clearTimer: (handle) => {
      timers.delete(handle as number)
    },
    onChange: (state) => states.push({ ...state })
  })
  const advance = async (ms: number): Promise<void> => {
    now += ms
    for (const [handle, timer] of [...timers]) {
      if (timer.at <= now) {
        timers.delete(handle)
        timer.fn()
      }
    }
    await flush()
  }
  const changes = (): HighlightChanges[] => saves.mock.calls.map(([, , c]) => c)
  return { draft, saves, advance, changes, states, pendingTimers: () => timers.size }
}

describe('note draft', () => {
  it('F016_AC3_draftDebounceCloseEmptyUnchangedNewestWins', async () => {
    expect(NOTE_SAVE_DELAY_MS).toBe(1000)

    // saves 1 s after the LAST keystroke, to the book it was opened for
    const a = setup()
    a.draft.setText('F')
    await a.advance(600)
    a.draft.setText('First line')
    await a.advance(600) // 1.2 s after the first key, 0.6 s after the last
    expect(a.saves).not.toHaveBeenCalled()
    await a.advance(400)
    expect(a.saves).toHaveBeenCalledTimes(1)
    expect(a.saves).toHaveBeenCalledWith(KEY, ID, { note: 'First line' })
    expect(a.draft.text).toBe('First line')
    expect(a.draft.notSaved).toBe(false)
    expect(a.states.at(-1)).toEqual({ text: 'First line', notSaved: false })

    // close saves at once, without waiting for the timer, and the timer does not save again
    const b = setup()
    b.draft.setText('typed just now')
    await b.draft.close()
    expect(b.changes()).toEqual([{ note: 'typed just now' }])
    expect(b.pendingTimers()).toBe(0)
    await b.advance(5000)
    expect(b.saves).toHaveBeenCalledTimes(1)

    // an empty draft sends note: null
    const c = setup('old note')
    c.draft.setText('')
    await c.draft.close()
    expect(c.changes()).toEqual([{ note: null }])

    // unchanged text sends nothing: not by timer, not on close
    const d = setup('same note')
    d.draft.setText('same note')
    await d.advance(2000)
    await d.draft.close()
    expect(d.saves).not.toHaveBeenCalled()
    // typing and undoing it before the save is the same
    const e = setup('same note')
    e.draft.setText('same note!')
    e.draft.setText('same note')
    await e.advance(2000)
    await e.draft.close()
    expect(e.saves).not.toHaveBeenCalled()
    // no note and still empty: nothing to send
    const f = setup(null)
    f.draft.setText('')
    await f.draft.close()
    expect(f.saves).not.toHaveBeenCalled()
    // a saved text equal to the new one is not sent twice
    const g = setup()
    g.draft.setText('once')
    await g.advance(1000)
    await g.draft.close()
    expect(g.changes()).toEqual([{ note: 'once' }])

    // one save in flight at a time, the newest text wins
    const gates: Array<ReturnType<typeof later<unknown>>> = []
    const h = setup(null, () => {
      const gate = later<unknown>()
      gates.push(gate)
      return gate.promise
    })
    h.draft.setText('one')
    await h.advance(1000)
    expect(gates).toHaveLength(1)
    h.draft.setText('two')
    await h.advance(1000)
    h.draft.setText('three')
    await h.advance(1000)
    // the first save is still pending: nothing else was sent
    expect(h.saves).toHaveBeenCalledTimes(1)
    gates[0].resolve({})
    await flush()
    expect(h.saves).toHaveBeenCalledTimes(2)
    expect(h.changes()).toEqual([{ note: 'one' }, { note: 'three' }])
    gates[1].resolve({})
    await flush()
    expect(h.saves).toHaveBeenCalledTimes(2)
    // close waits for the save in flight and sends the newest text
    h.draft.setText('four')
    const closing = h.draft.close()
    await flush()
    expect(h.saves).toHaveBeenCalledTimes(3)
    expect(h.changes().at(-1)).toEqual({ note: 'four' })
    gates[2].resolve({})
    await closing
    expect(h.draft.notSaved).toBe(false)
  })

  it('F016_AC5_draftKeepsTextWhenSaveRejects', async () => {
    // a rejection keeps the text and marks it not saved; the next keystroke retries and clears it
    let failing = true
    const a = setup('old', () => (failing ? Promise.reject(new Error('could not save')) : Promise.resolve({})))
    a.draft.setText('new text')
    await a.advance(1000)
    expect(a.saves).toHaveBeenCalledTimes(1)
    expect(a.draft.notSaved).toBe(true)
    expect(a.draft.text).toBe('new text')
    expect(a.states.at(-1)).toEqual({ text: 'new text', notSaved: true })

    failing = false
    a.draft.setText('new text, more')
    expect(a.draft.text).toBe('new text, more')
    await a.advance(1000)
    expect(a.saves).toHaveBeenCalledTimes(2)
    expect(a.changes()[1]).toEqual({ note: 'new text, more' })
    expect(a.draft.notSaved).toBe(false)
    expect(a.states.at(-1)).toEqual({ text: 'new text, more', notSaved: false })

    // closing retries too, even with the same text
    failing = true
    const b = setup('old', () => (failing ? Promise.reject(new Error('could not save')) : Promise.resolve({})))
    b.draft.setText('keep me')
    await b.advance(1000)
    expect(b.draft.notSaved).toBe(true)
    failing = false
    await b.draft.close()
    expect(b.saves).toHaveBeenCalledTimes(2)
    expect(b.changes()[1]).toEqual({ note: 'keep me' })
    expect(b.draft.notSaved).toBe(false)

    // a close that fails keeps the text and the flag
    const c = setup('old', () => Promise.reject(new Error('could not save')))
    c.draft.setText('still here')
    await c.draft.close().catch(() => undefined)
    expect(c.draft.notSaved).toBe(true)
    expect(c.draft.text).toBe('still here')
  })

  it('F016_review_flushSyncSkipsUnchangedTextAndSavesOnce', async () => {
    const saveSync = vi.fn<(bookKey: string, id: string, changes: HighlightChanges) => boolean>(() => true)
    const mk = (initial: string | null) =>
      createNoteDraft({
        bookKey: KEY,
        id: ID,
        initial,
        save: () => Promise.resolve({}),
        saveSync,
        setTimer: () => 1,
        clearTimer: () => undefined,
        onChange: () => undefined
      })
    // unchanged text: nothing is sent
    mk('same').flushSync()
    expect(saveSync).not.toHaveBeenCalled()
    // changed text: sent once; a second flush has nothing new
    const draft = mk(null)
    draft.setText('typed')
    draft.flushSync()
    draft.flushSync()
    expect(saveSync).toHaveBeenCalledTimes(1)
    expect(saveSync).toHaveBeenCalledWith(KEY, ID, { note: 'typed' })
    // cleared text sends null; a refusal keeps the text unsaved so a later flush tries again
    saveSync.mockReturnValueOnce(false)
    const other = mk('old')
    other.setText('')
    other.flushSync()
    other.flushSync()
    expect(saveSync).toHaveBeenCalledTimes(3)
    expect(saveSync).toHaveBeenLastCalledWith(KEY, ID, { note: null })
  })
})
