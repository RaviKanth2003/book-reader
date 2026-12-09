import { describe, expect, it, vi } from 'vitest'
import type { Outbox } from './ipc/outbox'
import { allowingOutbox, bookPathKey, createBookAccess } from './book-access'

describe('book access (the allow-list of user-chosen paths)', () => {
  it('bookAccess_allowsOnlyChosenPaths', () => {
    expect(bookPathKey('C:/Books/A.pdf')).toBe('c:\\books\\a.pdf')

    const access = createBookAccess()
    access.allow('C:\\Books\\A.pdf')

    expect(access.isAllowed('C:\\Books\\A.pdf')).toBe(true) // control: the chosen path itself
    expect(access.isAllowed('c:/books/a.PDF')).toBe(true)
    expect(access.isAllowed('C:\\Books\\x\\..\\A.pdf')).toBe(true)
    expect(access.isAllowed('C:\\Books\\B.pdf')).toBe(false)
    expect(access.isAllowed('D:\\Books\\A.pdf')).toBe(false)
  })

  it('bookAccess_keepsNewestEntries', () => {
    const access = createBookAccess(2)
    access.allow('C:\\Books\\1.pdf')
    access.allow('C:\\Books\\2.pdf')
    access.allow('C:\\Books\\3.pdf')

    expect(access.isAllowed('C:\\Books\\1.pdf')).toBe(false)
    expect(access.isAllowed('C:\\Books\\2.pdf')).toBe(true)
    expect(access.isAllowed('C:\\Books\\3.pdf')).toBe(true)
  })

  it('bookAccess_secondLaunchPathAllowed', () => {
    const stub: Outbox<string> = { push: vi.fn(), attach: vi.fn(), detach: vi.fn() }
    const access = createBookAccess()
    const outbox = allowingOutbox(stub, access)

    expect(access.isAllowed('C:\\Books\\Second.pdf')).toBe(false)
    outbox.push('C:\\Books\\Second.pdf')
    expect(access.isAllowed('C:\\Books\\Second.pdf')).toBe(true)
    expect(stub.push).toHaveBeenCalledExactlyOnceWith('C:\\Books\\Second.pdf')

    const target = { send: vi.fn(), isDestroyed: () => false }
    outbox.attach(target)
    expect(stub.attach).toHaveBeenCalledExactlyOnceWith(target)
    outbox.detach()
    expect(stub.detach).toHaveBeenCalledTimes(1)
  })
})
