import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import { E2E_RENDERER_ARGUMENT, type BookReaderE2EApi } from '../shared/e2e'
import {
  IpcChannel,
  type AppNotice,
  type BookReaderApi,
  type DataBackupReply,
  type DataBackupResult,
  type ExportReply,
  type HighlightReply,
  type ExportResult,
  type HighlightSyncResult,
  type OcrReply,
  type SavedPatchSyncResult,
  type StorageNotice
} from '../shared/ipc'

/**
 * Calls one of the highlights channels that answer with a HighlightReply and turns a refusal
 * back into a rejection with the same name and message.
 */
async function invokeHighlights<T>(channel: string, ...args: unknown[]): Promise<T> {
  const reply = (await ipcRenderer.invoke(channel, ...args)) as HighlightReply<T>
  if (reply.ok) return reply.value
  const error = new Error(reply.message)
  error.name = reply.name
  throw error
}

/**
 * F-019: an OCR channel's OcrReply, turned back into a value or a rejection. The error's name may
 * not survive the context bridge, so the message is the name too (as for exports).
 */
async function invokeOcr<T>(channel: string, ...args: unknown[]): Promise<T> {
  const reply = (await ipcRenderer.invoke(channel, ...args)) as OcrReply<T>
  if (reply.ok) return reply.value
  const error = new Error(reply.name)
  error.name = reply.name
  throw error
}

/** F-017: main answers with a value; a refusal becomes a rejection whose `name` is the reason code. */
async function invokeExport(fileName: string, markdown: string): Promise<ExportResult> {
  const reply = (await ipcRenderer.invoke(IpcChannel.highlightsExport, fileName, markdown)) as ExportReply
  if (reply.ok) return reply.value
  // Only name and message cross the context bridge, so the chosen file name rides in the message.
  const error = new Error(reply.fileName === undefined ? reply.reason : `${reply.reason}:${reply.fileName}`)
  error.name = reply.reason
  throw error
}

/** F-031: "Back up…" answers like an export: a failed write becomes a rejection named after the reason. */
async function invokeBackup(): Promise<DataBackupResult> {
  const reply = (await ipcRenderer.invoke(IpcChannel.dataBackup)) as DataBackupReply
  if (reply.ok) return reply.value
  const error = new Error(reply.fileName === undefined ? reply.reason : `${reply.reason}:${reply.fileName}`)
  error.name = reply.reason
  throw error
}

/**
 * Listens on `channel`, then sends `subscribeChannel` so main flushes anything it held back
 * (main queues messages until the page subscribes). Only the payload reaches the callback;
 * the IPC event object never leaves the preload.
 */
function subscribe<T>(
  channel: string,
  subscribeChannel: string,
  callback: (payload: T) => void
): () => void {
  const listener = (_event: IpcRendererEvent, payload: T): void => callback(payload)
  ipcRenderer.on(channel, listener)
  ipcRenderer.send(subscribeChannel)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

// Features add named functions here; ipcRenderer itself is never exposed.
const api: BookReaderApi = {
  // F-041: main checks the sender and the one boolean.
  setFullscreen: (flag) => invokeOcr(IpcChannel.windowSetFullscreen, flag),
  onFullscreenChanged: (callback) =>
    subscribe<boolean>(IpcChannel.windowFullscreenChanged, IpcChannel.windowFullscreenSubscribe, (flag) =>
      callback(flag === true)
    ),
  onStorageNotice: (callback) =>
    subscribe<StorageNotice>(IpcChannel.storageNotice, IpcChannel.storageNoticeSubscribe, callback),
  onOpenPath: (callback) =>
    subscribe<string>(IpcChannel.bookOpenPath, IpcChannel.bookOpenPathSubscribe, callback),
  openBookDialog: () => ipcRenderer.invoke(IpcChannel.bookOpenDialog),
  readBook: (path) => ipcRenderer.invoke(IpcChannel.bookRead, path),
  getDroppedFilePath: (file) => {
    let path: string
    try {
      // '' for a File built in JS (it has no path on disk); throws for anything that isn't a File.
      path = webUtils.getPathForFile(file)
    } catch {
      return ''
    }
    // The user dropped this file: main may now read it. This send travels on the same IPC pipe
    // as the page's later readBook invoke, so main always handles it first.
    if (/\.pdf$/i.test(path)) ipcRenderer.send(IpcChannel.bookAllowDropped, path)
    return path
  },
  // F-023: main checks the file name and every field; the page sees only its own fields.
  getSaved: (file) => ipcRenderer.invoke(IpcChannel.savedGet, file),
  patchSaved: (file, changes) => ipcRenderer.invoke(IpcChannel.savedPatch, file, changes),
  // F-026: the final save while the page unloads; main always sets a return value.
  patchSavedSync: (file, changes) =>
    ipcRenderer.sendSync(IpcChannel.savedPatchSync, file, changes) as SavedPatchSyncResult,
  // Fire-and-forget; main drops anything that isn't a short 'warn'/'error' line (or F-018's one
  // fixed 'info' line).
  log: (level, message) => ipcRenderer.send(IpcChannel.logWrite, level, message),
  onAppNotice: (callback) =>
    subscribe<AppNotice>(IpcChannel.appNotice, IpcChannel.appNoticeSubscribe, callback),
  // F-007: main checks every argument (identity, book key, highlight) before anything changes.
  loadHighlights: (book) => ipcRenderer.invoke(IpcChannel.highlightsLoad, book),
  addHighlight: (bookKey, input) => invokeHighlights(IpcChannel.highlightsAdd, bookKey, input),
  removeHighlight: (bookKey, id) => invokeHighlights(IpcChannel.highlightsRemove, bookKey, id),
  // F-029: a cross-page highlight goes in as one call on the same channel; main gives it a groupId.
  addHighlightPair: (bookKey, inputs) => invokeHighlights(IpcChannel.highlightsAdd, bookKey, inputs),
  restoreHighlights: (bookKey, items) =>
    invokeHighlights(IpcChannel.highlightsRestore, bookKey, items),
  updateHighlight: (bookKey, id, changes) =>
    invokeHighlights(IpcChannel.highlightsUpdate, bookKey, id, changes),
  updateHighlightSync: (bookKey, id, changes) =>
    ipcRenderer.sendSync(IpcChannel.highlightsUpdateSync, bookKey, id, changes) as HighlightSyncResult,
  // F-012: main checks the identity and that the path is one the reader chose.
  loadBookState: (book) => ipcRenderer.invoke(IpcChannel.bookStateLoad, book),
  setBookDirection: (bookKey, direction) =>
    ipcRenderer.invoke(IpcChannel.bookStateSetDirection, bookKey, direction),
  setBookPageOffset: (bookKey, offset) =>
    ipcRenderer.invoke(IpcChannel.bookStateSetPageOffset, bookKey, offset),
  setBookmarks: (bookKey, pages, on) => ipcRenderer.invoke(IpcChannel.bookStateSetBookmarks, bookKey, pages, on),
  removeRecent: (path) => ipcRenderer.invoke(IpcChannel.recentRemove, path),
  relocateDialog: (oldPath) => ipcRenderer.invoke(IpcChannel.bookRelocateDialog, oldPath),
  relocateBook: (oldPath, identity) => ipcRenderer.invoke(IpcChannel.bookRelocate, oldPath, identity),
  // F-025, F-028: main checks the URL and shows the link question; the page never answers it.
  openExternal: (url, shownTheme) => ipcRenderer.invoke(IpcChannel.linkOpenExternal, url, shownTheme),
  // F-028: only the boolean reaches the page, never the IPC event.
  onLinkQuestion: (callback) => {
    const listener = (_event: IpcRendererEvent, open: unknown): void => {
      if (typeof callback === 'function') callback(open === true)
    }
    ipcRenderer.on(IpcChannel.linkDialogState, listener)
    return () => {
      ipcRenderer.removeListener(IpcChannel.linkDialogState, listener)
    }
  },
  // F-011: main accepts only paths its latest scan returned (and checks cover bytes).
  libraryScan: () => ipcRenderer.invoke(IpcChannel.libraryScan),
  libraryAddFolder: () => ipcRenderer.invoke(IpcChannel.libraryAddFolder),
  libraryRemoveFolder: (path) => ipcRenderer.invoke(IpcChannel.libraryRemoveFolder, path),
  libraryRestoreFolder: (path) => ipcRenderer.invoke(IpcChannel.libraryRestoreFolder, path),
  libraryRead: (path) => ipcRenderer.invoke(IpcChannel.libraryRead, path),
  libraryOpen: (path) => ipcRenderer.invoke(IpcChannel.libraryOpen, path),
  libraryGetCover: (path) => ipcRenderer.invoke(IpcChannel.libraryGetCover, path),
  librarySaveCover: (path, bytes) => ipcRenderer.invoke(IpcChannel.librarySaveCover, path, bytes),
  saveBookTitle: (path, title) => ipcRenderer.invoke(IpcChannel.librarySaveTitle, path, title),
  // F-057: main checks names, ids and paths; a refusal is an answer with a reason.
  shelvesCreate: (name, path) => ipcRenderer.invoke(IpcChannel.shelvesCreate, name, path),
  shelvesRename: (id, name) => ipcRenderer.invoke(IpcChannel.shelvesRename, id, name),
  shelvesDelete: (id) => ipcRenderer.invoke(IpcChannel.shelvesDelete, id),
  shelvesRestore: (id) => ipcRenderer.invoke(IpcChannel.shelvesRestore, id),
  shelvesSetBook: (path, change) => ipcRenderer.invoke(IpcChannel.shelvesSetBook, path, change),
  // F-018: no arguments; main decides the exe path and the registry root.
  openWithStatus: () => ipcRenderer.invoke(IpcChannel.openWithStatus),
  openWithRegister: () => ipcRenderer.invoke(IpcChannel.openWithRegister),
  openWithUnregister: () => ipcRenderer.invoke(IpcChannel.openWithUnregister),
  // F-017: main checks both arguments, shows its own save dialog and writes the file.
  exportHighlights: (fileName, markdown) => invokeExport(fileName, markdown),
  showExportInFolder: async (fileId) => (await ipcRenderer.invoke(IpcChannel.highlightsShowInFolder, fileId)) === true,
  // F-019: main checks the book key, the page and the result; a refusal comes back as a rejection.
  ocrPages: (bookKey) => invokeOcr(IpcChannel.ocrPages, bookKey),
  ocrGet: (bookKey, page) => invokeOcr(IpcChannel.ocrGet, bookKey, page),
  ocrSave: (bookKey, page, result) => invokeOcr(IpcChannel.ocrSave, bookKey, page, result),
  // F-035: main checks both arguments and builds the address.
  searchWeb: (text, site) => invokeOcr(IpcChannel.searchOpen, text, site),
  // F-036: main checks the one argument.
  // Every argument the page gave is forwarded, so main can refuse a call with more or fewer than one.
  lookupMeaning: (...args: unknown[]) => invokeOcr(IpcChannel.meaningLookup, ...args),
  // F-031: no arguments; every path comes from main's own dialogs.
  dataBackup: () => invokeBackup(),
  dataRestorePick: () => ipcRenderer.invoke(IpcChannel.dataRestorePick),
  dataRestoreConfirm: () => ipcRenderer.invoke(IpcChannel.dataRestoreConfirm),
  dataRestoreCancel: () => ipcRenderer.invoke(IpcChannel.dataRestoreCancel),
  loadNotebook: () => ipcRenderer.invoke(IpcChannel.notebookLoad),
  loadBookNotes: (path) => ipcRenderer.invoke(IpcChannel.notebookBook, path)
}

contextBridge.exposeInMainWorld('bookReader', api)

// Test-only API (F-002 render harness, F-001 test hook). Main passes the argument only when BOOK_READER_E2E=1, so
// a normal run never has window.bookReaderE2E.
if (process.argv.includes(E2E_RENDERER_ARGUMENT)) {
  const e2eApi: BookReaderE2EApi = {
    readPdf: (path) => ipcRenderer.invoke(IpcChannel.testReadPdf, path),
    allowOpenPath: (path) => ipcRenderer.invoke(IpcChannel.testAllowOpenPath, path)
  }
  contextBridge.exposeInMainWorld('bookReaderE2E', e2eApi)
}
