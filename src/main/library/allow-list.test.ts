import { describe, expect, it } from 'vitest'
import { createAllowList } from './allow-list'

describe('library allow-list', () => {
  it('F011_AC5_allowListIsScanPartPlusExtraPaths', () => {
    let extra: string[] = ['D:\\Recent\\old.pdf']
    const list = createAllowList(() => extra)

    // nothing is allowed before a scan, except the extra paths
    expect(list.isAllowed('D:\\Books\\a.pdf')).toBe(false)
    expect(list.isAllowed('D:\\Recent\\old.pdf')).toBe(true)

    list.replaceScan(['D:\\Books\\a.pdf', 'D:\\Books\\sub\\b.pdf'])
    expect(list.isAllowed('D:\\Books\\a.pdf')).toBe(true)
    expect(list.isAllowed('D:\\Books\\sub\\b.pdf')).toBe(true)

    // a new scan replaces only its own part: the extra path stays, the old scan paths go
    list.replaceScan(['D:\\Books\\c.pdf'])
    expect(list.isAllowed('D:\\Books\\a.pdf')).toBe(false)
    expect(list.isAllowed('D:\\Books\\sub\\b.pdf')).toBe(false)
    expect(list.isAllowed('D:\\Books\\c.pdf')).toBe(true)
    expect(list.isAllowed('D:\\Recent\\old.pdf')).toBe(true)

    // extraPaths() is asked each time (F-012's recent list changes)
    extra = ['D:\\Recent\\new.pdf']
    expect(list.isAllowed('D:\\Recent\\old.pdf')).toBe(false)
    expect(list.isAllowed('D:\\Recent\\new.pdf')).toBe(true)

    // an empty scan allows nothing of its own
    list.replaceScan([])
    expect(list.isAllowed('D:\\Books\\c.pdf')).toBe(false)
    expect(list.isAllowed('D:\\Recent\\new.pdf')).toBe(true)
  })

  it('F011_AC5_allowListMatchesExactStringsOnly', () => {
    const list = createAllowList(() => [])
    list.replaceScan(['D:\\Books\\a.pdf'])
    expect(list.isAllowed('D:\\Books\\a.pdf')).toBe(true)
    const refused: unknown[] = [
      'D:\\Books\\sub\\..\\a.pdf', // a .. spelling of an allowed file
      'D:\\Books\\..\\Books\\a.pdf',
      'd:\\books\\a.pdf', // another spelling of the same file
      'D:/Books/a.pdf',
      'D:\\Books\\a.pdf ', // look-alikes
      'D:\\Books\\a.pdf\0',
      'D:\\Books\\a.pdf.exe',
      'D:\\Book\\a.pdf',
      'a.pdf', // relative
      '\\Books\\a.pdf',
      '',
      undefined,
      null,
      42,
      ['D:\\Books\\a.pdf'],
      { toString: () => 'D:\\Books\\a.pdf' }
    ]
    for (const value of refused) expect(list.isAllowed(value), String(value)).toBe(false)
  })
})
