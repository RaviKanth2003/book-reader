import { win32 } from 'node:path'
import type { Outbox } from './ipc/outbox'

/** The parts of a BrowserWindow the second-instance handler needs. */
export interface InstanceWindow {
  isMinimized(): boolean
  restore(): void
  focus(): void
}

/**
 * The PDF a second launch asks to open: the last argument that isn't a switch and whose lower
 * case ends in `.pdf`, resolved against the second process's working directory. null if none.
 */
export function pdfPathFromArgv(argv: readonly string[], workingDirectory: string): string | null {
  for (let i = argv.length - 1; i >= 0; i -= 1) {
    const arg = argv[i]
    if (arg === undefined || arg.startsWith('-')) continue
    if (arg.toLowerCase().endsWith('.pdf')) return win32.resolve(workingDirectory, arg)
  }
  return null
}

/**
 * Runs in the first instance when the app is launched again: restores (if minimized) and
 * focuses the window, then hands the PDF path (if any) to the page. The outbox holds the path
 * until the page subscribes, so nothing is lost if the window isn't ready yet.
 */
export function handleSecondInstance(
  argv: readonly string[],
  workingDirectory: string,
  deps: { window: InstanceWindow | null; openPaths: Outbox<string> }
): void {
  const { window, openPaths } = deps
  if (window !== null) {
    if (window.isMinimized()) window.restore()
    window.focus()
  }
  const path = pdfPathFromArgv(argv, workingDirectory)
  if (path !== null) openPaths.push(path)
}
