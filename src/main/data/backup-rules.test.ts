import { describe, expect, it } from 'vitest'
import {
  KNOWN_VERSIONS,
  MAX_BACKUP_BYTES,
  MAX_BACKUP_ENTRIES,
  checkBackup,
  checkBackupText
} from './backup-rules'

const hex = (n: number): string => n.toString(16).padStart(32, '0')

function backup(files: Record<string, unknown>, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { format: 1, createdAt: '2026-11-28T14:05:00.000Z', appVersion: '0.4.0', files, ...extra }
}

const good = (): Record<string, unknown> =>
  backup({
    'settings.json': { schemaVersion: 1, theme: 'sepia' },
    'session.json': {
      schemaVersion: 1,
      lastBook: { path: 'C:\\Books\\a.pdf', page: 1 },
      recentBooks: [{ path: 'd:/Books/b.pdf' }, { path: 5 }]
    },
    [`books/${hex(1)}.json`]: { schemaVersion: KNOWN_VERSIONS.books, page: 2 },
    [`books/${hex(2)}.json`]: { schemaVersion: KNOWN_VERSIONS.books, page: 3 },
    [`highlights/${hex(3)}.json`]: { schemaVersion: KNOWN_VERSIONS.highlights, highlights: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] },
    [`highlights/${hex(4)}.json`]: { schemaVersion: KNOWN_VERSIONS.highlights, highlights: [{ id: 'd' }, { id: 'e' }] }
  })

function reasonOf(value: unknown): string {
  const result = checkBackup(value)
  if (result.ok) return 'ok'
  return result.status === 'newer' ? 'newer' : result.reason
}

describe('checkBackup', () => {
  it('F031_AC3_checkRefusesBadBackups', () => {
    // the limits are the spec's numbers
    expect(MAX_BACKUP_BYTES).toBe(25 * 1024 * 1024)
    expect(MAX_BACKUP_ENTRIES).toBe(2000)

    // a good backup passes, with the counts (books = books files, highlights = items)
    const ok = checkBackup(good())
    expect(ok).toMatchObject({ ok: true, bookCount: 2, highlightCount: 5 })

    // not JSON
    expect(checkBackupText('not json {')).toEqual({ ok: false, status: 'invalid', reason: 'not-json' })
    expect(checkBackupText(JSON.stringify(good()))).toMatchObject({ ok: true })

    // format
    expect(reasonOf({ ...good(), format: 2 })).toBe('format')
    expect(reasonOf({ ...good(), format: '1' })).toBe('format')

    // shape
    const noDate = good()
    delete noDate['createdAt']
    expect(reasonOf(noDate)).toBe('shape')
    expect(reasonOf({ ...good(), createdAt: 123 })).toBe('shape')
    expect(reasonOf({ ...good(), appVersion: 'x'.repeat(51) })).toBe('shape')
    expect(reasonOf({ ...good(), files: [] })).toBe('shape')

    // too many entries: 2,000 pass, 2,001 don't
    const many = (n: number): Record<string, unknown> => {
      const files: Record<string, unknown> = {}
      for (let i = 0; i < n; i += 1) files[`books/${hex(i)}.json`] = { schemaVersion: 1 }
      return backup(files)
    }
    expect(reasonOf(many(2000))).toBe('ok')
    expect(reasonOf(many(2001))).toBe('too-many')

    // names outside the list
    const badNames = [
      '../x.json',
      'highlights/../settings.json',
      'covers/a.webp',
      `HIGHLIGHTS/${hex(1)}.json`,
      `highlights/${'ABCDEF'.padEnd(32, 'A')}.json`,
      `highlights/${hex(1).slice(1)}.json`,
      `highlights\${hex(1)}.json`,
      'Settings.json',
      'restore-pending.json'
    ]
    for (const name of badNames) expect(reasonOf(backup({ [name]: { schemaVersion: 1 } })), name).toBe('name')

    // entries that aren't objects with an integer schemaVersion ≥ 1
    const badEntries: unknown[] = [[], null, 'x', 5, {}, { schemaVersion: '1' }, { schemaVersion: 1.5 }, { schemaVersion: 0 }]
    for (const entry of badEntries) {
      expect(reasonOf(backup({ 'settings.json': entry })), JSON.stringify(entry)).toBe('entry')
    }

    // a newer entry refuses the whole backup; the known version itself is fine
    expect(reasonOf(backup({ 'settings.json': { schemaVersion: 999 } }))).toBe('newer')
    expect(
      reasonOf(backup({ [`highlights/${hex(1)}.json`]: { schemaVersion: KNOWN_VERSIONS.highlights + 1 } }))
    ).toBe('newer')
    expect(
      reasonOf(backup({ [`highlights/${hex(1)}.json`]: { schemaVersion: KNOWN_VERSIONS.highlights } }))
    ).toBe('ok')
    expect(checkBackup(backup({ 'session.json': { schemaVersion: 999 } }))).toEqual({ ok: false, status: 'newer' })

    // book paths that aren't on a local drive
    const session = (extra: Record<string, unknown>): Record<string, unknown> =>
      backup({ 'session.json': { schemaVersion: 1, ...extra } })
    expect(reasonOf(session({ lastBook: { path: '\\\\server\\share\\a.pdf' } }))).toBe('unc-path')
    expect(
      reasonOf(session({ recentBooks: [{ path: 'C:\\a.pdf' }, { path: '\\\\server\\share\\a.pdf' }] }))
    ).toBe('unc-path')
    expect(reasonOf(session({ recentBooks: [{ path: 'D:/a.pdf' }], lastBook: { path: 'e:\\x.pdf' } }))).toBe('ok')

    // order of the checks: entry before newer, newer before unc-path
    expect(
      reasonOf(backup({ 'settings.json': { schemaVersion: 999 }, 'session.json': { schemaVersion: '1' } }))
    ).toBe('entry')
    expect(
      reasonOf(
        backup({
          'settings.json': { schemaVersion: 999 },
          'session.json': { schemaVersion: 1, lastBook: { path: '\\\\server\\share\\a.pdf' } }
        })
      )
    ).toBe('newer')
  })
})
