// F-018: a Windows .ico file with PNG entries (Windows Vista and later read PNG inside ICO).
// Pure: buffers in, buffers out.
//
// Layout: ICONDIR (6 bytes: reserved 0, type 1, count), one 16-byte ICONDIRENTRY per image
// (width, height, colors, reserved, planes, bit count, byte size, offset), then the PNG data.
// A width or height of 256 is stored as 0.
import { Buffer } from 'node:buffer'

const HEADER_BYTES = 6
const ENTRY_BYTES = 16
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

/** @param {{ size: number, png: Buffer }[]} entries square images, in the order to store them */
export function icoFromPngs(entries) {
  const header = Buffer.alloc(HEADER_BYTES)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(entries.length, 4)
  const directory = Buffer.alloc(ENTRY_BYTES * entries.length)
  let offset = HEADER_BYTES + directory.length
  entries.forEach(({ size, png }, i) => {
    if (!Number.isInteger(size) || size < 1 || size > 256) throw new Error(`Bad icon size: ${size}`)
    const at = i * ENTRY_BYTES
    const stored = size === 256 ? 0 : size
    directory.writeUInt8(stored, at)
    directory.writeUInt8(stored, at + 1)
    directory.writeUInt8(0, at + 2) // no palette
    directory.writeUInt8(0, at + 3) // reserved
    directory.writeUInt16LE(1, at + 4) // planes
    directory.writeUInt16LE(32, at + 6) // bits per pixel
    directory.writeUInt32LE(png.length, at + 8)
    directory.writeUInt32LE(offset, at + 12)
    offset += png.length
  })
  return Buffer.concat([header, directory, ...entries.map((entry) => entry.png)])
}

/** The images in an .ico file: their size (0 read as 256) and whether the data is a PNG. */
export function readIcoEntries(buffer) {
  if (buffer.length < HEADER_BYTES || buffer.readUInt16LE(0) !== 0 || buffer.readUInt16LE(2) !== 1) {
    throw new Error('Not an icon file')
  }
  const count = buffer.readUInt16LE(4)
  const entries = []
  for (let i = 0; i < count; i += 1) {
    const at = HEADER_BYTES + i * ENTRY_BYTES
    const width = buffer.readUInt8(at)
    const length = buffer.readUInt32LE(at + 8)
    const offset = buffer.readUInt32LE(at + 12)
    const data = buffer.subarray(offset, offset + Math.min(length, PNG_SIGNATURE.length))
    entries.push({ size: width === 0 ? 256 : width, isPng: data.equals(PNG_SIGNATURE) })
  }
  return entries
}
