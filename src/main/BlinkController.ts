import type { SettingsStore } from './SettingsStore'
import type { BlinkOverlay } from './BlinkOverlay'
import type { BreakWarning } from './BreakWarning'

/**
 * Independent timer that fires the blink reminder on its own interval,
 * separate from the 20-20-20 break schedule.
 */
export class BlinkController {
  private nextAt = 0
  private ticker: NodeJS.Timeout | null = null
  private tickMs = 1000
  /** nextAt of the blink whose warning is on screen, or null. */
  private warnedFor: number | null = null

  constructor(
    private settings: SettingsStore,
    private overlay: BlinkOverlay,
    private warning: BreakWarning,
    // Blinks are suppressed while a break overlay is up: stacking the frost
    // over the break screen would hide it, and both overlays share the
    // global ESC shortcut.
    private isBreakActive: () => boolean = () => false,
    // The break banner sits in the same spot and has a button; don't cover it.
    private isBreakWarningUp: () => boolean = () => false
  ) {
    this.settings.onChange(() => this.reschedule(Date.now()))
  }

  start(): void {
    this.reschedule(Date.now())
    this.ticker = setInterval(() => this.tick(), this.tickMs)
  }

  stop(): void {
    if (this.ticker) clearInterval(this.ticker)
    this.ticker = null
    this.hideWarning()
  }

  /** Adjust the poll interval (battery saver slows it); restarts if running. */
  setTickMs(ms: number): void {
    this.tickMs = ms
    if (this.ticker) {
      clearInterval(this.ticker)
      this.ticker = setInterval(() => this.tick(), this.tickMs)
    }
  }

  private reschedule(now: number): void {
    const { blink } = this.settings.get()
    this.nextAt = now + blink.intervalMin * 60_000
    this.hideWarning()
  }

  private hideWarning(): void {
    if (this.warnedFor === null) return
    this.warnedFor = null
    this.warning.hide()
  }

  private maybeWarn(now: number): void {
    const left = this.nextAt - now
    if (this.warnedFor !== null || left <= 0 || this.isBreakWarningUp()) return
    if (left > this.settings.get().blink.warningSec * 1000) return
    this.warnedFor = this.nextAt
    this.warning.show({ type: 'blink', dueAt: this.nextAt, canPostpone: false })
  }

  /** Dev only: make the next blink due shortly, going through the real warning. */
  devBlinkSoon(): void {
    if (!this.ticker) return
    const now = Date.now()
    this.hideWarning()
    this.nextAt = now + (this.settings.get().blink.warningSec || 5) * 1000
    this.maybeWarn(now)
  }

  private tick(): void {
    const { blink } = this.settings.get()
    if (!blink.enabled) return
    if (this.isBreakActive()) {
      this.hideWarning()
      return
    }
    const now = Date.now()
    this.maybeWarn(now)
    if (now >= this.nextAt) {
      this.hideWarning()
      // Scheduled blink — counts toward Insights.
      this.overlay.show(blink.durationSec * 1000, { record: true, strict: blink.strict })
      this.nextAt = now + blink.intervalMin * 60_000
    }
  }

  /** Preview / "blink now" trigger — manual, excluded from Insights. */
  triggerNow(): void {
    if (this.isBreakActive()) return
    const { blink } = this.settings.get()
    this.overlay.show(blink.durationSec * 1000, { record: false, strict: blink.strict })
    this.reschedule(Date.now())
  }
}
