import { app, BrowserWindow, ipcMain, Menu, shell } from 'electron'
import { join } from 'path'
import { SettingsStore } from './SettingsStore'
import { StatsStore } from './StatsStore'
import { OverlayManager } from './OverlayManager'
import { BreakController } from './BreakController'
import { BreakWarning } from './BreakWarning'
import { BlinkOverlay } from './BlinkOverlay'
import { BlinkController } from './BlinkController'
import { ReminderPresenter } from './ReminderPresenter'
import { ReminderController } from './ReminderController'
import { TrayController } from './TrayController'
import { UpdateChecker } from './UpdateChecker'
import { PowerController } from './PowerController'
import {
  IPC,
  type BreakAction,
  type ReminderAction,
  type StatusPayload,
  type UpdateInfo
} from '../shared/ipc'
import type { AppSettings } from '../shared/settings'
import type { StatsData } from '../shared/stats'

let prefsWin: BrowserWindow | null = null
let tray: TrayController

function openPreferences(): void {
  if (prefsWin) {
    if (prefsWin.isMinimized()) prefsWin.restore()
    prefsWin.show()
    prefsWin.focus()
    return
  }
  prefsWin = new BrowserWindow({
    width: 980,
    height: 700,
    minWidth: 900,
    minHeight: 640,
    titleBarStyle: 'hiddenInset',
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })
  prefsWin.on('ready-to-show', () => prefsWin?.show())
  prefsWin.on('closed', () => {
    prefsWin = null
  })
  if (process.env['ELECTRON_RENDERER_URL']) {
    prefsWin.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/preferences/index.html`)
  } else {
    prefsWin.loadFile(join(__dirname, '../renderer/preferences/index.html'))
  }
}

/**
 * Cmd+Q closes the window and leaves the app in the menu bar; really quitting is
 * the tray menu / About page. Done in the menu rather than by cancelling
 * `before-quit`, which would also block macOS logout and shutdown.
 */
function installMacMenu(): void {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: app.name,
        submenu: [
          { role: 'hide' },
          { role: 'hideOthers' },
          { type: 'separator' },
          {
            label: 'Close to Menu Bar',
            accelerator: 'Command+Q',
            click: () => prefsWin?.close()
          }
        ]
      },
      { role: 'editMenu' },
      ...(app.isPackaged ? [] : [{ role: 'viewMenu' as const }]),
      { role: 'windowMenu' }
    ])
  )
}

function main(): void {
  if (process.platform === 'darwin') {
    app.dock?.hide() // tray-only app
    installMacMenu()
  }

  const settings = new SettingsStore()
  const stats = new StatsStore()
  const applyAutostart = (s: AppSettings): void => {
    app.setLoginItemSettings({ openAtLogin: s.autostart })
  }
  applyAutostart(settings.get())
  settings.onChange(applyAutostart)
  const overlay = new OverlayManager()
  const blinkOverlay = new BlinkOverlay()
  blinkOverlay.onRecord = (r) => stats.record({ category: 'blink', ...r })

  const reminderPresenter = new ReminderPresenter()
  reminderPresenter.onRecord = (r) => stats.record({ category: 'wellness', ...r })

  // One busy predicate shared by blink + reminders so overlays never stack.
  const isScreenBusy = (): boolean =>
    overlay.getCurrentPayload() !== null ||
    blinkOverlay.isVisible() ||
    reminderPresenter.isVisible()

  const broadcastStatus = (s: StatusPayload): void => {
    tray?.setCountdown(s.msUntilNext)
    if (prefsWin && !prefsWin.isDestroyed()) prefsWin.webContents.send(IPC.status, s)
  }
  stats.onChange((s: StatsData) => {
    if (prefsWin && !prefsWin.isDestroyed()) prefsWin.webContents.send(IPC.statsUpdate, s)
  })

  const updates = new UpdateChecker()
  updates.onChange((info: UpdateInfo) => {
    if (prefsWin && !prefsWin.isDestroyed()) prefsWin.webContents.send(IPC.updateAvailable, info)
  })

  const breakWarning = new BreakWarning()
  const controller = new BreakController(
    settings,
    overlay,
    broadcastStatus,
    stats,
    breakWarning
  )
  overlay.onEscape = () => controller.handleAction('skip')
  overlay.onDone = () => controller.handleAction('complete')
  overlay.onPostpone = () => controller.handleAction('postpone')
  const blinkController = new BlinkController(
    settings,
    blinkOverlay,
    new BreakWarning(),
    isScreenBusy,
    () => breakWarning.isVisible()
  )
  const reminderController = new ReminderController(settings, reminderPresenter, isScreenBusy)

  tray = new TrayController({
    openPreferences,
    takeBreakNow: () => controller.takeBreakNow(),
    setEnabled: (enabled: boolean) => settings.set({ enabled }),
    startFocus: (ms: number) => startFocus(ms),
    endFocus: () => endFocus(),
    quit: () => app.quit()
  })

  ipcMain.handle(IPC.getSettings, () => settings.get())
  ipcMain.handle(IPC.setSettings, (_e, patch: Partial<AppSettings>) => settings.set(patch))
  ipcMain.handle(IPC.getBreak, () => overlay.getCurrentPayload())
  ipcMain.on(IPC.breakAction, (_e, action: BreakAction) => controller.handleAction(action))
  ipcMain.on(IPC.takeBreakNow, (_e, type?: 'short' | 'long') => controller.takeBreakNow(type))
  ipcMain.on(IPC.postponeUpcoming, () => controller.postponeUpcoming())
  if (!app.isPackaged) {
    ipcMain.on(IPC.devBreakSoon, () => controller.devBreakSoon())
    ipcMain.on(IPC.devBlinkSoon, () => blinkController.devBlinkSoon())
  }
  ipcMain.on(IPC.takeBlinkNow, () => blinkController.triggerNow())
  ipcMain.on(IPC.blinkDone, () => blinkOverlay.close('completed'))
  ipcMain.handle(IPC.getStats, () => stats.getAll())
  ipcMain.handle(IPC.resetStats, () => stats.reset())
  ipcMain.handle(IPC.checkUpdate, () => updates.check())
  ipcMain.handle(IPC.getUpdate, () => updates.getLast())
  ipcMain.on(IPC.openUpdatePage, (_e, url: string) => {
    if (typeof url === 'string' && /^https:\/\/github\.com\//.test(url)) shell.openExternal(url)
  })
  ipcMain.handle(IPC.getReminder, () => reminderPresenter.getCurrent())
  ipcMain.on(IPC.reminderAction, (_e, action: ReminderAction) =>
    reminderPresenter.handleAction(action)
  )
  ipcMain.on(IPC.takeReminderNow, (_e, id: string) => reminderController.triggerNow(id))
  ipcMain.handle(IPC.getAppInfo, () => ({ version: app.getVersion() }))
  ipcMain.on(IPC.quitApp, () => app.quit())

  // Schedulers run only when the master toggle is on AND no temporary Focus is
  // active. `runningNow` guards so ordinary pref edits don't restart timers.
  let focusUntil: number | null = null
  let focusTimer: NodeJS.Timeout | null = null
  let runningNow = false
  const isFocusActive = (): boolean => focusUntil !== null && Date.now() < focusUntil

  const broadcastFocus = (): void => {
    if (prefsWin && !prefsWin.isDestroyed()) {
      prefsWin.webContents.send(IPC.focusUpdate, { until: focusUntil })
    }
    tray.setFocus(focusUntil)
  }

  const applyRunning = (): void => {
    const shouldRun = settings.get().enabled && !isFocusActive()
    tray.setEnabled(settings.get().enabled)
    if (shouldRun === runningNow) return
    runningNow = shouldRun
    if (shouldRun) {
      controller.start()
      blinkController.start()
      reminderController.start()
    } else {
      controller.stop()
      blinkController.stop()
      reminderController.stop()
      overlay.close()
      blinkOverlay.close('completed')
      reminderPresenter.handleAction('skip')
      broadcastStatus({ status: 'disabled', msUntilNext: -1 })
    }
  }

  const startFocus = (ms: number): void => {
    focusUntil = Date.now() + ms
    if (focusTimer) clearTimeout(focusTimer)
    focusTimer = setTimeout(() => endFocus(), ms)
    applyRunning()
    broadcastFocus()
  }
  const endFocus = (): void => {
    focusUntil = null
    if (focusTimer) {
      clearTimeout(focusTimer)
      focusTimer = null
    }
    applyRunning()
    broadcastFocus()
  }

  ipcMain.on(IPC.startFocus, (_e, ms: number) => {
    if (typeof ms === 'number' && ms > 0) startFocus(ms)
  })
  ipcMain.on(IPC.endFocus, () => endFocus())
  ipcMain.handle(IPC.getFocus, () => ({ until: focusUntil }))

  applyRunning()
  settings.onChange(() => applyRunning())

  // Battery saver: slow the scheduler poll interval while reducing activity.
  const power = new PowerController(settings)
  const applyTickMs = (ms: number): void => {
    controller.setTickMs(ms)
    blinkController.setTickMs(ms)
    reminderController.setTickMs(ms)
  }
  power.onChange = applyTickMs
  applyTickMs(power.tickMs())

  openPreferences()

  // Check for a newer GitHub release once per launch, after startup settles —
  // skipped while battery saver is reducing activity. Failures are swallowed.
  if (!power.isActive()) setTimeout(() => void updates.check(), 4000)

  // Launching the app again reveals the running copy's window: Windows/Linux
  // start a second process (which quits, below); macOS re-activates this one.
  app.on('second-instance', () => openPreferences())
  app.on('activate', () => openPreferences())
}

// Two copies would mean double overlays and two writers on the same settings.
if (app.requestSingleInstanceLock()) {
  app.whenReady().then(main)
} else {
  console.log('EyeProtector is already running; showing that window instead.')
  app.quit()
}

app.on('window-all-closed', () => {
  // Tray app stays alive when windows close; quit only via the tray menu.
})
