// F-036: the types of scripts/lib/dictionary-index.mjs (the pure index builder), for the unit tests.
// An ambient declaration (no imports), as e2e/helpers/scripts.d.ts does for the other scripts.
declare module '*/dictionary-index.mjs' {
  /**
   * Builds the WNIX v1 index bytes from WordNet's own files, keyed by file name: `index.noun`,
   * `index.verb`, `index.adj`, `index.adv`, `data.noun`, `data.verb`, `data.adj`, `data.adv`,
   * `noun.exc`, `verb.exc`, `adj.exc`, `adv.exc` (their text, licence header lines included).
   */
  export function buildDictionaryIndex(files: Record<string, string>): Uint8Array
}
