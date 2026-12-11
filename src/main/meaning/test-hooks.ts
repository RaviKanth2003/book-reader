// F-036: main's test hooks for the meaning lookup (test mode only; index.ts adds them to `__bookReaderMainTest`).
import type { MainTestHook } from '../../shared/e2e'
import type { MeaningIndex } from './index-file'

export interface MeaningTestHooks {
  /** The index with the "unreadable" switch in front of it. */
  index: MeaningIndex
  hooks: Pick<MainTestHook, 'meaningOpens' | 'setMeaningUnreadable'>
}

export function meaningTestHooks(real: MeaningIndex & { opens(): number }): MeaningTestHooks {
  let unreadable = false
  return {
    index: {
      reader: () => (unreadable ? Promise.reject(new Error('The dictionary is unreadable (test).')) : real.reader())
    },
    hooks: {
      meaningOpens: () => real.opens(),
      setMeaningUnreadable: (on) => {
        unreadable = on === true
      }
    }
  }
}
