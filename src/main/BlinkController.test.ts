import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BlinkController } from './BlinkController'
import { DEFAULT_SETTINGS } from '../shared/settings'

const MIN = 60_000

function setup(warningSec: number, strict = false) {
  const settings = { ...DEFAULT_SETTINGS, blink: { ...DEFAULT_SETTINGS.blink, warningSec, strict } }
  const state = { busy: false, breakWarning: false }
  const overlay = { show: vi.fn() }
  const warning = { show: vi.fn(), hide: vi.fn() }
  const controller = new BlinkController(
    { get: () => settings, onChange: vi.fn() } as never,
    overlay as never,
    warning as never,
    () => state.busy,
    () => state.breakWarning
  )
  controller.start()
  return { controller, overlay, warning, state }
}

describe('blink warning', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(1_000_000)
  })
  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('is off by default', () => {
    expect(DEFAULT_SETTINGS.blink.warningSec).toBe(0)
    const { overlay, warning } = setup(0)
    vi.advanceTimersByTime(5 * MIN)
    expect(warning.show).not.toHaveBeenCalled()
    expect(overlay.show).toHaveBeenCalledTimes(1)
  })

  it('passes the strict setting to scheduled and manual blinks', () => {
    const { controller, overlay } = setup(0, true)
    vi.advanceTimersByTime(5 * MIN)
    controller.triggerNow()
    expect(overlay.show.mock.calls.map((c) => c[1])).toEqual([
      { record: true, strict: true },
      { record: false, strict: true }
    ])
  })

  it('shows once before the blink and hides when it starts', () => {
    const { overlay, warning } = setup(5)
    vi.advanceTimersByTime(5 * MIN - 1000)
    expect(warning.show).toHaveBeenCalledTimes(1)
    expect(warning.show).toHaveBeenCalledWith({
      type: 'blink',
      dueAt: 1_000_000 + 5 * MIN,
      canPostpone: false
    })
    expect(warning.hide).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1000)
    expect(overlay.show).toHaveBeenCalledTimes(1)
    expect(warning.hide).toHaveBeenCalledTimes(1)
  })

  it('never covers a break or a break warning, and hides on stop', () => {
    const a = setup(5)
    a.state.breakWarning = true
    vi.advanceTimersByTime(5 * MIN - 1000)
    expect(a.warning.show).not.toHaveBeenCalled()

    const b = setup(5)
    vi.advanceTimersByTime(5 * MIN - 3000)
    expect(b.warning.show).toHaveBeenCalledTimes(1)
    b.state.busy = true
    vi.advanceTimersByTime(1000)
    expect(b.warning.hide).toHaveBeenCalledTimes(1)

    const c = setup(5)
    vi.advanceTimersByTime(5 * MIN - 3000)
    c.controller.stop()
    expect(c.warning.hide).toHaveBeenCalledTimes(1)
  })
})
