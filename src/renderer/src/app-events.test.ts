import { describe, expect, it, vi } from 'vitest'
import { createStore } from 'zustand/vanilla'
import type { StorageNotice } from '../../shared/ipc'
import { startAppEvents } from './app-events'
import type { PdfDocument } from './pdf'
import { createModalStore } from './stores/modal-store'
import { createNoticesStore } from './stores/notices-store'
import { createOpenBookStore } from './stores/open-book-store'

const fakeDoc = (pageCount: number): PdfDocument =>
  ({ pageCount, fingerprint: 'fp', destroy: vi.fn() }) as unknown as PdfDocument

function makeDeps() {
  let storageCallback: ((notice: StorageNotice) => void) | undefined
  let pathCallback: ((path: string) => void) | undefined
  const unsubscribeNotice = vi.fn()
  const unsubscribePath = vi.fn()
  let appNoticeCallback: ((notice: { message: string }) => void) | undefined
  const api = {
    onAppNotice: vi.fn((callback: (notice: { message: string }) => void) => {
      appNoticeCallback = callback
      return vi.fn()
    }),
    onStorageNotice: vi.fn((callback: (notice: StorageNotice) => void) => {
      storageCallback = callback
      return unsubscribeNotice
    }),
    onOpenPath: vi.fn((callback: (path: string) => void) => {
      pathCallback = callback
      return unsubscribePath
    })
  }
  const opener = {
    open: vi.fn(() => Promise.resolve('opened' as const)),
    openWithDialog: vi.fn(() => Promise.resolve('cancelled' as const))
  }
  const listeners: Array<{ type: string; listener: (event: unknown) => void }> = []
  const target = {
    addEventListener: vi.fn((type: string, listener: (event: unknown) => void) => {
      listeners.push({ type, listener })
    })
  } as unknown as Pick<Window, 'addEventListener'>
  const doc = { title: '' }
  const books = createOpenBookStore()
  const notices = createNoticesStore()

  const openSettings = vi.fn<() => void>()
  const modal = createModalStore()

  // F-011: the library store's slice that app-events uses (shown with no book, like the app's own).
  const library = createStore<{ shown: boolean; show(): void; hide(): void }>()((set) => ({
    shown: true,
    show: () => set({ shown: true }),
    hide: () => set({ shown: false })
  }))
  const deps = { api, opener, books, notices, target, doc, openSettings, modal, library }
  return {
    deps,
    library,
    api,
    opener,
    books,
    notices,
    doc,
    openSettings,
    modal,
    unsubscribeNotice,
    unsubscribePath,
    sendNotice: (notice: StorageNotice) => storageCallback?.(notice),
    sendPath: (path: string) => pathCallback?.(path),
    sendAppNotice: (notice: { message: string }) => appNoticeCallback?.(notice),
    keydown(
      init: Partial<
        Record<'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey' | 'repeat' | 'target' | 'defaultPrevented', unknown>
      >
    ) {
      const event = {
        key: 'o',
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        metaKey: false,
        repeat: false,
        defaultPrevented: false,
        preventDefault: vi.fn(),
        ...init
      }
      for (const { type, listener } of listeners) if (type === 'keydown') listener(event)
      return event
    }
  }
}

describe('startAppEvents', () => {
  it('F001_AC7_subscribesOnceAtStartup', () => {
    const w = makeDeps()
    startAppEvents(w.deps)
    startAppEvents(w.deps)

    expect(w.api.onStorageNotice).toHaveBeenCalledTimes(1)
    expect(w.api.onOpenPath).toHaveBeenCalledTimes(1)
    expect(w.unsubscribeNotice).not.toHaveBeenCalled()
    expect(w.unsubscribePath).not.toHaveBeenCalled()

    const notice: StorageNotice = {
      kind: 'recovered',
      file: 'settings.json',
      message: 'Your settings were restored from a backup.'
    }
    w.sendNotice(notice)
    expect(w.notices.getState().notices[0]).toMatchObject({
      tone: 'storage',
      message: 'Your settings were restored from a backup.'
    })
    expect(w.notices.getState().notices).toHaveLength(1)

    w.sendPath('C:\\Books\\Second.pdf')
    expect(w.opener.open).toHaveBeenCalledExactlyOnceWith('C:\\Books\\Second.pdf')

    // A new api object gets its own subscription (the guard is per api object).
    const other = makeDeps()
    startAppEvents(other.deps)
    expect(other.api.onStorageNotice).toHaveBeenCalledTimes(1)
  })

  it('F023_AC6_appNoticeShownAsToast', () => {
    const w = makeDeps()
    startAppEvents(w.deps)
    expect(w.api.onAppNotice).toHaveBeenCalledTimes(1)
    expect(w.notices.getState().notices).toHaveLength(0)

    const message = "Book Reader's window stopped unexpectedly and was reloaded."
    w.sendAppNotice({ message })

    expect(w.notices.getState().notices).toHaveLength(1)
    expect(w.notices.getState().notices[0]).toMatchObject({ tone: 'storage', message })
  })

  it('F001_AC1_ctrlOListenerOpensDialog', () => {
    const w = makeDeps()
    startAppEvents(w.deps)

    const plain = w.keydown({ key: 'o' })
    expect(plain.preventDefault).not.toHaveBeenCalled()
    expect(w.opener.openWithDialog).not.toHaveBeenCalled()

    const ctrlO = w.keydown({ key: 'o', ctrlKey: true })
    expect(ctrlO.preventDefault).toHaveBeenCalledTimes(1)
    expect(w.opener.openWithDialog).toHaveBeenCalledTimes(1)

    // Control that the listener ignores other combinations while still listening.
    const ctrlShiftO = w.keydown({ key: 'O', ctrlKey: true, shiftKey: true })
    expect(ctrlShiftO.preventDefault).not.toHaveBeenCalled()
    expect(w.opener.openWithDialog).toHaveBeenCalledTimes(1)
  })

  it('F001_AC2_titleFollowsStore', () => {
    const w = makeDeps()
    startAppEvents(w.deps)
    expect(w.doc.title).toBe('Book Reader')

    w.books.getState().setOpen(
      { path: 'C:\\Books\\x.PDF', fileName: 'x.PDF', pageCount: 3, fingerprint: 'fp', fileSize: 10 },
      fakeDoc(3)
    )
    expect(w.doc.title).toBe('x — Book Reader')

    w.books.getState().setOpen(
      {
        path: 'C:\\Books\\Effective Java (2017).pdf',
        fileName: 'Effective Java (2017).pdf',
        pageCount: 413,
        fingerprint: 'fp',
        fileSize: 10
      },
      fakeDoc(413)
    )
    expect(w.doc.title).toBe('Effective Java (2017) — Book Reader')
  })

  it('F027_AC9_titleUsesTheDisplayTitle', () => {
    const w = makeDeps()
    startAppEvents(w.deps)
    const book = (fileName: string) => ({
      path: `C:\\Books\\${fileName}`,
      fileName,
      pageCount: 3,
      fingerprint: 'fp',
      fileSize: 10
    })
    // a sensible metadata title wins over the file name
    w.books.getState().setOpen(book('rtl.pdf'), fakeDoc(3), 1, null, 'ספר בדיקה')
    expect(w.doc.title).toBe('ספר בדיקה — Book Reader')
    // a title the rule rejects falls back to the cleaned file name
    w.books.getState().setOpen(book('bad-title.pdf'), fakeDoc(3), 1, null, 'Microsoft Word - report.docx')
    expect(w.doc.title).toBe('bad-title — Book Reader')
    // no title inside: the cleaned file name (+ and _ become spaces)
    w.books
      .getState()
      .setOpen(book('Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf'), fakeDoc(3), 1, null, null)
    expect(w.doc.title).toBe('Dr Walpola Rahula What the Buddha Taught — Book Reader')
  })

  it('F022_AC1_ctrlCommaOpensSettingsAnywhere', () => {
    const w = makeDeps()
    startAppEvents(w.deps)

    const ctrlComma = w.keydown({ key: ',', ctrlKey: true })
    expect(ctrlComma.preventDefault).toHaveBeenCalledTimes(1)
    expect(w.openSettings).toHaveBeenCalledTimes(1)

    // Also with a text input as the target, with a book open, and with the panel already open.
    w.books.getState().setOpen(
      { path: 'C:/Books/x.pdf', fileName: 'x.pdf', pageCount: 3, fingerprint: 'fp', fileSize: 10 },
      fakeDoc(3)
    )
    const inInput = w.keydown({ key: ',', ctrlKey: true, target: { tagName: 'INPUT', type: 'text' } })
    expect(inInput.preventDefault).toHaveBeenCalledTimes(1)
    expect(w.openSettings).toHaveBeenCalledTimes(2)
    w.modal.getState().setModalOpen(true)
    expect(w.keydown({ key: ',', ctrlKey: true }).preventDefault).toHaveBeenCalledTimes(1)
    expect(w.openSettings).toHaveBeenCalledTimes(3)

    // Other combinations do nothing.
    w.openSettings.mockClear()
    for (const init of [
      { key: ',' },
      { key: ',', ctrlKey: true, shiftKey: true },
      { key: ',', ctrlKey: true, altKey: true },
      { key: ',', ctrlKey: true, metaKey: true },
      { key: '.', ctrlKey: true }
    ]) {
      const event = w.keydown(init)
      expect(event.preventDefault, JSON.stringify(init)).not.toHaveBeenCalled()
    }
    expect(w.openSettings).not.toHaveBeenCalled()
  })

  it('F022_AC1_ctrlOBlockedWhileModal', () => {
    const w = makeDeps()
    startAppEvents(w.deps)

    // Control: with no panel open, Ctrl+O opens the file dialog (F-001).
    expect(w.keydown({ key: 'o', ctrlKey: true }).preventDefault).toHaveBeenCalledTimes(1)
    expect(w.opener.openWithDialog).toHaveBeenCalledTimes(1)

    w.modal.getState().setModalOpen(true)
    w.keydown({ key: 'o', ctrlKey: true })
    expect(w.opener.openWithDialog).toHaveBeenCalledTimes(1)

    w.modal.getState().setModalOpen(false)
    w.keydown({ key: 'o', ctrlKey: true })
    expect(w.opener.openWithDialog).toHaveBeenCalledTimes(2)
  })
})

describe('the library keys (F-011)', () => {
  const book = { path: 'C:\\Books\\x.pdf', fileName: 'x.pdf', pageCount: 3, fingerprint: 'fp', fileSize: 10 }
  const openBook = (w: ReturnType<typeof makeDeps>): void => w.books.getState().setOpen(book, fakeDoc(3))

  it('F011_AC3_ctrlLEscapeAndCtrlOOverTheLibrary: Ctrl+L toggles over a book, also from a text input', () => {
    const w = makeDeps()
    startAppEvents(w.deps)
    openBook(w)
    w.library.getState().hide() // what the app does when a book opens

    const first = w.keydown({ key: 'l', ctrlKey: true })
    expect(w.library.getState().shown).toBe(true)
    expect(first.preventDefault).toHaveBeenCalled()
    const second = w.keydown({ key: 'l', ctrlKey: true })
    expect(w.library.getState().shown).toBe(false)
    expect(second.preventDefault).toHaveBeenCalled()

    // any focus: a text input does not stop it
    w.keydown({ key: 'l', ctrlKey: true, target: { tagName: 'INPUT', type: 'text' } })
    expect(w.library.getState().shown).toBe(true)
    w.keydown({ key: 'L', ctrlKey: true, target: { tagName: 'TEXTAREA' } })
    expect(w.library.getState().shown).toBe(false)

    // other combinations are not the library key
    for (const init of [
      { key: 'l' },
      { key: 'l', ctrlKey: true, altKey: true },
      { key: 'l', ctrlKey: true, shiftKey: true },
      { key: 'l', ctrlKey: true, metaKey: true }
    ]) {
      w.keydown(init)
      expect(w.library.getState().shown, JSON.stringify(init)).toBe(false)
    }
  })

  it('F011_AC3_ctrlLEscapeAndCtrlOOverTheLibrary: Ctrl+L does nothing with no book or while Settings is open', () => {
    const w = makeDeps()
    startAppEvents(w.deps)

    // no book: the library is the screen, Ctrl+L changes nothing
    expect(w.library.getState().shown).toBe(true)
    w.keydown({ key: 'l', ctrlKey: true })
    expect(w.library.getState().shown).toBe(true)

    // a book is open and the library hidden: Settings (the default owner) blocks Ctrl+L
    openBook(w)
    w.library.getState().hide()
    w.modal.getState().setModalOpen(true)
    w.keydown({ key: 'l', ctrlKey: true })
    expect(w.library.getState().shown).toBe(false)
    w.modal.getState().setModalOpen(false)
    w.keydown({ key: 'l', ctrlKey: true })
    expect(w.library.getState().shown).toBe(true)

    // the library's own modal flag doesn't block closing it
    w.modal.getState().setModalOpen(true, 'library')
    w.keydown({ key: 'l', ctrlKey: true })
    expect(w.library.getState().shown).toBe(false)
    // but Settings opened over the library does
    w.library.getState().show()
    w.modal.getState().setModalOpen(true)
    w.keydown({ key: 'l', ctrlKey: true })
    expect(w.library.getState().shown).toBe(true)
  })

  it('F011_AC3_ctrlLEscapeAndCtrlOOverTheLibrary: Escape hides only over a book', () => {
    const w = makeDeps()
    startAppEvents(w.deps)

    // no book: Escape leaves the library alone
    w.keydown({ key: 'Escape' })
    expect(w.library.getState().shown).toBe(true)

    openBook(w)
    w.library.getState().show()
    // another handler (go-to-page) already used this Escape
    w.keydown({ key: 'Escape', defaultPrevented: true })
    expect(w.library.getState().shown).toBe(true)
    // Settings is open on top: its own Escape closes it, not the library
    w.modal.getState().setModalOpen(true)
    w.keydown({ key: 'Escape' })
    expect(w.library.getState().shown).toBe(true)
    w.modal.getState().setModalOpen(false)
    // control: a plain Escape over a book closes the library
    w.keydown({ key: 'Escape' })
    expect(w.library.getState().shown).toBe(false)
    // with the library hidden, Escape does nothing (and the book keeps its page)
    w.keydown({ key: 'Escape' })
    expect(w.library.getState().shown).toBe(false)
    expect(w.books.getState().book?.currentPage).toBe(1)
  })

  it('F011_AC3_ctrlLEscapeAndCtrlOOverTheLibrary: Ctrl+O opens the dialog over the library, not under Settings', () => {
    const w = makeDeps()
    startAppEvents(w.deps)
    openBook(w)
    w.library.getState().show()

    // the library's modal flag (it is shown over a book) doesn't block Ctrl+O
    w.modal.getState().setModalOpen(true, 'library')
    expect(w.keydown({ key: 'o', ctrlKey: true }).preventDefault).toHaveBeenCalledTimes(1)
    expect(w.opener.openWithDialog).toHaveBeenCalledTimes(1)

    // Settings over it does
    w.modal.getState().setModalOpen(true)
    w.keydown({ key: 'o', ctrlKey: true })
    expect(w.opener.openWithDialog).toHaveBeenCalledTimes(1)
    w.modal.getState().setModalOpen(false)
    w.keydown({ key: 'o', ctrlKey: true })
    expect(w.opener.openWithDialog).toHaveBeenCalledTimes(2)
  })

  it('F014_AC1_f3DoesNothingWhileTheLibraryCoversTheBook', () => {
    const w = makeDeps()
    const search = { open: vi.fn(), isOpen: vi.fn(() => true), step: vi.fn() }
    startAppEvents({ ...w.deps, search })
    openBook(w)

    // Control: the box is open and the library is hidden, so F3 and Shift+F3 step.
    w.library.getState().hide()
    expect(w.keydown({ key: 'F3' }).preventDefault).toHaveBeenCalledTimes(1)
    expect(w.keydown({ key: 'F3', shiftKey: true }).preventDefault).toHaveBeenCalledTimes(1)
    expect(search.step.mock.calls).toEqual([[1], [-1]])

    // The library covers the book (the box is still open in the store): no step, key swallowed.
    search.step.mockClear()
    w.library.getState().show()
    expect(w.keydown({ key: 'F3' }).preventDefault).toHaveBeenCalledTimes(1)
    expect(w.keydown({ key: 'F3', shiftKey: true }).preventDefault).toHaveBeenCalledTimes(1)
    expect(search.step).not.toHaveBeenCalled()

    // Back to the book: F3 steps again.
    w.library.getState().hide()
    w.keydown({ key: 'F3' })
    expect(search.step.mock.calls).toEqual([[1]])
  })
})
