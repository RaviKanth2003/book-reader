// F-036 AC-5: the index file is opened lazily, once, and the licence ships beside it.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { memoryIndexFs, tinyIndexBytes } from '../../../test-utils/meaning-index'
import { createMeaningIndex } from './index-file'

describe('createMeaningIndex (F-036)', () => {
  // Catches: a file opened at creation (or at app start), a reader that re-opens the file for each
  // lookup, a handle opened per word, a failed open cached for the session (the next press must try
  // again), a file with the wrong magic or version read as if it were an index.
  it('F036_AC5_lazyOpenAndOneReadPerLookup', async () => {
    const bytes = tinyIndexBytes()
    const fs = memoryIndexFs(bytes)
    const index = createMeaningIndex({ path: () => 'a/b/wordnet.idx', fs })
    // nothing before the first lookup
    expect(fs.counts.opens, 'not opened at creation').toBe(0)
    expect(index.opens()).toBe(0)
    expect(fs.counts.reads).toBe(0)

    // the first lookup opens the file, with the path the dependency gave
    const reader = await index.reader()
    expect(fs.counts.opens).toBe(1)
    expect(fs.counts.paths).toEqual(['a/b/wordnet.idx'])
    expect(await reader.has('run')).toBe(true)
    const run = await reader.entries('run')
    expect(run?.length).toBe(6)
    expect(await reader.has('florbish')).toBe(false)
    expect(await reader.entries('florbish')).toBeNull()
    expect(reader.exception('children')).toBe('child')
    expect(reader.exception('walked')).toBeNull()

    // 50 different words later the file was still opened once
    const words = ['run', 'child', 'walk', 'running', 'look_up', 'well-known', 'information', 'many', 'florbish', 'xyz']
    for (let i = 0; i < 50; i++) {
      const word = words[i % words.length]
      const again = await index.reader()
      await again.entries(word)
      await again.has(`${word}${i}`)
    }
    expect(fs.counts.opens, 'one open after 50 lookups').toBe(1)
    expect(index.opens()).toBe(1)
    // a lookup reads parts of the file, not the whole file each time (one entry's bytes per lookup)
    const readsBefore = fs.counts.reads
    await (await index.reader()).entries('information')
    expect(fs.counts.reads - readsBefore, 'a lookup reads a few ranges').toBeLessThanOrEqual(13)

    // a failed open is not cached
    const flaky = memoryIndexFs(bytes, { failOpens: 1 })
    const retry = createMeaningIndex({ path: () => 'x.idx', fs: flaky })
    await expect(retry.reader()).rejects.toThrow()
    expect(flaky.counts.opens).toBe(1)
    const second = await retry.reader()
    expect(flaky.counts.opens, 'the next press opens again').toBe(2)
    expect((await second.entries('child'))?.length).toBe(4)

    // wrong magic, wrong version, a file that is too short: unreadable (the reader rejects)
    const badMagic = Uint8Array.from(bytes)
    badMagic[0] = 0x58
    const badVersion = Uint8Array.from(bytes)
    new DataView(badVersion.buffer).setUint32(4, 2, true)
    for (const [name, broken] of [
      ['magic', badMagic],
      ['version', badVersion],
      ['short', bytes.slice(0, 6)],
      ['empty', new Uint8Array(0)]
    ] as const) {
      const damaged = createMeaningIndex({ path: () => 'bad.idx', fs: memoryIndexFs(broken) })
      await expect(damaged.reader(), name).rejects.toThrow()
    }
    // and the good bytes do start with WNIX and version 1 (little endian)
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe('WNIX')
    expect(new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true)).toBe(1)
  })

  // Catches: a lemma table whose text offsets fall, or point past the texts block, read as if it were
  // sound (every word behind the damage then answers "not found"), and a check so strict that it
  // refuses the shipped index.
  it('F036_AC5_damagedLemmaOffsetsAreUnreadable', async () => {
    const bytes = tinyIndexBytes()
    const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const lemmaCount = header.getUint32(8, true)
    const [tableAt, textsAt, listsAt] = [16, 20, 24].map((at) => header.getUint32(at, true))
    const withOffset = (entry: number, value: number): Uint8Array => {
      const broken = Uint8Array.from(bytes)
      new DataView(broken.buffer).setUint32(tableAt + entry * 8, value, true)
      return broken
    }
    for (const [name, broken] of [
      ['an offset that falls', withOffset(2, 0)],
      ['an offset past the texts block', withOffset(1, 0xffffff)],
      ['an end marker past the texts block', withOffset(lemmaCount, listsAt - textsAt + 1)]
    ] as const) {
      const damaged = createMeaningIndex({ path: () => 'bad.idx', fs: memoryIndexFs(broken) })
      await expect(damaged.reader(), name).rejects.toThrow()
    }

    const shipped = readFileSync(resolve('resources', 'dictionary', 'wordnet.idx'))
    const real = createMeaningIndex({ path: () => 'wordnet.idx', fs: memoryIndexFs(shipped) })
    expect(await (await real.reader()).has('run')).toBe(true)
  })

  // Catches: an index over the 15 MB limit, a missing or empty licence file, a licence not shipped
  // (no extraResources entry for resources/dictionary), an index with the wrong header.
  it('F036_AC5_licenceBesideIndex', () => {
    const dir = resolve('resources', 'dictionary')
    const index = resolve(dir, 'wordnet.idx')
    expect(existsSync(index), 'resources/dictionary/wordnet.idx exists').toBe(true)
    expect(statSync(index).size).toBeLessThanOrEqual(15 * 1024 * 1024)
    expect(statSync(index).size).toBeGreaterThan(1024)
    const head = readFileSync(index).subarray(0, 8)
    expect(new TextDecoder().decode(head.subarray(0, 4))).toBe('WNIX')
    expect(new DataView(head.buffer, head.byteOffset).getUint32(4, true)).toBe(1)

    const licence = resolve(dir, 'WORDNET-LICENSE.txt')
    expect(existsSync(licence), 'the licence file is beside the index').toBe(true)
    const text = readFileSync(licence, 'utf8')
    expect(text.trim().length).toBeGreaterThan(200)
    expect(text).toContain('WordNet')
    expect(text).toContain('Princeton')

    const builder = readFileSync(resolve('electron-builder.yml'), 'utf8')
    expect(builder, 'electron-builder.yml ships the folder').toContain('resources/dictionary')
    expect(builder).toContain('extraResources')
  })
})
