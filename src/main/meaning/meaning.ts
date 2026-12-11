// F-036: `meaning:lookup`. Every check runs here before the index is touched; a refusal logs one line with
// the field and the reason, never the text. Dependencies are injected.
import type { MeaningResult } from '../../shared/ipc'
import { checkMeaningText, hasLatinLetter } from '../../shared/meaning-text'
import type { MeaningIndex } from './index-file'
import { lookupMeaning } from './lookup'

/** The renderer limits the text to 80 characters; this only avoids normalizing a huge string. */
export const MEANING_MAX_RAW = 1_000

export interface MeaningDeps {
  index: MeaningIndex
  log(message: string): void
}
export interface Meaning {
  /** Rejects on a refusal. */
  lookup(args: readonly unknown[], fromMainPage: boolean): Promise<MeaningResult>
}

export function createMeaning(deps: MeaningDeps): Meaning {
  const refuse = (field: string, reason: string): Promise<never> => {
    deps.log(`[meaning] rejected (${field}: ${reason})`)
    return Promise.reject(new Error(`Meaning refused (${field}).`))
  }
  return {
    lookup: async (args, fromMainPage) => {
      if (!fromMainPage) return refuse('sender', 'not the app window')
      if (args.length !== 1) return refuse('arguments', 'expected one')
      const [raw] = args
      if (typeof raw !== 'string') return refuse('text', 'not a string')
      if (raw.length > MEANING_MAX_RAW) return refuse('text', 'too long')
      const checked = checkMeaningText(raw)
      if (!checked.ok) return refuse('text', checked.reason === 'empty' ? 'empty' : checked.reason.replace('-', ' '))
      const words = checked.text.split(' ').length
      const finish = (result: MeaningResult): MeaningResult => {
        deps.log(`[meaning] ${result.status} (${words} words)`)
        return result
      }
      // No Latin letter: no entry, and nothing is read (so it is never "unreadable").
      if (!hasLatinLetter(checked.text)) return finish({ status: 'none' })
      try {
        const outcome = await lookupMeaning(checked.text.toLowerCase(), await deps.index.reader())
        return finish(outcome === null ? { status: 'none' } : { status: 'found', ...outcome })
      } catch {
        return finish({ status: 'unreadable' })
      }
    }
  }
}
