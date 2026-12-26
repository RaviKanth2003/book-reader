import { app, dialog, ipcMain, Menu, screen, session, shell, type BrowserWindow, type SaveDialogOptions } from 'electron'
import { execFile } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { MainTestHook } from '../shared/e2e'
import { IpcChannel } from '../shared/ipc'
import { localMinutesOfDay, windowBackground } from '../shared/themes'
import { appStorageDir } from './app-paths'
import { chromiumSwitches } from './chromium-switches'
import { appNotices, getAppStorage, savedDataFs, storageNoticeSink, storageNotices } from './app-storage'
import { allowingOutbox, createBookAccess } from './book-access'
import { createAppBookStates, type BookStates } from './book-state'
import { createCrashPolicy } from './crash-policy'
import { nodeDataFs } from './data/data-fs'
import { restoreAtStart, restoreFailWrite } from './data/restore'
import { createAppHighlights, type Highlights } from './highlights'
import { registerBookIpc } from './ipc/book-ipc'
import { registerBookStateIpc } from './ipc/book-state-ipc'
import { registerDataIpc } from './ipc/data-ipc'
import { registerExportIpc } from './ipc/export-ipc'
import { registerHighlightsIpc } from './ipc/highlights-ipc'
import { registerLibraryIpc } from './ipc/library-ipc'
import { registerLinkIpc } from './ipc/link-ipc'
import { registerLogIpc } from './ipc/log-ipc'
import { registerOcrIpc } from './ipc/ocr-ipc'
import { registerMeaningIpc } from './ipc/meaning-ipc'
import { registerWebSearchIpc } from './ipc/web-search-ipc'
import { registerWindowIpc } from './ipc/window-ipc'
import { createMeaningIndex } from './meaning/index-file'
import { createMeaning } from './meaning/meaning'
import { nodeIndexFs } from './meaning/node-fs'
import { meaningTestHooks } from './meaning/test-hooks'
import { createWebSearch } from './web-search/web-search'
import { registerNotebookIpc } from './ipc/notebook-ipc'
import { registerOpenWithIpc } from './ipc/open-with-ipc'
import { createOutbox } from './ipc/outbox'
import { registerSavedIpc } from './ipc/saved-ipc'
import { registerOutboxSubscription } from './ipc/subscriptions'
import { registerRelocateIpc } from './ipc/relocate-ipc'
import { registerShelvesIpc } from './ipc/shelves-ipc'
import { registerTestAllowOpenPath } from './ipc/test-allow-open-path'
import { registerTestReadPdf } from './ipc/test-read-pdf'
import { createDialogView, dialogPageUrl } from './link-question/dialog-view'
import { createLinkQuestion } from './link-question/link-question'
import { linkDialogTestHooks } from './link-question/test-hooks'
import { getLog } from './log'
import { quitAfterFlush } from './quit-after-flush'
import { watchRenderer } from './renderer-watch'
import { createRequestLog } from './request-log'
import { isAllowedRequest, type RequestPolicy } from './request-policy'
import { createAppLibrary, type Library } from './library'
import { createAppNotebook } from './notebook'
import { createOcr, createOcrCache } from './ocr'
import { createSessionBooks } from './session-books'
import { createRelocate, createRelocateFailureSwitch } from './relocate/relocate'
import { createShelves } from './shelves/shelves'
import { createAppSavedFiles, type AppSavedFiles } from './saved/app-files'
import type { SavedFile } from './saved/saved-file'
import { createTitlesFile, type TitlesFile } from './saved/titles-file'
import { createStorage } from './storage/storage'
import { isQuietWindowMode } from './quiet-window'
import { isLastBook, lastBookPathCheck } from './saved/last-book'
import {
  createExportKey,
  createOpenWith,
  createRegFailureSwitch,
  createRegRunner,
  REAL_ROOT,
  TEST_ROOT,
  type OpenWith
} from './open-with'
import { handleSecondInstance, pdfPathFromArgv } from './single-instance'
import { appTestMode } from './test-mode'
import { denyAllPermissions, installWebGuards } from './web-guards'
import { createMainWindow } from './window'
import { placeWindow, trackWindowState } from './window-state'

/** End-to-end test mode: BOOK_READER_E2E=1 in an unpacked app only (F-018 AC-4). */
const testMode = appTestMode()
/**
 * F-060, test mode only: `library:scan` answers `delay` ms late (a whole number, at most 10,000;
 * anything else changes nothing), so a test can see the shelf while it waits.
 */
function delayedScan(library: Library, delay: string | undefined): Library {
  const ms = /^\d+$/.test(delay ?? '') ? Number(delay) : 0
  if (ms === 0 || ms > 10_000) return library
  return {
    ...library,
    scan: async () => {
      const result = await library.scan()
      await new Promise((resolve) => setTimeout(resolve, ms))
      return result
    }
  }
}
/** electron-log's own IPC channel, registered when it is imported (F-023 follow-up). */
const ELECTRON_LOG_CHANNEL = '__ELECTRON_LOG__'

const policy: RequestPolicy = {
  rendererRoot: join(__dirname, '../renderer'),
  // electron-vite sets ELECTRON_RENDERER_URL only for `npm run dev`. Under e2e tests
  // (BOOK_READER_E2E=1) it is ignored, so tests always run the built renderer with the
  // production request policy, even if the variable is left set in the shell.
  devServerUrl: app.isPackaged || testMode ? undefined : process.env['ELECTRON_RENDERER_URL']
}

/**
 * Every blocked request (and, under e2e tests, every allowed one), newest 500 of each. Each
 * blocked one also adds a log line (F-023), its URL cut to 200 characters.
 */
const requestLog = createRequestLog({
  limit: 500,
  keepAllowed: testMode,
  onBlocked: (url) => getLog().warn(`[network] blocked: ${url}`)
})

/** PDF paths handed over by a second launch wait here until the page subscribes. */
const openPaths = createOutbox<string>(IpcChannel.bookOpenPath)
let mainWindow: BrowserWindow | null = null
/** settings.json and session.json (F-023), loaded before the window is created. */
let savedFiles: AppSavedFiles | null = null
/** The highlights files (F-007), one per book, loaded when the book opens. */
let highlights: Highlights | null = null
/** F-027: titles.json, flushed on quit. */
let titles: SavedFile<TitlesFile> | null = null
/** The reading positions (F-012), one file per book, loaded when the book opens. */
let bookStates: BookStates | null = null

/** The book paths the user chose (dialog, drop, second launch): the only ones main reads (F-001). */
const bookAccess = createBookAccess()
/** Test mode only: every later book read waits this long first (e2e loading-indicator tests). */
let readDelayMs = 0
/** Test mode only (F-011): the folder dialog's stubbed answer; undefined = the real dialog. */
let folderDialogResult: string | null | undefined
/** Test mode only (F-017): the next save dialog's stubbed answer; undefined = the real dialog. */
let nextSavePath: string | null | undefined
/** Test mode only (F-017): the `defaultPath` the last save dialog was given. */
let lastDialog: { defaultPath: string } | null = null

/**
 * Every saved file's pending saves (settings, session, titles, each loaded highlights and books
 * file), keyed by file. F-026's quit waits for them; F-031's backup and restore confirm too.
 */
function flushEverything(): Record<string, Promise<void>> {
  const files = savedFiles
  if (files === null) return {}
  return {
    'settings.json': files.settings.flush(),
    'session.json': files.session.flush(),
    ...(titles === null ? {} : { 'titles.json': titles.flush() }),
    // F-007: every loaded highlights file, after its book's pending changes.
    ...(highlights?.flushAll() ?? {}),
    // F-012: every loaded reading-position file, after its pending page saves.
    ...(bookStates?.flushAll() ?? {})
  }
}

// F-032: the Chromium switches (none today), applied before `ready` so they hold for every launch.
for (const { name, value } of chromiumSwitches()) app.commandLine.appendSwitch(name, value)

// Single instance (F-000): a second launch hands its PDF path to this process and exits.
// The lock lives in the user-data folder, so a different `--user-data-dir` is a separate app.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  // F-025 AC-1: every webContents, created by any means, gets the navigation and window-open
  // guards. Installed before `whenReady`, so the main window's webContents is covered too.
  installWebGuards(app)

  // F-018: a PDF passed on the first launch's command line (Explorer's "Open with", or
  // `Book Reader.exe <file>`) opens like a second launch's: same argv rules, allowed for reading,
  // held in the outbox until the page subscribes. The page's open wins over F-026's reopen.
  const launchPath = pdfPathFromArgv(process.argv, process.cwd())
  if (launchPath !== null) allowingOutbox(openPaths, bookAccess).push(launchPath)

  app.on('second-instance', (_event, argv, workingDirectory) => {
    // A path handed over by a second launch is the user's choice: it is allowed for reading.
    handleSecondInstance(argv, workingDirectory, {
      window: mainWindow,
      openPaths: allowingOutbox(openPaths, bookAccess)
    })
  })

  void app.whenReady().then(async () => {
    // F-025 AC-1: no permission (notifications, media, …) is ever granted. Set before any window
    // exists, so no page can ask first.
    denyAllPermissions(session.defaultSession)
    const log = getLog()
    // F-023 follow-up: electron-log's own IPC listener would write page lines without the
    // `log:write` checks. The page can't reach it (no preload function), but it goes anyway.
    ipcMain.removeAllListeners(ELECTRON_LOG_CHANNEL)
    ipcMain.removeHandler(ELECTRON_LOG_CHANNEL)
    log.info(
      `Book Reader ${app.getVersion()} started (Electron ${process.versions.electron}), ` +
        `${app.isPackaged ? 'packaged' : 'unpacked'}, test mode ${testMode ? 'on' : 'off'}`
    )

    // No native menu bar (D18); shortcuts are handled in the app.
    Menu.setApplicationMenu(null)

    // Block every request that isn't to the app's own files (or the dev server in development).
    session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
      const allowed = isAllowedRequest(details.url, policy)
      if (allowed) requestLog.recordAllowed(details.url)
      else requestLog.recordBlocked(details.url)
      callback({ cancel: !allowed })
    })

    // F-031: a restore confirmed last time runs now: after D11's lock is taken, before any saved
    // file is loaded and before the window exists. Its toast waits in the outbox like any notice.
    try {
      await restoreAtStart({
        dir: appStorageDir(),
        fs: nodeDataFs,
        now: () => new Date(),
        log,
        notify: (message) => appNotices.push({ message }),
        failOnWrite: restoreFailWrite(process.env, testMode)
      })
    } catch (error) {
      log.warn(`[data] restore: failed at start (${error instanceof Error ? error.name : 'unknown'})`)
    }

    // Both saved files load before the window: it needs its bounds and the theme's background
    // (F-005). A damaged file's notice waits in the outbox until the page subscribes.
    const files = createAppSavedFiles({ storage: getAppStorage(), log, testMode })
    savedFiles = files
    await Promise.all([files.settings.load(), files.session.load()])
    // F-026: the book open last time was the reader's choice, so `readBook` may read it again (the
    // reopen) and `saved:patch` may save it again. Only a valid saved path gets here.
    const lastBook = files.session.get().data.lastBook
    if (lastBook !== null) bookAccess.allow(lastBook.path)
    // F-007: `<storage dir>\highlights`, a second F-000 storage; its notices name the book.
    // F-019: the books loaded this session (key → identity), written by both loads below; the
    // OCR cache takes a book's identity from here, never from the page.
    const sessionBooks = createSessionBooks()
    const highlightsDir = join(appStorageDir(), 'highlights')
    const { highlights: bookHighlights, storage: highlightsStorage } = createAppHighlights({
      dir: highlightsDir,
      notify: storageNoticeSink,
      access: bookAccess,
      log,
      onLoaded: sessionBooks.remember,
      fs: savedDataFs.fs
    })
    highlights = bookHighlights
    // F-012: `<storage dir>\books`, a third F-000 storage; main copies every accepted lastBook patch into it.
    const booksDir = join(appStorageDir(), 'books')
    const { states, storage: booksStorage } = createAppBookStates({
      dir: booksDir,
      notify: storageNoticeSink,
      access: bookAccess,
      session: files.session,
      log,
      onLoaded: sessionBooks.remember,
      fs: savedDataFs.fs
    })
    bookStates = states
    // F-012 AC-1 under D20: the start opens nothing, so a v0.2 `lastBook` (no books file yet) has
    // its page written to its own file and goes first in Recent here, before the page can ask.
    if (lastBook !== null) await states.keepLastBookPage(lastBook)
    // F-019: `<storage dir>\ocr\<key>\page-<n>.json`, created on the first save.
    const ocr = createOcr({ cache: createOcrCache({ dir: join(appStorageDir(), 'ocr') }), books: sessionBooks, log })
    // F-011: the library; `<storage dir>\covers` holds the cover images. It scans only when the
    // page asks.
    const coversDir = join(appStorageDir(), 'covers')
    // F-027: `<storage dir>/titles` holds titles.json, a fourth F-000 storage. A failed save is only
    // one log line (titles are read again each session), never a toast; no line holds a title.
    const titlesStorage = createStorage({
      dir: join(appStorageDir(), 'titles'),
      fs: savedDataFs.fs,
      // a failed save is logged once, by the saved file, so skip it here
      notify: (notice) => {
        if (notice.kind !== 'save-failed') log.warn(`[titles] ${notice.kind}`)
      }
    })
    const titlesFile = createTitlesFile({ storage: titlesStorage, log })
    await titlesFile.load()
    titles = titlesFile

    const placement = placeWindow(
      files.session.get().data.window,
      screen.getAllDisplays().map((display) => display.workArea),
      screen.getPrimaryDisplay().workArea
    )
    const win = createMainWindow({
      preloadPath: join(__dirname, '../preload/index.js'),
      rendererRoot: policy.rendererRoot,
      devServerUrl: policy.devServerUrl,
      testMode,
      quiet: testMode && isQuietWindowMode(process.env),
      bounds: placement.bounds,
      maximized: placement.maximized,
      // F-005: the saved theme's --bg from creation, so no Light frame shows before the page paints.
      backgroundColor: windowBackground(files.settings.get().data, localMinutesOfDay(new Date())),
      // F-018: the app icon for `npm start`; the packaged exe has it as its own resource.
      icon: app.isPackaged ? undefined : join(app.getAppPath(), 'build', 'icon.ico')
    })
    mainWindow = win
    // F-018 AC-3: the packaged smoke test times the start up to this line.
    win.once('ready-to-show', () => log.info('[window] ready-to-show'))
    // Every IPC module returns its cleanup; they all run from this one `closed` listener, so new
    // IPC modules don't each add a listener (11 would trigger Node's MaxListenersExceededWarning
    // on the BrowserWindow).
    const cleanups: Array<() => void> = []
    // F-028: the link question (D15): main holds the address; only its own view can answer.
    const linkQuestion = createLinkQuestion({
      createView: (events) => {
        const view = createDialogView(win, {
          preloadPath: join(__dirname, '../preload/link-dialog.js'),
          rendererRoot: policy.rendererRoot,
          devServerUrl: policy.devServerUrl,
          events
        })
        // Test mode only: a key "pressed" in the tick the question shows (AC-5).
        linkHooks?.afterShow()
        return view
      },
      pageUrl: dialogPageUrl(policy.rendererRoot, policy.devServerUrl),
      theme: () => files.settings.get().data.theme,
      look: () => files.settings.get().data.look,
      // Looked up on `shell` at call time, so the e2e stub takes effect and no browser opens in tests.
      openExternal: (url) => shell.openExternal(url),
      setModal: (open) => {
        if (win.isDestroyed() || win.webContents.isDestroyed()) return
        win.webContents.send(IpcChannel.linkDialogState, open)
        // A quiet test window (C-005) is never focusable: focusing would only risk the learner's.
        if (!open && win.isFocusable()) win.webContents.focus()
      },
      notify: (message) => appNotices.push({ message }),
      log,
      now: () => performance.now(),
      setTimer: (callback, ms) => {
        const timer = setTimeout(callback, ms)
        return () => clearTimeout(timer)
      }
    })
    // F-035: looked up on `shell` at call time, so the e2e stub takes effect and no browser opens in tests.
    const webSearch = createWebSearch({
      openExternal: (url) => shell.openExternal(url),
      linkQuestionPending: () => linkQuestion.isPending(),
      log: (message) => log.info(message),
      now: () => performance.now()
    })
    // F-036: the dictionary index, opened on the first lookup only. Packaged: next to the app's resources.
    const meaningIndex = createMeaningIndex({
      path: () =>
        join(app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources'), 'dictionary', 'wordnet.idx'),
      fs: nodeIndexFs
    })
    const meaningHooks = testMode ? meaningTestHooks(meaningIndex) : null
    const meaning = createMeaning({ index: meaningHooks?.index ?? meaningIndex, log: (message) => log.info(message) })
    const linkHooks = testMode ? linkDialogTestHooks(win, linkQuestion) : null
    win.on('closed', () => {
      mainWindow = null
      for (const cleanup of cleanups.splice(0)) cleanup()
    })
    const tracker = trackWindowState(win, (state) => {
      files.session.patch({ window: state }).catch((error: unknown) => {
        log.warn(`[window] couldn't remember the window: ${error instanceof Error ? error.name : 'unknown'}`)
      })
    })

    // F-041: fullscreen. The state saved just before entering is what stays on disk.
    cleanups.push(
      registerWindowIpc(win, {
        quiet: testMode && isQuietWindowMode(process.env),
        beforeEnter: tracker.saveNow,
        log: (message) => log.info(message)
      })
    )

    const library = createAppLibrary({
      settings: files.settings,
      recent: states,
      coversDir,
      titles: titlesFile,
      access: bookAccess,
      chooseFolder: async () => {
        if (testMode && folderDialogResult !== undefined) return folderDialogResult
        try {
          const result = await dialog.showOpenDialog(win, { properties: ['openDirectory'] })
          return result.canceled ? null : (result.filePaths[0] ?? null)
        } catch (error) {
          log.warn(`[library] the folder dialog failed: ${error instanceof Error ? error.name : 'unknown'}`)
          return null
        }
      },
      notify: (message) => appNotices.push({ message }),
      log
    })

    // F-057: the reader's own shelves.
    const shelves = createShelves({ settings: files.settings, library, books: states, log })

    // F-030: relocate a Missing Recent book; writes through the two modules' own storages.
    const relocateFailure = testMode ? createRelocateFailureSwitch() : null
    const relocate = createRelocate({
      highlightsStorage,
      booksStorage,
      highlights: bookHighlights,
      bookStates: states,
      session: files.session,
      access: bookAccess,
      // Looked up on `dialog` at call time, so the e2e stub takes effect.
      showOpenDialog: async (options) => {
        try {
          return await dialog.showOpenDialog(win, options)
        } catch (error) {
          log.warn(`[relocate] the file dialog failed: ${error instanceof Error ? error.name : 'unknown'}`)
          return { canceled: true, filePaths: [] }
        }
      },
      exists: async (path) => {
        try {
          return (await stat(path)).isFile()
        } catch {
          return false
        }
      },
      fileSize: async (path) => {
        try {
          const info = await stat(path)
          return info.isFile() ? info.size : null
        } catch {
          return null
        }
      },
      log,
      ...(relocateFailure === null ? {} : { failure: relocateFailure })
    })

    // F-017, F-031: main's save dialog. Test mode answers once from `setNextSavePath` (export and
    // backup share it) and records the suggested path.
    const showSaveDialog = (
      target: BrowserWindow,
      options: SaveDialogOptions
    ): Promise<{ canceled: boolean; filePath?: string }> => {
      if (testMode) {
        lastDialog = { defaultPath: options.defaultPath ?? '' }
        if (nextSavePath !== undefined) {
          const answer = nextSavePath
          nextSavePath = undefined
          return Promise.resolve(answer === null ? { canceled: true } : { canceled: false, filePath: answer })
        }
      }
      return dialog.showSaveDialog(target, options)
    }

    cleanups.push(
      registerOutboxSubscription(win, IpcChannel.storageNoticeSubscribe, storageNotices),
      registerOutboxSubscription(win, IpcChannel.bookOpenPathSubscribe, openPaths),
      registerOutboxSubscription(win, IpcChannel.appNoticeSubscribe, appNotices),
      registerBookIpc(win, bookAccess, {
        readDelayMs: () => readDelayMs,
        // F-028 AC-5: another book opens: the link question closes, nothing opens.
        onBookRead: () => linkQuestion.cancel('book-changed')
      }),
      registerSavedIpc(win, {
        files,
        log,
        checkValue: lastBookPathCheck(bookAccess),
        // F-012: the page of every accepted lastBook patch also goes into the book's own file.
        afterPatch: (file, changes) => {
          const lastBook = file === 'session' ? changes['lastBook'] : undefined
          if (isLastBook(lastBook)) {
            const { page, ...identity } = lastBook
            void states.setPage(identity, page)
          }
        }
      }),
      registerBookStateIpc(win, states, log),
      // F-057: no shelf change runs while relocate writes the same book's file.
      registerRelocateIpc(win, {
        ...relocate,
        relocate: (oldPath, identity) => shelves.exclusive(() => relocate.relocate(oldPath, identity))
      }),
      registerShelvesIpc(win, shelves),
      registerHighlightsIpc(win, bookHighlights),
      // F-019: the OCR cache of the books loaded this session.
      registerOcrIpc(win, ocr),
      // F-035: "Search": main builds the https address from its fixed templates.
      registerWebSearchIpc(win, webSearch),
      // F-036: "Meaning": entries from the bundled dictionary, read on the first lookup.
      registerMeaningIpc(win, meaning),
      registerLogIpc(win, log),
      // F-025, F-028: web links, asked about in the link question before the browser opens.
      registerLinkIpc(win, linkQuestion),
      // F-011: the library channels; every path must come from the latest scan.
      registerLibraryIpc(win, testMode ? delayedScan(library, process.env['BOOK_READER_E2E_SCAN_DELAY']) : library),
      // F-017: the highlights export; main shows the save dialog and writes the file.
      registerExportIpc(win, {
        log,
        documentsPath: app.getPath('documents'),
        showSaveDialog,
        // ADV-13: looked up on `shell` at call time, so the e2e stub takes effect and no Explorer opens in tests.
        showItemInFolder: (path) => shell.showItemInFolder(path)
      }),
      // F-031: "Back up…" and "Restore…"; main's own dialogs, the frozen saves, the restart.
      registerDataIpc(win, {
        dir: appStorageDir(),
        fs: nodeDataFs,
        log,
        now: () => new Date(),
        appVersion: app.getVersion(),
        documentsPath: app.getPath('documents'),
        showSaveDialog,
        // Looked up on `dialog` at call time, so the e2e stub takes effect.
        showOpenDialog: (target, options) => dialog.showOpenDialog(target, options),
        flushAll: async () => {
          await Promise.allSettled(Object.values(flushEverything()))
        },
        freezeSaves: () => savedDataFs.freeze(),
        thawSaves: () => savedDataFs.thaw(),
        restart: () => {
          // Test mode only quits: the test starts the app again with the same user-data folder.
          if (!testMode) {
            // The new instance must be able to take D11's lock; a PDF argument isn't opened again
            // (the app starts on the Library, D20).
            app.releaseSingleInstanceLock()
            app.relaunch({ args: process.argv.slice(1).filter((arg) => !arg.toLowerCase().endsWith('.pdf')) })
          }
          app.quit()
        }
      })
    )
    // F-018: "Open with" entries. Test mode writes under a test root with a fake exe path inside
    // the user-data folder, never the real HKCU\Software\Classes.
    const regRunner = createRegRunner({ execFile, env: process.env })
    const regFailure = testMode ? createRegFailureSwitch(regRunner) : null
    const openWith = createOpenWith({
      exe: testMode ? join(app.getPath('userData'), 'Book Reader.exe') : process.execPath,
      root: testMode ? TEST_ROOT : REAL_ROOT,
      available: app.isPackaged || testMode,
      run: regFailure?.run ?? regRunner,
      exportKey: createExportKey({ run: regRunner, tempDir: app.getPath('temp') }),
      log
    })
    const openWithForPage: OpenWith =
      regFailure === null
        ? openWith
        : {
            status: () => openWith.status(),
            register: () => {
              regFailure.startAction()
              return openWith.register()
            },
            unregister: () => {
              regFailure.startAction()
              return openWith.unregister()
            }
          }
    cleanups.push(registerOpenWithIpc(win, openWithForPage))
    // F-050: the Notebook reads every highlights file read-only; it never writes one.
    cleanups.push(
      registerNotebookIpc(
        win,
        createAppNotebook({
          highlightsDir,
          highlightsStorage,
          booksStorage,
          titlesStorage,
          highlights: bookHighlights,
          bookStates: states,
          isKnownPath: (path) => library.isKnownPath(path),
          keyOf: (path) => library.bookKeyOfKnown(path),
          offerPaths: (paths) => library.setNotebookPaths(paths),
          log
        })
      )
    )
    watchRenderer(win, { log, notices: appNotices, policy: createCrashPolicy() })

    // linkHooks exists exactly in test mode.
    if (testMode && linkHooks !== null && meaningHooks !== null) {
      // e2e tests read the request log through app.evaluate, load fixture PDFs by path, slow
      // book reads down, and send storage notices through the real sink (log + outbox).
      const testGlobal = globalThis as typeof globalThis & { __bookReaderMainTest?: MainTestHook }
      testGlobal.__bookReaderMainTest = {
        requests: () => requestLog.snapshot(),
        setReadDelay: (ms) => {
          readDelayMs = Number.isFinite(ms) && ms > 0 ? ms : 0
        },
        pushStorageNotice: (notice) => storageNoticeSink(notice),
        highlightsDir: () => highlightsDir,
        booksDir: () => booksDir,
        coversDir: () => coversDir,
        setFolderDialogResult: (path) => {
          folderDialogResult = typeof path === 'string' ? path : null
        },
        libraryReads: () => library.readsDone(),
        setRegFailure: (step) => regFailure?.set(step),
        setRelocateFailure: (step) => relocateFailure?.set(step),
        regRoot: () => TEST_ROOT,
        setNextSavePath: (path) => {
          nextSavePath = typeof path === 'string' ? path : null
        },
        lastSaveDialog: () => lastDialog,
        // F-028: the link question's state, real input into its view, and the same-tick key.
        ...linkHooks.hooks,
        // F-036: the dictionary's open count and the unreadable switch.
        ...meaningHooks.hooks
      }
      cleanups.push(
        registerTestReadPdf(win, join(app.getAppPath(), 'test-fixtures')),
        // The F-001 test hook's openPath: a .pdf in test-fixtures/ or the temp folder only.
        registerTestAllowOpenPath(win, bookAccess, [
          join(app.getAppPath(), 'test-fixtures'),
          app.getPath('temp')
        ])
      )
    }
  })

  app.on('window-all-closed', () => {
    app.quit()
  })

  // The window's last state (and F-026's last page) is saved on close; the quit waits (once),
  // with F-007's pending highlight saves, until every started save has settled, so it reaches
  // the disk (plan risk R4), but never longer than QUIT_FLUSH_TIMEOUT_MS, then ends the process
  // with app.exit (F-026 R1: never hang).
  let quitting = false
  app.on('will-quit', (event) => {
    if (quitting || savedFiles === null) return
    quitting = true
    // F-018 AC-1: the packaged smoke test reads this line (no test hook there): 0 means no request
    // left the app's own files in this run.
    getLog().info(`[net] blocked requests: ${requestLog.blockedCount()}`)
    event.preventDefault()
    void quitAfterFlush({
      flushes: flushEverything(),
      setTimer: (callback, ms) => {
        const timer = setTimeout(callback, ms)
        return () => clearTimeout(timer)
      },
      warn: (message) => getLog().warn(message),
      exit: (code) => app.exit(code)
    })
  })
}
