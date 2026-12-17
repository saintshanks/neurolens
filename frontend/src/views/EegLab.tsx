import { useRef, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Brain,
  Eraser,
  ScanLine,
} from 'lucide-react'
import type {
  EegAnalyzeResult,
  EegBand,
  EegModelCard,
  EegSample,
} from '../lib/api'
import { api } from '../lib/api'
import { pct, signedPts } from '../lib/features'
import {
  BAND_META,
  BAND_ORDER,
  EEG_GROUP_LABELS,
  EEG_MODEL_LABELS,
  eegGroupLabel,
  meanBandShare,
} from '../lib/eeg'
import { AttributionBars } from '../components/AttributionBars'
import { EegSignalChecks, EegTraceChart } from '../components/EegCharts'
import { EegReadout } from '../components/EegReadout'
import { EegTopomap } from '../components/EegTopomap'
import type { View } from '../components/Nav'

type Props = {
  card: EegModelCard | null
  onNavigate: (view: View) => void
}

type Status = 'idle' | 'loading-sample' | 'analyzing'

export function EegLab({ card, onNavigate }: Props) {
  const [sample, setSample] = useState<EegSample | null>(null)
  const [status, setStatus] = useState<Status>('idle')
  const [analysis, setAnalysis] = useState<EegAnalyzeResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [band, setBand] = useState<EegBand>('theta')
  const [channel, setChannel] = useState('Fz')

  const requestId = useRef(0)

  const metrics = card ? card.metrics[card.model_name] : null
  const modelLabel = card
    ? (EEG_MODEL_LABELS[card.model_name] ?? card.model_name.replaceAll('_', ' '))
    : 'Logistic regression'
  const nFeatures = card?.n_features ?? 45
  const nSubjects = card?.dataset.subjects ?? 121
  const busy = status !== 'idle'
  const chips = [
    'LOSO validated',
    `n = ${nSubjects}`,
    ...(metrics ? [`AUC ${metrics.roc_auc.toFixed(3)}`] : []),
    modelLabel,
    '19 ch / 128 Hz',
  ]

  const loadSample = async (label: 'adhd' | 'control') => {
    const id = requestId.current + 1
    requestId.current = id
    setStatus('loading-sample')
    setError(null)
    setAnalysis(null)
    setSample(null)

    try {
      const next = await api.eegSample(label)
      if (requestId.current !== id) return
      setSample(next)
      setChannel((previous) =>
        next.channels.includes(previous) ? previous : (next.channels[0] ?? 'Fz'),
      )
      setBand('theta')
      setStatus('idle')
    } catch (cause) {
      if (requestId.current !== id) return
      setError(cause instanceof Error ? cause.message : 'Could not load a recording.')
      setStatus('idle')
    }
  }

  const analyze = async () => {
    if (!sample || status !== 'idle') return
    const id = requestId.current + 1
    requestId.current = id
    const subjectId = sample.subject_id
    setStatus('analyzing')
    setError(null)
    setAnalysis(null)

    try {
      const result = await api.eegAnalyze(subjectId)
      if (requestId.current !== id) return
      setAnalysis(result)
    } catch (cause) {
      if (requestId.current !== id) return
      setError(cause instanceof Error ? cause.message : 'Analysis failed.')
    } finally {
      if (requestId.current === id) setStatus('idle')
    }
  }

  const clear = () => {
    requestId.current += 1
    setSample(null)
    setAnalysis(null)
    setError(null)
    setStatus('idle')
  }

  const adhdPattern = analysis ? analysis.probability >= analysis.threshold : false
  const topDriver = analysis?.attribution.find(
    (item) => item.measured && item.prob_delta !== 0,
  )
  const shares = sample
    ? BAND_ORDER.map((option) => ({
        band: option,
        share: meanBandShare(sample.band_powers, sample.channels, option),
      }))
    : []
  const maxShare = Math.max(...shares.map((row) => row.share), 1e-6)

  return (
    <main className="mx-auto max-w-[1320px] px-5 pb-24 md:px-8">
      <div className="pt-8 md:pt-10">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2 rounded-[3px] py-1 text-[12px] text-fog transition-colors hover:text-mist"
        >
          <ArrowLeft className="size-3.5" strokeWidth={1.75} />
          All labs
        </button>

        <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="label-mono text-signal">Neural screening</p>
            <h1 className="mt-3 text-[38px] leading-[1] tracking-[-0.04em] text-mist md:text-[52px]">
              EEG Biomarker Lab
            </h1>
            <p className="mt-3 max-w-[64ch] text-sm leading-relaxed text-fog">
              Load a real 19-channel EEG recording. The model reads five biomarker
              families, then shows how each group moved the score.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {chips.map((chip) => (
              <span
                key={chip}
                className="rounded-full border border-line px-3 py-1 font-mono text-[9.5px] uppercase tracking-[0.12em] text-fog"
              >
                {chip}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-10 grid gap-4 lg:grid-cols-12">
        <section className="flex flex-col overflow-hidden rounded-[5px] border border-line bg-panel lg:col-span-7">
          <div className="flex h-11 items-center justify-between gap-4 border-b border-line px-4">
            <span className="label-mono text-[10px] text-fog">Recording view</span>
            <div className="flex items-center gap-3 font-mono text-[10px] text-dim">
              {sample ? (
                <>
                  <span>{sample.subject_id}</span>
                  <span>{sample.duration_s.toFixed(1)}s</span>
                  <span>{sample.channels.length} ch</span>
                </>
              ) : (
                <span>No recording</span>
              )}
            </div>
          </div>

          <div className="relative flex-1">
            {sample ? (
              <div className="grid gap-5 p-4 md:p-5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="eeg-channel"
                        className="label-mono text-[9px] text-dim"
                      >
                        Channel
                      </label>
                      <select
                        id="eeg-channel"
                        value={channel}
                        onChange={(event) => setChannel(event.target.value)}
                        className="h-8 rounded-[3px] border border-line bg-carbon px-2.5 font-mono text-[10.5px] text-mist outline-none transition-colors focus:border-fog/50"
                      >
                        {sample.channels.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <span className="font-mono text-[9.5px] text-dim">
                      10 s window / {sample.display_hz} Hz display
                    </span>
                  </div>
                  <div className="mt-3 h-[200px] w-full rounded-[4px] border border-line-soft bg-carbon p-2">
                    <EegTraceChart sample={sample} channel={channel} />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-[4px] border border-line-soft bg-carbon p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="label-mono text-[9px] text-dim">Scalp map</p>
                      <span className="font-mono text-[9.5px] text-dim">
                        relative {BAND_META[band].label.toLowerCase()}
                      </span>
                    </div>
                    <EegTopomap
                      band={band}
                      bandPowers={sample.band_powers}
                      channels={sample.channels}
                    />
                  </div>

                  <div className="flex flex-col rounded-[4px] border border-line-soft bg-carbon p-4">
                    <div
                      className="flex flex-wrap gap-1.5"
                      role="group"
                      aria-label="Band to map"
                    >
                      {BAND_ORDER.map((option) => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => setBand(option)}
                          aria-pressed={band === option}
                          className={`h-7 rounded-[3px] border px-2 font-mono text-[9px] uppercase tracking-[0.1em] transition-colors ${
                            band === option
                              ? 'border-signal/60 bg-signal/10 text-signal-strong'
                              : 'border-line text-dim hover:text-fog'
                          }`}
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                    <p className="mt-3 text-[11px] leading-relaxed text-fog">
                      <span className="text-mist">{BAND_META[band].label}</span> (
                      {BAND_META[band].range}). {BAND_META[band].blurb}
                    </p>

                    <div className="mt-4 border-t border-line-soft pt-3">
                      <p className="label-mono text-[9px] text-dim">Global band shares</p>
                      <div className="mt-2.5 grid gap-2">
                        {shares.map((row) => {
                          const active = band === row.band
                          return (
                            <button
                              key={row.band}
                              type="button"
                              onClick={() => setBand(row.band)}
                              aria-pressed={active}
                              className="group grid grid-cols-[52px_1fr_44px] items-center gap-2 text-left"
                            >
                              <span
                                className={`font-mono text-[9.5px] uppercase tracking-[0.08em] ${
                                  active
                                    ? 'text-signal-strong'
                                    : 'text-dim group-hover:text-fog'
                                }`}
                              >
                                {row.band}
                              </span>
                              <span className="relative h-[5px] overflow-hidden rounded-[1px] bg-line-soft">
                                <span
                                  className={`absolute inset-y-0 left-0 rounded-[1px] transition-colors ${
                                    active
                                      ? 'bg-signal'
                                      : 'bg-steel/55 group-hover:bg-steel'
                                  }`}
                                  style={{ width: `${(row.share / maxShare) * 100}%` }}
                                />
                              </span>
                              <span className="text-right font-mono text-[9.5px] text-fog">
                                {(row.share * 100).toFixed(1)}%
                              </span>
                            </button>
                          )
                        })}
                      </div>
                      <p className="mt-3 text-[9.5px] leading-relaxed text-dim">
                        Mean share of 1-45 Hz power across 19 channels. Select a band to map
                        it.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="relative flex min-h-[430px] flex-col items-center justify-center px-6 py-12 text-center">
                <div
                  aria-hidden="true"
                  className="dot-field pointer-events-none absolute inset-0 opacity-25"
                />
                <div className="relative max-w-[38ch]">
                  <span className="mx-auto flex size-11 items-center justify-center rounded-full border border-line bg-carbon">
                    <Brain className="size-5 text-dim" strokeWidth={1.5} />
                  </span>
                  <p className="mt-4 text-[13px] font-medium text-fog">
                    Load a recording to inspect its waveform
                  </p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-dim">
                    A 10-second trace, a 19-electrode scalp map, and the band profile
                    appear here before anything is scored.
                  </p>
                </div>
              </div>
            )}

            {status === 'loading-sample' ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-carbon/85">
                <p className="label-mono animate-pulse text-[10px] text-fog motion-reduce:animate-none">
                  Loading subject recording
                </p>
                <div className="h-[2px] w-32 overflow-hidden bg-line">
                  <div className="h-full w-1/2 animate-pulse bg-signal motion-reduce:animate-none" />
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
            <p className="text-[10px] text-dim">
              Display: first 10 s at {sample ? sample.display_hz : 64} Hz
            </p>
            <p className="font-mono text-[10px] text-dim">
              Score: full recording at {sample ? sample.sampling_hz : 128} Hz
            </p>
          </div>
        </section>

        <aside className="flex flex-col gap-4 lg:col-span-5">
          <section className="rounded-[5px] border border-line bg-panel p-5">
            <h2 className="text-[13.5px] font-medium text-mist">Recording</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-dim">
              Pick a real subject from the open cohort. 19 electrodes at 128 Hz during a
              visual attention task.
            </p>

            <div className="mt-4 flex items-start gap-3 border-t border-line-soft pt-4">
              <Activity className="mt-0.5 size-4 shrink-0 text-signal" strokeWidth={1.5} />
              <p className="text-[11.5px] leading-relaxed text-fog">
                Each sample is one child's full recording, scored from {nFeatures}{' '}
                physiological features.
              </p>
            </div>
            <div className="mt-2.5 flex items-start gap-3">
              <ScanLine className="mt-0.5 size-4 shrink-0 text-steel" strokeWidth={1.5} />
              <p className="text-[11.5px] leading-relaxed text-fog">
                Recording length is excluded so the score reads the EEG, not how long the
                task took.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void analyze()}
              disabled={!sample || busy}
              className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[3px] bg-signal text-[14px] font-medium text-ink transition-colors hover:bg-signal-strong active:translate-y-px disabled:cursor-not-allowed disabled:bg-line disabled:text-dim"
            >
              {status === 'analyzing' ? 'Reading recording' : 'Analyze recording'}
              {status === 'analyzing' ? null : (
                <ArrowRight className="size-4" strokeWidth={1.75} />
              )}
            </button>
            <button
              type="button"
              onClick={clear}
              disabled={busy || !sample}
              className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-[3px] border border-line text-[12.5px] text-fog transition-colors hover:border-fog/40 hover:text-mist disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Eraser className="size-3.5" strokeWidth={1.6} />
              Clear recording
            </button>

            <div className="mt-5 border-t border-line pt-4">
              <p className="text-[11.5px] font-medium text-mist">
                No EEG headset? Load a cohort recording.
              </p>
              <p className="mt-1 text-[10px] leading-relaxed text-dim">
                Real recordings from Nasrabadi et al. (2020).
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void loadSample('adhd')}
                  disabled={busy}
                  className="h-9 rounded-[3px] border border-line px-2 font-mono text-[9px] uppercase tracking-[0.08em] text-fog transition-colors hover:border-signal/40 hover:text-signal-strong disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Load ADHD sample
                </button>
                <button
                  type="button"
                  onClick={() => void loadSample('control')}
                  disabled={busy}
                  className="h-9 rounded-[3px] border border-line px-2 font-mono text-[9px] uppercase tracking-[0.08em] text-fog transition-colors hover:border-steel/50 hover:text-steel disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Load control
                </button>
              </div>
            </div>
          </section>

          <section
            className="rounded-[5px] border border-line bg-panel"
            aria-live="polite"
          >
            <div className="flex h-11 items-center justify-between border-b border-line px-5">
              <h2 className="text-[12.5px] font-medium text-mist">Analysis</h2>
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-dim">
                {analysis ? modelLabel : 'Awaiting recording'}
              </span>
            </div>

            <div className="p-5">
              {status === 'analyzing' ? (
                <div className="grid gap-3">
                  <div className="h-2 w-24 animate-pulse rounded-sm bg-line motion-reduce:animate-none" />
                  <div className="h-12 w-40 animate-pulse rounded-sm bg-line motion-reduce:animate-none" />
                  <div className="h-2 w-full animate-pulse rounded-sm bg-line motion-reduce:animate-none" />
                  <div className="h-2 w-3/4 animate-pulse rounded-sm bg-line motion-reduce:animate-none" />
                  <p className="mt-2 font-mono text-[9.5px] uppercase tracking-[0.12em] text-dim">
                    Reading {nFeatures} features
                  </p>
                </div>
              ) : error ? (
                <div className="flex items-start gap-3">
                  <AlertTriangle
                    className="mt-0.5 size-4 shrink-0 text-signal"
                    strokeWidth={1.6}
                  />
                  <div>
                    <p className="text-[12.5px] font-medium text-mist">
                      Analysis unavailable
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-fog">{error}</p>
                    {sample ? (
                      <button
                        type="button"
                        onClick={() => void analyze()}
                        className="mt-3 h-8 rounded-[3px] border border-line px-3 text-[11px] text-mist hover:border-fog/40"
                      >
                        Retry
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : analysis ? (
                <div>
                  <p className="label-mono text-[9px] text-dim">Pattern probability</p>
                  <div className="mt-2 flex flex-wrap items-end gap-3">
                    <p
                      className={`font-mono text-[56px] leading-[0.9] tracking-[-0.05em] ${
                        adhdPattern ? 'text-signal' : 'text-steel'
                      }`}
                    >
                      {pct(analysis.probability)}
                    </p>
                    <span
                      className={`mb-1 inline-flex rounded-full border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] ${
                        adhdPattern
                          ? 'border-signal/40 bg-signal/10 text-signal-strong'
                          : 'border-steel/30 bg-steel/10 text-steel'
                      }`}
                    >
                      {adhdPattern ? 'ADHD pattern' : 'Typical pattern'}
                    </span>
                  </div>
                  <p className="mt-2 text-[10px] text-dim">
                    Decision threshold {pct(analysis.threshold, 0)}. A research output, not
                    a diagnosis.
                  </p>

                  <div className="mt-4 border-t border-line-soft pt-3">
                    <p className="label-mono text-[9px] text-dim">Largest push</p>
                    {topDriver ? (
                      <p className="mt-1.5 text-[13px] text-mist">
                        {eegGroupLabel(topDriver.group)}{' '}
                        <span
                          className={`font-mono text-[11px] ${
                            topDriver.prob_delta >= 0 ? 'text-signal' : 'text-steel'
                          }`}
                        >
                          {signedPts(topDriver.prob_delta)}
                        </span>
                      </p>
                    ) : (
                      <p className="mt-1.5 text-[13px] text-mist">
                        All groups within the neutral range
                      </p>
                    )}
                    <p className="mt-1 text-[10px] leading-relaxed text-dim">
                      Probability points against the model's average profile.
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-3 text-[10px] text-dim">
                    <span>
                      Subject {analysis.subject_id} /{' '}
                      {analysis.cohort_label === 'adhd' ? 'ADHD' : 'Control'} cohort
                    </span>
                    <span className="font-mono">
                      {analysis.measured_groups.length} groups /{' '}
                      {Object.keys(analysis.features).length} features
                    </span>
                  </div>
                </div>
              ) : (
                <div>
                  <p className="text-[12.5px] leading-relaxed text-fog">
                    Load a recording to generate a score.
                  </p>
                  <ul className="mt-4">
                    {['Pattern probability', 'Group attribution', 'Scalp map and band profile'].map(
                      (item) => (
                        <li
                          key={item}
                          className="flex items-center justify-between border-b border-line-soft py-2 text-[11px] text-dim last:border-0"
                        >
                          {item}
                          <span className="font-mono">--</span>
                        </li>
                      ),
                    )}
                  </ul>
                </div>
              )}
            </div>
          </section>
        </aside>
      </div>

      {analysis && sample ? (
        <div className="animate-rise">
          <div className="mt-4 grid gap-4 lg:grid-cols-12">
            <section className="rounded-[5px] border border-line bg-panel p-5 md:p-6 lg:col-span-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[13.5px] font-medium text-mist">Why this score</h2>
                <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-dim">
                  Group ablation
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-dim">
                Each row removes one feature group from this recording and re-scores it. The
                delta is the effect in probability points.
              </p>

              <div className="mt-6">
                <AttributionBars items={analysis.attribution} labels={EEG_GROUP_LABELS} />
              </div>

              <details className="mt-5 border-t border-line-soft pt-3">
                <summary className="cursor-pointer font-mono text-[9px] uppercase tracking-[0.14em] text-dim transition-colors hover:text-fog">
                  Technical values
                </summary>
                <div className="mt-3 grid gap-1.5">
                  {analysis.attribution.map((item) => (
                    <div
                      key={item.group}
                      className="flex items-baseline justify-between gap-3 font-mono text-[9.5px]"
                    >
                      <span className="text-dim">{eegGroupLabel(item.group)}</span>
                      <span className="text-fog">
                        {item.log_odds === null
                          ? 'ablation only'
                          : `${item.log_odds >= 0 ? '+' : ''}${item.log_odds.toFixed(2)} log-odds`}
                      </span>
                    </div>
                  ))}
                  <div className="mt-2 border-t border-line-soft pt-2 text-[9px] leading-relaxed text-dim">
                    Neutral-profile probability {pct(analysis.neutral_probability)}. The
                    threshold stays at {pct(analysis.threshold, 0)}.
                  </div>
                </div>
              </details>
            </section>

            <section className="rounded-[5px] border border-line bg-panel p-5 md:p-6 lg:col-span-7">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[13.5px] font-medium text-mist">Signal checks</h2>
                <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-dim">
                  Band power / 5 bands
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-dim">
                How the recording's energy is distributed across delta through gamma,
                globally and along the frontal-occipital axis.
              </p>
              <div className="mt-5">
                <EegSignalChecks sample={sample} />
              </div>
            </section>
          </div>

          <div className="mt-4">
            <EegReadout
              features={analysis.features}
              context={analysis.reference_context}
            />
          </div>

          <p className="mt-6 max-w-[92ch] text-[10.5px] leading-relaxed text-dim">
            Attribution replaces one feature group at a time with the model's average
            profile and re-scores the recording. Values are probability points, not
            clinical risk. The waveform and scalp map show the first 10 seconds at 64 Hz;
            the score is computed from each subject's full recording at 128 Hz (2-second
            epochs, 50 percent overlap). Recording length was excluded from the model
            because it differs by cohort in this dataset. Demo recordings are real subjects
            from the Nasrabadi et al. (2020) open cohort (CC BY 4.0).
          </p>
        </div>
      ) : null}
    </main>
  )
}
