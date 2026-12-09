import { describe, expect, it } from 'vitest'
import { createOutbox, type Outbox, type MessageTarget } from './ipc/outbox'
import { handleSecondInstance, pdfPathFromArgv, type InstanceWindow } from './single-instance'

function stubWindow(minimized: boolean): InstanceWindow & { calls: string[] } {
  const calls: string[] = []
  return {
    calls,
    isMinimized: () => minimized,
    restore: () => {
      calls.push('restore')
    },
    focus: () => {
      calls.push('focus')
    }
  }
}

function setup(attached = true): {
  openPaths: Outbox<string>
  sent: [string, unknown][]
  target: MessageTarget
} {
  const openPaths = createOutbox<string>('book:open-path')
  const sent: [string, unknown][] = []
  const target: MessageTarget = {
    send: (channel, payload) => {
      sent.push([channel, payload])
    },
    isDestroyed: () => false
  }
  if (attached) openPaths.attach(target)
  return { openPaths, sent, target }
}

const wd = 'C:\\Users\\me\\Books'

describe('second instance', () => {
  it('F000_AC7_restoresFocusesAndSendsPath', () => {
    const window = stubWindow(true)
    const { openPaths, sent } = setup()
    handleSecondInstance(['electron.exe', '.', 'C:\\Books\\a.pdf'], wd, { window, openPaths })
    expect(window.calls).toEqual(['restore', 'focus'])
    expect(sent).toEqual([['book:open-path', 'C:\\Books\\a.pdf']])
  })

  it('F000_AC7_notMinimizedIsNotRestored', () => {
    const window = stubWindow(false)
    const { openPaths } = setup()
    handleSecondInstance(['electron.exe', 'C:\\Books\\a.pdf'], wd, { window, openPaths })
    expect(window.calls).toEqual(['focus'])
  })

  it('F000_AC7_noPdfArgumentOnlyFocuses', () => {
    const window = stubWindow(false)
    const { openPaths, sent } = setup()
    handleSecondInstance(['electron.exe', '.'], wd, { window, openPaths })
    expect(window.calls).toEqual(['focus'])
    expect(sent).toEqual([])
  })

  it('F000_AC7_nonPdfArgumentIgnored', () => {
    const window = stubWindow(false)
    const { openPaths, sent } = setup()
    handleSecondInstance(['electron.exe', 'C:\\x\\notes.txt', '--user-data-dir=C:\\t.pdf'], wd, {
      window,
      openPaths
    })
    expect(sent).toEqual([])
    expect(window.calls).toContain('focus')
  })

  it('F000_AC7_upperCasePdfAccepted', () => {
    const { openPaths, sent } = setup()
    handleSecondInstance(['electron.exe', 'C:\\Books\\B.PDF'], wd, {
      window: stubWindow(false),
      openPaths
    })
    expect(sent).toEqual([['book:open-path', 'C:\\Books\\B.PDF']])
  })

  it('F000_AC7_relativePathResolvedAgainstWorkingDirectory', () => {
    const { openPaths, sent } = setup()
    handleSecondInstance(['electron.exe', 'book.pdf'], wd, {
      window: stubWindow(false),
      openPaths
    })
    expect(sent).toEqual([['book:open-path', 'C:\\Users\\me\\Books\\book.pdf']])
  })

  it('F000_AC7_rendererNotReadyHoldsPath', () => {
    const { openPaths, sent, target } = setup(false)
    handleSecondInstance(['electron.exe', 'C:\\Books\\a.pdf'], wd, {
      window: stubWindow(false),
      openPaths
    })
    expect(sent).toEqual([])
    openPaths.attach(target)
    expect(sent).toEqual([['book:open-path', 'C:\\Books\\a.pdf']])
  })

  it('F000_AC7_noWindowYetHoldsPath', () => {
    const { openPaths, sent, target } = setup(false)
    expect(() =>
      handleSecondInstance(['electron.exe', 'C:\\Books\\a.pdf'], wd, { window: null, openPaths })
    ).not.toThrow()
    openPaths.attach(target)
    expect(sent).toEqual([['book:open-path', 'C:\\Books\\a.pdf']])
  })
})

describe('second instance with several PDF arguments', () => {
  it('F000_AC7_lastPdfArgumentWins', () => {
    const { openPaths, sent } = setup()
    handleSecondInstance(['electron.exe', 'C:\\Books\\a.pdf', 'C:\\Books\\b.pdf'], wd, {
      window: stubWindow(false),
      openPaths
    })
    expect(sent).toEqual([['book:open-path', 'C:\\Books\\b.pdf']])
  })

  it('F000_AC7_lastPdfWinsEvenWhenOtherArgumentsFollow', () => {
    const { openPaths, sent } = setup()
    handleSecondInstance(
      ['electron.exe', 'a.pdf', 'C:\\Books\\b.PDF', 'notes.txt', '--flag'],
      wd,
      { window: stubWindow(false), openPaths }
    )
    expect(sent).toEqual([['book:open-path', 'C:\\Books\\b.PDF']])
  })

  it('F000_AC7_lastPdfIsResolvedAgainstWorkingDirectory', () => {
    const { openPaths, sent } = setup()
    handleSecondInstance(['electron.exe', 'C:\\Books\\a.pdf', 'b.pdf'], wd, {
      window: stubWindow(false),
      openPaths
    })
    expect(sent).toEqual([['book:open-path', 'C:\\Users\\me\\Books\\b.pdf']])
  })
})

// F-018: the first launch reads its own argv with the same rules as the second launch.
describe('first launch argv', () => {
  it('F018_AC2_firstLaunchArgvShapes: packaged exe', () => {
    expect(pdfPathFromArgv(['C:\\x\\Book Reader.exe', 'C:\\b\\a.pdf'], wd)).toBe('C:\\b\\a.pdf')
    expect(pdfPathFromArgv(['C:\\x\\Book Reader.exe', 'C:\\My Books\\a b.pdf'], wd)).toBe(
      'C:\\My Books\\a b.pdf'
    )
    expect(pdfPathFromArgv(['C:\\x\\Book Reader.exe'], wd)).toBeNull()
  })

  it('F018_AC2_firstLaunchArgvShapes: unpacked electron', () => {
    expect(pdfPathFromArgv(['electron.exe', 'C:\\app', '--user-data-dir=x', 'a.pdf'], wd)).toBe(
      'C:\\Users\\me\\Books\\a.pdf'
    )
  })

  it('F018_AC2_firstLaunchArgvShapes: non-PDF ignored, last PDF wins', () => {
    expect(pdfPathFromArgv(['C:\\x\\Book Reader.exe', 'notes.txt'], wd)).toBeNull()
    expect(
      pdfPathFromArgv(['C:\\x\\Book Reader.exe', 'a.pdf', 'C:\\Books\\b.PDF', 'notes.txt'], wd)
    ).toBe('C:\\Books\\b.PDF')
  })
})
