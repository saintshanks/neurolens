import { motion, useReducedMotion } from 'motion/react'
import { Brand } from './Brand'

export type View = 'home' | 'spiral' | 'eeg'

type Props = {
  view: View
  online: boolean | null
  onNavigate: (view: View) => void
  onMethod: () => void
}

const links: { key: View | 'method'; label: string }[] = [
  { key: 'spiral', label: 'Spiral Lab' },
  { key: 'eeg', label: 'EEG Lab' },
  { key: 'method', label: 'Method' },
]

export function Nav({ view, online, onNavigate, onMethod }: Props) {
  const reduce = useReducedMotion()

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 md:px-5 md:pt-4">
      <div className="glass-pill mx-auto flex h-14 max-w-[1320px] items-center justify-between gap-2 rounded-full border border-white/[0.07] px-2.5 shadow-[0_20px_60px_-32px_rgba(0,0,0,0.95)] md:px-4">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="group flex shrink-0 items-center rounded-full py-1 pl-1 pr-2 text-left"
          aria-label="NeuroLens home"
        >
          <span className="transition-transform duration-500 ease-out-expo group-hover:rotate-[14deg]">
            <Brand />
          </span>
        </button>

        <nav className="flex items-center gap-0.5 sm:gap-1" aria-label="Primary">
          {links.map((link) => {
            const active = link.key === view
            return (
              <button
                key={link.key}
                type="button"
                onClick={() => {
                  if (link.key === 'method') onMethod()
                  else onNavigate(link.key)
                }}
                className={`relative whitespace-nowrap rounded-full px-2 py-2 text-[11.5px] font-medium transition-colors duration-300 sm:px-3.5 sm:text-[13px] ${
                  active ? 'text-mist' : 'text-fog hover:text-mist'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                {active ? (
                  <motion.span
                    layoutId="nav-active"
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border border-white/[0.06] bg-white/[0.055]"
                    transition={
                      reduce
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 380, damping: 32 }
                    }
                  />
                ) : null}
                <span className="relative">{link.label}</span>
                {active ? (
                  <motion.span
                    layoutId="nav-active-dot"
                    aria-hidden="true"
                    className="absolute -bottom-[1px] left-1/2 size-1 -translate-x-1/2 rounded-full bg-signal"
                    transition={
                      reduce
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 380, damping: 32 }
                    }
                  />
                ) : null}
              </button>
            )
          })}
        </nav>

        <div className="hidden shrink-0 items-center sm:flex">
          <span
            className="inline-flex items-center gap-2 rounded-full border border-line px-2.5 py-1"
            title={
              online === null
                ? 'Checking API'
                : online
                  ? 'Analysis API online'
                  : 'Analysis API offline'
            }
          >
            <span
              aria-hidden="true"
              className={`relative flex size-1.5 rounded-full ${
                online === null
                  ? 'text-dim'
                  : online
                    ? 'live-ring text-positive'
                    : 'text-signal'
              }`}
            >
              <span
                className={`relative size-1.5 rounded-full ${
                  online === null ? 'bg-dim' : online ? 'bg-positive' : 'bg-signal'
                }`}
              />
            </span>
            <span className="label-mono text-[9.5px] text-fog">
              {online === null ? 'API check' : online ? 'API live' : 'API offline'}
            </span>
          </span>
        </div>
      </div>
    </header>
  )
}
