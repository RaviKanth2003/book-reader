import { describe, expect, it, vi } from 'vitest'
import { denyAllPermissions, guardWebContents, installWebGuards } from './web-guards'

type Listener = (...args: unknown[]) => void
type OpenHandler = (details: { url: string }) => { action: string }

function fakeContents() {
  const listeners = new Map<string, Listener[]>()
  let openHandler: OpenHandler | null = null
  const contents = {
    on: vi.fn((event: string, listener: Listener) => {
      listeners.set(event, [...(listeners.get(event) ?? []), listener])
      return contents
    }),
    setWindowOpenHandler: vi.fn((handler: OpenHandler) => {
      openHandler = handler
    })
  }
  return { contents, listeners, openHandler: () => openHandler }
}

describe('web guards', () => {
  it('F025_AC1_guardsEveryNewWebContents', () => {
    let onCreated: ((event: unknown, contents: unknown) => void) | null = null
    const app = {
      on: vi.fn((event: string, listener: (event: unknown, contents: unknown) => void) => {
        if (event === 'web-contents-created') onCreated = listener
        return app
      })
    }
    installWebGuards(app as never)
    expect(app.on).toHaveBeenCalledWith('web-contents-created', expect.any(Function))
    expect(onCreated).toBeTypeOf('function')

    // Two different webContents (the main window's, and any other created later by any means).
    for (let i = 0; i < 2; i++) {
      const fake = fakeContents()
      ;(onCreated as unknown as (event: unknown, contents: unknown) => void)({}, fake.contents)

      const navigate = fake.listeners.get('will-navigate') ?? []
      expect(navigate.length).toBeGreaterThanOrEqual(1)
      const event = { preventDefault: vi.fn() }
      for (const listener of navigate) listener(event, 'https://example.com/')
      expect(event.preventDefault).toHaveBeenCalled()

      const handler = fake.openHandler()
      expect(handler).toBeTypeOf('function')
      expect(handler?.({ url: 'https://example.com/' })).toEqual({ action: 'deny' })
    }
  })

  it('F025_AC1_guardWebContentsGuardsOneContents', () => {
    const fake = fakeContents()
    guardWebContents(fake.contents as never)
    const event = { preventDefault: vi.fn() }
    for (const listener of fake.listeners.get('will-navigate') ?? []) listener(event, 'file:///C:/x')
    expect(event.preventDefault).toHaveBeenCalledTimes(1)
    expect(fake.openHandler()?.({ url: 'about:blank' })).toEqual({ action: 'deny' })
  })

  it('F025_AC1_permissionsDenied', () => {
    let request: ((...args: unknown[]) => void) | null = null
    let check: ((...args: unknown[]) => unknown) | null = null
    const session = {
      setPermissionRequestHandler: vi.fn((handler: (...args: unknown[]) => void) => {
        request = handler
      }),
      setPermissionCheckHandler: vi.fn((handler: (...args: unknown[]) => unknown) => {
        check = handler
      })
    }
    denyAllPermissions(session as never)
    expect(request).toBeTypeOf('function')
    expect(check).toBeTypeOf('function')

    const permissions = ['notifications', 'media', 'geolocation', 'clipboard-read', 'fullscreen']
    for (const permission of permissions) {
      const callback = vi.fn()
      ;(request as unknown as (...args: unknown[]) => void)({}, permission, callback, {})
      expect(callback, permission).toHaveBeenCalledTimes(1)
      expect(callback, permission).toHaveBeenCalledWith(false)
      const answer = (check as unknown as (...args: unknown[]) => unknown)({}, permission, 'file:///', {})
      expect(answer, permission).toBe(false)
    }
  })
})
