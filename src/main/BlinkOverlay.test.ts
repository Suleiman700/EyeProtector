import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

/**
 * A minimal BrowserWindow stand-in. `windows` records every instance created,
 * so a test can inspect how many are still open (i.e. `close()` was never
 * called on them). Defined inside `vi.hoisted` so the hoisted `vi.mock` factory
 * below can reference it.
 */
const { windows, MockWin, shortcuts } = vi.hoisted(() => {
  class MockWin {
    private listeners: Record<string, Array<() => void>> = {}
    destroyed = false
    closeCalled = false
    private opacity = 0

    constructor(readonly options: { show?: boolean } = {}) {
      windows.push(this)
    }

    on(event: string, cb: () => void): void {
      ;(this.listeners[event] ||= []).push(cb)
    }

    emit(event: string): void {
      for (const cb of this.listeners[event] ?? []) cb()
    }

    close(): void {
      this.closeCalled = true
    }

    isDestroyed(): boolean {
      return this.destroyed
    }

    getOpacity(): number {
      return this.opacity
    }

    setOpacity(v: number): void {
      this.opacity = v
    }

    setAlwaysOnTop(): void {}
    setIgnoreMouseEvents(): void {}
    setVisibleOnAllWorkspaces(): void {}
    showInactive(): void {}
    loadURL(): Promise<void> {
      return Promise.resolve()
    }
    loadFile(): Promise<void> {
      return Promise.resolve()
    }
  }
  const windows: MockWin[] = []
  return { windows, MockWin, shortcuts: new Map<string, () => void>() }
})

const DISPLAY = { id: 1, bounds: { x: 0, y: 0, width: 100, height: 100 } }
vi.mock('electron', () => ({
  BrowserWindow: MockWin,
  screen: {
    getPrimaryDisplay: () => DISPLAY,
    getAllDisplays: () => [DISPLAY]
  },
  globalShortcut: {
    register: (key: string, cb: () => void) => {
      shortcuts.set(key, cb)
      return true
    },
    unregister: (key: string) => shortcuts.delete(key)
  }
}))

// Imported after the mock is registered.
import { BlinkOverlay } from './BlinkOverlay'

describe('BlinkOverlay focus', () => {
  it('creates windows hidden so the constructor never activates the app', () => {
    windows.length = 0
    vi.useFakeTimers()
    new BlinkOverlay().show()
    expect(windows).toHaveLength(2)
    for (const w of windows) expect(w.options.show).toBe(false)
    vi.clearAllTimers()
    vi.useRealTimers()
  })
})

describe('BlinkOverlay dismiss keys', () => {
  beforeEach(() => {
    windows.length = 0
    shortcuts.clear()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it.each([
    ['Space', true],
    ['Return', true],
    ['Escape', false]
  ])('%s hides early and records completed=%s once', (key, completed) => {
    const overlay = new BlinkOverlay()
    const onRecord = vi.fn()
    overlay.onRecord = onRecord
    overlay.show(4000, { record: true })
    vi.advanceTimersByTime(1000)
    shortcuts.get(key)!()
    vi.advanceTimersByTime(10_000)
    expect(onRecord).toHaveBeenCalledTimes(1)
    expect(onRecord.mock.calls[0][0].completed).toBe(completed)
    expect(overlay.isVisible()).toBe(false)
    expect(shortcuts.size).toBe(0)
  })

  it('strict ignores every key, runs its full time and records completed', () => {
    const overlay = new BlinkOverlay()
    const onRecord = vi.fn()
    overlay.onRecord = onRecord
    overlay.show(4000, { record: true, strict: true })
    vi.advanceTimersByTime(3000)
    expect(shortcuts.size).toBe(0)
    expect(overlay.isVisible()).toBe(true)
    vi.advanceTimersByTime(10_000)
    expect(overlay.isVisible()).toBe(false)
    expect(onRecord).toHaveBeenCalledWith({ restedMs: 4000, completed: true })
  })

  it('leaves Space/Enter to the user\'s app at first, and never grabs them after an early close', () => {
    const overlay = new BlinkOverlay()
    overlay.show()
    expect([...shortcuts.keys()]).toEqual(['Escape'])
    shortcuts.get('Escape')!()
    vi.advanceTimersByTime(10_000)
    expect(shortcuts.size).toBe(0)
  })
})

describe('BlinkOverlay rapid re-show', () => {
  beforeEach(() => {
    windows.length = 0
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('replaces the current overlay instead of stacking, even when a stale closed event fires late', () => {
    const overlay = new BlinkOverlay()

    overlay.show() // pair #1
    const stalePair = windows.slice()

    overlay.show() // should close pair #1, open pair #2

    // The OS delivers the first pair's `closed` events only now — after they
    // were already replaced. A naive handler nulls the refs to the live pair.
    for (const w of stalePair) w.emit('closed')

    overlay.show() // must close pair #2 before opening pair #3

    const stillOpen = windows.filter((w) => !w.closeCalled)
    expect(stillOpen.length).toBe(2)
  })
})
