import { describe, expect, it, vi } from 'vitest'
import { nbBook, nbResult, type NotebookLoadResult } from '../../../../test-utils/notebook'
import { createNotebookStore } from './notebook-store'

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
  const loadNotebook = vi.fn<() => Promise<NotebookLoadResult>>()
  const store = createNotebookStore({ loadNotebook })
  return { store, loadNotebook }
}

describe('notebook store', () => {
  it('F050_AC6_startsIdleLoadsThenHoldsTheResult', async () => {
    const { store, loadNotebook } = setup()
    const answer = nbResult([nbBook(1, {}, 2)])
    const pending = later<NotebookLoadResult>()
    loadNotebook.mockReturnValueOnce(pending.promise)
    expect(store.getState()).toMatchObject({ status: 'idle', result: null })

    const done = store.getState().load()
    // catches: a store that shows 'ok' (or nothing) before main answered
    expect(store.getState().status).toBe('loading')
    pending.resolve(answer)
    await done
    expect(store.getState()).toMatchObject({ status: 'ok', result: answer })
    expect(loadNotebook).toHaveBeenCalledTimes(1)
  })

  it('F050_AC6_failureThenTryAgainLoadsAnew', async () => {
    const { store, loadNotebook } = setup()
    loadNotebook.mockRejectedValueOnce(new Error('disk is on fire'))
    await store.getState().load()
    // catches: a rejection thrown out of load (an unhandled error in the page) or a failure with no reason
    expect(store.getState().status).toBe('failed')
    expect(store.getState().result).toBeNull()
    expect(store.getState().error).toContain('disk is on fire')

    const answer = nbResult([nbBook(1)])
    loadNotebook.mockResolvedValueOnce(answer)
    await store.getState().load()
    expect(store.getState()).toMatchObject({ status: 'ok', result: answer, error: null })
    expect(loadNotebook).toHaveBeenCalledTimes(2)
  })

  it('F050_AC6_clearDropsTheRows', async () => {
    const { store, loadNotebook } = setup()
    loadNotebook.mockResolvedValueOnce(nbResult([nbBook(1, {}, 3)]))
    await store.getState().load()
    store.getState().clear()
    // catches: rows kept in memory after the Notebook was left (AC-7: the store holds no rows)
    expect(store.getState()).toMatchObject({ status: 'idle', result: null, error: null })
  })

  it('F050_AC6_leavingWhileItLoadsDropsTheLateAnswerAndNextVisitLoadsAnew', async () => {
    const { store, loadNotebook } = setup()
    const first = later<NotebookLoadResult>()
    loadNotebook.mockReturnValueOnce(first.promise)
    const firstDone = store.getState().load()
    store.getState().clear()

    first.resolve(nbResult([nbBook(1)]))
    await firstDone
    // catches: a late answer that fills the store after the Notebook was left
    expect(store.getState()).toMatchObject({ status: 'idle', result: null })

    const second = nbResult([nbBook(2)])
    loadNotebook.mockResolvedValueOnce(second)
    await store.getState().load()
    expect(store.getState()).toMatchObject({ status: 'ok', result: second })
    expect(loadNotebook).toHaveBeenCalledTimes(2)
  })

  it('F050_AC6_aLateFailureAfterLeavingShowsNoError', async () => {
    const { store, loadNotebook } = setup()
    const first = later<NotebookLoadResult>()
    loadNotebook.mockReturnValueOnce(first.promise)
    const firstDone = store.getState().load()
    store.getState().clear()
    first.reject(new Error('too late'))
    await firstDone
    // catches: an error state (or an unhandled rejection) for a load nobody waits for
    expect(store.getState()).toMatchObject({ status: 'idle', error: null })
  })

  it('F050_AC6_twoQuickVisitsTheSecondLoadsAnswerWins', async () => {
    const { store, loadNotebook } = setup()
    const first = later<NotebookLoadResult>()
    const second = later<NotebookLoadResult>()
    loadNotebook.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const a = store.getState().load()
    store.getState().clear()
    const b = store.getState().load()
    second.resolve(nbResult([nbBook(2)]))
    await b
    first.resolve(nbResult([nbBook(1)]))
    await a
    // catches: the older answer arriving last and replacing the newer one
    expect(store.getState().result?.books.map((book) => book.key)).toEqual([nbBook(2).key])
  })
})
