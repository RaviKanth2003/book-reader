import { describe, expect, it, vi } from 'vitest'
import { createFirstDrawReporter } from './first-draw'

describe('createFirstDrawReporter', () => {
  it('F018_AC1_firstPageDrawnOncePerDocument', () => {
    const send = vi.fn<(message: string) => void>()
    const report = createFirstDrawReporter(send)
    const docA = {}
    const docB = {}

    report(docA)
    report(docA)
    expect(send.mock.calls).toEqual([['[render] first page drawn']])

    report(docB)
    report(docA)
    report(docB)
    expect(send.mock.calls).toEqual([['[render] first page drawn'], ['[render] first page drawn']])
  })

  it('F018_AC1_eachReporterHasItsOwnMemory', () => {
    const doc = {}
    const sendOne = vi.fn<(message: string) => void>()
    const sendTwo = vi.fn<(message: string) => void>()
    createFirstDrawReporter(sendOne)(doc)
    createFirstDrawReporter(sendTwo)(doc)
    expect(sendOne).toHaveBeenCalledTimes(1)
    expect(sendTwo).toHaveBeenCalledTimes(1)
  })
})
