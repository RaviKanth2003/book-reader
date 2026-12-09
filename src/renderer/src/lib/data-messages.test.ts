import { describe, expect, it } from 'vitest'
import {
  backupCountsText,
  backupDateLabel,
  backupFailedMessage,
  backupSavedMessage,
  backupTooBigMessage,
  invalidBackupMessage,
  newerBackupMessage,
  restoreConfirmText
} from './data-messages'

const NAME = 'Book Reader backup 2026-11-28.json'
const saved = (over: Partial<Parameters<typeof backupSavedMessage>[0]> = {}) =>
  backupSavedMessage({ fileName: NAME, bookCount: 2, highlightCount: 5, damaged: 0, newer: 0, ...over })

describe('data messages', () => {
  it('F031_AC1_messageWording', () => {
    // AC-1: the sentence, singular and plural
    expect(saved()).toBe(`Backed up 2 books and 5 highlights to "${NAME}".`)
    expect(saved({ bookCount: 1, highlightCount: 1 })).toBe(`Backed up 1 book and 1 highlight to "${NAME}".`)
    expect(saved({ bookCount: 0, highlightCount: 0 })).toBe(`Backed up 0 books and 0 highlights to "${NAME}".`)

    // AC-5: what was left out, one and several, both
    const head = `Backed up 2 books and 5 highlights to "${NAME}".`
    expect(saved({ damaged: 1 })).toBe(`${head} 1 damaged file was left out.`)
    expect(saved({ damaged: 2 })).toBe(`${head} 2 damaged files were left out.`)
    expect(saved({ newer: 1 })).toBe(`${head} 1 file from a newer version was left out.`)
    expect(saved({ newer: 2 })).toBe(`${head} 2 files from a newer version were left out.`)
    expect(saved({ damaged: 1, newer: 1 })).toBe(
      `${head} 1 damaged file was left out. 1 file from a newer version was left out.`
    )
    expect(saved({ damaged: 2, newer: 2 })).toBe(
      `${head} 2 damaged files were left out. 2 files from a newer version were left out.`
    )

    // AC-5: a failed write, one sentence per reason
    expect(backupFailedMessage(NAME, 'folder-not-writable')).toBe(
      `Couldn't save the backup to "${NAME}": the folder can't be written to.`
    )
    expect(backupFailedMessage(NAME, 'file-locked')).toBe(
      `Couldn't save the backup to "${NAME}": another program is using the file.`
    )
    expect(backupFailedMessage(NAME, 'disk-full')).toBe(`Couldn't save the backup to "${NAME}": the disk is full.`)
    expect(backupFailedMessage(NAME, 'other')).toBe(
      `Couldn't save the backup to "${NAME}": something on this PC stopped the file from being written.`
    )

    // AC-5 (decision 9): too much data
    expect(backupTooBigMessage()).toBe(
      'Your data is too big for one backup file (over 2,000 files or 25 MB). No backup was written.'
    )

    // AC-3: an invalid file, one sentence per reason
    const invalid = (reason: Parameters<typeof invalidBackupMessage>[1]): string => invalidBackupMessage('a.json', reason)
    const sentence = (why: string): string => `"a.json" isn't a Book Reader backup (${why}). Nothing was changed.`
    expect(invalid('not-json')).toBe(sentence("it isn't a JSON file"))
    expect(invalid('unreadable')).toBe(sentence("it couldn't be read"))
    expect(invalid('format')).toBe(sentence("its format isn't 1"))
    expect(invalid('too-big')).toBe(sentence('it is over 25 MB'))
    expect(invalid('shape')).toBe(sentence('its date, version or file list is missing'))
    expect(invalid('too-many')).toBe(sentence('it holds over 2,000 files'))
    expect(invalid('name')).toBe(sentence("it holds a file Book Reader doesn't save"))
    expect(invalid('entry')).toBe(sentence('a file in it has no schemaVersion'))
    expect(invalid('unc-path')).toBe(sentence("a book path in it isn't on a drive of this PC"))
    // AC-3: a newer version
    expect(newerBackupMessage('a.json')).toBe('"a.json" was made by a newer version of Book Reader. Nothing was changed.')

    // AC-2: the date (local time, English month, 24 h) and the confirm sentence
    expect(backupDateLabel(new Date(2026, 10, 28, 14, 5).toISOString())).toBe('28 November 2026, 14:05')
    expect(backupDateLabel(new Date(2026, 11, 31, 23, 59).toISOString())).toBe('31 December 2026, 23:59')
    expect(restoreConfirmText(new Date(2026, 10, 28, 14, 5).toISOString())).toBe(
      'Restore your data from 28 November 2026, 14:05? Your current data is set aside first, and Book Reader restarts.'
    )
    expect(backupCountsText(2, 5)).toBe('2 books, 5 highlights')
    expect(backupCountsText(1, 1)).toBe('1 book, 1 highlight')
  })
})
