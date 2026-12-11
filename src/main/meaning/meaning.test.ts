// F-036 AC-4 and AC-6: main's checks before anything is read, the result as data, and the log lines.
import { describe, expect, it, vi } from 'vitest'
import type { IndexReader, MeaningIndex } from './index-file'
import { createMeaning } from './meaning'

const SECRET = 'zebra-secret-phrase'

function setup(over: { openFails?: boolean } = {}) {
  const reader: IndexReader = {
    has: vi.fn(async (lemma: string) => lemma === 'run'),
    entries: vi.fn(async (lemma: string) =>
      lemma === 'run' ? [{ pos: 'verb', gloss: 'move fast', example: null }] : null
    ),
    exception: vi.fn(() => null)
  }
  const index = {
    reader: vi.fn(async () => {
      if (over.openFails) throw new Error('ENOENT: nothing here (test)')
      return reader
    })
  } satisfies MeaningIndex
  const log = vi.fn<(message: string) => void>()
  const meaning = createMeaning({ index, log })
  return { meaning, index, reader, log }
}

describe('createMeaning (F-036)', () => {
  // Catches: a missing sender check, a check that skips one argument type, a length limit on the raw
  // text instead of the normalized one (or the other way), a limit of 5 words, a wrong argument count,
  // the index opened before the checks, a log line that holds the text, more than one log line per
  // refusal. A valid call must still work (the table also proves the checks are not "refuse all").
  it('F036_AC6_refusedCallsOpenNothing', async () => {
    const table: { name: string; args: unknown[]; main?: boolean; field: string }[] = [
      { name: 'number text', args: [5], field: 'text' },
      { name: 'object text', args: [{ text: SECRET }], field: 'text' },
      { name: 'null text', args: [null], field: 'text' },
      { name: 'undefined text', args: [undefined], field: 'text' },
      { name: 'array text', args: [[SECRET]], field: 'text' },
      { name: 'empty text', args: [''], field: 'text' },
      { name: 'blank text', args: ['  \n\t '], field: 'text' },
      { name: 'only soft hyphens', args: ['\u00AD\u00AD'], field: 'text' },
      { name: '81 characters', args: [SECRET + 'a'.repeat(81 - SECRET.length)], field: 'text' },
      { name: '5 words', args: [`${SECRET} two three four five`], field: 'text' },
      { name: 'over 1,000 raw characters', args: [`${SECRET} ` + ' '.repeat(1_100)], field: 'text' },
      { name: 'no arguments', args: [], field: 'arguments' },
      { name: 'extra argument', args: [SECRET, 'google'], field: 'arguments' },
      { name: 'other sender', args: [SECRET], main: false, field: 'sender' }
    ]
    for (const row of table) {
      const t = setup()
      await expect(t.meaning.lookup(row.args, row.main ?? true), row.name).rejects.toThrow()
      expect(t.index.reader, `${row.name}: the index is not touched`).not.toHaveBeenCalled()
      expect(t.reader.has, row.name).not.toHaveBeenCalled()
      expect(t.reader.entries, row.name).not.toHaveBeenCalled()
      expect(t.log, row.name).toHaveBeenCalledTimes(1)
      const line = String(t.log.mock.calls[0]?.[0])
      expect(line, row.name).toContain('[meaning] rejected')
      expect(line, row.name).toContain(row.field)
      expect(line, row.name).not.toContain(SECRET)
    }

    // The edges that are accepted: 80 characters, 4 words, padding (it is not counted).
    const edge = setup()
    await expect(edge.meaning.lookup(['a'.repeat(80)], true)).resolves.toEqual({ status: 'none' })
    await expect(edge.meaning.lookup(['one two three four'], true)).resolves.toEqual({ status: 'none' })
    await expect(edge.meaning.lookup(['  ' + 'a'.repeat(80) + '  \n'], true)).resolves.toEqual({ status: 'none' })
    expect(edge.log.mock.calls.map((c) => String(c[0]))).toEqual([
      '[meaning] none (1 words)',
      '[meaning] none (4 words)',
      '[meaning] none (1 words)'
    ])

    // A valid call finds the entry; the result is data only, and the log never holds the text.
    const found = setup()
    const result = await found.meaning.lookup(['Run'], true)
    expect(result).toEqual({
      status: 'found',
      headword: 'run',
      formOf: null,
      senses: [{ pos: 'verb', gloss: 'move fast', example: null }]
    })
    expect(JSON.parse(JSON.stringify(result))).toEqual(result)
    expect(found.log).toHaveBeenCalledTimes(1)
    expect(String(found.log.mock.calls[0]?.[0])).toBe('[meaning] found (1 words)')
  })

  // Catches: an open error that escapes as a rejection (the popup would show nothing), an error that is
  // cached (the next press must try again), a log line with the text, two log lines for one lookup.
  it('F036_AC4_unreadableLogsOnce', async () => {
    const t = setup({ openFails: true })
    await expect(t.meaning.lookup([SECRET], true)).resolves.toEqual({ status: 'unreadable' })
    expect(t.log).toHaveBeenCalledTimes(1)
    expect(String(t.log.mock.calls[0]?.[0])).toBe('[meaning] unreadable (1 words)')
    expect(String(t.log.mock.calls[0]?.[0])).not.toContain(SECRET)

    // the next call opens again (it was not cached) and a longer text counts its words
    await expect(t.meaning.lookup(['two words here'], true)).resolves.toEqual({ status: 'unreadable' })
    expect(t.index.reader).toHaveBeenCalledTimes(2)
    expect(String(t.log.mock.calls[1]?.[0])).toBe('[meaning] unreadable (3 words)')

    // a text with no Latin letter is "none" and does not even try to read (so it is never "unreadable")
    const none = setup({ openFails: true })
    await expect(none.meaning.lookup(['12345'], true)).resolves.toEqual({ status: 'none' })
    expect(none.index.reader).not.toHaveBeenCalled()
  })
})
