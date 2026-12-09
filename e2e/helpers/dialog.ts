import type { ElectronApplication } from '@playwright/test'

export interface RecordedDialogOptions {
  title?: string
  properties?: string[]
  filters?: Array<{ name: string; extensions: string[] }>
}

/**
 * Replaces `dialog.showOpenDialog` in main. The stub records a JSON copy of the options (the 2nd
 * argument when the 1st is a window) and answers with `result`: a path, or null for "cancelled".
 * Calling it again replaces the answer and clears the recorded calls.
 */
export async function stubOpenDialog(app: ElectronApplication, result: string | null): Promise<void> {
  await app.evaluate(({ dialog }, answer) => {
    const state = globalThis as unknown as { __dialogCalls?: unknown[] }
    state.__dialogCalls = []
    const stub = (...args: unknown[]) => {
      const options = args.length > 1 ? args[1] : args[0]
      state.__dialogCalls?.push(JSON.parse(JSON.stringify(options ?? null)))
      return Promise.resolve({ canceled: answer === null, filePaths: answer === null ? [] : [answer] })
    }
    ;(dialog as unknown as { showOpenDialog: unknown }).showOpenDialog = stub
  }, result)
}

/** The options of every `showOpenDialog` call since the last `stubOpenDialog`. */
export function dialogCalls(app: ElectronApplication): Promise<RecordedDialogOptions[]> {
  return app.evaluate(
    () =>
      ((globalThis as unknown as { __dialogCalls?: RecordedDialogOptions[] }).__dialogCalls ??
        []) as RecordedDialogOptions[]
  )
}
