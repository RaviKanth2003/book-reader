import { basename, join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
  coverFileName,
  coverStamp,
  createCovers,
  isWebp,
  MAX_COVER_BYTES,
  type CoversFs
} from './covers'

const DIR = 'C:\\Users\\me\\AppData\\BookReader\\covers'
const KEY = 'a'.repeat(32)
const OTHER_KEY = 'b'.repeat(32)

/** RIFF <size> WEBP + padding to `length`. */
function webp(length = 40): Uint8Array {
  const bytes = new Uint8Array(length)
  bytes.set([0x52, 0x49, 0x46, 0x46], 0)
  bytes.set([0x57, 0x45, 0x42, 0x50], 8)
  return bytes
}

interface Op {
  op: string
  name: string
}

/** An in-memory folder behind the CoversFs subset; records every operation in order. */
function fakeFs(initial: Record<string, Uint8Array> = {}, failWriteWith?: string) {
  const files = new Map<string, Uint8Array>(Object.entries(initial))
  const ops: Op[] = []
  const nameOf = (path: string): string => basename(path)
  const fs = {
    mkdir: vi.fn((path: string) => {
      ops.push({ op: 'mkdir', name: nameOf(path) })
      return Promise.resolve(undefined)
    }),
    readdir: vi.fn(() => {
      ops.push({ op: 'readdir', name: '' })
      return Promise.resolve([...files.keys()])
    }),
    readFile: vi.fn((path: string) => {
      ops.push({ op: 'readFile', name: nameOf(path) })
      const bytes = files.get(nameOf(path))
      return bytes === undefined
        ? Promise.reject(Object.assign(new Error('ENOENT'), { code: 'ENOENT' }))
        : Promise.resolve(Buffer.from(bytes))
    }),
    writeFile: vi.fn((path: string, data: Uint8Array) => {
      ops.push({ op: 'writeFile', name: nameOf(path) })
      if (failWriteWith !== undefined) {
        return Promise.reject(Object.assign(new Error(`${failWriteWith}: cannot write '${path}'`), { code: failWriteWith }))
      }
      files.set(nameOf(path), new Uint8Array(data))
      return Promise.resolve(undefined)
    }),
    rename: vi.fn((from: string, to: string) => {
      ops.push({ op: 'rename', name: `${nameOf(from)} -> ${nameOf(to)}` })
      const bytes = files.get(nameOf(from))
      if (bytes === undefined) return Promise.reject(Object.assign(new Error('ENOENT'), { code: 'ENOENT' }))
      files.delete(nameOf(from))
      files.set(nameOf(to), bytes)
      return Promise.resolve(undefined)
    }),
    rm: vi.fn((path: string) => {
      ops.push({ op: 'rm', name: nameOf(path) })
      files.delete(nameOf(path))
      return Promise.resolve(undefined)
    })
  }
  return { fs: fs as unknown as CoversFs, raw: fs, files, ops }
}

describe('cover stamp and names', () => {
  it('F011_AC2_stampIsSizeAndWholeMilliseconds', () => {
    expect(coverStamp({ size: 1234, mtimeMs: 1700000000123.9 })).toBe('1234-1700000000123')
    expect(coverStamp({ size: 0, mtimeMs: 5 })).toBe('0-5')
    expect(coverFileName(KEY, '1234-1700000000123')).toBe(`${KEY}.1234-1700000000123.webp`)
    // a change of size or of one millisecond is a new stamp
    expect(coverStamp({ size: 1235, mtimeMs: 1700000000123 })).not.toBe(coverStamp({ size: 1234, mtimeMs: 1700000000123 }))
    expect(coverStamp({ size: 1234, mtimeMs: 1700000000124 })).not.toBe(coverStamp({ size: 1234, mtimeMs: 1700000000123 }))
  })
})

describe('createCovers', () => {
  it('F011_AC2_saveWritesTmpThenRenamesAndDeletesOldStamps', async () => {
    const stamp = '100-2000'
    const oldStamp = '90-1000'
    const { fs, ops, files } = fakeFs({
      [`${KEY}.${oldStamp}.webp`]: webp(),
      [`${KEY}.${oldStamp}.webp.tmp`]: webp(),
      [`${KEY}.5-5.tmp`]: webp(),
      [`${OTHER_KEY}.${oldStamp}.webp`]: webp(),
      [`${OTHER_KEY}.1-1.webp.tmp`]: webp(),
      'notes.txt': webp()
    })
    const covers = createCovers({ dir: DIR, fs, log: vi.fn() })
    const bytes = webp(64)
    await covers.save(KEY, stamp, bytes)

    const name = coverFileName(KEY, stamp)
    const significant = ops.filter((o) => o.op !== 'readdir')
    const order = significant.map((o) => o.op)
    expect(order[0]).toBe('mkdir')
    expect(order[1]).toBe('writeFile')
    expect(order[2]).toBe('rename')
    expect(order.slice(3).every((op) => op === 'rm')).toBe(true)
    // the temp file is written first, then renamed to the final name
    expect(significant[1]?.name).not.toBe(name)
    expect(significant[1]?.name.startsWith(name)).toBe(true)
    expect(significant[1]?.name.endsWith('.tmp')).toBe(true)
    expect(significant[2]?.name).toBe(`${significant[1]?.name} -> ${name}`)
    // only this key's other covers and temp files go
    const removed = significant.filter((o) => o.op === 'rm').map((o) => o.name).sort()
    expect(removed).toEqual(
      [`${KEY}.${oldStamp}.webp`, `${KEY}.${oldStamp}.webp.tmp`, `${KEY}.5-5.tmp`].sort()
    )
    expect(files.has(name)).toBe(true)
    expect([...files.get(name)!]).toEqual([...bytes])
    expect(files.has(`${OTHER_KEY}.${oldStamp}.webp`)).toBe(true)
    expect(files.has(`${OTHER_KEY}.1-1.webp.tmp`)).toBe(true)
    expect(files.has('notes.txt')).toBe(true)
    expect([...files.keys()].filter((f) => f.startsWith(KEY)).sort()).toEqual([name])
    // every operation is inside the covers folder
    for (const call of [...(fs.writeFile as unknown as ReturnType<typeof vi.fn>).mock.calls]) {
      expect(String(call[0]).startsWith(DIR)).toBe(true)
    }
  })

  it('F011_AC2_readAndCachedUseExactNames', async () => {
    const stamp = '100-2000'
    const { fs } = fakeFs({
      [coverFileName(KEY, stamp)]: webp(50),
      [coverFileName(OTHER_KEY, '1-1')]: webp()
    })
    const covers = createCovers({ dir: DIR, fs, log: vi.fn() })
    expect([...(await covers.cached())].sort()).toEqual(
      [coverFileName(KEY, stamp), coverFileName(OTHER_KEY, '1-1')].sort()
    )
    const bytes = await covers.read(KEY, stamp)
    expect(bytes).toBeInstanceOf(Uint8Array)
    expect(bytes?.length).toBe(50)
    // another stamp is another file: no cover
    expect(await covers.read(KEY, '100-2001')).toBeNull()
    expect(await covers.read(OTHER_KEY, stamp)).toBeNull()
    // a covers folder that doesn't exist yet is an empty cache
    const empty = createCovers({
      dir: DIR,
      fs: {
        ...fakeFs().raw,
        readdir: () => Promise.reject(Object.assign(new Error('ENOENT'), { code: 'ENOENT' }))
      } as unknown as CoversFs,
      log: vi.fn()
    })
    expect((await empty.cached()).size).toBe(0)
    expect(join(DIR, coverFileName(KEY, stamp))).toContain(KEY)
  })

  it('F011_AC2_saveFailureLogsOncePerSession', async () => {
    const log = vi.fn<(line: string) => void>()
    const { fs } = fakeFs({}, 'ENOSPC')
    const covers = createCovers({ dir: DIR, fs, log })
    await expect(covers.save(KEY, '1-1', webp())).resolves.toBeUndefined()
    await expect(covers.save(OTHER_KEY, '2-2', webp())).resolves.toBeUndefined()
    expect(log).toHaveBeenCalledTimes(1)
    const line = String(log.mock.calls[0]?.[0])
    expect(line).toBe("[library] covers can't be written: ENOSPC")
    expect(line).not.toContain('Users')
    expect(line).not.toContain(KEY)
  })

  it('F011_AC5_isWebpChecksMagicAndSize', () => {
    expect(MAX_COVER_BYTES).toBe(512 * 1024)
    expect(isWebp(webp(12))).toBe(true)
    expect(isWebp(webp(1000))).toBe(true)
    expect(isWebp(webp(MAX_COVER_BYTES))).toBe(true)
    expect(isWebp(webp(MAX_COVER_BYTES + 1))).toBe(false)
    expect(isWebp(webp(513 * 1024))).toBe(false)

    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0])
    expect(isWebp(png)).toBe(false)
    expect(isWebp(new Uint8Array(0))).toBe(false)
    expect(isWebp(new Uint8Array(11))).toBe(false)
    // RIFF but not WEBP (a WAV)
    const wav = webp()
    wav.set([0x57, 0x41, 0x56, 0x45], 8)
    expect(isWebp(wav)).toBe(false)
    // WEBP at 8 but no RIFF at 0
    const noRiff = webp()
    noRiff.set([0x58, 0x58, 0x58, 0x58], 0)
    expect(isWebp(noRiff)).toBe(false)

    for (const value of [Buffer.from(webp()).toString('latin1'), [0x52, 0x49, 0x46, 0x46], webp().buffer, null, undefined, 42, {}]) {
      expect(isWebp(value)).toBe(false)
    }
  })
})
