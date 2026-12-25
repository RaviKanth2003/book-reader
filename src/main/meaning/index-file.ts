// F-036: reads the WNIX v1 index (scripts/lib/dictionary-index.mjs writes it; the layout is described there).
// Opened on the first lookup only; the handle, the lemma table and the exceptions stay in memory.
import type { MeaningSense } from '../../shared/ipc'

export const INDEX_VERSION = 1
const HEADER_BYTES = 36
const POS_NAMES = ['noun', 'verb', 'adjective', 'adverb']

export interface IndexHandle {
  read(offset: number, length: number): Promise<Uint8Array>
  size: number
  close(): Promise<void>
}
export interface IndexFs {
  open(path: string): Promise<IndexHandle>
}
export interface IndexReader {
  has(lemma: string): Promise<boolean>
  entries(lemma: string): Promise<MeaningSense[] | null>
  exception(form: string): string | null
}
export interface MeaningIndex {
  reader(): Promise<IndexReader>
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()

async function readExact(handle: IndexHandle, offset: number, length: number): Promise<Uint8Array> {
  const bytes = await handle.read(offset, length)
  if (bytes.length !== length) throw new Error('The dictionary file is shorter than its header says.')
  return bytes
}

async function openReader(handle: IndexHandle): Promise<IndexReader> {
  if (handle.size < HEADER_BYTES) throw new Error('The dictionary file is too short.')
  const header = await readExact(handle, 0, HEADER_BYTES)
  const view = new DataView(header.buffer, header.byteOffset, header.byteLength)
  if (decoder.decode(header.subarray(0, 4)) !== 'WNIX') throw new Error('Not a dictionary file.')
  if (view.getUint32(4, true) !== INDEX_VERSION) throw new Error('Unknown dictionary file version.')
  const lemmaCount = view.getUint32(8, true)
  const [tableAt, textsAt, listsAt, synsetsAt, excAt] = [16, 20, 24, 28, 32].map((at) => view.getUint32(at, true))
  if (!(tableAt <= textsAt && textsAt <= listsAt && listsAt <= synsetsAt && synsetsAt <= excAt && excAt <= handle.size)) {
    throw new Error('The dictionary file layout is wrong.')
  }
  // the lemma table and the lemma texts are contiguous: one read
  const tableAndTexts = await readExact(handle, tableAt, listsAt - tableAt)
  const table = new DataView(tableAndTexts.buffer, tableAndTexts.byteOffset, (lemmaCount + 1) * 8)
  const texts = tableAndTexts.subarray(textsAt - tableAt)
  // the text offsets must rise and stay inside the texts block, or the binary search would miss words
  let previous = -1
  for (let i = 0; i <= lemmaCount; i++) {
    const at = table.getUint32(i * 8, true)
    if (at <= previous || at > texts.length) throw new Error('The dictionary file layout is wrong.')
    previous = at
  }
  const exceptions = new Map<string, string>()
  const excText = decoder.decode(await readExact(handle, excAt, handle.size - excAt))
  for (const line of excText.split('\n')) {
    const space = line.indexOf(' ')
    if (space > 0) exceptions.set(line.slice(0, space), line.slice(space + 1))
  }

  const textStart = (i: number): number => table.getUint32(i * 8, true)
  /** Compares the lemma at table position `i` with `key` by UTF-8 bytes. */
  const compare = (i: number, key: Uint8Array): number => {
    const from = textStart(i)
    const to = textStart(i + 1)
    const length = Math.min(to - from, key.length)
    for (let k = 0; k < length; k++) {
      const diff = texts[from + k] - key[k]
      if (diff !== 0) return diff
    }
    return to - from - key.length
  }
  const find = (lemma: string): number => {
    const key = encoder.encode(lemma)
    let low = 0
    let high = lemmaCount - 1
    while (low <= high) {
      const mid = (low + high) >>> 1
      const order = compare(mid, key)
      if (order === 0) return mid
      if (order < 0) low = mid + 1
      else high = mid - 1
    }
    return -1
  }

  const readSense = async (offset: number, length: number): Promise<MeaningSense> => {
    const bytes = await readExact(handle, synsetsAt + offset, length)
    const record = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const glossLength = record.getUint16(1, true)
    const gloss = decoder.decode(bytes.subarray(3, 3 + glossLength))
    const exampleLength = record.getUint16(3 + glossLength, true)
    const example = decoder.decode(bytes.subarray(5 + glossLength, 5 + glossLength + exampleLength))
    return { pos: POS_NAMES[bytes[0]] ?? 'noun', gloss, example: example === '' ? null : example }
  }

  return {
    has: async (lemma) => find(lemma) >= 0,
    exception: (form) => exceptions.get(form) ?? null,
    entries: async (lemma) => {
      const at = find(lemma)
      if (at < 0) return null
      // one read for the list (at most 12 senses of 6 bytes), then one read per sense, in parallel
      const listAt = listsAt + table.getUint32(at * 8 + 4, true)
      const room = Math.min(1 + 12 * 6, synsetsAt - listAt)
      const list = await readExact(handle, listAt, room)
      const count = list[0]
      const view = new DataView(list.buffer, list.byteOffset, list.byteLength)
      const reads: Array<Promise<MeaningSense>> = []
      for (let i = 0; i < count; i++) {
        reads.push(readSense(view.getUint32(1 + i * 6, true), view.getUint16(5 + i * 6, true)))
      }
      return Promise.all(reads)
    }
  }
}

/** `opens()` is how many times the file was opened (a failed open counts, and is not cached). */
export function createMeaningIndex(deps: { path(): string; fs: IndexFs }): MeaningIndex & { opens(): number } {
  let opens = 0
  let pending: Promise<IndexReader> | null = null
  return {
    opens: () => opens,
    reader: () => {
      if (pending === null) {
        opens += 1
        const attempt = (async (): Promise<IndexReader> => {
          const handle = await deps.fs.open(deps.path())
          try {
            return await openReader(handle)
          } catch (error) {
            await handle.close().catch(() => undefined)
            throw error
          }
        })()
        pending = attempt
        attempt.catch(() => {
          if (pending === attempt) pending = null
        })
      }
      return pending
    }
  }
}
