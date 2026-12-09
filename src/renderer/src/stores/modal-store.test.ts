import { describe, expect, it } from 'vitest'
import { createModalStore } from './modal-store'

describe('modal store owners (F-011)', () => {
  it('F011_AC3_modalOwnersAreIndependent', () => {
    const store = createModalStore()
    expect(store.getState().modalOpen).toBe(false)
    expect(store.getState().isModalOpenExcept('library')).toBe(false)

    // the library holds the flag over a book
    store.getState().setModalOpen(true, 'library')
    expect(store.getState().modalOpen).toBe(true)
    expect(store.getState().isModalOpenExcept('library')).toBe(false)
    expect(store.getState().isModalOpenExcept('dialog')).toBe(true)

    // Settings (F-022's dialog: the default owner) opens and closes over it
    store.getState().setModalOpen(true)
    expect(store.getState().modalOpen).toBe(true)
    expect(store.getState().isModalOpenExcept('library')).toBe(true)
    store.getState().setModalOpen(false)
    // closing Settings doesn't clear the library's flag
    expect(store.getState().modalOpen).toBe(true)
    expect(store.getState().isModalOpenExcept('library')).toBe(false)

    // and the library closing doesn't clear a dialog's
    store.getState().setModalOpen(true)
    store.getState().setModalOpen(false, 'library')
    expect(store.getState().modalOpen).toBe(true)
    expect(store.getState().isModalOpenExcept('dialog')).toBe(false)
    store.getState().setModalOpen(false)
    expect(store.getState().modalOpen).toBe(false)
  })

  it('F011_AC3_defaultOwnerKeepsF006Behavior', () => {
    const store = createModalStore()
    store.getState().setModalOpen(true)
    expect(store.getState().modalOpen).toBe(true)
    // the same owner opening twice is still one owner: one close ends it
    store.getState().setModalOpen(true)
    store.getState().setModalOpen(false)
    expect(store.getState().modalOpen).toBe(false)
    // closing what isn't open changes nothing
    store.getState().setModalOpen(false)
    store.getState().setModalOpen(false, 'library')
    expect(store.getState().modalOpen).toBe(false)
    // the test hook's setModalOpen(open) (no owner) still opens and closes it
    store.getState().setModalOpen(true)
    expect(store.getState().isModalOpenExcept('library')).toBe(true)
    store.getState().setModalOpen(false)
    expect(store.getState().isModalOpenExcept('library')).toBe(false)
  })
})
