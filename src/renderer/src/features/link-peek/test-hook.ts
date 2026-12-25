// F-045: the preview's numbers for e2e tests (test mode only).
import type { BookReaderTestHook } from '../../../../shared/e2e'
import { peekController } from './app-peek'

export const peekTestState: BookReaderTestHook['peek'] = () => {
  const { target } = peekController.store.getState()
  const { canvases, released, cancelled } = peekController.stats()
  return { open: target !== null, page: target, canvases, released, cancelled }
}

export const setPeekDelay = (ms: number): void => peekController.setDelay(ms)
