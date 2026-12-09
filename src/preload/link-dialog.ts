// F-028: the link question view's preload. It exposes two named functions and nothing else: the
// view can read the question main holds and answer it. The main page's preload (index.ts) never
// has these, and this view never gets `window.bookReader`. Main checks the sender of both.
import { contextBridge, ipcRenderer } from 'electron'
import { IpcChannel, type LinkQuestionApi } from '../shared/ipc'

const api: LinkQuestionApi = {
  getLinkQuestion: () => ipcRenderer.invoke(IpcChannel.linkDialogGet),
  answerLinkQuestion: (choice) => ipcRenderer.invoke(IpcChannel.linkDialogDecide, choice)
}

contextBridge.exposeInMainWorld('linkQuestion', api)
