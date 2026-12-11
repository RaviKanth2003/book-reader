// F-036: a tiny WordNet written in WordNet's own file format (index.*, data.*, *.exc), the index built
// from it by the plan's builder (scripts/lib/dictionary-index.mjs), and a fake IndexFs over the bytes
// that counts opens and reads. The text is made up: no real WordNet data is used in unit tests.
import { buildDictionaryIndex } from '../scripts/lib/dictionary-index.mjs'

export type TinyPos = 'n' | 'v' | 'a' | 'r'
export interface TinySense {
  gloss: string
  /** The first quoted example, when the data has one. */
  example?: string
}
/** `lemma` as WordNet writes it: lower case, underscores for the spaces of a phrase. */
export interface TinyLemma {
  lemma: string
  pos: TinyPos
  senses: TinySense[]
}
export type TinyExceptions = Partial<Record<'noun' | 'verb' | 'adj' | 'adv', Array<[string, string]>>>

const FILE_OF: Record<TinyPos, string> = { n: 'noun', v: 'verb', a: 'adj', r: 'adv' }
const HEADER = '  1 This software and database is being provided to you, the LICENSEE, by Princeton University.\n  2 (made-up header line for the test)\n'

/** The gloss as the data file holds it: the definition, then each quoted example after `; `. */
const glossText = (sense: TinySense): string =>
  sense.example === undefined ? sense.gloss : `${sense.gloss}; "${sense.example}"`

/** All twelve WordNet files as text, with true byte offsets (WordNet's offsets are positions in the file). */
export function tinyWordnetFiles(lemmas: TinyLemma[], exceptions: TinyExceptions = {}): Record<string, string> {
  const files: Record<string, string> = {}
  const synsetOffsets = new Map<TinyLemma, number[]>()
  for (const pos of ['n', 'v', 'a', 'r'] as const) {
    let text = HEADER
    for (const lemma of lemmas.filter((l) => l.pos === pos)) {
      const offsets: number[] = []
      for (const sense of lemma.senses) {
        const offset = Buffer.byteLength(text, 'utf8')
        offsets.push(offset)
        const head = `${String(offset).padStart(8, '0')} ${pos === 'v' ? '29' : '00'} ${pos} 01 ${lemma.lemma} 0 000`
        const frames = pos === 'v' ? ' 01 + 01 00' : ''
        text += `${head}${frames} | ${glossText(sense)}  \n`
      }
      synsetOffsets.set(lemma, offsets)
    }
    files[`data.${FILE_OF[pos]}`] = text
    let index = HEADER
    const sorted = lemmas.filter((l) => l.pos === pos).sort((a, b) => (a.lemma < b.lemma ? -1 : 1))
    for (const lemma of sorted) {
      const offsets = (synsetOffsets.get(lemma) ?? []).map((o) => String(o).padStart(8, '0'))
      index += `${lemma.lemma} ${pos} ${offsets.length} 0 ${offsets.length} 0 ${offsets.join(' ')}  \n`
    }
    files[`index.${FILE_OF[pos]}`] = index
  }
  for (const file of ['noun', 'verb', 'adj', 'adv'] as const) {
    files[`${file}.exc`] = (exceptions[file] ?? []).map(([form, base]) => `${form} ${base}\n`).join('')
  }
  return files
}

const manySenses = (prefix: string, count: number): TinySense[] =>
  Array.from({ length: count }, (_, i) => ({ gloss: `${prefix}${i + 1}` }))

/** The words the plan's lookup table uses (run has 6 senses, noun then verb; many has 15). */
export const TINY_LEMMAS: TinyLemma[] = [
  {
    lemma: 'run',
    pos: 'n',
    senses: [
      { gloss: 'a score in baseball', example: 'he hit a home run' },
      { gloss: 'a trial of something' }
    ]
  },
  {
    lemma: 'run',
    pos: 'v',
    senses: [
      { gloss: 'move fast by using ones feet', example: 'she runs every morning' },
      { gloss: 'operate or function' },
      { gloss: 'direct or control' },
      { gloss: 'flow or spread' }
    ]
  },
  { lemma: 'child', pos: 'n', senses: manySenses('child sense ', 4) },
  { lemma: 'walk', pos: 'v', senses: [{ gloss: 'use ones feet to advance', example: 'we walk home' }, { gloss: 'accompany on foot' }] },
  { lemma: 'running', pos: 'n', senses: [{ gloss: 'the act of running', example: 'running is good for you' }] },
  { lemma: 'look_up', pos: 'v', senses: [{ gloss: 'search for information about' }] },
  { lemma: 'well-known', pos: 'a', senses: [{ gloss: 'widely known' }] },
  { lemma: 'information', pos: 'n', senses: [{ gloss: 'knowledge communicated' }] },
  { lemma: 'many', pos: 'n', senses: manySenses('many noun ', 8) },
  { lemma: 'many', pos: 'v', senses: manySenses('many verb ', 7) }
]
export const TINY_EXCEPTIONS: TinyExceptions = { noun: [['children', 'child']] }

/** The built index bytes for the tiny WordNet (the builder's output). */
export function tinyIndexBytes(lemmas: TinyLemma[] = TINY_LEMMAS, exceptions: TinyExceptions = TINY_EXCEPTIONS): Uint8Array {
  return buildDictionaryIndex(tinyWordnetFiles(lemmas, exceptions))
}

export interface MemoryIndexFs {
  open(path: string): Promise<{ size: number; read(offset: number, length: number): Promise<Uint8Array>; close(): Promise<void> }>
  /** Calls of `open`, of `read` and every path opened. */
  counts: { opens: number; reads: number; paths: string[]; closes: number }
}

/** An IndexFs over `bytes`; `failOpens` makes that many `open` calls reject first. */
export function memoryIndexFs(bytes: Uint8Array, options: { failOpens?: number } = {}): MemoryIndexFs {
  const counts = { opens: 0, reads: 0, paths: [] as string[], closes: 0 }
  let failures = options.failOpens ?? 0
  return {
    counts,
    open: async (path: string) => {
      counts.opens += 1
      counts.paths.push(path)
      if (failures > 0) {
        failures -= 1
        throw new Error('ENOENT: no such file (test)')
      }
      return {
        size: bytes.length,
        read: async (offset: number, length: number) => {
          counts.reads += 1
          return bytes.slice(offset, offset + length)
        },
        close: async () => {
          counts.closes += 1
        }
      }
    }
  }
}
