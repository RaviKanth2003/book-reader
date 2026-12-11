// F-036 AC-3: the lookup rule over a tiny index built from made-up WordNet text (test-utils/meaning-index.ts).
import { describe, expect, it, vi } from 'vitest'
import { memoryIndexFs, tinyIndexBytes } from '../../../test-utils/meaning-index'
import { normalizeLookupText } from '../../shared/lookup-text'
import { createMeaningIndex, type IndexReader } from './index-file'
import { lookupMeaning } from './lookup'

async function tinyReader(): Promise<IndexReader> {
  const index = createMeaningIndex({ path: () => 'tiny.idx', fs: memoryIndexFs(tinyIndexBytes()) })
  return index.reader()
}

/** What main does before calling the rule: the text rule, then lower case. */
const lookup = async (reader: IndexReader, raw: string) => lookupMeaning(normalizeLookupText(raw).toLowerCase(), reader)

describe('lookupMeaning (F-036)', () => {
  // Catches: a missing step of the rule (case, word forms, the line-end hyphen, phrases), the exception
  // table skipped, a word's own entry losing to its base form (`running` -> `run`), `formOf` set on a hit
  // of step 1 or 2, a read for text with no Latin letter, 13 senses or senses out of the data's order.
  it('F036_AC3_lookupRuleTable', async () => {
    const reader = await tinyReader()

    // (1) the text as it is; `Run` is the same entry, with no "Form of"
    for (const raw of ['run', 'Run', 'RUN', '  run  ']) {
      const found = await lookup(reader, raw)
      expect(found?.headword, raw).toBe('run')
      expect(found?.formOf, raw).toBeNull()
      expect(found?.senses.length, raw).toBe(6)
    }
    // the data's order: noun senses first, then verb senses; part of speech as words
    const run = await lookup(reader, 'run')
    expect(run?.senses.map((s) => s.pos)).toEqual(['noun', 'noun', 'verb', 'verb', 'verb', 'verb'])
    expect(run?.senses[0]).toEqual({ pos: 'noun', gloss: 'a score in baseball', example: 'he hit a home run' })
    expect(run?.senses[1]).toEqual({ pos: 'noun', gloss: 'a trial of something', example: null })
    expect(run?.senses[2]).toEqual({ pos: 'verb', gloss: 'move fast by using ones feet', example: 'she runs every morning' })
    expect(run?.senses.map((s) => s.gloss).slice(3)).toEqual(['operate or function', 'direct or control', 'flow or spread'])

    // (3) a form with no entry of its own: the exception table, then the ending rules
    const children = await lookup(reader, 'children')
    expect(children?.headword).toBe('child')
    expect(children?.formOf).toBe('child')
    expect(children?.senses.length).toBe(4)
    const walked = await lookup(reader, 'walked')
    expect(walked?.headword).toBe('walk')
    expect(walked?.formOf).toBe('walk')
    expect(walked?.senses[0]).toEqual({ pos: 'verb', gloss: 'use ones feet to advance', example: 'we walk home' })
    expect((await lookup(reader, 'Walked'))?.formOf).toBe('walk')

    // a form that has its own entry: that entry, no "Form of"
    const running = await lookup(reader, 'running')
    expect(running?.headword).toBe('running')
    expect(running?.formOf).toBeNull()
    expect(running?.senses).toEqual([{ pos: 'noun', gloss: 'the act of running', example: 'running is good for you' }])

    // a phrase is stored with underscores
    const lookUp = await lookup(reader, 'look up')
    expect(lookUp?.headword).toBe('look up')
    expect(lookUp?.formOf).toBeNull()
    expect(lookUp?.senses.length).toBe(1)

    // (2) a word broken at a line end: the space removed, then the hyphen and the space removed
    const wellKnown = await lookup(reader, 'well- known')
    expect(wellKnown?.headword).toBe('well-known')
    expect(wellKnown?.formOf).toBeNull()
    const information = await lookup(reader, 'infor- mation')
    expect(information?.headword).toBe('information')
    expect(information?.formOf).toBeNull()
    // the hyphenated word itself is one word, found as it is
    expect((await lookup(reader, 'well-known'))?.headword).toBe('well-known')

    // no entry
    expect(await lookup(reader, 'florbish')).toBeNull()
    expect(await lookup(reader, 'florbishes')).toBeNull()

    // at most 12 senses, in the data's order (15 in the data: 8 noun senses, then 7 verb senses)
    const many = await lookup(reader, 'many')
    expect(many?.senses.map((s) => s.gloss)).toEqual([
      ...Array.from({ length: 8 }, (_, i) => `many noun ${i + 1}`),
      ...Array.from({ length: 4 }, (_, i) => `many verb ${i + 1}`)
    ])

    // No Latin letter: none, without a read (the spec). Catches a read for a number or non-Latin text.
    const spy: IndexReader = {
      has: vi.fn(async () => true),
      entries: vi.fn(async () => []),
      exception: vi.fn(() => null)
    }
    for (const text of ['12345', '日本語のテキスト', 'مرحبا', '3.14', '...']) {
      expect(await lookupMeaning(text, spy), text).toBeNull()
    }
    expect(spy.has).not.toHaveBeenCalled()
    expect(spy.entries).not.toHaveBeenCalled()
    expect(spy.exception).not.toHaveBeenCalled()
  })
})
