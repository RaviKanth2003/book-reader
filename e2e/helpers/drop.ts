import { expect, type CDPSession } from '@playwright/test'
import type { LaunchedApp } from './launch'

/**
 * Synthetic drags of real files over the app window, through the Chrome DevTools protocol
 * (`Input.dispatchDragEvent` with `data.files`), so the page gets real `File`s with paths.
 */
async function centerOfWindow(launched: LaunchedApp): Promise<{ x: number; y: number }> {
  const [width, height] = (await launched.window.evaluate(
    `[window.innerWidth, window.innerHeight]`
  )) as [number, number]
  return { x: Math.round(width / 2), y: Math.round(height / 2) }
}

async function session(launched: LaunchedApp): Promise<CDPSession> {
  return launched.window.context().newCDPSession(launched.window)
}

function dragData(paths: string[]) {
  return { items: [], files: paths, dragOperationsMask: 1 }
}

const listening = new WeakSet<LaunchedApp>()

/**
 * Waits until the page listens for drops. The app adds its drag listeners when React has mounted,
 * which can be after the load event the launcher waits for; a drop before that never reaches the
 * app (under load: no toast, no book). A probe drag of the same files shows the drop zone once the
 * listeners are on; it is then cancelled, so the page's drag counter is back at 0. Once per launch.
 */
async function untilDropListening(launched: LaunchedApp, cdp: CDPSession, paths: string[]): Promise<void> {
  if (listening.has(launched)) return
  const zone = launched.window.getByTestId('drop-zone')
  const { x, y } = await centerOfWindow(launched)
  const data = dragData(paths)
  await expect(async () => {
    await cdp.send('Input.dispatchDragEvent', { type: 'dragEnter', x, y, data })
    await cdp.send('Input.dispatchDragEvent', { type: 'dragOver', x, y, data })
    try {
      await expect(zone).toBeAttached({ timeout: 1000 })
    } finally {
      await cdp.send('Input.dispatchDragEvent', { type: 'dragOver', x: -5, y: -5, data: dragData([]) })
      await cdp.send('Input.dispatchDragEvent', { type: 'dragCancel', x: -5, y: -5, data: dragData([]) })
    }
  }).toPass({ timeout: 15_000 })
  await expect(zone).toHaveCount(0)
  listening.add(launched)
}

/** dragEnter and dragOver at the window center; the files stay "in the air". */
export async function dragFiles(launched: LaunchedApp, paths: string[]): Promise<void> {
  const cdp = await session(launched)
  await untilDropListening(launched, cdp, paths)
  const { x, y } = await centerOfWindow(launched)
  const data = dragData(paths)
  await cdp.send('Input.dispatchDragEvent', { type: 'dragEnter', x, y, data })
  await cdp.send('Input.dispatchDragEvent', { type: 'dragOver', x, y, data })
}

/**
 * Ends a drag started with `dragFiles` without dropping: the pointer leaves the window (a
 * dragOver outside it makes the page fire `dragleave`; `dragCancel` alone fires nothing in the
 * page), then dragCancel ends the drag session.
 */
export async function cancelDrag(launched: LaunchedApp): Promise<void> {
  const cdp = await session(launched)
  const data = dragData([])
  await cdp.send('Input.dispatchDragEvent', { type: 'dragOver', x: -5, y: -5, data })
  await cdp.send('Input.dispatchDragEvent', { type: 'dragCancel', x: -5, y: -5, data })
}

/** dragEnter, dragOver and drop of `paths` at the window center. */
export async function dropFiles(launched: LaunchedApp, paths: string[]): Promise<void> {
  const cdp = await session(launched)
  await untilDropListening(launched, cdp, paths)
  const { x, y } = await centerOfWindow(launched)
  const data = dragData(paths)
  for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
    await cdp.send('Input.dispatchDragEvent', { type, x, y, data })
  }
}
