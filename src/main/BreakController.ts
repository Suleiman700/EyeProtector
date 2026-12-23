import { SchedulerEngine } from '../shared/scheduler'
import { toSchedulerConfig } from '../shared/settings'
import type { SettingsStore } from './SettingsStore'
import type { OverlayManager } from './OverlayManager'
import type { StatsStore } from './StatsStore'
import type { BreakType } from '../shared/scheduler'
import type { BreakWarning } from './BreakWarning'
import {
  POSTPONE_MS,
  type BreakAction,
  type BreakPayload,
  type StatusPayload
} from '../shared/ipc'

/** The break currently on screen, tracked so we can measure actual rest time. */
interface ActiveBreak {
  type: BreakType
  plannedMs: number
  startedAt: number
  /** Only scheduled breaks feed Insights; manual "take now" does not. */
  record: boolean
}

export class BreakController {
  private engine: SchedulerEngine
  private ticker: NodeJS.Timeout | null = null
  private active: ActiveBreak | null = null
  private tickMs = 1000
  /** dueAt of the break whose warning is on screen, or null. */
  private warnedFor: number | null = null

  constructor(
    private settings: SettingsStore,
    private overlay: OverlayManager,
    private broadcastStatus: (s: StatusPayload) => void,
    private stats: StatsStore,
    private warning: BreakWarning
  ) {
    this.engine = new SchedulerEngine(toSchedulerConfig(settings.get()))
    settings.onChange((s) => {
      this.engine.updateConfig(toSchedulerConfig(s), Date.now())
      this.updateWarning(Date.now())
    })
  }

  start(): void {
    this.engine.start(Date.now())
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

  private tick(): void {
    const now = Date.now()
    if (this.engine.getStatus() === 'running' && this.engine.isDue(now)) {
      this.beginBreak(now, undefined, true)
    }
    this.updateWarning(now)
    this.broadcastStatus({
      status: this.engine.getStatus(),
      msUntilNext: this.engine.msUntilNext(now)
    })
  }

  /** Show the heads-up once per break when it's near; drop it if the break moved. */
  private updateWarning(now: number): void {
    const next = this.engine.getStatus() === 'running' ? this.engine.getNextBreak() : null
    if (this.warnedFor !== null && next?.dueAt !== this.warnedFor) this.hideWarning()
    if (!next || !this.ticker || this.warnedFor !== null) return
    const s = this.settings.get()
    const left = next.dueAt - now
    if (left <= 0 || left > s.preBreakWarningSec * 1000) return
    this.warnedFor = next.dueAt
    this.warning.show({ ...next, canPostpone: !s[next.type].strict })
  }

  private hideWarning(): void {
    if (this.warnedFor === null) return
    this.warnedFor = null
    this.warning.hide()
  }

  /** "Postpone" on the warning banner. Strict breaks can't be postponed. */
  postponeUpcoming(): void {
    const next = this.engine.getNextBreak()
    if (this.warnedFor === null || !next || this.settings.get()[next.type].strict) return
    const now = Date.now()
    this.engine.postpone(POSTPONE_MS, now)
    this.updateWarning(now)
  }

  /** Dev only: make the next break due shortly, going through the real warning. */
  devBreakSoon(): void {
    if (this.engine.getStatus() !== 'running') return
    const now = Date.now()
    this.engine.postpone((this.settings.get().preBreakWarningSec || 5) * 1000, now)
    this.updateWarning(now)
  }

  private beginBreak(now: number, forceType: BreakType | undefined, record: boolean): void {
    this.hideWarning()
    const { type } = this.engine.beginBreak(now, forceType)
    const s = this.settings.get()
    const durationMs = type === 'short' ? s.short.durationSec * 1000 : s.long.durationSec * 1000
    const payload: BreakPayload = {
      type,
      durationMs,
      strict: type === 'short' ? s.short.strict : s.long.strict,
      theme: s.theme,
      // Canonical value; OverlayManager overrides per display window so only the
      // primary display drives completion. A late getBreak() fallback defaults
      // to primary=true so completion is never lost.
      primary: true
    }
    this.active = { type, plannedMs: durationMs, startedAt: now, record }
    this.overlay.show(payload)
  }

  takeBreakNow(type?: BreakType): void {
    const now = Date.now()
    this.beginBreak(now, type ?? this.engine.getNextBreak()?.type ?? 'short', false)
  }

  handleAction(action: BreakAction): void {
    const now = Date.now()
    if (action === 'complete') this.engine.completeBreak(now)
    else if (action === 'skip') this.engine.skip(now)
    else if (action === 'postpone') this.engine.postpone(POSTPONE_MS, now)
    this.recordActive(action, now)
    this.overlay.close()
  }

  /** Feed the finished scheduled break into Insights, then clear it. */
  private recordActive(action: BreakAction, now: number): void {
    const active = this.active
    this.active = null
    if (!active || !active.record) return
    const completed = action === 'complete'
    const restedMs = completed
      ? active.plannedMs
      : Math.min(active.plannedMs, Math.max(0, now - active.startedAt))
    this.stats.record({ category: active.type, restedMs, completed })
  }
}
