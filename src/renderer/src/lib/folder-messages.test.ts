import { describe, expect, it } from 'vitest'
import { folderName, missingOpenBookMessage, removedFolderMessage } from './folder-messages'

describe('the "Remove folder" message (ADV-04)', () => {
  it('ADV04_messageNamesTheFolderAndSaysTheFilesAreSafe', () => {
    expect(removedFolderMessage('D:\\Books\\Novels')).toBe(
      'Removed "Novels" from the library. Your files were not deleted.'
    )
  })

  it('ADV04_folderNameIsTheLastPartOfAnySpelling', () => {
    expect(folderName('D:\\Books\\Novels\\')).toBe('Novels')
    expect(folderName('D:/Books/Scans')).toBe('Scans')
    expect(folderName('\\\\server\\share\\Library')).toBe('Library')
    // a drive root has no name of its own: the path is the name
    expect(folderName('D:\\')).toBe('D:\\')
    expect(folderName('E:/')).toBe('E:/')
  })
})

describe('the missing open book message', () => {
  it('B11_messageNamesTheBookAndSaysItIsStillOpen', () => {
    expect(missingOpenBookMessage('Deep Work')).toBe(
      `"Deep Work" can't be found at its old place. It is still open; reopen it from its new folder to keep reading there.`
    )
  })
})
