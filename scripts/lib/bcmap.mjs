// Reads a packed CMap (.bcmap) from pdfjs-dist/cmaps and returns its code -> CID mappings.
//
// Why: cjk.pdf uses the predefined CMap UniGB-UTF16-H (Unicode -> Adobe-GB1 CID), so PDF.js
// needs its cMap files to show it. To build that font, the generator must know the Adobe-GB1
// CID of each character, and the only copy of that table in node_modules is this .bcmap.
//
// The format is PDF.js's own. This file is a modified port of the reading half of PDF.js's
// src/core/binary_cmap.js (shipped bundled in pdfjs-dist 6.5.438, build/pdf.worker.mjs).
// Changes from the original: rewritten as a standalone read-only function that returns only the
// code -> CID mappings (record types 2 and 3), skips codespace and notdef ranges (0 and 1), and
// rejects the code -> Unicode types (4 and 5) instead of reading them.
//
// Original notice, as it appears in pdfjs-dist 6.5.438:
//   Copyright 2024 Mozilla Foundation
//
//   Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file
//   except in compliance with the License. You may obtain a copy of the License at
//   http://www.apache.org/licenses/LICENSE-2.0 (also in node_modules/pdfjs-dist/LICENSE).
//
//   Unless required by applicable law or agreed to in writing, software distributed under the
//   License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND,
//   either express or implied. See the License for the specific language governing permissions
//   and limitations under the License.
const MAX_NUM_SIZE = 16

export function readBcmap(data) {
  let pos = 0
  const readByte = () => (pos < data.length ? data[pos++] : -1)

  // Variable-length number: 7 bits per byte, high bit set = more bytes follow.
  const readNumber = () => {
    let n = 0
    let b
    do {
      b = readByte()
      if (b < 0) throw new Error('bcmap: unexpected end of data')
      n = n * 128 + (b & 0x7f)
    } while (b & 0x80)
    return n
  }
  const readSigned = () => {
    const n = readNumber()
    return n & 1 ? ~(n >>> 1) : n >>> 1
  }
  // Multi-byte codes are kept as big-endian byte arrays of length size + 1.
  const readHex = (a, size) => {
    for (let i = 0; i <= size; i++) a[i] = readByte()
  }
  const readHexNumber = (a, size) => {
    const stack = []
    let b
    do {
      b = readByte()
      if (b < 0) throw new Error('bcmap: unexpected end of data')
      stack.push(b & 0x7f)
    } while (b & 0x80)
    let buffer = 0
    let bufferSize = 0
    for (let i = size; i >= 0; i--) {
      while (bufferSize < 8 && stack.length > 0) {
        buffer |= stack.pop() << bufferSize
        bufferSize += 7
      }
      a[i] = buffer & 255
      buffer >>= 8
      bufferSize -= 8
    }
  }
  const addHex = (a, b, size) => {
    let c = 0
    for (let i = size; i >= 0; i--) {
      c += a[i] + b[i]
      a[i] = c & 255
      c >>= 8
    }
  }
  const incHex = (a, size) => {
    let c = 1
    for (let i = size; i >= 0 && c > 0; i--) {
      c += a[i]
      a[i] = c & 255
      c >>= 8
    }
  }
  const toInt = (a, size) => {
    let n = 0
    for (let i = 0; i <= size; i++) n = n * 256 + a[i]
    return n
  }
  const readString = () => {
    const length = readNumber()
    let s = ''
    for (let i = 0; i < length; i++) s += String.fromCharCode(readNumber())
    return s
  }

  const cids = new Map()
  let useCMap = null
  const start = new Uint8Array(MAX_NUM_SIZE)
  const end = new Uint8Array(MAX_NUM_SIZE)
  const char = new Uint8Array(MAX_NUM_SIZE)
  const tmp = new Uint8Array(MAX_NUM_SIZE)
  const mapRange = (size, cid) => {
    const first = toInt(start, size)
    const last = toInt(end, size)
    for (let code = first; code <= last; code++) cids.set(code, cid + code - first)
  }

  readByte() // header: bit 0 = vertical; not needed here
  let b
  while ((b = readByte()) >= 0) {
    const type = b >> 5
    if (type === 7) {
      // 0 = comment, 1 = usecmap name
      const name = readString()
      if ((b & 0x1f) === 1) useCMap = name
      continue
    }
    const sequence = Boolean(b & 0x10)
    const size = b & 15
    if (size + 1 > MAX_NUM_SIZE) throw new Error('bcmap: invalid data size')
    const count = readNumber()
    switch (type) {
      case 0: // codespace ranges
      case 1: // notdef ranges
        readHex(start, size)
        readHexNumber(end, size)
        addHex(end, start, size)
        if (type === 1) readNumber()
        for (let i = 1; i < count; i++) {
          incHex(end, size)
          readHexNumber(start, size)
          addHex(start, end, size)
          readHexNumber(end, size)
          addHex(end, start, size)
          if (type === 1) readNumber()
        }
        break
      case 2: {
        // single code -> CID
        readHex(char, size)
        let cid = readNumber()
        cids.set(toInt(char, size), cid)
        for (let i = 1; i < count; i++) {
          incHex(char, size)
          if (!sequence) {
            readHexNumber(tmp, size)
            addHex(char, tmp, size)
          }
          cid = readSigned() + cid + 1
          cids.set(toInt(char, size), cid)
        }
        break
      }
      case 3: // code range -> consecutive CIDs
        readHex(start, size)
        readHexNumber(end, size)
        addHex(end, start, size)
        mapRange(size, readNumber())
        for (let i = 1; i < count; i++) {
          incHex(end, size)
          if (!sequence) {
            readHexNumber(start, size)
            addHex(start, end, size)
          } else {
            start.set(end)
          }
          readHexNumber(end, size)
          addHex(end, start, size)
          mapRange(size, readNumber())
        }
        break
      default:
        throw new Error(`bcmap: entry type ${type} is not a CID mapping`)
    }
  }
  return { cids, useCMap }
}
