import { describe, expect, it, vi } from 'vitest'
import { newText, stored } from '../../../../test-utils/highlights'
import type { Highlight, HighlightChanges, HighlightsLoadResult, NewHighlight } from '../../../shared/ipc'
import { createHighlightsStore, type OpenedBookRef } from './highlights-store'
import { createNoticesStore } from './notices-store'

const ref = (name: string, pageCount = 65): OpenedBookRef => ({
  path: `D:\\Books\\${name}`,
  fileName: name,
  fingerprint: `fp-${name}`,
  pageCount,
  fileSize: 1000 + pageCount
})
const keyFor = (name: string): string => `${name.length}`.padStart(32, 'a')

const loadResult = (
  name: string,
  highlights: Highlight[],
  extra: Partial<HighlightsLoadResult> = {}
): HighlightsLoadResult => ({
  bookKey: keyFor(name),
  status: 'ok',
  highlights,
  hiddenCount: 0,
  readOnly: false,
  ...extra
})

/** A promise you settle by hand. */
function later<T>(): { promise: Promise<T>; resolve(value: T): void; reject(error: unknown): void } {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function setup() {
  const api = {
    loadHighlights: vi.fn<(book: unknown) => Promise<HighlightsLoadResult>>(),
    addHighlight: vi.fn<(key: string, input: NewHighlight) => Promise<Highlight>>(),
    addHighlightPair: vi.fn<(key: string, inputs: readonly [NewHighlight, NewHighlight]) => Promise<Highlight[]>>(),
    removeHighlight: vi.fn<(key: string, id: string) => Promise<Highlight[]>>(),
    restoreHighlights: vi.fn<(key: string, items: readonly Highlight[]) => Promise<Highlight[]>>(),
    updateHighlight: vi.fn<(key: string, id: string, changes: HighlightChanges) => Promise<Highlight[]>>(),
  }
  const notices = createNoticesStore()
  const warn = vi.fn<(message: string) => void>()
  const store = createHighlightsStore({ api, notices, warn })
  const toasts = (): string[] => notices.getState().notices.map((n) => n.message)
  return { api, notices, warn, store, toasts }
}

/** A store with `name` loaded and `highlights` in it. */
async function loaded(name: string, highlights: Highlight[], extra: Partial<HighlightsLoadResult> = {}) {
  const s = setup()
  s.api.loadHighlights.mockResolvedValue(loadResult(name, highlights, extra))
  await s.store.getState().load(ref(name))
  return s
}

describe('highlights store', () => {
  it('F007_AC1_loadFillsStoreNewestWins', async () => {
    const { api, store } = setup()
    const first = later<HighlightsLoadResult>()
    const second = later<HighlightsLoadResult>()
    api.loadHighlights.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    expect(store.getState().status).toBe('none')

    const loadA = store.getState().load(ref('A.pdf'))
    expect(store.getState().status).toBe('loading')
    expect(store.getState().book).toBeNull()
    expect(store.getState().highlights).toEqual([])
    const loadB = store.getState().load(ref('B.pdf'))
    expect(store.getState().status).toBe('loading')
    expect(api.loadHighlights).toHaveBeenCalledTimes(2)
    expect(api.loadHighlights.mock.calls[0]?.[0]).toEqual({
      path: 'D:\\Books\\A.pdf',
      fingerprint: 'fp-A.pdf',
      pageCount: 65,
      fileSize: 1065
    })

    // the newer load finishes first, the older one last: the older result is dropped
    const forB = [stored(2, 5, 'for B')]
    second.resolve(loadResult('B.pdf', forB))
    await loadB
    expect(store.getState().status).toBe('ok')
    expect(store.getState().highlights).toEqual(forB)
    first.resolve(loadResult('A.pdf', [stored(1, 2, 'for A')]))
    await loadA
    expect(store.getState().status).toBe('ok')
    expect(store.getState().highlights).toEqual(forB)
    expect(store.getState().book).toEqual({ path: 'D:\\Books\\B.pdf', bookKey: keyFor('B.pdf') })
    expect(store.getState().readOnly).toBe(false)
  })

  it('F007_AC1_removeAndRestoreUpdateAfterMain', async () => {
    const one = stored(1, 2)
    const two = stored(2, 3)
    const { api, store } = await loaded('A.pdf', [one, two])
    const key = keyFor('A.pdf')

    const removing = later<Highlight[]>()
    api.removeHighlight.mockReturnValueOnce(removing.promise)
    const removed = store.getState().remove(one.id)
    expect(api.removeHighlight).toHaveBeenCalledWith(key, one.id)
    expect(store.getState().highlights).toEqual([one, two]) // not before main resolves
    removing.resolve([one])
    await expect(removed).resolves.toEqual([one])
    expect(store.getState().highlights).toEqual([two])

    const restoring = later<Highlight[]>()
    api.restoreHighlights.mockReturnValueOnce(restoring.promise)
    const restored = store.getState().restore([one])
    expect(api.restoreHighlights).toHaveBeenCalledWith(key, [one])
    expect(store.getState().highlights).toEqual([two])
    restoring.resolve([one])
    await restored
    expect(store.getState().highlights.map((h) => h.id).sort()).toEqual([one.id, two.id].sort())

    const adding = later<Highlight>()
    api.addHighlight.mockReturnValueOnce(adding.promise)
    const added = store.getState().add(newText(9, 'new'))
    expect(store.getState().highlights).toHaveLength(2)
    const fresh = stored(3, 9, 'new')
    adding.resolve(fresh)
    expect(await added).toEqual(fresh)
    expect(store.getState().highlights.map((h) => h.id)).toContain(fresh.id)
    expect(store.getState().highlights).toHaveLength(3)
  })

  it('F007_AC4_changedLoadShowsOneToast', async () => {
    const { toasts, notices, store } = await loaded('Rahula.pdf', [], { status: 'changed', hiddenCount: 3 })
    expect(store.getState().status).toBe('changed')
    expect(store.getState().highlights).toEqual([])
    expect(store.getState().hiddenCount).toBe(3)
    expect(toasts()).toEqual([
      '"Rahula.pdf" has changed since you highlighted it, so its 3 old highlights are hidden. They stay saved; new highlights start a fresh list.'
    ])
    expect(notices.getState().notices[0]?.tone).toBe('storage')
  })

  it('F007_AC4_addOnChangedSetsOkAndOnlyNew', async () => {
    const { api, store } = await loaded('Rahula.pdf', [], { status: 'changed', hiddenCount: 3 })
    const fresh = stored(7, 1, 'new on the new file')
    api.addHighlight.mockResolvedValueOnce(fresh)

    await store.getState().add(newText(1, 'new on the new file'))

    expect(store.getState().status).toBe('ok')
    expect(store.getState().hiddenCount).toBe(0)
    expect(store.getState().highlights).toEqual([fresh])
  })

  it('F007_AC5_limitShowsToastWithoutCallingMain', async () => {
    const full = Array.from({ length: 5000 }, (_, i) => stored(i + 1, 1 + (i % 65), `s${i}`))
    const { api, store, toasts } = await loaded('Rahula.pdf', full)

    await expect(store.getState().add(newText(2, 'the 5,001st'))).rejects.toBeInstanceOf(Error)
    expect(api.addHighlight).not.toHaveBeenCalled()
    expect(toasts()).toContain(
      '"Rahula.pdf" already has 5,000 highlights, the most Book Reader keeps for one book.'
    )

    await expect(store.getState().restore([stored(9000, 2)])).rejects.toBeInstanceOf(Error)
    expect(api.restoreHighlights).not.toHaveBeenCalled()
    expect(store.getState().highlights).toHaveLength(5000)
  })

  it('F007_AC6_rejectedAddKeepsStore', async () => {
    const existing = [stored(1, 2)]
    const { api, store, warn, toasts } = await loaded('Rahula.pdf', existing)
    class RefusedError extends Error {
      override name = 'RefusedError'
    }
    const failure = new RefusedError('the highlight text zebra-quartz-7 was refused')
    api.addHighlight.mockRejectedValueOnce(failure)
    const before = store.getState()

    await expect(store.getState().add(newText(2, 'zebra-quartz-7'))).rejects.toBe(failure)

    expect(store.getState().highlights).toEqual(existing)
    expect(store.getState().status).toBe(before.status)
    expect(store.getState().hiddenCount).toBe(0)
    expect(warn).toHaveBeenCalledTimes(1)
    const line = String(warn.mock.calls[0]?.[0])
    expect(line).toContain('RefusedError')
    expect(line).not.toContain('zebra-quartz-7')
    expect(toasts()).toEqual([]) // refusals other than the limit only log
  })

  it('F007_AC1_loadRejectsStatusNone', async () => {
    // learner decision 3
    const { api, store, warn, toasts } = setup()
    class IpcFailure extends Error {
      override name = 'IpcFailure'
    }
    api.loadHighlights.mockRejectedValueOnce(new IpcFailure('Error invoking remote method D:\\Books\\x.pdf'))

    await store.getState().load(ref('Rahula.pdf')).catch(() => undefined)

    expect(store.getState().status).toBe('none')
    expect(store.getState().book).toBeNull()
    expect(store.getState().highlights).toEqual([])
    expect(warn).toHaveBeenCalledTimes(1)
    const line = String(warn.mock.calls[0]?.[0])
    expect(line).toContain('IpcFailure')
    expect(line).not.toContain('D:\\Books')
    expect(toasts()).toEqual([])
  })
})

describe('highlights store: selection (F-008)', () => {
  const textSelection = {
    kind: 'text' as const,
    pages: [{ page: 2, rects: [[54, 517.7, 306.5, 527.9] as [number, number, number, number]], text: 'S1' }]
  }

  it('F008_AC4_oneSelectionAtATime', async () => {
    const { store, api } = await loaded('A.pdf', [stored(1)])
    expect(store.getState().selection).toBeNull()
    expect(store.getState().selectedId).toBeNull()

    // A selection clears the selected highlight, and selecting a highlight clears the selection.
    store.getState().select(stored(1).id)
    expect(store.getState().selectedId).toBe(stored(1).id)
    store.getState().setSelection(textSelection)
    expect(store.getState().selection).toEqual(textSelection)
    expect(store.getState().selectedId).toBeNull()
    store.getState().select(stored(1).id)
    expect(store.getState().selection).toBeNull()
    expect(store.getState().selectedId).toBe(stored(1).id)

    // An area selection (F-009 sets it) works the same way.
    const area = { kind: 'area' as const, page: 3, box: { x: 1, y: 2, width: 30, height: 40 } }
    store.getState().setSelection(area)
    expect(store.getState().selection).toEqual(area)
    expect(store.getState().selectedId).toBeNull()

    // select(null) and setSelection(null) clear what they own; clearSelection clears both.
    store.getState().select(null)
    expect(store.getState().selectedId).toBeNull()
    store.getState().setSelection(textSelection)
    store.getState().setSelection(null)
    expect(store.getState().selection).toBeNull()
    store.getState().select(stored(1).id)
    store.getState().clearSelection()
    expect(store.getState().selection).toBeNull()
    expect(store.getState().selectedId).toBeNull()

    // A new load clears both.
    store.getState().setSelection(textSelection)
    api.loadHighlights.mockResolvedValue(loadResult('B.pdf', []))
    await store.getState().load(ref('B.pdf'))
    expect(store.getState().selection).toBeNull()
    store.getState().select(stored(1).id)
    api.loadHighlights.mockResolvedValue(loadResult('C.pdf', []))
    await store.getState().load(ref('C.pdf'))
    expect(store.getState().selectedId).toBeNull()
  })
})

describe('highlights store: update (F-016)', () => {
  it('F016_AC2_updateChangesStoreOnlyAfterResolve', async () => {
    const items = [stored(1, 2), stored(2, 3), stored(3, 4)]
    const { store, api } = await loaded('A.pdf', items)
    const gate = later<Highlight[]>()
    api.updateHighlight.mockReturnValueOnce(gate.promise)

    const pending = store.getState().update(items[1].id, { color: 'sky', note: 'hello' })
    await Promise.resolve()
    // sent for the open book, and the store has not changed yet
    expect(api.updateHighlight).toHaveBeenCalledWith(keyFor('A.pdf'), items[1].id, { color: 'sky', note: 'hello' })
    expect(store.getState().highlights).toEqual(items)

    const updated = { ...items[1], color: 'sky', note: 'hello' } as Highlight
    gate.resolve([updated])
    await expect(pending).resolves.toEqual([updated])
    // replaced in place: same position, other items untouched
    expect(store.getState().highlights).toEqual([items[0], updated, items[2]])

    // a rejection leaves the store as it is, and rejects
    api.updateHighlight.mockRejectedValueOnce(new Error('could not save'))
    await expect(store.getState().update(items[0].id, { color: 'pink' })).rejects.toBeInstanceOf(Error)
    expect(store.getState().highlights).toEqual([items[0], updated, items[2]])
  })

  it('F016_AC2_updateForClosedBookDoesNotChangeTheNewBook', async () => {
    const a = [stored(1, 2)]
    const b = [stored(2, 3), stored(1, 4)] // same id as in book A on purpose
    const { store, api } = await loaded('A.pdf', a)
    const gate = later<Highlight[]>()
    api.updateHighlight.mockReturnValueOnce(gate.promise)

    // the editor keeps its own book key; the reader opens another book meanwhile
    const pending = store.getState().update(a[0].id, { note: 'late note' }, keyFor('A.pdf'))
    api.loadHighlights.mockResolvedValue(loadResult('B.pdf', b))
    await store.getState().load(ref('B.pdf'))
    expect(store.getState().highlights).toEqual(b)

    gate.resolve([{ ...a[0], note: 'late note' } as Highlight])
    await pending
    // sent for book A, and book B's list is untouched
    expect(api.updateHighlight).toHaveBeenCalledWith(keyFor('A.pdf'), a[0].id, { note: 'late note' })
    expect(store.getState().highlights).toEqual(b)
  })
})
