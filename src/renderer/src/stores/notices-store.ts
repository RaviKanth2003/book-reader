// Toasts (F-001): open errors and storage notices. They stay until the reader dismisses them.
// F-008 adds the `info` tone, an optional action button and an optional timeout (the "Highlight
// deleted." toast with its Undo, closed after 10 s); notices without a timeout still stay.
import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'

/** F-008: a text button on the toast, such as "Undo". */
export interface NoticeAction {
  label: string
  run(): void
}

export interface Notice {
  id: number
  tone: 'error' | 'storage' | 'info'
  message: string
  action?: NoticeAction
}

/** F-008: what a notice may add to its message. */
export interface NoticeOptions {
  action?: NoticeAction
  /** The notice closes by itself after this many ms. Omitted: it stays until dismissed. */
  timeoutMs?: number
  /** ADV-01: a new notice of the same group replaces the earlier one (an export toast does not stack). */
  group?: string
}

export interface NoticesState {
  /** Newest first. */
  notices: Notice[]
  /** Adds a notice on top; returns its id. */
  push(tone: Notice['tone'], message: string, options?: NoticeOptions): number
  /** Removes the notice; an unknown id changes nothing. */
  dismiss(id: number): void
  /** Pauses the notice's timeout (hovered or focused). */
  hold(id: number): void
  /** Starts the notice's full timeout again. */
  release(id: number): void
}

export type NoticesStore = StoreApi<NoticesState>

/** At most this many notices show at once; the oldest goes first. */
export const MAX_NOTICES = 3

export function createNoticesStore(): NoticesStore {
  let nextId = 1
  const timers = new Map<number, ReturnType<typeof setTimeout>>()
  const timeouts = new Map<number, number>()
  const groups = new Map<number, string>()
  return createStore<NoticesState>()((set, get) => {
    const clearTimer = (id: number): void => {
      const timer = timers.get(id)
      if (timer !== undefined) clearTimeout(timer)
      timers.delete(id)
    }
    const forget = (id: number): void => {
      clearTimer(id)
      timeouts.delete(id)
      groups.delete(id)
    }
    const dismiss = (id: number): void => {
      const { notices } = get()
      if (notices.some((notice) => notice.id === id)) {
        set({ notices: notices.filter((notice) => notice.id !== id) })
      }
      forget(id)
    }
    const arm = (id: number): void => {
      clearTimer(id)
      const timeoutMs = timeouts.get(id)
      if (timeoutMs !== undefined) timers.set(id, setTimeout(() => dismiss(id), timeoutMs))
    }
    return {
      notices: [],
      push: (tone, message, options = {}) => {
        // A repeat (same tone and message) refreshes the notice instead of adding another.
        const existing = get().notices.find((n) => n.tone === tone && n.message === message)
        const id = existing?.id ?? nextId++
        const notice: Notice = options.action === undefined ? { id, tone, message } : { id, tone, message, action: options.action }
        const { group } = options
        const replaced = (n: Notice): boolean => group !== undefined && groups.get(n.id) === group
        const kept = get().notices.filter((n) => n.id !== id && !replaced(n))
        for (const old of get().notices) if (old.id !== id && !kept.includes(old)) forget(old.id)
        const shown = [notice, ...kept]
        for (const gone of shown.slice(MAX_NOTICES)) forget(gone.id)
        set({ notices: shown.slice(0, MAX_NOTICES) })
        forget(id)
        if (group !== undefined) groups.set(id, group)
        const { timeoutMs } = options
        // A repeat keeps its id; `forget(id)` above cleared its old timer, so only the new one runs.
        if (timeoutMs !== undefined && Number.isFinite(timeoutMs) && timeoutMs >= 0) {
          timeouts.set(id, timeoutMs)
          arm(id)
        }
        return id
      },
      dismiss,
      hold: (id) => clearTimer(id),
      release: (id) => {
        if (timeouts.has(id)) arm(id)
      }
    }
  })
}

/** The app's notices store. */
export const noticesStore: NoticesStore = createNoticesStore()

/** Reads the app's notices store in a component. */
export function useNotices<T>(selector: (state: NoticesState) => T): T {
  return useStore(noticesStore, selector)
}
