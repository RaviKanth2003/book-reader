import { describe, expect, it } from 'vitest'
import type { StorageNotice, StorageNoticeKind } from '../../shared/ipc'
import { wrapBookStateNotices } from './book-state-notices'

const KEY = '0123456789abcdef0123456789abcdef'
const OTHER = 'fedcba9876543210fedcba9876543210'

describe('book state notices', () => {
  it('F012_AC4_noticeWrapperTexts', () => {
    const unchanged =
      'Couldn\'t read the reading position and bookmarks for "Rahula.pdf". They were left unchanged; changes won\'t be saved.'
    const expected: Record<StorageNoticeKind, string> = {
      recovered:
        'Couldn\'t read the reading position and bookmarks for "Rahula.pdf". They were kept aside and the book opens at the first page.',
      unreadable: unchanged,
      'migration-failed': unchanged,
      'read-only':
        'The reading position and bookmarks for "Rahula.pdf" were saved by a newer version of Book Reader. Changes won\'t be saved.',
      'save-failed': 'Couldn\'t save the reading position and bookmarks for "Rahula.pdf". Book Reader will keep trying.'
    }
    const seen: StorageNotice[] = []
    const wrapped = wrapBookStateNotices(
      (notice) => seen.push(notice),
      (key) => (key === KEY ? 'Rahula.pdf' : undefined)
    )
    for (const kind of Object.keys(expected) as StorageNoticeKind[]) {
      wrapped({ kind, file: `${KEY}.json`, message: `F-000's own text for ${kind}` })
    }
    expect(seen.map((n) => n.kind)).toEqual(Object.keys(expected))
    for (const notice of seen) {
      expect(notice.message).toBe(expected[notice.kind])
      expect(notice.file).toBe(`${KEY}.json`)
    }
  })

  it('F012_AC4_noticeWrapperUnknownBookUsesThisBook', () => {
    const seen: StorageNotice[] = []
    const wrapped = wrapBookStateNotices(
      (notice) => seen.push(notice),
      () => undefined
    )
    wrapped({ kind: 'save-failed', file: `${KEY}.json`, message: 'x' })
    expect(seen[0]?.message).toBe(
      'Couldn\'t save the reading position and bookmarks for "this book". Book Reader will keep trying.'
    )
    expect(seen[0]?.message).not.toContain(KEY)
  })

  it('F012_AC4_saveFailedNoticeOncePerBook', () => {
    const seen: StorageNotice[] = []
    const wrapped = wrapBookStateNotices(
      (notice) => seen.push(notice),
      (key) => (key === KEY ? 'Rahula.pdf' : 'Other.pdf')
    )
    const saveFailed = (key: string): StorageNotice => ({ kind: 'save-failed', file: `${key}.json`, message: 'x' })
    wrapped(saveFailed(KEY))
    wrapped(saveFailed(KEY))
    wrapped(saveFailed(KEY))
    expect(seen).toHaveLength(1)
    wrapped(saveFailed(OTHER))
    wrapped(saveFailed(OTHER))
    expect(seen).toHaveLength(2)
    expect(seen[1]?.message).toContain('"Other.pdf"')
    // other kinds are not limited
    wrapped({ kind: 'recovered', file: `${KEY}.json`, message: 'x' })
    wrapped({ kind: 'recovered', file: `${KEY}.json`, message: 'x' })
    expect(seen).toHaveLength(4)
  })
})
