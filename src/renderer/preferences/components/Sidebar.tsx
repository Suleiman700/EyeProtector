import { COLORS } from './controls'
import type { ReactNode } from 'react'

export type PageId = 'general' | 'breaks' | 'blink' | 'reminders' | 'insights' | 'about' | 'dev'

interface Item {
  id: PageId
  label: string
  color: string
  glyph: ReactNode
}

const GLYPH_GEAR = (
  <path
    d="M8 5.5A2.5 2.5 0 1 0 8 10.5 2.5 2.5 0 0 0 8 5.5zm5.6 2.5c0-.4-.04-.8-.1-1.18l1.3-1-1.1-1.9-1.54.55a5.6 5.6 0 0 0-2.04-1.18L9.8 1.7H7.6l-.32 1.6c-.76.24-1.45.64-2.04 1.17L3.7 3.92l-1.1 1.9 1.3 1.01a5.7 5.7 0 0 0 0 2.35l-1.3 1 1.1 1.9 1.54-.54c.6.53 1.28.93 2.04 1.17l.32 1.6h2.2l.32-1.6a5.6 5.6 0 0 0 2.04-1.17l1.53.54 1.1-1.9-1.3-1c.07-.39.11-.78.11-1.18z"
    fill="currentColor"
  />
)

const GLYPH_CUP = (
  <path
    d="M4.5 3.5h7a1 1 0 0 1 1 1c0 3.6-1.6 6-3.5 6h-2c-1.9 0-3.5-2.4-3.5-6a1 1 0 0 1 1-1zm7.9 1.2h1.1a1.6 1.6 0 0 1 0 3.2h-1.5M4 12.7h8"
    stroke="currentColor"
    strokeWidth="1.4"
    strokeLinecap="round"
    fill="none"
  />
)

const GLYPH_EYE = (
  <>
    <path
      d="M1.8 8S4 3.8 8 3.8 14.2 8 14.2 8 12 12.2 8 12.2 1.8 8 1.8 8z"
      stroke="currentColor"
      strokeWidth="1.4"
      fill="none"
      strokeLinejoin="round"
    />
    <circle cx="8" cy="8" r="2" fill="currentColor" />
  </>
)

const GLYPH_INFO = (
  <>
    <circle cx="8" cy="8" r="6.2" stroke="currentColor" strokeWidth="1.4" fill="none" />
    <path d="M8 7.2v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="8" cy="4.8" r="0.9" fill="currentColor" />
  </>
)

const GLYPH_BELL = (
  <path
    d="M8 2.2a3.2 3.2 0 0 0-3.2 3.2c0 3.4-1 4.4-1.4 4.9-.2.2-.05.6.25.6h8.8c.3 0 .45-.4.25-.6-.4-.5-1.4-1.5-1.4-4.9A3.2 3.2 0 0 0 8 2.2zm0 11.6a1.6 1.6 0 0 0 1.5-1.1h-3A1.6 1.6 0 0 0 8 13.8z"
    fill="currentColor"
  />
)

const GLYPH_CHART = (
  <>
    <rect x="2.6" y="8.5" width="2.4" height="5" rx="0.6" fill="currentColor" />
    <rect x="6.8" y="5.5" width="2.4" height="8" rx="0.6" fill="currentColor" />
    <rect x="11" y="2.5" width="2.4" height="11" rx="0.6" fill="currentColor" />
  </>
)

const GLYPH_CODE = (
  <path
    d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    fill="none"
  />
)

const SECTIONS: { header: string | null; items: Item[] }[] = [
  {
    header: null,
    items: [{ id: 'general', label: 'General', color: '#8E8E93', glyph: GLYPH_GEAR }]
  },
  {
    header: 'Productivity & Care',
    items: [
      { id: 'breaks', label: 'Breaks', color: '#30B0C7', glyph: GLYPH_CUP },
      { id: 'blink', label: 'Blink Reminders', color: '#007AFF', glyph: GLYPH_EYE },
      { id: 'reminders', label: 'Reminders', color: '#FF375F', glyph: GLYPH_BELL },
      { id: 'insights', label: 'Insights', color: '#5E5CE6', glyph: GLYPH_CHART }
    ]
  },
  {
    header: 'EyeProtector',
    items: [{ id: 'about', label: 'About', color: '#FF9500', glyph: GLYPH_INFO }]
  },
  // Stripped from production builds.
  ...(import.meta.env.DEV
    ? [
        {
          header: 'Development',
          items: [{ id: 'dev' as const, label: 'Developer', color: '#1C1C1E', glyph: GLYPH_CODE }]
        }
      ]
    : [])
]

export function Sidebar({
  active,
  onSelect
}: {
  active: PageId
  onSelect: (id: PageId) => void
}): JSX.Element {
  return (
    <nav
      className="flex h-full w-[230px] shrink-0 flex-col px-3 pb-4"
      style={{
        backgroundColor: COLORS.sidebar,
        borderRight: `0.5px solid ${COLORS.hairline}`
      }}
    >
      {/* Drag strip under the traffic lights */}
      <div className="titlebar-drag h-12 shrink-0" />
      {SECTIONS.map((section, i) => (
        <div key={i} className="mb-1">
          {section.header && (
            <p
              className="mt-3 mb-1 px-2.5 text-[11px] font-semibold"
              style={{ color: COLORS.secondary }}
            >
              {section.header}
            </p>
          )}
          {section.items.map((item) => (
            <button
              key={item.id}
              onClick={() => onSelect(item.id)}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-left text-[13px] transition-colors"
              style={{
                backgroundColor: active === item.id ? 'rgba(120,120,128,0.16)' : 'transparent',
                color: COLORS.text
              }}
            >
              <span
                className="flex h-[22px] w-[22px] items-center justify-center rounded-[6px] text-white"
                style={{ backgroundColor: item.color }}
              >
                <svg width="16" height="16" viewBox="0 0 16 16">
                  {item.glyph}
                </svg>
              </span>
              {item.label}
            </button>
          ))}
        </div>
      ))}
    </nav>
  )
}
