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
  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-ink/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-4 px-5 md:px-8">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center rounded-[3px] py-1 text-left"
          aria-label="NeuroLens home"
        >
          <Brand />
        </button>

        <nav className="flex items-center gap-1 sm:gap-2" aria-label="Primary">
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
                className={`relative whitespace-nowrap rounded-[3px] px-2 py-2 text-[12px] font-medium transition-colors sm:px-3 sm:text-[13.5px] ${
                  active ? 'text-mist' : 'text-fog hover:text-mist'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                {link.label}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-2 -bottom-[13px] h-px transition-opacity sm:inset-x-3 ${
                    active ? 'bg-signal opacity-100' : 'opacity-0'
                  }`}
                />
              </button>
            )
          })}
        </nav>

        <div className="hidden shrink-0 items-center sm:flex">
          <span
            className="inline-flex items-center gap-2 rounded-full border border-line px-2.5 py-1"
            title={online === null ? 'Checking API' : online ? 'Analysis API online' : 'Analysis API offline'}
          >
            <span
              aria-hidden="true"
              className={`size-1.5 rounded-full ${
                online === null ? 'bg-dim' : online ? 'bg-positive' : 'bg-signal'
              }`}
            />
            <span className="label-mono text-[9.5px] text-fog">
              {online === null ? 'API check' : online ? 'API live' : 'API offline'}
            </span>
          </span>
        </div>
      </div>
    </header>
  )
}
