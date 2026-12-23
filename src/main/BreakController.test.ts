import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BreakController } from './BreakController'
import { DEFAULT_SETTINGS, type AppSettings } from '../shared/settings'

const MIN = 60_000

function setup(patch: Partial<AppSettings> = {}) {
  let settings: AppSettings = {
    ...DEFAULT_SETTINGS,
    long: { ...DEFAULT_SETTINGS.long, enabled: false },
    ...patch
  }
  const listeners: Array<(s: AppSettings) => void> = []
  const store = {
    get: () => settings,
    onChange: (cb: (s: AppSettings) => void) => listeners.push(cb)
  }
  const overlay = { show: vi.fn(), close: vi.fn() }
  const stats = { record: vi.fn() }
  const warning = { show: vi.fn(), hide: vi.fn() }
  const controller = new BreakController(
    store as never,
    overlay as never,
    vi.fn(),
    stats as never,
    warning as never
  )
  const change = (p: Partial<AppSettings>): void => {
    settings = { ...settings, ...p }
    for (const cb of listeners) cb(settings)
  }
  controller.start()
  return { controller, overlay, stats, warning, change }
}

describe('pre-break warning', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(1_000_000)
  })
  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('shows once, the configured time before the break, then gives way to it', () => {
    const { overlay, warning } = setup()
    vi.advanceTimersByTime(20 * MIN - 11_000)
    expect(warning.show).not.toHaveBeenCalled()
    vi.advanceTimersByTime(10_000)
    expect(warning.show).toHaveBeenCalledTimes(1)
    expect(warning.show).toHaveBeenCalledWith({
      type: 'short',
      dueAt: 1_000_000 + 20 * MIN,
      canPostpone: true
    })
    expect(overlay.show).not.toHaveBeenCalled()
    warning.hide.mockClear()
    vi.advanceTimersByTime(1000)
    expect(overlay.show).toHaveBeenCalledTimes(1)
    expect(warning.hide).toHaveBeenCalled()
  })

  it('stays silent when set to Off', () => {
    const { overlay, warning } = setup({ preBreakWarningSec: 0 })
    vi.advanceTimersByTime(20 * MIN)
    expect(warning.show).not.toHaveBeenCalled()
    expect(overlay.show).toHaveBeenCalledTimes(1)
  })

  it('postponing hides it, delays the break 5 min, warns again and records nothing', () => {
    const { controller, overlay, stats, warning } = setup()
    vi.advanceTimersByTime(20 * MIN - 5000)
    warning.hide.mockClear()
    controller.postponeUpcoming()
    expect(warning.hide).toHaveBeenCalled()
    vi.advanceTimersByTime(5 * MIN - 1000)
    expect(overlay.show).not.toHaveBeenCalled()
    expect(warning.show).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(1000)
    expect(overlay.show).toHaveBeenCalledTimes(1)
    expect(stats.record).not.toHaveBeenCalled()
  })

  it('ignores postpone for strict breaks and when no warning is up', () => {
    const strict = setup({ short: { ...DEFAULT_SETTINGS.short, strict: true } })
    vi.advanceTimersByTime(20 * MIN - 5000)
    strict.controller.postponeUpcoming()
    vi.advanceTimersByTime(5000)
    expect(strict.overlay.show).toHaveBeenCalledTimes(1)

    const early = setup()
    early.controller.postponeUpcoming()
    vi.advanceTimersByTime(20 * MIN)
    expect(early.overlay.show).toHaveBeenCalledTimes(1)
  })

  it('hides when the app is disabled or settings restart the timers', () => {
    const { controller, warning, change } = setup()
    vi.advanceTimersByTime(20 * MIN - 5000)
    warning.hide.mockClear()
    change({ autostart: true })
    expect(warning.hide).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(20 * MIN - 5000)
    warning.hide.mockClear()
    controller.stop()
    expect(warning.hide).toHaveBeenCalledTimes(1)
  })
})
