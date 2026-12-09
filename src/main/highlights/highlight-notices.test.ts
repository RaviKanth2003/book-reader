import { describe, expect, it } from 'vitest'
import type { StorageNotice, StorageNoticeKind } from '../../shared/ipc'
import { wrapHighlightNotices } from './highlight-notices'

const KEY = '0123456789abcdef0123456789abcdef'

describe('highlight notices', () => {
  it('F007_AC6_noticeWrapperTexts', () => {
    const expected: Record<StorageNoticeKind, string> = {
      recovered:
        'Couldn\'t read the highlights for "Rahula.pdf". They were kept aside and the book opens without them.',
      unreadable:
        'Couldn\'t read the highlights for "Rahula.pdf". They were left unchanged and can\'t be changed now.',
      'migration-failed':
        'Couldn\'t read the highlights for "Rahula.pdf". They were left unchanged and can\'t be changed now.',
      'read-only':
        'The highlights for "Rahula.pdf" were saved by a newer version of Book Reader. You can see them but not change them.',
      'save-failed': 'Couldn\'t save the highlights for "Rahula.pdf". Your last change wasn\'t saved.'
    }
    const seen: StorageNotice[] = []
    const wrapped = wrapHighlightNotices(
      (notice) => seen.push(notice),
      (key) => (key === KEY ? 'Rahula.pdf' : undefined)
    )
    for (const kind of Object.keys(expected) as StorageNoticeKind[]) {
      wrapped({ kind, file: `${KEY}.json`, message: `F-000's own text for ${kind}` })
    }
    expect(seen).toHaveLength(5)
    for (const notice of seen) {
      expect(notice.message).toBe(expected[notice.kind])
      expect(notice.file).toBe(`${KEY}.json`)
    }
    expect(seen.map((n) => n.kind)).toEqual(Object.keys(expected))
  })

  it('F007_AC6_noticeWrapperUnknownBookUsesThisBook', () => {
    const seen: StorageNotice[] = []
    const wrapped = wrapHighlightNotices(
      (notice) => seen.push(notice),
      () => undefined
    )
    wrapped({ kind: 'save-failed', file: `${KEY}.json`, message: 'x' })
    expect(seen[0]?.message).toBe('Couldn\'t save the highlights for "this book". Your last change wasn\'t saved.')
    expect(seen[0]?.message).not.toContain(KEY)
  })
})
