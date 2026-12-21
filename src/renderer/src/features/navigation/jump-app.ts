// F-037: the app's jump instance (real stores) and its React hook. Kept apart from jump.ts so the
// rules there load in Node tests without the features' modules.
import { useStore } from 'zustand'
import { warn } from '../../app-log'
import { backTarget } from '../../lib/jump-history'
import { openBookStore } from '../../stores/open-book-store'
import { libraryStore } from '../library'
import { modalStore } from '../zoom'
import { createJump } from './jump'

const jump = createJump({ books: openBookStore, modal: modalStore, library: libraryStore, warn })

export const jumpToPage = jump.jumpToPage
export const goBack = jump.goBack
export const setShownSpreads = jump.setShownSpreads
export const resetJumps = jump.resetJumps
export const startJump = jump.startJump
export const startJumpKeys = (): void => jump.startJumpKeys(window)
export const jumpHistory = (): number[] => [...jump.store.getState().stack]

/** The page Back goes to given the pages shown, or null (the button is not shown). */
export function useBackTarget(shownPages: readonly number[]): number | null {
  const stack = useStore(jump.store, (state) => state.stack)
  const index = backTarget(stack, shownPages)
  return index === null ? null : stack[index]
}
