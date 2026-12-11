// F-036: the lookup rule over an IndexReader. Pure apart from the reads.
import type { MeaningSense } from '../../shared/ipc'
import { hasLatinLetter } from '../../shared/meaning-text'
import type { IndexReader } from './index-file'
import { baseForms } from './morphology'

export type LookupOutcome = { headword: string; formOf: string | null; senses: MeaningSense[] } | null

const shown = (lemma: string): string => lemma.replace(/_/g, ' ')

/** `normalizedLower`: the text after F-035's rule, in lower case. Order: as written, line-end hyphen, word forms. */
export async function lookupMeaning(normalizedLower: string, index: IndexReader): Promise<LookupOutcome> {
  if (!hasLatinLetter(normalizedLower)) return null
  const hit = async (lemma: string, formOf: string | null): Promise<LookupOutcome> => {
    const senses = await index.entries(lemma)
    return senses !== null && senses.length > 0 ? { headword: shown(lemma), formOf, senses: senses.slice(0, 12) } : null
  }
  const phrase = (text: string): string => text.replace(/ /g, '_')

  // (1) the text as it is, a phrase with underscores
  const own = await hit(phrase(normalizedLower), null)
  if (own !== null) return own

  // (2) a word broken at a line end: the space removed, then the hyphen and the space removed
  if (normalizedLower.includes('- ')) {
    const keepHyphen = await hit(phrase(normalizedLower.replace(/- /g, '-')), null)
    if (keepHyphen !== null) return keepHyphen
    const joined = await hit(phrase(normalizedLower.replace(/- /g, '')), null)
    if (joined !== null) return joined
  }

  // (3) word forms: the rules apply to the last word
  const space = normalizedLower.lastIndexOf(' ')
  const prefix = space < 0 ? '' : phrase(normalizedLower.slice(0, space + 1))
  const last = normalizedLower.slice(space + 1)
  for (const base of baseForms(last, (form) => index.exception(form))) {
    const found = await hit(prefix + base, prefix + base)
    if (found !== null) return { ...found, formOf: shown(prefix + base) }
  }
  return null
}
