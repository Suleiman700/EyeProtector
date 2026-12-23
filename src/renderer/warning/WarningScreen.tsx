import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'

const params = new URLSearchParams(window.location.search)
const DUE_AT = Number(params.get('dueAt'))
const NAMES: Record<string, string> = { short: 'Short break', long: 'Long break', blink: 'Blink' }
const NAME = NAMES[params.get('type') ?? ''] ?? 'Break'
const CAN_POSTPONE = params.get('canPostpone') === '1'

const secondsLeft = (): number => Math.max(0, Math.ceil((DUE_AT - Date.now()) / 1000))

/** Heads-up banner before a scheduled break or blink. The main process closes the window. */
export function WarningScreen(): JSX.Element {
  const [left, setLeft] = useState(secondsLeft)

  useEffect(() => {
    const id = setInterval(() => setLeft(secondsLeft()), 200)
    return () => clearInterval(id)
  }, [])

  return (
    <motion.div
      className="flex h-full w-full items-center gap-3 rounded-2xl px-5 text-white select-none"
      style={{ background: 'linear-gradient(120deg, #1E3A8A 0%, #1D4ED8 60%, #0F766E 100%)' }}
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28 }}
    >
      <p className="flex-1 text-[14px] font-semibold tabular-nums">
        {left > 0 ? `${NAME} in ${left}s` : `${NAME} starting…`}
      </p>
      {CAN_POSTPONE && (
        <button
          className="shrink-0 rounded-full bg-white/20 px-3 py-1.5 text-[12px] font-medium transition hover:bg-white/30"
          onClick={() => window.eyeprotector.postponeUpcomingBreak()}
        >
          Postpone 5 min
        </button>
      )}
    </motion.div>
  )
}
