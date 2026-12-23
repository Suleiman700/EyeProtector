import { useEffect, useState } from 'react'
import { Card, COLORS, NumberSelect, PlayDemoButton, Row, SelectField, fmtSeconds } from '../components/controls'
import type { AppSettings } from '../../../shared/settings'

/** Dev builds only: play any overlay after a delay, leaving time to focus another app. */
export function DevPage({ settings }: { settings: AppSettings }): JSX.Element {
  const [target, setTarget] = useState('blink')
  const [delaySec, setDelaySec] = useState(3)
  const [fireAt, setFireAt] = useState<number | null>(null)
  const [now, setNow] = useState(0)

  const demos = [
    { value: 'blink', label: 'Blink reminder', play: () => window.eyeprotector.takeBlinkNow() },
    { value: 'short', label: 'Short break', play: () => window.eyeprotector.takeBreakNow('short') },
    { value: 'long', label: 'Long break', play: () => window.eyeprotector.takeBreakNow('long') },
    {
      value: 'scheduled',
      label: 'Warning + scheduled break (counts in Insights)',
      play: () => window.eyeprotector.devBreakSoon()
    },
    {
      value: 'scheduled-blink',
      label: 'Warning + scheduled blink (counts in Insights)',
      play: () => window.eyeprotector.devBlinkSoon()
    },
    ...settings.reminders.map((r) => ({
      value: `reminder:${r.id}`,
      label: r.title,
      play: () => window.eyeprotector.takeReminderNow(r.id)
    }))
  ]

  const start = (): void => {
    const t = Date.now()
    setNow(t)
    setFireAt(t + delaySec * 1000)
  }

  // Leaving the page or cancelling clears the pending demo.
  useEffect(() => {
    if (fireAt === null) return
    const fire = setTimeout(() => {
      setFireAt(null)
      demos.find((d) => d.value === target)?.play()
    }, fireAt - Date.now())
    const tick = setInterval(() => setNow(Date.now()), 200)
    return () => {
      clearTimeout(fire)
      clearInterval(tick)
    }
    // Restarting only on fireAt; the controls are hidden while counting down.
  }, [fireAt])

  return (
    <div className="max-w-[460px]">
      <Card>
        {fireAt === null ? (
          <>
            <Row label="Demo">
              <SelectField value={target} options={demos} onChange={setTarget} />
            </Row>
            <Row label="Start after">
              <NumberSelect
                value={delaySec}
                presets={[0, 1, 3, 5, 10, 30]}
                format={(n) => (n === 0 ? 'Immediately' : fmtSeconds(n))}
                onChange={setDelaySec}
              />
            </Row>
            <Row label="Run" last>
              <PlayDemoButton onClick={start} />
            </Row>
          </>
        ) : (
          <Row
            label={`${demos.find((d) => d.value === target)?.label ?? 'Demo'} in ${Math.max(0, Math.ceil((fireAt - now) / 1000))}s…`}
            last
          >
            <button
              className="rounded-lg px-3.5 py-1.5 text-[13px] font-medium"
              style={{ backgroundColor: 'rgba(120,120,128,0.12)', color: COLORS.text }}
              onClick={() => setFireAt(null)}
            >
              Cancel
            </button>
          </Row>
        )}
      </Card>
      <p className="mt-2 px-1 text-[12px]" style={{ color: COLORS.secondary }}>
        Press Play demo, then click into another app and keep typing. Focus should stay there after
        the overlay closes. Only visible in dev builds.
      </p>
    </div>
  )
}
