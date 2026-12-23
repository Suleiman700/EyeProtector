import { BrowserWindow, screen } from 'electron'
import { join } from 'path'
import type { BreakType } from '../shared/scheduler'

const WIDTH = 340
const HEIGHT = 60
const TOP_MARGIN = 16

export interface Upcoming {
  type: BreakType | 'blink'
  dueAt: number
  canPostpone: boolean
}

/**
 * "Short break in 10s" / "Blink in 5s" banner, top-centre of every display (wellness banners own the
 * bottom-right). Never takes focus. The controllers decide when it shows/hides.
 */
export class BreakWarning {
  private wins: BrowserWindow[] = []

  isVisible(): boolean {
    return this.wins.length > 0
  }

  show(next: Upcoming): void {
    this.hide()
    const query = {
      type: next.type,
      dueAt: String(next.dueAt),
      canPostpone: next.canPostpone ? '1' : '0'
    }
    for (const { workArea } of screen.getAllDisplays()) {
      const win = new BrowserWindow({
        x: Math.round(workArea.x + (workArea.width - WIDTH) / 2),
        y: workArea.y + TOP_MARGIN,
        width: WIDTH,
        height: HEIGHT,
        frame: false,
        transparent: true,
        backgroundColor: '#00000000',
        hasShadow: false,
        resizable: false,
        movable: false,
        skipTaskbar: true,
        focusable: false,
        alwaysOnTop: true,
        show: false,
        // Non-activating panel: clicking it doesn't steal focus from the user's app.
        ...(process.platform === 'darwin' ? { type: 'panel' as const } : {}),
        webPreferences: {
          preload: join(__dirname, '../preload/index.js'),
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: false
        }
      })
      win.setAlwaysOnTop(true, 'screen-saver')
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
      win.on('closed', () => {
        this.wins = this.wins.filter((w) => w !== win)
      })
      if (process.env['ELECTRON_RENDERER_URL']) {
        win.loadURL(
          `${process.env['ELECTRON_RENDERER_URL']}/warning/index.html?${new URLSearchParams(query)}`
        )
      } else {
        win.loadFile(join(__dirname, '../renderer/warning/index.html'), { query })
      }
      win.showInactive()
      this.wins.push(win)
    }
  }

  hide(): void {
    for (const win of this.wins) {
      if (!win.isDestroyed()) win.close()
    }
    this.wins = []
  }
}
