import { describe, expect, it } from 'vitest'
import { countLabel, searchNote, showsCount, statusFor } from './search-labels'

describe('search labels (F-014)', () => {
  it('F014_AC3_labelsAndStates', () => {
    expect(countLabel(1, 1, false)).toBe('1 of 1')
    expect(countLabel(3, 1000, true)).toBe('3 of 1,000+')
    expect(countLabel(0, 12, false)).toBe('0 of 12')

    // The scanned and failed lines are searchNote's (F-020; its table is F020_AC3_searchNoteSentences).
    expect(searchNote({ unread: 0, off: 0, failed: 2, pageCount: 6 }, 'auto').notes).toEqual(["2 pages couldn't be searched."])

    const base = { query: 'class', running: false, count: 0, scannedSkipped: 0, pageCount: 6, stopped: false }
    expect(statusFor({ ...base, query: '' })).toBe('idle')
    expect(statusFor({ ...base, running: true })).toBe('running')
    expect(statusFor({ ...base, count: 4 })).toBe('matches')
    expect(statusFor({ ...base })).toBe('none')
    expect(statusFor({ ...base, scannedSkipped: 2 })).toBe('none')
    expect(statusFor({ ...base, scannedSkipped: 6 })).toBe('scanned-only')
    expect(statusFor({ ...base, stopped: true })).toBe('stopped')
  })

  it('F014_AC3_stoppedStillShowsTheCountWhileStepButtonsWork', () => {
    expect(showsCount('running', 0)).toBe(true)
    expect(showsCount('matches', 4)).toBe(true)
    expect(showsCount('stopped', 4)).toBe(true)
    expect(showsCount('stopped', 0)).toBe(false)
    expect(showsCount('none', 0)).toBe(false)
    expect(showsCount('idle', 0)).toBe(false)
    expect(showsCount('scanned-only', 0)).toBe(false)
  })

  // F-020: AC-3's sentences, exactly as the spec words them.
  it('F020_AC3_searchNoteSentences', () => {
    const UNREAD_1 = "1 scanned page hasn't been read yet, so it wasn't searched."
    const UNREAD_3 = "3 scanned pages haven't been read yet, so they weren't searched."
    const OFF_1 =
      "1 scanned page wasn't searched because reading text on scanned pages is off. Turn it on in Settings."
    const OFF_3 =
      "3 scanned pages weren't searched because reading text on scanned pages is off. Turn it on in Settings."
    const FAILED_1 = "1 page couldn't be searched."
    const FAILED_2 = "2 pages couldn't be searched."
    const ONLY_OFF = 'This book has only scanned pages. Turn on "Read text on scanned pages" in Settings to search it.'
    const ONLY_AUTO = 'This book has only scanned pages, and none has been read yet. Search again in a moment.'
    const counts = (unread: number, off: number, failed: number, pageCount = 6) => ({ unread, off, failed, pageCount })

    // nothing skipped, nothing failed: no note, no scanned-only sentence
    expect(searchNote(counts(0, 0, 0), 'auto')).toEqual({ scannedOnly: null, notes: [] })
    expect(searchNote(counts(0, 0, 0), 'off')).toEqual({ scannedOnly: null, notes: [] })

    // unread, singular and plural (auto)
    expect(searchNote(counts(1, 0, 0), 'auto')).toEqual({ scannedOnly: null, notes: [UNREAD_1] })
    expect(searchNote(counts(3, 0, 0), 'auto')).toEqual({ scannedOnly: null, notes: [UNREAD_3] })

    // off, singular and plural (off)
    expect(searchNote(counts(0, 1, 0), 'off')).toEqual({ scannedOnly: null, notes: [OFF_1] })
    expect(searchNote(counts(0, 3, 0), 'off')).toEqual({ scannedOnly: null, notes: [OFF_3] })

    // F-014's "couldn't be searched" line stays, and comes last
    expect(searchNote(counts(0, 0, 1), 'auto').notes).toEqual([FAILED_1])
    expect(searchNote(counts(3, 0, 2), 'auto').notes).toEqual([UNREAD_3, FAILED_2])
    expect(searchNote(counts(0, 3, 1), 'off').notes).toEqual([OFF_3, FAILED_1])
    // unread line, then off line, then failed line
    expect(searchNote(counts(1, 3, 2), 'auto').notes).toEqual([UNREAD_1, OFF_3, FAILED_2])

    // a wholly scanned book (unread + off === pageCount): the scanned-only sentence takes over
    expect(searchNote(counts(0, 6, 0), 'off')).toEqual({ scannedOnly: ONLY_OFF, notes: [] })
    expect(searchNote(counts(6, 0, 0), 'auto')).toEqual({ scannedOnly: ONLY_AUTO, notes: [] })
    // the mode picks the sentence, not the counts
    expect(searchNote(counts(6, 0, 0), 'off').scannedOnly).toBe(ONLY_OFF)
    expect(searchNote(counts(0, 6, 0), 'auto').scannedOnly).toBe(ONLY_AUTO)
    // one page short of all scanned: no scanned-only sentence, the note counts the rest
    expect(searchNote(counts(5, 0, 0), 'auto')).toEqual({ scannedOnly: null, notes: ["5 scanned pages haven't been read yet, so they weren't searched."] })
    // a failed page means not every page was skipped for being scanned
    expect(searchNote(counts(5, 0, 1), 'auto').scannedOnly).toBeNull()
    // F-014's old sentences are gone
    for (const c of [counts(3, 0, 0), counts(0, 3, 0), counts(6, 0, 0)]) {
      const all = searchNote(c, 'auto')
      expect(JSON.stringify(all)).not.toContain("so it can't be searched yet")
      expect(all.notes).not.toContain("3 scanned pages weren't searched.")
    }
    // a book with no pages is not "scanned-only"
    expect(searchNote(counts(0, 0, 0, 0), 'off').scannedOnly).toBeNull()
  })
})
