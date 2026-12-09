import { describe, expect, it } from 'vitest'
import { parseExportError } from './export-messages'

describe('parseExportError', () => {
  it('F017_exportError_readsReasonAndChosenFileNameFromPreloadMessage', () => {
    expect(parseExportError('folder-not-writable', 'folder-not-writable:My notes.md')).toEqual({
      reason: 'folder-not-writable',
      fileName: 'My notes.md'
    })
    expect(parseExportError('other', 'other:a.md')).toEqual({ reason: 'other', fileName: 'a.md' })
  })

  it('F017_exportError_readsReasonFromMessageWhenTheBridgeLosesTheName', () => {
    expect(parseExportError('Error', 'disk-full:b.md')).toEqual({ reason: 'disk-full', fileName: 'b.md' })
  })

  it('F017_exportError_noFileNameWhenMessageIsJustTheReason', () => {
    expect(parseExportError('file-locked', 'file-locked')).toEqual({ reason: 'file-locked', fileName: null })
    expect(parseExportError('file-locked', 'file-locked:')).toEqual({ reason: 'file-locked', fileName: null })
  })

  it('F017_exportError_neverShowsAnIpcErrorMessageAsAFileName', () => {
    const message = "Error invoking remote method 'highlights:export': Error: not from the app window."
    expect(parseExportError('Error', message)).toEqual({ reason: 'other', fileName: null })
    expect(parseExportError('Error', 'weird:thing.md')).toEqual({ reason: 'other', fileName: null })
    expect(parseExportError('whatever', 'x:y')).toEqual({ reason: 'other', fileName: null })
  })

  it('F017_exportError_nonErrorValuesAreOther', () => {
    expect(parseExportError(undefined, undefined)).toEqual({ reason: 'other', fileName: null })
  })
})
