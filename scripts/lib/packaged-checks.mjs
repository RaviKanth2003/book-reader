// F-018: pure helpers for the packaged smoke test (e2e/packaged.spec.ts): the exe's fuse wire, the
// file list inside app.asar, and electron-log's line time. Buffers and strings in, values out.
import { Buffer } from 'node:buffer'

/** Electron's fuse sentinel; the fuse wire follows it in the exe. */
const FUSE_SENTINEL = Buffer.from('dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX')

/** Fuse positions in the wire (Electron's FuseV1Options order). */
const FUSES = {
  runAsNode: 0,
  enableNodeOptionsEnvironmentVariable: 2,
  enableNodeCliInspectArguments: 3,
  enableEmbeddedAsarIntegrityValidation: 4,
  onlyLoadAppFromAsar: 5
}

/**
 * The fuses of an Electron exe: after the sentinel come a version byte, a length byte, then one
 * byte per fuse ('1' on, '0' off; 'r' removed reads as off). Throws when there is no sentinel.
 */
export function readFuseWire(exe) {
  const at = exe.indexOf(FUSE_SENTINEL)
  if (at < 0) throw new Error('No Electron fuse wire in this file')
  const length = exe.readUInt8(at + FUSE_SENTINEL.length + 1)
  const wire = exe.subarray(at + FUSE_SENTINEL.length + 2, at + FUSE_SENTINEL.length + 2 + length)
  const result = {}
  for (const [name, index] of Object.entries(FUSES)) {
    if (index >= wire.length) throw new Error(`The fuse wire has no fuse ${index}`)
    result[name] = wire[index] === 0x31
  }
  return result
}

/**
 * Every file path in an asar archive, '/'-joined. The header is JSON: its length is the UInt32LE
 * at offset 12 and it starts at offset 16; folders have `files`, files don't.
 */
export function asarFileList(asar) {
  const length = asar.readUInt32LE(12)
  const header = JSON.parse(asar.subarray(16, 16 + length).toString('utf8'))
  const out = []
  const walk = (node, prefix) => {
    for (const [name, child] of Object.entries(node.files ?? {})) {
      const path = prefix === '' ? name : `${prefix}/${name}`
      if (child !== null && typeof child === 'object' && 'files' in child) walk(child, path)
      else out.push(path)
    }
  }
  walk(header, '')
  return out
}

/** electron-log's `[YYYY-MM-DD HH:mm:ss.SSS]` line prefix (local time) → epoch ms; NaN if absent. */
export function parseLogTime(line) {
  const match = /^\[(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})\.(\d{3})\]/.exec(line)
  if (match === null) return Number.NaN
  const [year, month, day, hour, minute, second, ms] = match.slice(1).map(Number)
  return new Date(year, month - 1, day, hour, minute, second, ms).getTime()
}
