// The app's zoom and modal stores (F-006), plus hooks to read them in components. Here rather
// than in stores/ so the store modules stay free of app wiring (the same split as features/themes).
import { useStore } from 'zustand'
import { createModalStore, type ModalState, type ModalStore } from '../../stores/modal-store'
import { createZoomStore, type ZoomState, type ZoomStore } from '../../stores/zoom-store'

export const zoomStore: ZoomStore = createZoomStore()
export const modalStore: ModalStore = createModalStore()

/** Reads the app's zoom store in a component. */
export function useZoom<T>(selector: (state: ZoomState) => T): T {
  return useStore(zoomStore, selector)
}

/** Reads the app's modal store in a component. */
export function useModal<T>(selector: (state: ModalState) => T): T {
  return useStore(modalStore, selector)
}
