// F-035 (and F-036 later): the one rule for text sent to a lookup. Pure.

/** Removes soft hyphens, turns every run of whitespace into one space, trims. Case is kept. */
export function normalizeLookupText(text: string): string {
  return text.replace(/\u00AD/g, '').replace(/\s+/g, ' ').trim()
}

/** True when the normalized text holds at least one letter or digit (any script). */
export function hasSearchableChars(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(normalizeLookupText(text))
}

/** Cuts to at most `max` code points (never half a surrogate pair). */
export function truncateCodePoints(text: string, max: number): { text: string; truncated: boolean } {
  const points = Array.from(text)
  if (points.length <= max) return { text, truncated: false }
  return { text: points.slice(0, max).join(''), truncated: true }
}
