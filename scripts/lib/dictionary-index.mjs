// F-036: builds the WNIX v1 index from WordNet's own files (pure: text in, bytes out).
//
// Layout (little endian):
//   header (36 bytes): "WNIX", u32 version=1, u32 lemmaCount, u32 excCount,
//                      u32 offsets of: lemma table, lemma texts, lemma lists, synsets, exceptions
//   lemma table: (lemmaCount + 1) x { u32 textOffset (inside the texts block), u32 listOffset (inside the lists block) },
//                sorted by the lemma's UTF-8 bytes; the last entry is the end marker
//   lemma texts: the lemmas packed (lower case, `_` for a space), in table order
//   lemma lists: u8 count (at most 12), count x { u32 synset offset, u16 synset length }, in data order
//                (noun, verb, adjective, adverb; each in WordNet's sense order)
//   synsets: u8 posCode (0 noun, 1 verb, 2 adjective, 3 adverb), u16 glossLen, gloss, u16 exampleLen, example
//   exceptions: text lines "form base\n" (only those whose base is a lemma)

import { Buffer } from 'node:buffer'
import { TextEncoder } from 'node:util'

export const MAX_SENSES = 12
const FILES = [
  ['noun', 0],
  ['verb', 1],
  ['adj', 2],
  ['adv', 3]
]
const HEADER_BYTES = 36

const encoder = new TextEncoder()

/** The definition and the first quoted example of a data line's gloss. */
export function splitGloss(gloss) {
  const text = gloss.trim()
  const at = text.indexOf('; "')
  if (at < 0) return { gloss: text, example: null }
  const rest = text.slice(at + 3)
  const end = rest.indexOf('"')
  return { gloss: text.slice(0, at).trim(), example: end < 0 ? rest.trim() : rest.slice(0, end) }
}

function parseData(text) {
  const map = new Map()
  for (const line of text.split('\n')) {
    if (line === '' || line.startsWith(' ')) continue
    const bar = line.indexOf(' | ')
    if (bar < 0) continue
    map.set(line.slice(0, line.indexOf(' ')), splitGloss(line.slice(bar + 3)))
  }
  return map
}

function parseIndex(text) {
  const rows = []
  for (const line of text.split('\n')) {
    if (line === '' || line.startsWith(' ')) continue
    const fields = line.trim().split(' ')
    const count = Number(fields[2])
    rows.push({ lemma: fields[0], offsets: fields.slice(fields.length - count) })
  }
  return rows
}

function u8(value) {
  return Uint8Array.of(value)
}
function u16(value) {
  const bytes = new Uint8Array(2)
  new DataView(bytes.buffer).setUint16(0, value, true)
  return bytes
}
function u32(value) {
  const bytes = new Uint8Array(4)
  new DataView(bytes.buffer).setUint32(0, value, true)
  return bytes
}
function concat(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}

/** Cuts a string to at most `max` UTF-8 bytes without splitting a character. */
function clipBytes(text, max) {
  let bytes = encoder.encode(text)
  if (bytes.length <= max) return bytes
  let end = max
  while (end > 0 && (bytes[end] & 0xc0) === 0x80) end -= 1
  bytes = bytes.slice(0, end)
  return bytes
}

/** @param {Record<string, string>} files WordNet's files by name (index.noun ... adv.exc). */
export function buildDictionaryIndex(files) {
  // synsets, once each, in the order they are first used
  const synsetBytes = []
  const synsetPlace = new Map() // "pos:offset" -> { offset, length }
  let synsetSize = 0
  const lemmas = new Map() // lemma -> [{ offset, length }]

  for (const [name, posCode] of FILES) {
    const data = parseData(files[`data.${name}`] ?? '')
    for (const row of parseIndex(files[`index.${name}`] ?? '')) {
      const list = lemmas.get(row.lemma) ?? []
      lemmas.set(row.lemma, list)
      for (const synsetOffset of row.offsets) {
        if (list.length >= MAX_SENSES) break
        const key = `${posCode}:${synsetOffset}`
        let place = synsetPlace.get(key)
        if (place === undefined) {
          const parts = data.get(synsetOffset)
          if (parts === undefined) continue
          const gloss = clipBytes(parts.gloss, 65535)
          const example = clipBytes(parts.example ?? '', 65535)
          const bytes = concat([u8(posCode), u16(gloss.length), gloss, u16(example.length), example])
          place = { offset: synsetSize, length: bytes.length }
          synsetPlace.set(key, place)
          synsetBytes.push(bytes)
          synsetSize += bytes.length
        }
        list.push(place)
      }
    }
  }

  const names = [...lemmas.keys()].filter((lemma) => (lemmas.get(lemma) ?? []).length > 0)
  const encoded = new Map(names.map((name) => [name, encoder.encode(name)]))
  names.sort((a, b) => Buffer.compare(encoded.get(a), encoded.get(b)))

  const table = new Uint8Array((names.length + 1) * 8)
  const tableView = new DataView(table.buffer)
  const textParts = []
  const listParts = []
  let textSize = 0
  let listSize = 0
  names.forEach((name, i) => {
    tableView.setUint32(i * 8, textSize, true)
    tableView.setUint32(i * 8 + 4, listSize, true)
    const text = encoded.get(name)
    textParts.push(text)
    textSize += text.length
    const places = lemmas.get(name)
    const list = concat([u8(places.length), ...places.flatMap((p) => [u32(p.offset), u16(p.length)])])
    listParts.push(list)
    listSize += list.length
  })
  tableView.setUint32(names.length * 8, textSize, true)
  tableView.setUint32(names.length * 8 + 4, listSize, true)

  // exceptions: the first base that is a lemma
  const exceptions = new Map()
  for (const [name] of FILES) {
    for (const line of (files[`${name}.exc`] ?? '').split('\n')) {
      const fields = line.trim().split(' ')
      if (fields.length < 2 || fields[0] === '' || exceptions.has(fields[0])) continue
      const base = fields.slice(1).find((candidate) => lemmas.has(candidate))
      if (base !== undefined) exceptions.set(fields[0], base)
    }
  }
  const excBytes = encoder.encode([...exceptions].map(([form, base]) => `${form} ${base}\n`).join(''))

  const texts = concat(textParts)
  const lists = concat(listParts)
  const synsets = concat(synsetBytes)
  const tableOffset = HEADER_BYTES
  const textsOffset = tableOffset + table.length
  const listsOffset = textsOffset + texts.length
  const synsetsOffset = listsOffset + lists.length
  const excOffset = synsetsOffset + synsets.length
  const header = concat([
    encoder.encode('WNIX'),
    u32(1),
    u32(names.length),
    u32(exceptions.size),
    u32(tableOffset),
    u32(textsOffset),
    u32(listsOffset),
    u32(synsetsOffset),
    u32(excOffset)
  ])
  return concat([header, table, texts, lists, synsets, excBytes])
}
