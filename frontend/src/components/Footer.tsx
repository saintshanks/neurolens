import { ArrowUpRight } from 'lucide-react'
import { Brand } from './Brand'

type Props = {
  onNavigate: (view: 'home' | 'spiral' | 'eeg') => void
  onMethod: () => void
}

const external = [
  { label: 'GitHub repository', href: 'https://github.com/saintshanks/neurolens' },
  { label: 'Live deployment', href: 'https://neurolens-livid.vercel.app' },
  { label: 'Analysis API', href: 'https://neurolens-api-beige.vercel.app' },
]

export function Footer({ onNavigate, onMethod }: Props) {
  return (
    <footer className="relative overflow-hidden border-t border-line">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-signal/35 to-transparent"
      />
      <div className="mx-auto max-w-[1320px] px-5 py-14 md:px-8 md:py-20">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <Brand />
            <p className="mt-4 max-w-[34ch] text-sm leading-relaxed text-fog">
              Explainable biosignal screening, built so every score can be examined.
            </p>
            <span className="mt-5 inline-flex items-center gap-2 rounded-full border border-line px-2.5 py-1">
              <span aria-hidden="true" className="live-ring relative flex size-1.5 rounded-full text-positive">
                <span className="relative size-1.5 rounded-full bg-positive" />
              </span>
              <span className="label-mono text-[9px] text-fog">Two models live</span>
            </span>
          </div>

          <div className="md:col-span-3">
            <p className="label-mono text-dim">Labs</p>
            <div className="mt-4 flex flex-col items-start gap-2.5 text-sm text-fog">
              <button
                type="button"
                onClick={() => onNavigate('spiral')}
                className="transition-colors hover:text-mist"
              >
                Spiral Motor Lab
              </button>
              <button
                type="button"
                onClick={() => onNavigate('eeg')}
                className="transition-colors hover:text-mist"
              >
                EEG Biomarker Lab
              </button>
              <button
                type="button"
                onClick={onMethod}
                className="transition-colors hover:text-mist"
              >
                Validation and limits
              </button>
            </div>
          </div>

          <div className="md:col-span-4">
            <p className="label-mono text-dim">Build</p>
            <p className="mt-4 text-sm leading-relaxed text-fog">
              NeuroAI Hackathon 2026.
              <br />
              FastAPI, scikit-learn, React.
            </p>
            <div className="mt-5 flex flex-col items-start gap-2.5">
              {external.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  target="_blank"
                  rel="noreferrer"
                  className="group inline-flex items-center gap-1.5 text-[12.5px] text-dim transition-colors hover:text-mist"
                >
                  {link.label}
                  <ArrowUpRight
                    className="size-3 transition-transform duration-300 ease-out-expo group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                    strokeWidth={1.6}
                  />
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-14 border-t border-line-soft pt-6 md:flex md:items-center md:justify-between">
          <p className="max-w-[70ch] text-xs leading-relaxed text-dim">
            Research screening aid only. Not a medical device, not a diagnosis, and not a
            substitute for clinical assessment.
          </p>
          <p className="label-mono mt-4 text-[9.5px] text-dim md:mt-0">Built by Mr. Saad</p>
        </div>
      </div>

      <p
        aria-hidden="true"
        className="text-stroke pointer-events-none select-none whitespace-nowrap px-5 pb-2 text-center text-[17vw] font-medium leading-[0.78] tracking-[-0.06em] md:px-8"
      >
        NEUROLENS
      </p>
    </footer>
  )
}
