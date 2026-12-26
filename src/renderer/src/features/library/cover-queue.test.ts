import { win32 } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { ReadBookResult } from '../../../../shared/ipc'
import { PageRenderError, PdfLoadError } from '../../pdf/errors'
import type { CoverState } from '../../stores/library-store'
import { createCoverQueue, type CoverQueueDeps } from './cover-queue'

type RenderResult = { blob: Blob; title: string | null }
const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
const path = (name: string): string => `D:\\Books\\${name}.pdf`
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])

const okRead = (p: string): ReadBookResult => ({
  ok: true,
  path: p,
  fileName: win32.basename(p),
  bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])
})

interface Harness {
  deps: CoverQueueDeps
  read: ReturnType<typeof vi.fn<CoverQueueDeps['read']>>
  render: ReturnType<typeof vi.fn<CoverQueueDeps['render']>>
  save: ReturnType<typeof vi.fn<CoverQueueDeps['save']>>
  readTitle: ReturnType<typeof vi.fn<CoverQueueDeps['readTitle']>>
  saveTitle: ReturnType<typeof vi.fn<CoverQueueDeps['saveTitle']>>
  setTitle: ReturnType<typeof vi.fn<CoverQueueDeps['setTitle']>>
  needs: ReturnType<typeof vi.fn<CoverQueueDeps['needs']>>
  setState: ReturnType<typeof vi.fn<CoverQueueDeps['setState']>>
  warn: ReturnType<typeof vi.fn<CoverQueueDeps['warn']>>
  /** The last state each path was given. */
  finalStates(): Record<string, CoverState>
  maxInFlight(): number
}

function harness(
  overrides: {
    read?: CoverQueueDeps['read']
    render?: CoverQueueDeps['render']
    save?: CoverQueueDeps['save']
    needs?: CoverQueueDeps['needs']
    saveTitle?: CoverQueueDeps['saveTitle']
  } = {}
): Harness {
  let inFlight = 0
  let max = 0
  const enter = (): void => {
    inFlight += 1
    max = Math.max(max, inFlight)
  }
  const read = vi.fn<CoverQueueDeps['read']>(
    overrides.read ??
      (async (p) => {
        enter()
        await tick()
        return okRead(p)
      })
  )
  const render = vi.fn<CoverQueueDeps['render']>(
    overrides.render ??
      (async () => {
        await tick()
        return { blob: new Blob([WEBP]), title: null }
      })
  )
  const save = vi.fn<CoverQueueDeps['save']>(
    overrides.save ??
      (async () => {
        await tick()
        inFlight -= 1
      })
  )
  const setState = vi.fn<CoverQueueDeps['setState']>()
  const readTitle = vi.fn<CoverQueueDeps['readTitle']>(async () => {
    await tick()
    return 'Read Title'
  })
  const saveTitle = vi.fn<CoverQueueDeps['saveTitle']>(overrides.saveTitle ?? (async () => undefined))
  const setTitle = vi.fn<CoverQueueDeps['setTitle']>()
  const needs = vi.fn<CoverQueueDeps['needs']>(overrides.needs ?? (() => 'cover'))
  const warn = vi.fn<CoverQueueDeps['warn']>()
  return {
    deps: { read, render, readTitle, save, saveTitle, setTitle, needs, setState, warn },
    readTitle,
    saveTitle,
    setTitle,
    needs,
    read,
    render,
    save,
    setState,
    warn,
    finalStates: () => {
      const result: Record<string, CoverState> = {}
      for (const [p, state] of setState.mock.calls) result[p] = state
      return result
    },
    maxInFlight: () => max
  }
}

describe('cover queue', () => {
  it('F011_AC2_queueRunsOneAtATime', async () => {
    const h = harness()
    const queue = createCoverQueue(h.deps)
    const names = ['a', 'b', 'c', 'd', 'e']
    for (const name of names) queue.enqueue(path(name))
    await queue.idle()

    expect(h.maxInFlight()).toBe(1)
    expect(h.read.mock.calls.map((c) => c[0])).toEqual(names.map(path))
    expect(h.render).toHaveBeenCalledTimes(5)
    expect(h.save).toHaveBeenCalledTimes(5)
    expect(h.finalStates()).toEqual(Object.fromEntries(names.map((n) => [path(n), 'shown'])))
    // the encoded image reaches save-cover as bytes
    const saved = h.save.mock.calls[0]
    expect(saved?.[0]).toBe(path('a'))
    expect(saved?.[1]).toBeInstanceOf(Uint8Array)
    expect([...(saved?.[1] ?? [])]).toEqual([...WEBP])
    // the bytes read are what render gets, with a signal that is not aborted
    expect(h.render.mock.calls[0]?.[0]).toBeInstanceOf(Uint8Array)
    expect(h.render.mock.calls[0]?.[1].aborted).toBe(false)
    expect(h.warn).not.toHaveBeenCalled()
  })

  // Catches: a share book nobody looked at yet shown as "Can't be read" (main answers its read with
  // `notOpened`); a real failed read still gets the error.
  it('F012_backlog_unopenedShareBookGetsNoErrorState', async () => {
    const share = '\\\\nas\\books\\far.pdf'
    const failed = { ok: false, fileName: 'x.pdf', reason: 'unreadable' } as const
    const h = harness({
      read: (p) => Promise.resolve(p === share ? { ...failed, path: p, notOpened: true } : { ...failed, path: p })
    })
    const queue = createCoverQueue({ ...h.deps, titleFailureShows: () => true })
    queue.enqueue(share)
    queue.enqueue(path('broken'))
    await queue.idle()
    expect(h.finalStates()).toEqual({ [share]: 'plain', [path('broken')]: { error: 'unreadable' } })

    h.needs.mockReturnValue('title')
    queue.request(share)
    await queue.idle()
    expect(h.finalStates()[share]).toBe('plain')
    expect(h.render).not.toHaveBeenCalled()
  })

  it('F011_AC2_queueCancelAbortsRunningAndDropsWaiting', async () => {
    // a render that finishes only when told to, and ignores the abort (the worst case)
    let finish!: (result: { blob: Blob; title: string | null }) => void
    const h = harness({
      render: () =>
        new Promise<RenderResult>((resolve) => {
          finish = resolve
        })
    })
    const queue = createCoverQueue(h.deps)
    queue.enqueue(path('a'))
    queue.enqueue(path('b'))
    queue.enqueue(path('c'))
    while (h.render.mock.calls.length === 0) await tick()

    const signal = h.render.mock.calls[0]?.[1] as AbortSignal
    expect(signal.aborted).toBe(false)
    const callsBefore = h.setState.mock.calls.length
    queue.cancel()
    expect(signal.aborted).toBe(true)

    // the aborted item finishes anyway: nothing is saved and no state is set for it
    finish({ blob: new Blob([WEBP]), title: null })
    await queue.idle()
    await tick()
    expect(h.setState.mock.calls.slice(callsBefore)).toEqual([])
    expect(h.save).not.toHaveBeenCalled()
    // the waiting items never started
    expect(h.read.mock.calls.map((c) => c[0])).toEqual([path('a')])
    expect(h.render).toHaveBeenCalledTimes(1)
    expect(h.warn).not.toHaveBeenCalled()
  })

  it('F011_AC2_queueCancelOfARenderThatRejectsWithAbortIsNotAFailure', async () => {
    const h = harness({
      render: (_bytes, signal) =>
        new Promise<RenderResult>((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            reject(Object.assign(new Error('The operation was aborted'), { name: 'AbortError' }))
          })
        })
    })
    const queue = createCoverQueue(h.deps)
    queue.enqueue(path('a'))
    queue.enqueue(path('b'))
    while (h.render.mock.calls.length === 0) await tick()
    const callsBefore = h.setState.mock.calls.length
    queue.cancel()
    await queue.idle()
    await tick()
    // no error cover, no log line, and the next item doesn't start
    expect(h.setState.mock.calls.slice(callsBefore)).toEqual([])
    expect(h.warn).not.toHaveBeenCalled()
    expect(h.read).toHaveBeenCalledTimes(1)
    // the queue is usable again after a cancel
    const second = harness()
    const again = createCoverQueue(second.deps)
    again.enqueue(path('x'))
    await again.idle()
    expect(second.finalStates()).toEqual({ [path('x')]: 'shown' })
  })

  it('F011_AC5_queueFailureGivesErrorCoverAndContinues', async () => {
    const secret = 'SECRET-DETAIL D:\\Private\\folder\\x.pdf'
    const read: CoverQueueDeps['read'] = (p) => {
      const name = win32.basename(p)
      if (name === 'notpdf.pdf') {
        return Promise.resolve({ ok: false, path: p, fileName: name, reason: 'not-pdf' })
      }
      if (name === 'unreadable.pdf') return Promise.reject(new Error(secret))
      if (name === 'toobig.pdf') {
        return Promise.resolve({ ok: false, path: p, fileName: name, reason: 'unreadable' })
      }
      return Promise.resolve(okRead(p))
    }
    const h = harness({ read })
    // password.pdf and broken.pdf fail in render; savefail.pdf fails in save
    h.render.mockImplementation(() => {
      const last = h.read.mock.calls[h.read.mock.calls.length - 1]?.[0] ?? ''
      const name = win32.basename(last)
      if (name === 'password.pdf') return Promise.reject(new PdfLoadError('password', { cause: new Error(secret) }))
      if (name === 'broken.pdf') return Promise.reject(new PageRenderError(1, { cause: new Error(secret) }))
      return Promise.resolve({ blob: new Blob([WEBP]), title: null })
    })
    h.save.mockImplementation((p) => {
      if (win32.basename(p) === 'savefail.pdf') return Promise.reject(new Error(secret))
      return Promise.resolve()
    })
    const queue = createCoverQueue(h.deps)
    const names = ['notpdf', 'password', 'unreadable', 'broken', 'toobig', 'savefail', 'good']
    for (const name of names) queue.enqueue(path(name))
    await queue.idle()

    expect(h.finalStates()).toEqual({
      [path('notpdf')]: { error: 'not-pdf' },
      [path('password')]: { error: 'password' },
      [path('unreadable')]: { error: 'unreadable' },
      [path('broken')]: { error: 'damaged' },
      [path('toobig')]: { error: 'unreadable' },
      [path('savefail')]: { error: 'unreadable' },
      // the queue carried on: the item after every failure was still made
      [path('good')]: 'shown'
    })
    expect(h.read).toHaveBeenCalledTimes(names.length)

    // the log has the file name and the error name only: never a folder, never the message
    const lines = h.warn.mock.calls.map((c) => c[0])
    expect(lines.length).toBeGreaterThan(0)
    for (const line of lines) {
      expect(line).not.toContain('SECRET')
      expect(line).not.toContain('D:\\')
      expect(line).not.toContain('Private')
    }
    const passwordLine = lines.find((line) => line.includes('password.pdf'))
    expect(passwordLine).toContain('PdfLoadError')
    const unreadableLine = lines.find((line) => line.includes('unreadable.pdf'))
    expect(unreadableLine).toContain('Error')
    expect(lines.find((line) => line.includes('good.pdf'))).toBeUndefined()
  })

  it('F011_AC2_queueIgnoresRepeatedPaths', async () => {
    const h = harness()
    const queue = createCoverQueue(h.deps)
    queue.enqueue(path('a'))
    queue.enqueue(path('a')) // queued or running
    queue.enqueue(path('b'))
    queue.enqueue(path('b'))
    await tick()
    queue.enqueue(path('a')) // running or done
    await queue.idle()
    queue.enqueue(path('a')) // done this scan
    queue.enqueue(path('b'))
    await queue.idle()

    expect(h.read.mock.calls.map((c) => c[0])).toEqual([path('a'), path('b')])
    expect(h.render).toHaveBeenCalledTimes(2)
    expect(h.save).toHaveBeenCalledTimes(2)
  })

  it('F011_AC2_idleResolvesWhenNothingIsLeft', async () => {
    const h = harness()
    const queue = createCoverQueue(h.deps)
    // an empty queue is idle at once
    await queue.idle()
    queue.enqueue(path('a'))
    let idle = false
    void queue.idle().then(() => {
      idle = true
    })
    await Promise.resolve()
    expect(idle).toBe(false)
    await queue.idle()
    expect(h.finalStates()).toEqual({ [path('a')]: 'shown' })
  })
})

describe('cover queue titles (F-027)', () => {
  it('F027_AC4_coverQueueReadsTitleWithCover', async () => {
    const events: string[] = []
    const name = (p: string): string => win32.basename(p, '.pdf')
    const h = harness({
      needs: (p) => (name(p) === 'b' ? 'title' : 'cover')
    })
    h.read.mockImplementation(async (p) => {
      events.push(`read:${name(p)}`)
      await tick()
      return okRead(p)
    })
    h.render.mockImplementation(async (bytes) => {
      events.push('render')
      await tick()
      void bytes
      return { blob: new Blob([WEBP]), title: 'Title of A' }
    })
    h.readTitle.mockImplementation(async () => {
      events.push('readTitle')
      await tick()
      return 'Title of B'
    })
    h.save.mockImplementation(async (p) => {
      events.push(`save:${name(p)}`)
    })
    h.saveTitle.mockImplementation(async (p, title) => {
      events.push(`saveTitle:${name(p)}:${String(title)}`)
    })
    h.setTitle.mockImplementation((p, title) => {
      events.push(`setTitle:${name(p)}:${String(title)}`)
    })
    h.setState.mockImplementation((p, state) => {
      events.push(`setState:${name(p)}:${String(state)}`)
    })

    const queue = createCoverQueue(h.deps)
    queue.enqueue(path('a'))
    queue.enqueue(path('b'))
    queue.enqueue(path('c'))
    await queue.idle()

    // one item after the other, never interleaved; a cover item: render, save cover, save title, set title, state
    expect(events).toEqual([
      'read:a',
      'render',
      'save:a',
      'saveTitle:a:Title of A',
      'setTitle:a:Title of A',
      'setState:a:shown',
      // a title-only item: no render, no cover saved, no state change
      'read:b',
      'readTitle',
      'saveTitle:b:Title of B',
      'setTitle:b:Title of B',
      'read:c',
      'render',
      'save:c',
      'saveTitle:c:Title of A',
      'setTitle:c:Title of A',
      'setState:c:shown'
    ])
    expect(h.needs).toHaveBeenCalledWith(path('b'))
    expect(h.render).toHaveBeenCalledTimes(2)
    expect(h.readTitle.mock.calls[0]?.[0]).toBeInstanceOf(Uint8Array)
    expect(h.readTitle.mock.calls[0]?.[1].aborted).toBe(false)
  })

  it('F027_AC4_aReadButTitlelessBookIsSavedAsNull', async () => {
    const h = harness()
    const queue = createCoverQueue(h.deps)
    queue.enqueue(path('a'))
    await queue.idle()
    // the default render gives title null: "read, none" is saved and set
    expect(h.saveTitle).toHaveBeenCalledExactlyOnceWith(path('a'), null)
    expect(h.setTitle).toHaveBeenCalledExactlyOnceWith(path('a'), null)
  })

  it('F027_AC5_failuresSaveNoTitle', async () => {
    const secret = 'Secret Title Text'
    const h = harness()
    h.read.mockImplementation((p) => {
      const n = win32.basename(p)
      if (n === 'unreadable.pdf') return Promise.reject(new Error('EIO'))
      if (n === 'notpdf.pdf') return Promise.resolve({ ok: false, path: p, fileName: n, reason: 'not-pdf' })
      return Promise.resolve(okRead(p))
    })
    h.render.mockImplementation(() => {
      const last = h.read.mock.calls[h.read.mock.calls.length - 1]?.[0] ?? ''
      if (win32.basename(last) === 'password.pdf') return Promise.reject(new PdfLoadError('password'))
      if (win32.basename(last) === 'broken.pdf') return Promise.reject(new PageRenderError(1))
      return Promise.resolve({ blob: new Blob([WEBP]), title: secret })
    })
    h.save.mockImplementation((p) => {
      if (win32.basename(p) === 'savefail.pdf') return Promise.reject(new Error('EIO'))
      return Promise.resolve()
    })
    const queue = createCoverQueue(h.deps)
    for (const n of ['unreadable', 'notpdf', 'password', 'broken', 'savefail', 'good']) queue.enqueue(path(n))
    await queue.idle()
    // none of the failed items gave a title; the one good item (control) did, in the file and on the page
    expect(h.saveTitle.mock.calls).toEqual([[path('good'), secret]])
    expect(h.setTitle.mock.calls).toEqual([[path('good'), secret]])
    for (const [line] of h.warn.mock.calls) expect(line).not.toContain('Secret')

    // title-only items that fail the same way
    const t = harness({ needs: () => 'title' })
    t.read.mockImplementation((p) => Promise.reject(Object.assign(new Error('x'), { p })))
    const tq = createCoverQueue(t.deps)
    tq.enqueue(path('a'))
    await tq.idle()
    expect(t.saveTitle).not.toHaveBeenCalled()
    expect(t.setTitle).not.toHaveBeenCalled()
    expect(t.setState).not.toHaveBeenCalled()
  })

  it('F027_AC5_aSaveTitleRejectionWarnsWithFileNameAndErrorNameOnly', async () => {
    const secret = 'Secret Title Text'
    const h = harness({
      saveTitle: () => Promise.reject(Object.assign(new Error(`${secret} D:\\Private`), { name: 'TitleSaveError' }))
    })
    h.render.mockResolvedValue({ blob: new Blob([WEBP]), title: secret })
    const queue = createCoverQueue(h.deps)
    queue.enqueue(path('a'))
    queue.enqueue(path('b'))
    await queue.idle()
    // the title is still shown for the session, and the queue went on
    expect(h.setTitle).toHaveBeenCalledWith(path('a'), secret)
    expect(h.setTitle).toHaveBeenCalledWith(path('b'), secret)
    const lines = h.warn.mock.calls.map((c) => c[0])
    expect(lines).toHaveLength(2)
    expect(lines[0]).toContain('a.pdf')
    expect(lines[0]).toContain('TitleSaveError')
    for (const line of lines) {
      expect(line).not.toContain('Secret')
      expect(line).not.toContain('D:\\')
    }
  })
})

describe('cover queue: a title that cannot be read (F-060)', () => {
  const failing: CoverQueueDeps['read'] = async (p) => {
    const name = win32.basename(p)
    if (name === 'notpdf.pdf') return { ok: false, path: p, fileName: name, reason: 'not-pdf' }
    return okRead(p)
  }
  const damaged = async (): Promise<string | null> => {
    throw new PdfLoadError('damaged')
  }
  const titleItems = async (deps: CoverQueueDeps): Promise<void> => {
    const queue = createCoverQueue(deps)
    queue.enqueue(path('notpdf'))
    queue.enqueue(path('broken'))
    await queue.idle()
  }

  // Catches: a Margin spine that never turns white for a damaged book, a card with no spine turning into
  // error covers, a cancelled read marked as a damaged book.
  it('F060_AC5_titleFailureSetsReasonOnlyInMargin', async () => {
    const margin = harness({ read: failing, needs: () => 'title' })
    await titleItems({ ...margin.deps, readTitle: damaged, titleFailureShows: () => true })
    expect(margin.finalStates()).toEqual({
      [path('notpdf')]: { error: 'not-pdf' },
      [path('broken')]: { error: 'damaged' }
    })

    const hidden = harness({ read: failing, needs: () => 'title' })
    await titleItems({ ...hidden.deps, readTitle: damaged, titleFailureShows: () => false })
    expect(hidden.setState).not.toHaveBeenCalled()

    const cancelled = harness({ read: failing, needs: () => 'title' })
    const queue = createCoverQueue({
      ...cancelled.deps,
      titleFailureShows: () => true,
      readTitle: async () => {
        queue.cancel()
        throw Object.assign(new Error('aborted'), { name: 'AbortError' })
      }
    })
    queue.enqueue(path('broken'))
    await queue.idle()
    expect(cancelled.setState).not.toHaveBeenCalled()
  })
})

describe('cover queue: the open book (F-070)', () => {
  /** An open-book job that ends only when told to (also after an abort: the worst case). */
  function openJob(key: string, events: string[]) {
    let resolve!: () => void
    let reject!: (error: unknown) => void
    const signals: AbortSignal[] = []
    const timedOut = vi.fn<() => void>()
    const failed = vi.fn<(error: unknown) => void>()
    const run = vi.fn((signal: AbortSignal) => {
      events.push(`job ${key}`)
      signals.push(signal)
      return new Promise<void>((res, rej) => {
        resolve = res
        reject = rej
      })
    })
    return {
      job: { key, run, timedOut, failed },
      run,
      timedOut,
      failed,
      signal: (): AbortSignal => signals[0]!,
      finish: (): void => resolve(),
      fail: (error: unknown): void => reject(error)
    }
  }

  /** Deps without timers; a cover's render waits for `release(path)` when `held` names it. */
  function quietDeps(events: string[], held: string[] = []) {
    const gates = new Map<string, () => void>()
    let current = ''
    const base = harness()
    const deps: CoverQueueDeps = {
      ...base.deps,
      read: async (p) => {
        current = p
        events.push(`read ${win32.basename(p)}`)
        return okRead(p)
      },
      render: async () => {
        const p = current
        if (held.includes(win32.basename(p))) await new Promise<void>((done) => gates.set(win32.basename(p), done))
        return { blob: new Blob([WEBP]), title: null }
      },
      save: async () => undefined
    }
    return { deps, release: (name: string): void => gates.get(name)?.() }
  }

  const settle = async (): Promise<void> => {
    for (let i = 0; i < 20; i++) await vi.advanceTimersByTimeAsync(0)
  }

  // Catches: the job jumping in beside the running item or after the titles, ahead of the record's
  // cover, no 15 s limit or one counted from the request, a slow job blocking the queue for ever, a
  // second document loaded while the cancelled one is still open, the old book's job left running.
  it('F070_AC6_openJobOrderTimeoutCancel', async () => {
    vi.useFakeTimers()
    try {
      const events: string[] = []
      const { deps, release } = quietDeps(events, ['a.pdf'])
      const queue = createCoverQueue(deps)
      const first = openJob('one', events)
      queue.enqueue(path('a'))
      queue.enqueue(path('b'))
      queue.setOpenJob(first.job)
      queue.request(path('c'))
      await settle()
      // the running item is not interrupted, and nothing runs beside it
      expect(events).toEqual(['read a.pdf'])
      // waiting does not count against the job's 15 s
      await vi.advanceTimersByTimeAsync(20_000)
      release('a.pdf')
      await settle()
      expect(events).toEqual(['read a.pdf', 'read c.pdf', 'job one'])

      // the same book again: nothing happens
      const again = openJob('one', events)
      queue.setOpenJob(again.job)
      await vi.advanceTimersByTimeAsync(14_999)
      expect(first.signal().aborted).toBe(false)
      expect(first.timedOut).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      expect(first.signal().aborted).toBe(true)
      expect(first.timedOut).toHaveBeenCalledTimes(1)
      // one document at a time: the next item waits for the cancelled job to settle
      await settle()
      expect(events).toEqual(['read a.pdf', 'read c.pdf', 'job one'])
      first.fail(Object.assign(new Error('aborted'), { name: 'AbortError' }))
      await settle()
      expect(events).toEqual(['read a.pdf', 'read c.pdf', 'job one', 'read b.pdf'])
      expect(first.failed).not.toHaveBeenCalled()
      expect(again.run).not.toHaveBeenCalled()

      // a job that ends in time is never timed out later
      const quick = openJob('two', events)
      queue.setOpenJob(quick.job)
      await settle()
      quick.finish()
      await settle()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(quick.timedOut).not.toHaveBeenCalled()
      expect(quick.signal().aborted).toBe(false)

      // a job that throws is told so, and the queue goes on
      const broken = openJob('three', events)
      queue.setOpenJob(broken.job)
      await settle()
      const error = new Error('boom')
      broken.fail(error)
      await settle()
      expect(broken.failed).toHaveBeenCalledWith(error)
      queue.enqueue(path('d'))
      await settle()
      expect(events.at(-1)).toBe('read d.pdf')

      // another book, no book, and cancel(): the running job is aborted, neither callback runs
      const next = openJob('next', events)
      const stops: Array<[string, () => void]> = [
        ['other', () => queue.setOpenJob(next.job)],
        ['none', () => queue.setOpenJob(null)],
        ['cancel', () => queue.cancel()]
      ]
      for (const [name, stop] of stops) {
        const running = openJob(`stopped-${name}`, events)
        queue.setOpenJob(running.job)
        await settle()
        expect(running.run, name).toHaveBeenCalledTimes(1)
        stop()
        expect(running.signal().aborted, name).toBe(true)
        running.finish()
        await settle()
        await vi.advanceTimersByTimeAsync(60_000)
        expect(running.failed, name).not.toHaveBeenCalled()
        expect(running.timedOut, name).not.toHaveBeenCalled()
        if (name === 'other') {
          // the new book's job started after the old one settled
          expect(next.run).toHaveBeenCalledTimes(1)
          next.finish()
          await settle()
        }
      }
    } finally {
      vi.useRealTimers()
    }
  })

  // Catches (F-070 code review finding 1): after a new scan, the 15 s limit running while the job
  // still waits for the old queue's cancelled load, so a fast book keeps plain sheets for the
  // session; a second document loaded before the old one has settled.
  it('F070_AC6_openJobLimitStartsAfterTheOldQueueSettles', async () => {
    vi.useFakeTimers()
    try {
      const events: string[] = []
      const { deps, release } = quietDeps(events, ['a.pdf'])
      const old = createCoverQueue(deps)
      old.enqueue(path('a'))
      await settle()
      old.cancel()

      const next = createCoverQueue(deps, old.idle())
      const job = openJob('one', events)
      next.setOpenJob(job.job)
      next.enqueue(path('b'))
      await vi.advanceTimersByTimeAsync(20_000)
      expect(job.timedOut).not.toHaveBeenCalled()
      expect(events).toEqual(['read a.pdf'])

      release('a.pdf')
      await settle()
      expect(events).toEqual(['read a.pdf', 'job one'])
      await vi.advanceTimersByTimeAsync(14_999)
      expect(job.timedOut).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      expect(job.timedOut).toHaveBeenCalledTimes(1)
      job.finish()
      await settle()
      expect(events).toEqual(['read a.pdf', 'job one', 'read b.pdf'])
    } finally {
      vi.useRealTimers()
    }
  })
})
