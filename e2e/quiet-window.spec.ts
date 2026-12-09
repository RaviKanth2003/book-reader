import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test'
import { execFile } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'

// C-005: in e2e test mode the window never takes focus, can't be seen and skips the taskbar, so
// the learner can keep working during a run. BOOK_READER_E2E_SHOW=1 turns that off.

const run = promisify(execFile)

// Electron has no getter for "skip taskbar", so the OS is asked: which process owns the foreground
// window, its handle, and how many taskbar buttons the test's own window has (UI Automation on the
// taskbar). The shell groups taskbar windows per AppUserModelID, and the button's AutomationId is
// "Appid: <id>". The exe path is not a usable identity: a shortcut that targets the exe (npm run
// shortcut) makes the shell use the shortcut's id instead. So the test gives its window an id only
// it has (setAppDetails, containing the process id) and counts the buttons with that id. Another
// team's checkout, the packaged app or any other Book Reader window never has that id. With
// combined buttons a group reads "Electron - 2 running windows"; uncombined, one button each.
const OS_STATE_SCRIPT = `
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -Namespace C005 -Name User32 -MemberDefinition '[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);'
$A = [System.Windows.Automation.AutomationElement]
$tray = $A::RootElement.FindFirst([System.Windows.Automation.TreeScope]::Children,
  (New-Object System.Windows.Automation.PropertyCondition($A::ClassNameProperty, 'Shell_TrayWnd')))
$count = 0
foreach ($e in $tray.FindAll([System.Windows.Automation.TreeScope]::Descendants,
    (New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)))) {
  if ($e.Current.AutomationId -eq ('Appid: ' + $env:C005_APPID)) {
    if ($e.Current.Name -match '(\\d+) running window') { $count += [int]$Matches[1] } else { $count += 1 }
  }
}
$fg = [C005.User32]::GetForegroundWindow()
$fgPid = [uint32]0
[void][C005.User32]::GetWindowThreadProcessId($fg, [ref]$fgPid)
@{ foreground = [string]$fg.ToInt64(); foregroundPid = [int]$fgPid; taskbar = $count } | ConvertTo-Json -Compress
`

interface OsState {
  foreground: string
  foregroundPid: number
  taskbar: number
}

async function osState(appId: string): Promise<OsState> {
  const { stdout } = await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', OS_STATE_SCRIPT], {
    env: { ...process.env, C005_APPID: appId }
  })
  return JSON.parse(stdout) as OsState
}

interface WindowState {
  visible: boolean
  focused: boolean
  opacity: number
  handle: string
}

function windowState(app: ElectronApplication): Promise<WindowState> {
  return app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    if (!win) throw new Error('no window')
    return {
      visible: win.isVisible(),
      focused: win.isFocused(),
      opacity: win.getOpacity(),
      handle: win.getNativeWindowHandle().readBigUInt64LE().toString()
    }
  })
}

async function withApp(
  extraEnv: Record<string, string>,
  body: (app: ElectronApplication, appId: string) => Promise<void>
): Promise<void> {
  const userDataDir = await mkdtemp(join(tmpdir(), 'book-reader-e2e-'))
  const env: Record<string, string> = {}
  for (const [name, value] of Object.entries(process.env)) {
    if (value !== undefined && !name.startsWith('BOOK_READER_E2E')) env[name] = value
  }
  const app = await electron.launch({
    args: [resolve(__dirname, '..'), `--user-data-dir=${userDataDir}`],
    env: { ...env, BOOK_READER_E2E: '1', ...extraEnv }
  })
  try {
    await (await app.firstWindow()).waitForLoadState('load')
    // Shown on ready-to-show: wait for it, so the checks below see the window after showing.
    await expect.poll(async () => (await windowState(app)).visible).toBe(true)
    const pid = app.process().pid
    const appId = `BookReader.E2E.C005.${pid}.${Date.now()}`
    await app.evaluate(({ BrowserWindow }, id) => {
      BrowserWindow.getAllWindows()[0]?.setAppDetails({ appId: id })
    }, appId)
    await body(app, appId)
  } finally {
    await app.close()
    await rm(userDataDir, { recursive: true, force: true })
  }
}

test('C005_quietWindow_notFocusedUnseenNotInTaskbar', async () => {
  await withApp({}, async (app, appId) => {
    // Give Windows a moment to activate the window or add its taskbar button, if it would.
    await new Promise((resolveWait) => setTimeout(resolveWait, 500))
    const state = await windowState(app)
    const os = await osState(appId)
    expect(state.focused).toBe(false)
    expect(os.foreground).not.toBe(state.handle)
    expect(os.foregroundPid).not.toBe(app.process().pid)
    expect(state.opacity).toBe(0)
    expect(os.taskbar).toBe(0)
  })
})

test('C005_showVariable_windowSeenAndInTaskbar', async () => {
  await withApp({ BOOK_READER_E2E_SHOW: '1' }, async (app, appId) => {
    expect((await windowState(app)).opacity).toBe(1)
    // The positive control for the taskbar check above: a normal window is listed.
    await expect.poll(async () => (await osState(appId)).taskbar).toBe(1)
  })
})
