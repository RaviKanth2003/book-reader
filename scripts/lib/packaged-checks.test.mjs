import { Buffer } from 'node:buffer'
import { describe, expect, it } from 'vitest'
import { asarFileList, parseLogTime, readFuseWire } from './packaged-checks.mjs'

const SENTINEL = 'dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX'

/** An exe-like buffer: junk, the sentinel, version 1, the fuse bytes ('1' on, '0' off). */
function exeWith(flags) {
  return Buffer.concat([
    Buffer.from('MZ junk before '),
    Buffer.from(SENTINEL),
    Buffer.from([1, flags.length]),
    Buffer.from(flags),
    Buffer.from(' junk after')
  ])
}

describe('readFuseWire', () => {
  it('F018_AC4_fuseWireParser', () => {
    // order: 0 RunAsNode, 1 (cookie encryption), 2 NodeOptions, 3 NodeCliInspect, 4 AsarIntegrity, 5 OnlyLoadAppFromAsar
    expect(readFuseWire(exeWith('000001'))).toEqual({
      runAsNode: false,
      enableNodeOptionsEnvironmentVariable: false,
      enableNodeCliInspectArguments: false,
      enableEmbeddedAsarIntegrityValidation: false,
      onlyLoadAppFromAsar: true
    })
    expect(readFuseWire(exeWith('101110'))).toEqual({
      runAsNode: true,
      enableNodeOptionsEnvironmentVariable: true,
      enableNodeCliInspectArguments: true,
      enableEmbeddedAsarIntegrityValidation: true,
      onlyLoadAppFromAsar: false
    })
  })

  it('F018_AC4_fuseWireWithoutSentinelThrows', () => {
    expect(() => readFuseWire(Buffer.from('no sentinel in here at all'))).toThrow()
  })
})

/** An asar archive: 16-byte prefix (length fields) then the JSON header. */
function asarWith(header) {
  const json = Buffer.from(JSON.stringify(header))
  const prefix = Buffer.alloc(16)
  prefix.writeUInt32LE(4, 0)
  prefix.writeUInt32LE(json.length + 8, 4)
  prefix.writeUInt32LE(json.length + 4, 8)
  prefix.writeUInt32LE(json.length, 12)
  return Buffer.concat([prefix, json])
}

describe('asarFileList', () => {
  it('F018_AC4_asarListingParser', () => {
    const file = { size: 1, offset: '0' }
    const listing = asarFileList(
      asarWith({
        files: {
          'package.json': file,
          out: { files: { main: { files: { 'index.js': file } }, 'a.test.js': file } },
          node_modules: { files: { 'electron-log': { files: { 'index.js': file } } } }
        }
      })
    )
    expect([...listing].sort()).toEqual(
      [
        'package.json',
        'out/main/index.js',
        'out/a.test.js',
        'node_modules/electron-log/index.js'
      ].sort()
    )
  })
})

describe('parseLogTime', () => {
  it('F018_AC3_parseLogTime', () => {
    const line = '[2026-11-22 10:15:30.123] [info]  [window] ready-to-show'
    expect(parseLogTime(line)).toBe(new Date(2026, 10, 22, 10, 15, 30, 123).getTime())
    expect(parseLogTime('[2026-11-22 10:15:31.123] x') - parseLogTime('[2026-11-22 10:15:30.123] x')).toBe(1000)
  })
})
