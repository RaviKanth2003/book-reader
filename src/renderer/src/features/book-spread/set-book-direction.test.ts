import { describe, expect, it, vi } from 'vitest'
import { createReadingDirectionStore } from '../../stores/reading-direction-store'
import type { ReadingDirection } from '../../lib/spreads'
import { createDirectionSetter } from './set-book-direction'

const KEY = 'k'.repeat(32)

/** One macrotask: every promise that can settle has settled. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

function makeSetter(options: { bookKey?: string | null; save?: (key: string, d: ReadingDirection) => Promise<unknown> } = {}) {
  const store = createReadingDirectionStore()
  store.getState().setBook('ltr', 'bookKey' in options ? (options.bookKey ?? null) : KEY)
  /** The store's direction at the moment each save was called. */
  const directionAtSave: ReadingDirection[] = []
  const save = vi.fn((key: string, direction: ReadingDirection) => {
    directionAtSave.push(store.getState().direction)
    return options.save === undefined ? Promise.resolve({ direction, readOnly: false }) : options.save(key, direction)
  })
  const warn = vi.fn<(message: string) => void>()
  const setDirection = createDirectionSetter({ store, save, warn })
  return { store, save, warn, setDirection, directionAtSave }
}

describe('direction setter (F-021)', () => {
  it('F021_AC1_toggleSetsStoreThenSaves', async () => {
    let finish!: () => void
    const pending = new Promise<void>((resolve) => {
      finish = resolve
    })
    const w = makeSetter({ save: () => pending })

    w.setDirection('rtl')

    // the store changed at once, while the save has not resolved
    expect(w.store.getState().direction).toBe('rtl')
    expect(w.save).toHaveBeenCalledExactlyOnceWith(KEY, 'rtl')
    expect(w.directionAtSave).toEqual(['rtl'])
    finish()
    await settle()
    expect(w.warn).not.toHaveBeenCalled()

    // the same direction again changes nothing and saves nothing
    w.setDirection('rtl')
    await settle()
    expect(w.save).toHaveBeenCalledTimes(1)
    expect(w.store.getState().direction).toBe('rtl')

    // the other direction saves again
    w.setDirection('ltr')
    expect(w.store.getState().direction).toBe('ltr')
    expect(w.save).toHaveBeenCalledTimes(2)
    expect(w.save).toHaveBeenLastCalledWith(KEY, 'ltr')
    await settle()
    expect(w.warn).not.toHaveBeenCalled()
  })

  it('F021_AC3_toggleRejectionKeepsStoreAndLogsOnce', async () => {
    const secret = 'D:\\Secret\\Hidden Title.pdf'
    const w = makeSetter({
      save: () => Promise.reject(Object.assign(new Error(`refused ${secret}`), { name: 'RefusedError' }))
    })

    w.setDirection('rtl')
    await settle()

    // the store keeps the new direction for this session; one line names the field and the error name
    expect(w.store.getState().direction).toBe('rtl')
    expect(w.warn).toHaveBeenCalledTimes(1)
    const line = w.warn.mock.calls[0]?.[0] ?? ''
    expect(line).toContain('direction')
    expect(line).toContain('RefusedError')
    expect(line.toLowerCase()).not.toContain('secret')
    expect(line.toLowerCase()).not.toContain('d:\\')
  })

  it('F021_AC3_toggleWithoutBookKeyChangesStoreSavesNothing', async () => {
    const w = makeSetter({ bookKey: null })

    w.setDirection('rtl')
    await settle()

    expect(w.store.getState().direction).toBe('rtl')
    expect(w.save).not.toHaveBeenCalled()
    expect(w.warn).not.toHaveBeenCalled()
  })
})
