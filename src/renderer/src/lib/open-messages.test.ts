import { describe, expect, it } from 'vitest'
import { changedBookMessage, DROP_MESSAGE, openErrorMessage } from './open-messages'

describe('open messages', () => {
  it('F001_AC5_openErrorMessages', () => {
    const name = 'Effective Java (2017, Addison-Wesley).pdf'
    expect(openErrorMessage('not-pdf', name)).toBe(
      '"Effective Java (2017, Addison-Wesley).pdf" isn\'t a PDF file.'
    )
    expect(openErrorMessage('damaged', name)).toBe(
      '"Effective Java (2017, Addison-Wesley).pdf" is damaged and can\'t be opened.'
    )
    expect(openErrorMessage('password', name)).toBe(
      '"Effective Java (2017, Addison-Wesley).pdf" is password-protected. Password-protected PDFs aren\'t supported yet.'
    )
    expect(openErrorMessage('unreadable', name)).toBe(
      '"Effective Java (2017, Addison-Wesley).pdf" couldn\'t be read. It may have been moved, deleted or opened by another program.'
    )
  })

  it('F001_AC4_dropMessage', () => {
    expect(DROP_MESSAGE).toBe('Drop one PDF file to open it.')
  })

  it('F026_AC4_changedBookMessageText', () => {
    expect(changedBookMessage('java precisely.pdf')).toBe(
      '"java precisely.pdf" has changed since you last read it, so it opened at the first page.'
    )
    expect(changedBookMessage('Effective Java (2017, Addison-Wesley).pdf')).toBe(
      '"Effective Java (2017, Addison-Wesley).pdf" has changed since you last read it, so it opened at the first page.'
    )
  })
})
