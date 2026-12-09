import { describe, expect, it, vi } from 'vitest'
import { stored } from '../../../../../test-utils/highlights'
import type {
  Highlight,
  HighlightChanges,
  HighlightColor,
  HighlightRect,
  HighlightsLoadResult,
  NewHighlight
} from '../../../../shared/ipc'
import { boxToPdfRect } from '../../lib/highlight-geometry'
import type { PageGeometry } from '../../pdf/types'
import {
  createHighlightsStore,
  type HighlightSelection,
  type HighlightsStore,
  type OpenedBookRef
} from '../../stores/highlights-store'
import { createNoticesStore } from '../../stores/notices-store'
import { createHighlightAction } from './highlight-action'

const BOOK: OpenedBookRef = {
  path: 'D:\\Books\\highlight-text.pdf',
  fileName: 'highlight-text.pdf',
  fingerprint: 'fp-highlight-text',
  pageCount: 4,
  fileSize: 2534
}
const KEY = 'a'.repeat(32)
const GEOMETRY: PageGeometry = { width: 432, height: 648, rotation: 0, originX: 0, originY: 0 }
const SHOWN = { width: 432, height: 648 }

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

const loadResult = (extra: Partial<HighlightsLoadResult> = {}): HighlightsLoadResult => ({
  bookKey: KEY,
  status: 'ok',
  highlights: [],
  hiddenCount: 0,
  readOnly: false,
  ...extra
})

const textPart = (page: number, text: string) => ({
  page,
  rects: [[54, 517.7, 306.5, 527.9]] as HighlightRect[],
  text
})
const TEXT_SELECTION: HighlightSelection = {
  kind: 'text',
  pages: [textPart(2, 'This third sentence starts near the bottom of page two'), textPart(3, 'and ends at the top of page three, neatly')]
}

/** A real highlights store over a fake main process; `loaded` waits for the load unless it is held. */
async function setup(
  options: { load?: Partial<HighlightsLoadResult> | 'loading' | 'none'; current?: HighlightColor } = {}
) {
  const api = {
    loadHighlights: vi.fn<(book: unknown) => Promise<HighlightsLoadResult>>(),
    addHighlight: vi.fn<(key: string, input: NewHighlight) => Promise<Highlight>>(),
    addHighlightPair: vi.fn<(key: string, inputs: readonly [NewHighlight, NewHighlight]) => Promise<Highlight[]>>(),
    removeHighlight: vi.fn<(key: string, id: string) => Promise<Highlight[]>>(),
    restoreHighlights: vi.fn<(key: string, items: readonly Highlight[]) => Promise<Highlight[]>>(),
    updateHighlight: vi.fn<(key: string, id: string, changes: HighlightChanges) => Promise<Highlight[]>>(),
  }
  let n = 0
  const GROUP = '00000000-0000-4000-8000-000000000900'
  api.addHighlightPair.mockImplementation((_key, inputs) =>
    Promise.resolve(
      inputs.map(
        (input) =>
          ({ ...input, id: stored(++n).id, createdAt: '2026-11-21T10:00:00.000Z', groupId: GROUP }) as unknown as Highlight
      )
    )
  )
  api.addHighlight.mockImplementation((_key, input) =>
    Promise.resolve({ ...input, id: stored(++n).id, createdAt: '2026-11-21T10:00:00.000Z' } as Highlight)
  )
  const store: HighlightsStore = createHighlightsStore({ api, notices: createNoticesStore(), warn: vi.fn() })
  if (options.load === 'loading') {
    api.loadHighlights.mockReturnValue(new Promise(() => {}))
    void store.getState().load(BOOK)
  } else if (options.load !== 'none') {
    api.loadHighlights.mockResolvedValue(loadResult(options.load))
    await store.getState().load(BOOK)
  }
  const clearDomSelection = vi.fn<() => void>()
  const currentColor = vi.fn<() => HighlightColor>(() => options.current ?? 'sunny')
  const rememberColor = vi.fn<(color: HighlightColor) => void>()
  const action = createHighlightAction({
    store,
    geometryOf: (page) => (page === 3 || page === 2 ? GEOMETRY : undefined),
    shownOf: (page) => (page === 3 || page === 2 ? SHOWN : undefined),
    clearDomSelection,
    currentColor,
    rememberColor
  })
  return { api, store, action, clearDomSelection, currentColor, rememberColor }
}

describe('highlight action', () => {
  it('F008_AC3_textSelectionAcrossPagesAddsOnePair', async () => {
    const { api, store, action, clearDomSelection } = await setup()
    const gate = later<Highlight[]>()
    api.addHighlightPair.mockImplementation(() => gate.promise)
    store.getState().setSelection(TEXT_SELECTION)
    expect(action.canHighlight()).toBe(true)

    const done = action.highlight()
    await flush()
    // One call for both pages; while it is pending the selection is kept.
    expect(api.addHighlightPair).toHaveBeenCalledTimes(1)
    expect(api.addHighlight).not.toHaveBeenCalled()
    expect(store.getState().selection).not.toBeNull()
    expect(clearDomSelection).not.toHaveBeenCalled()

    gate.resolve([stored(1, 2, 'one'), stored(2, 3, 'two')])
    await done
    // The same two inputs as before F-029: kind, page, rects and that page's text (nothing else).
    expect(api.addHighlightPair.mock.calls).toEqual([
      [
        KEY,
        [
          { kind: 'text', page: 2, color: 'sunny', rects: TEXT_SELECTION.kind === 'text' ? TEXT_SELECTION.pages[0].rects : [], text: 'This third sentence starts near the bottom of page two' },
          { kind: 'text', page: 3, color: 'sunny', rects: TEXT_SELECTION.kind === 'text' ? TEXT_SELECTION.pages[1].rects : [], text: 'and ends at the top of page three, neatly' }
        ]
      ]
    ])
    // Resolved: both parts are in the store; the selection is cleared in the store and in the page.
    expect(store.getState().highlights.map((h) => h.id)).toEqual([stored(1).id, stored(2).id])
    expect(store.getState().selection).toBeNull()
    expect(clearDomSelection).toHaveBeenCalledTimes(1)
  })

  it('F008_AC3_failedAddKeepsTheSelection', async () => {
    const { api, store, action, clearDomSelection } = await setup()
    api.addHighlightPair.mockRejectedValueOnce(new Error('could not save'))
    store.getState().setSelection(TEXT_SELECTION)

    await action.highlight().catch(() => undefined)
    await flush()
    expect(api.addHighlightPair).toHaveBeenCalledTimes(1)
    // A rejection keeps the selection so the reader can try again.
    expect(store.getState().selection).toEqual(TEXT_SELECTION)
    expect(store.getState().highlights).toEqual([])
    expect(clearDomSelection).not.toHaveBeenCalled()
  })

  it('F008_AC7_areaSelectionAddsAreaHighlight', async () => {
    const { api, store, action, clearDomSelection } = await setup()
    const box = { x: 40, y: 100, width: 120, height: 60 }
    store.getState().setSelection({ kind: 'area', page: 3, box })
    expect(action.canHighlight()).toBe(true)

    await action.highlight()
    expect(api.addHighlight).toHaveBeenCalledTimes(1)
    const [key, input] = api.addHighlight.mock.calls[0]
    expect(key).toBe(KEY)
    expect(input).toEqual({ kind: 'area', page: 3, color: 'sunny', rects: [boxToPdfRect(box, GEOMETRY, SHOWN)] })
    // An area highlight has no `text` key at all (F-007 refuses `text: undefined`).
    expect(Object.keys(input).sort()).toEqual(['color', 'kind', 'page', 'rects'])
    expect(store.getState().selection).toBeNull()
    expect(clearDomSelection).toHaveBeenCalledTimes(1)
  })

  it('F008_AC7_areaSelectionWithoutGeometryAddsNothing', async () => {
    const { api, store, action, clearDomSelection } = await setup()
    // geometryOf and shownOf know nothing about page 4 (it is not shown).
    store.getState().setSelection({ kind: 'area', page: 4, box: { x: 1, y: 1, width: 10, height: 10 } })
    await action.highlight().catch(() => undefined)
    expect(api.addHighlight).not.toHaveBeenCalled()
    expect(store.getState().selection).not.toBeNull()
    expect(clearDomSelection).not.toHaveBeenCalled()
  })

  it('F008_AC7_actionIdleWhileLoadingNoneOrReadOnly', async () => {
    const cases: Array<[string, Parameters<typeof setup>[0]]> = [
      ['loading', { load: 'loading' }],
      ['none', { load: 'none' }],
      ['read-only', { load: { readOnly: true } }]
    ]
    for (const [what, options] of cases) {
      const { api, store, action, clearDomSelection } = await setup(options)
      store.getState().setSelection(TEXT_SELECTION)
      expect(action.canHighlight(), what).toBe(false)
      await action.highlight()
      expect(api.addHighlight, what).not.toHaveBeenCalled()
      // Nothing changed: the selection is still there.
      expect(store.getState().selection, what).toEqual(TEXT_SELECTION)
      expect(clearDomSelection, what).not.toHaveBeenCalled()
    }

    // The states that do work: ok and changed, with a selection; not without one.
    for (const status of ['ok', 'changed'] as const) {
      const { store, action } = await setup({ load: { status } })
      expect(action.canHighlight(), `${status} without a selection`).toBe(false)
      store.getState().setSelection(TEXT_SELECTION)
      expect(action.canHighlight(), status).toBe(true)
    }
  })
})

describe('highlight action (F-009 backlog)', () => {
  it('F009_backlog_noTextKeyOnAreaInput', async () => {
    const { api, store, action } = await setup()
    store.getState().setSelection({ kind: 'area', page: 2, box: { x: 86, y: 130, width: 173, height: 130 } })
    await action.highlight()
    expect(api.addHighlight).toHaveBeenCalledTimes(1)
    const input = api.addHighlight.mock.calls[0][1]
    expect(Object.prototype.hasOwnProperty.call(input, 'text')).toBe(false)
    expect(input).toMatchObject({ kind: 'area', page: 2 })
  })

  it('F009_backlog_secondHighlightWhileSavingIsIgnored', async () => {
    const { api, store, action } = await setup()
    const gate = later<Highlight>()
    api.addHighlight.mockImplementation(() => gate.promise)
    store.getState().setSelection({ kind: 'area', page: 2, box: { x: 86, y: 130, width: 173, height: 130 } })

    const first = action.highlight()
    await flush()
    // The first add is still pending: a second press of H (a held key) adds nothing more.
    const second = action.highlight()
    await flush()
    expect(api.addHighlight).toHaveBeenCalledTimes(1)

    gate.resolve(stored(1, 2, 'one'))
    await Promise.all([first, second])
    expect(api.addHighlight).toHaveBeenCalledTimes(1)
    expect(store.getState().selection).toBeNull()
  })
})


describe('highlight action (F-016)', () => {
  it('F016_AC1_actionPassesColorAndRemembers', async () => {
    // no color given: the current color goes into both parts and nothing is remembered
    const plain = await setup({ current: 'mint' })
    plain.store.getState().setSelection(TEXT_SELECTION)
    await plain.action.highlight()
    expect(plain.api.addHighlightPair).toHaveBeenCalledTimes(1)
    for (const input of plain.api.addHighlightPair.mock.calls[0][1]) expect(input.color).toBe('mint')
    expect(plain.rememberColor).not.toHaveBeenCalled()

    // a color given: it goes into both parts (one pair call) and is remembered after the call resolved
    const picked = await setup({ current: 'mint' })
    picked.store.getState().setSelection(TEXT_SELECTION)
    const gate = later<Highlight[]>()
    picked.api.addHighlightPair.mockImplementation(() => gate.promise)
    const done = picked.action.highlight('pink')
    await flush()
    expect(picked.api.addHighlightPair).toHaveBeenCalledTimes(1)
    // the add is still pending: not remembered yet
    expect(picked.rememberColor).not.toHaveBeenCalled()
    gate.resolve([stored(1, 2, 'one'), stored(2, 3, 'two')])
    await done
    expect(picked.api.addHighlightPair.mock.calls[0][1].map((input) => input.color)).toEqual(['pink', 'pink'])
    expect(picked.rememberColor).toHaveBeenCalledTimes(1)
    expect(picked.rememberColor).toHaveBeenCalledWith('pink')

    // an area selection carries the color too
    const area = await setup()
    area.store.getState().setSelection({ kind: 'area', page: 3, box: { x: 40, y: 100, width: 120, height: 60 } })
    await area.action.highlight('lavender')
    expect(area.api.addHighlight.mock.calls[0][1].color).toBe('lavender')
    expect(area.rememberColor).toHaveBeenCalledWith('lavender')

    // a failed add: the color is not remembered
    const failing = await setup()
    failing.api.addHighlight.mockRejectedValue(new Error('could not save'))
    failing.store.getState().setSelection({ kind: 'area', page: 3, box: { x: 40, y: 100, width: 120, height: 60 } })
    await failing.action.highlight('sky').catch(() => undefined)
    await flush()
    expect(failing.api.addHighlight).toHaveBeenCalledTimes(1)
    expect(failing.api.addHighlight.mock.calls[0][1].color).toBe('sky')
    expect(failing.rememberColor).not.toHaveBeenCalled()
  })
})
