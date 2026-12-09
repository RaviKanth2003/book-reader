import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { memoryDataFs } from '../../../test-utils/memory-data-fs'
import { collectBackup, listOriginals } from './backup'
import { KNOWN_VERSIONS } from './backup-rules'

const DIR = 'C:\\Users\\reader\\AppData\\Roaming\\BookReader'
const NOW = new Date(2026, 10, 28, 14, 5, 0)
const hex = (n: number): string => n.toString(16).padStart(32, '0')

const json = (value: unknown): string => JSON.stringify(value, null, 2)

describe('collectBackup', () => {
  it('F031_AC1_collectsAllowedFilesAndCounts', async () => {
    const settings = { schemaVersion: 1, theme: 'sepia', libraryFolders: ['C:\\Lib'], futureField: { keep: true } }
    const session = { schemaVersion: 1, lastBook: null, recentBooks: [], window: { x: 1 }, futureField: 7 }
    const titles = { schemaVersion: 1, titles: { a: 'A' } }
    const b1 = { schemaVersion: KNOWN_VERSIONS.books, book: { path: 'C:\\a.pdf' }, page: 2, futureField: 'x' }
    const b2 = { schemaVersion: KNOWN_VERSIONS.books, book: { path: 'C:\\b.pdf' }, page: 1 }
    const h1 = { schemaVersion: KNOWN_VERSIONS.highlights, highlights: [{ id: '1' }, { id: '2' }, { id: '3' }], futureField: 1 }
    const h2 = { schemaVersion: KNOWN_VERSIONS.highlights, highlights: [{ id: '4' }, { id: '5' }] }
    const m = memoryDataFs({}, [DIR])
    const allowed: Record<string, unknown> = {
      'settings.json': settings,
      'session.json': session,
      'titles/titles.json': titles,
      [`books/${hex(1)}.json`]: b1,
      [`books/${hex(2)}.json`]: b2,
      [`highlights/${hex(3)}.json`]: h1,
      [`highlights/${hex(4)}.json`]: h2
    }
    for (const [name, value] of Object.entries(allowed)) m.put(join(DIR, ...name.split('/')), json(value))
    // everything that is not part of the backup
    const others = [
      'covers/aaa.webp',
      'ocr/book/1.json',
      'logs/main.log',
      'settings.corrupt-20261120-143005.json',
      `highlights/${hex(3)}.changed-20261120-143005.json`,
      `books/${hex(1)}.json.tmp`,
      'settings.json.tmp',
      'before-restore-20261101-101010/settings.json',
      `before-restore-20261101-101010/highlights/${hex(9)}.json`,
      'restore-pending.json',
      'restore-pending.corrupt-20261101-101010.json',
      'session.v1.bak.json',
      `highlights/${hex(5)}.relocated-20261120-143005.json`,
      `highlights/${'A'.repeat(32)}.json`
    ]
    for (const name of others) m.put(join(DIR, ...name.split('/')), json({ schemaVersion: 1 }))

    expect(await listOriginals(DIR, m.fs)).toEqual(Object.keys(allowed).sort())

    const before = m.snapshot()
    const result = await collectBackup({ dir: DIR, fs: m.fs, now: () => NOW, appVersion: '0.4.0' })
    expect(Object.keys(result.backup.files).sort()).toEqual(Object.keys(allowed).sort())
    for (const [name, value] of Object.entries(allowed)) expect(result.backup.files[name]).toEqual(value)
    expect(result.backup.format).toBe(1)
    expect(result.backup.createdAt).toBe(NOW.toISOString())
    expect(result.backup.appVersion).toBe('0.4.0')
    expect(result.bookCount).toBe(2)
    expect(result.highlightCount).toBe(5)
    expect(result.damaged).toBe(0)
    expect(result.newer).toBe(0)
    // reading changes nothing
    expect(m.snapshot()).toEqual(before)
    expect(m.ops).toEqual([])
  })

  it('F031_collectBackup_countsDamagedAndNewerSeparately', async () => {
    const m = memoryDataFs({}, [DIR])
    const good = { schemaVersion: KNOWN_VERSIONS.books, book: { path: 'C:\\a.pdf' }, page: 1 }
    m.put(join(DIR, 'books', `${hex(1)}.json`), json(good))
    // damaged: not JSON, and JSON that is not a saved entry
    m.put(join(DIR, 'books', `${hex(2)}.json`), '{ not json')
    m.put(join(DIR, 'books', `${hex(3)}.json`), json({ page: 1 }))
    // newer: a schema version this app does not know yet
    m.put(join(DIR, 'highlights', `${hex(4)}.json`), json({ schemaVersion: KNOWN_VERSIONS.highlights + 1, highlights: [] }))

    const result = await collectBackup({ dir: DIR, fs: m.fs, now: () => NOW, appVersion: '0.4.0' })
    expect(result.damaged).toBe(2)
    expect(result.newer).toBe(1)
    expect(Object.keys(result.backup.files)).toEqual([`books/${hex(1)}.json`])
  })
})
