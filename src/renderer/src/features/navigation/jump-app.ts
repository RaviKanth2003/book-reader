// F-037: the app's jump instance (real stores) and its React hook. Kept apart from jump.ts so the
// rules there load in Node tests without the features' modules.
import { useMemo } from 'react'
import { useStore } from 'zustand'
import { warn } from '../../app-log'
import { backTarget } from '../../lib/jump-history'
import { spreadIndexForPage } from '../../lib/spreads'
import { flashIndicator } from '../../stores/fullscreen-store'
import { openBookStore, useOpenBook } from '../../stores/open-book-store'
import { libraryStore } from '../library'
import { modalStore } from '../zoom'
import { createJump } from './jump'

const jump = createJump({ books: openBookStore, modal: modalStore, library: libraryStore, warn, onJump: flashIndicator })

export const jumpToPage = jump.jumpToPage
export const goBack = jump.goBack
export const setShownSpreads = jump.setShownSpreads
export const shownPages = jump.shownPages

/** F-039: shownPages() for a component. */
export function useShownPages(): readonly number[] {
  const spreads = useStore(jump.store, (state) => state.spreads)
  const current = useOpenBook((state) => state.book?.currentPage ?? 0)
  return useMemo(() => {
    const index = spreadIndexForPage(spreads, current)
    return index === -1 ? [current] : spreads[index].pages
  }, [spreads, current])
}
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
