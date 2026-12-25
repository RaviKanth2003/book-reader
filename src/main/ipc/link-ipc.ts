// `link:open-external` (F-025, D15) and the link question's two answers (F-028). A web link from a
// PDF opens in the system browser only after the reader clicks "Open" in the link question, a
// separate view the main page can't reach. The page can only ask; main holds the address.
//
//   main page ─► link:open-external(url, shownTheme) ─► sender check ─► question.ask ─► 'shown' | 'rejected'
//   dialog view ─► link-dialog:get / link-dialog:decide ─► question (checks the view, frame and page)
//
// While a question is open, main drops every key the main page would get (before-input-event):
// the page behind the dialog can't be driven, even by a key pressed in the tick it appears.
import { ipcMain, type BrowserWindow, type Event as ElectronEvent } from 'electron'
import { IpcChannel, type LinkQuestionData, type OpenExternalResult } from '../../shared/ipc'
import { isTheme } from '../../shared/themes'
import type { LinkQuestion } from '../link-question/link-question'

/**
 * Registers the three handlers and the main page's listeners. `link:open-external` answers only
 * `win`'s page (any other sender: 'rejected'); the two dialog channels answer only the live
 * dialog view (the question checks it). Returns the function that removes everything and cancels
 * an open question.
 */
export function registerLinkIpc(win: BrowserWindow, question: LinkQuestion): () => void {
  const contents = win.webContents
  const fromPage = (sender: unknown): boolean => !contents.isDestroyed() && sender === contents

  ipcMain.handle(IpcChannel.linkOpenExternal, (event, input: unknown, shown: unknown): OpenExternalResult => {
    if (!fromPage(event.sender)) return 'rejected'
    // F-043: the theme the page shows; anything else is dropped (the question takes the saved theme).
    return isTheme(shown) ? question.ask(input, shown) : question.ask(input)
  })
  ipcMain.handle(IpcChannel.linkDialogGet, (event): LinkQuestionData | null => question.get(event))
  ipcMain.handle(IpcChannel.linkDialogDecide, (event, choice: unknown): boolean => question.decide(event, choice))

  // Main enforces the modal state: no key reaches the page while a question is open or fading.
  const onInput = (event: ElectronEvent): void => {
    if (question.isPending()) event.preventDefault()
  }
  // The page reloads or its renderer ends: the question it asked is gone (nothing opens).
  const onPageGone = (): void => question.cancel('page-reloaded')
  contents.on('before-input-event', onInput)
  contents.on('did-start-loading', onPageGone)
  contents.on('render-process-gone', onPageGone)

  return () => {
    ipcMain.removeHandler(IpcChannel.linkOpenExternal)
    ipcMain.removeHandler(IpcChannel.linkDialogGet)
    ipcMain.removeHandler(IpcChannel.linkDialogDecide)
    if (!contents.isDestroyed()) {
      contents.removeListener('before-input-event', onInput)
      contents.removeListener('did-start-loading', onPageGone)
      contents.removeListener('render-process-gone', onPageGone)
    }
    question.cancel('window-closed')
  }
}
