import { describe, expect, test } from 'vitest'
import { differentBookMessage, relocateFailedMessage, relocateRejectionMessage } from './relocate-messages'

const refused = (field: string, reason: string): Error =>
  new Error(`Error invoking remote method 'book:relocate': Error: book:relocate was refused: "${field}" (${reason}).`)

describe('relocateRejectionMessage', () => {
  test('a size mismatch says it is not the same book', () => {
    expect(relocateRejectionMessage(refused('identity.fileSize', 'size-differs'), 'Old.pdf', 'New.pdf')).toBe(
      differentBookMessage('New.pdf', 'Old.pdf')
    )
  })

  test('a chosen file that is gone says it was not found, not "not the same book"', () => {
    const gone = relocateRejectionMessage(refused('identity.path', 'not-found'), 'Old.pdf', 'New.pdf')
    expect(gone).not.toBe(differentBookMessage('New.pdf', 'Old.pdf'))
    expect(gone).not.toBe(relocateFailedMessage('Old.pdf'))
    expect(gone).toContain('New.pdf')
    expect(gone).toMatch(/found|gone|deleted|moved/)
  })

  test('a book that is back or gone from Recent says so, not a write failure', () => {
    const back = relocateRejectionMessage(refused('oldPath', 'not-missing'), 'Old.pdf', 'New.pdf')
    expect(back).not.toBe(relocateFailedMessage('Old.pdf'))
    expect(back).toContain('Old.pdf')
    expect(back).toMatch(/back|no longer/)
    const gone = relocateRejectionMessage(refused('oldPath', 'not-recent'), 'Old.pdf', 'New.pdf')
    expect(gone).toMatch(/no longer/)
  })

  test('any other error keeps the write-failed sentence', () => {
    expect(relocateRejectionMessage(new Error("Couldn't save x.json."), 'Old.pdf', 'New.pdf')).toBe(
      relocateFailedMessage('Old.pdf')
    )
  })
})
