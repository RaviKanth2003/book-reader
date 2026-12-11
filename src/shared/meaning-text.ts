// F-036: the limits of a "Meaning" text, one rule for main and the renderer. Pure.
import { normalizeLookupText } from './lookup-text'

export const MEANING_MAX_WORDS = 4
export const MEANING_MAX_CHARS = 80

export type MeaningTextCheck =
  | { ok: true; text: string }
  | { ok: false; reason: 'empty' | 'too-long' | 'too-many-words' }

/** F-035's text rule first (padding and soft hyphens are not counted), then the limits. Case is kept. */
export function checkMeaningText(raw: string): MeaningTextCheck {
  const text = normalizeLookupText(raw)
  if (text === '') return { ok: false, reason: 'empty' }
  if (Array.from(text).length > MEANING_MAX_CHARS) return { ok: false, reason: 'too-long' }
  if (text.split(' ').length > MEANING_MAX_WORDS) return { ok: false, reason: 'too-many-words' }
  return { ok: true, text }
}

/** True when the normalized text holds a letter A-Z or a-z (the dictionary is English). */
export function hasLatinLetter(text: string): boolean {
  return /[A-Za-z]/.test(normalizeLookupText(text))
}
