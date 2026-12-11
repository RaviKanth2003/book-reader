// F-036: word-form rules (WordNet's detachment rules): the exception table first, then the endings.
const RULES: ReadonlyArray<readonly [string, string]> = [
  // noun
  ['s', ''],
  ['ses', 's'],
  ['xes', 'x'],
  ['zes', 'z'],
  ['ches', 'ch'],
  ['shes', 'sh'],
  ['men', 'man'],
  ['ies', 'y'],
  // verb
  ['es', 'e'],
  ['es', ''],
  ['ed', 'e'],
  ['ed', ''],
  ['ing', 'e'],
  ['ing', ''],
  // adjective
  ['er', ''],
  ['est', ''],
  ['er', 'e'],
  ['est', 'e']
]

/** The candidates for the base form of `word`, in order, never empty and never the word itself. */
export function baseForms(word: string, exception: (form: string) => string | null): string[] {
  const out: string[] = []
  const add = (candidate: string | null): void => {
    if (candidate !== null && candidate !== '' && candidate !== word && !out.includes(candidate)) out.push(candidate)
  }
  add(exception(word))
  for (const [ending, replacement] of RULES) {
    if (word.length > ending.length && word.endsWith(ending)) add(word.slice(0, word.length - ending.length) + replacement)
  }
  // A doubled last consonant of a stem (`stopped` -> `stopp` -> `stop`, `quizzes` -> `quizz` -> `quiz`), after the rules.
  for (const candidate of [...out]) {
    if (/([b-df-hj-np-tv-z])\1$/.test(candidate)) add(candidate.slice(0, -1))
  }
  return out
}
