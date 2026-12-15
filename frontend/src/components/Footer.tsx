import { Brand } from './Brand'

type Props = {
  onNavigate: (view: 'home' | 'spiral' | 'eeg') => void
  onMethod: () => void
}

export function Footer({ onNavigate, onMethod }: Props) {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto max-w-[1320px] px-5 py-12 md:px-8 md:py-16">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-6">
            <Brand />
            <p className="mt-4 max-w-[34ch] text-sm leading-relaxed text-fog">
              Explainable biosignal screening, built so every score can be examined.
            </p>
          </div>

          <div className="md:col-span-3">
            <p className="label-mono text-dim">Labs</p>
            <div className="mt-3 flex flex-col items-start gap-2 text-sm text-fog">
              <button type="button" onClick={() => onNavigate('spiral')} className="hover:text-mist">
                Spiral Motor Lab
              </button>
              <button type="button" onClick={() => onNavigate('eeg')} className="hover:text-mist">
                EEG Biomarker Lab
              </button>
              <button type="button" onClick={onMethod} className="hover:text-mist">
                Validation and limits
              </button>
            </div>
          </div>

          <div className="md:col-span-3">
            <p className="label-mono text-dim">Build</p>
            <p className="mt-3 text-sm leading-relaxed text-fog">
              NeuroAI Hackathon 2026.
              <br />
              FastAPI, scikit-learn, React.
            </p>
          </div>
        </div>

        <div className="mt-12 border-t border-line-soft pt-6 md:flex md:items-center md:justify-between">
          <p className="max-w-[70ch] text-xs leading-relaxed text-dim">
            Research screening aid only. Not a medical device, not a diagnosis, and not a
            substitute for clinical assessment.
          </p>
          <p className="label-mono mt-4 text-[9.5px] text-dim md:mt-0">Built by Mr. Saad</p>
        </div>
      </div>
    </footer>
  )
}
