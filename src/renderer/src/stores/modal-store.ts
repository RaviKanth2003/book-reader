// `modalOpen` (F-006, learner decision 2026-11-21): true while a dialog or panel is open. The
// navigation keys, the wheel and the zoom keys read it and do nothing while it is true. F-022's
// panel sets it; F-006's e2e tests set it through the test hook.
//
// F-011: several things can hold it at once (Settings over the library over a book), so it is a
// set of owners: `modalOpen` is true while any owner holds it, and one owner closing never clears
// another's. `setModalOpen(open)` without an owner is the 'dialog' owner (F-006, F-022).
import { createStore, type StoreApi } from 'zustand/vanilla'

export interface ModalState {
  modalOpen: boolean
  setModalOpen(open: boolean, owner?: string): void
  /** True when an owner other than `owner` holds the flag. */
  isModalOpenExcept(owner: string): boolean
  /** True while `owner` holds the flag. */
  isHeldBy(owner: string): boolean
}

export type ModalStore = StoreApi<ModalState>

const DEFAULT_OWNER = 'dialog'

export function createModalStore(): ModalStore {
  let owners = new Set<string>()
  return createStore<ModalState>()((set) => ({
    modalOpen: false,
    setModalOpen: (open, owner = DEFAULT_OWNER) => {
      if (owners.has(owner) === open) return
      owners = new Set(owners)
      if (open) owners.add(owner)
      else owners.delete(owner)
      set({ modalOpen: owners.size > 0 })
    },
    isModalOpenExcept: (owner) => [...owners].some((holder) => holder !== owner),
    isHeldBy: (owner) => owners.has(owner)
  }))
}
