import { useCallback, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Eraser,
  Gauge,
  PenLine,
} from 'lucide-react'
import type { AnalyzeResult, ModelCard, TracePoint } from '../lib/api'
import { api } from '../lib/api'
import { GROUP_META, pct, signedPts } from '../lib/features'
import { traceDurationMs } from '../lib/spiral'
import { SpiralCanvas, type LiveInfo } from '../components/SpiralCanvas'
import { AttributionBars } from '../components/AttributionBars'
import { SignalCharts } from '../components/SignalCharts'
import { FeatureReadout } from '../components/FeatureReadout'
import type { View } from '../components/Nav'

type Props = {
  card: ModelCard | null
  onNavigate: (view: View) => void
}

type Status = 'idle' | 'loading-sample' | 'analyzing'
type SampleMeta = { subject: string; label: 'pd' | 'control' }

const EMPTY_LIVE: LiveInfo = { count: 0, durationMs: 0, pen: false }

export function SpiralLab({ card, onNavigate }: Props) {
  const [points, setPoints] = useState<TracePoint[]>([])
  const [source, setSource] = useState<'user' | 'sample'>('user')
  const [playback, setPlayback] = useState<{ id: number; points: TracePoint[] } | null>(
    null,
  )
  const [live, setLive] = useState<LiveInfo>(EMPTY_LIVE)
  const [status, setStatus] = useState<Status>('idle')
  const [analysis, setAnalysis] = useState<AnalyzeResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sampleMeta, setSampleMeta] = useState<SampleMeta | null>(null)

  const requestId = useRef(0)
  const pendingSample = useRef<TracePoint[] | null>(null)

  const metrics = card ? card.metrics[card.model_name] : null
  const durationMs = live.durationMs || traceDurationMs(points)
  const count = live.count || points.length
  const canAnalyze = points.length >= 50 && durationMs >= 3000 && status === 'idle'

  const runAnalysis = useCallback(
    async (trace: TracePoint[], pressureAvailable: boolean) => {
      const id = requestId.current + 1
      requestId.current = id
      setStatus('analyzing')
      setError(null)
      setAnalysis(null)

      try {
        const result = await api.analyze(trace, pressureAvailable)
        if (requestId.current !== id) return
        setAnalysis(result)
      } catch (cause) {
        if (requestId.current !== id) return
        setError(cause instanceof Error ? cause.message : 'Analysis failed.')
      } finally {
        if (requestId.current === id) setStatus('idle')
      }
    },
    [],
  )

  const handleCommit = (next: TracePoint[]) => {
    requestId.current += 1
    setPoints(next)
    setSource('user')
    setPlayback(null)
    setAnalysis(null)
    setError(null)
    setSampleMeta(null)
    pendingSample.current = null
    setStatus('idle')
  }

  const handleLive = (info: LiveInfo) => {
    setLive(info)
  }

  const clear = () => {
    requestId.current += 1
    pendingSample.current = null
    setPoints([])
    setSource('user')
    setPlayback(null)
    setLive(EMPTY_LIVE)
    setAnalysis(null)
    setError(null)
    setSampleMeta(null)
    setStatus('idle')
  }

  const loadSample = async (label: 'pd' | 'control') => {
    const id = requestId.current + 1
    requestId.current = id
    setStatus('loading-sample')
    setError(null)
    setAnalysis(null)
    setPlayback(null)
    setPoints([])
    setSource('user')
    setSampleMeta(null)
    pendingSample.current = null

    try {
      const sample = await api.sample(label)
      if (requestId.current !== id) return
      const duration = traceDurationMs(sample.points)
      setPoints(sample.points)
      setSource('sample')
      setSampleMeta({ subject: sample.subject_id, label: sample.label })
      setLive({ count: sample.points.length, durationMs: duration, pen: false })
      pendingSample.current = sample.points
      setPlayback({ id: Date.now(), points: sample.points })
      setStatus('idle')
    } catch (cause) {
      if (requestId.current !== id) return
      setError(cause instanceof Error ? cause.message : 'Could not load a sample.')
      setStatus('idle')
    }
  }

  const handlePlaybackEnd = () => {
    const trace = pendingSample.current
    if (!trace) return
    pendingSample.current = null
    void runAnalysis(trace, true)
  }

  const analyze = () => {
    if (!canAnalyze) return
    void runAnalysis(points, source === 'sample' ? true : live.pen)
  }

  const busy = status === 'analyzing' || status === 'loading-sample'
  const topDriver = analysis?.attribution.find(
    (item) => item.measured && item.prob_delta !== 0,
  )
  const parkinsonian = analysis
    ? analysis.probability >= analysis.threshold
    : false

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
            <p className="label-mono text-signal">Motor screening</p>
            <h1 className="mt-3 text-[38px] leading-[1] tracking-[-0.04em] text-mist md:text-[52px]">
              Spiral Motor Lab
            </h1>
            <p className="mt-3 max-w-[62ch] text-sm leading-relaxed text-fog">
              Draw one Archimedean spiral. The model reads tremor, kinematics, geometry,
              pressure, and pauses, then reports how each group moved the score.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              'LOSO validated',
              `n = ${metrics ? metrics.n_subjects : '--'}`,
              'Logistic regression',
            ].map((chip) => (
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
        <section className="overflow-hidden rounded-[5px] border border-line bg-panel lg:col-span-7">
          <div className="flex h-11 items-center justify-between gap-4 border-b border-line px-4">
            <span className="label-mono text-[10px] text-fog">Trace pad</span>
            <div className="flex items-center gap-3 font-mono text-[10px] text-dim">
              <span>{count} pts</span>
              <span>{(durationMs / 1000).toFixed(1)}s</span>
              <span>{source === 'sample' ? 'Tablet' : live.pen ? 'Pen' : 'Mouse'}</span>
            </div>
          </div>

          <div className="relative aspect-square w-full overflow-hidden bg-carbon">
            <SpiralCanvas
              value={points}
              source={source}
              playback={playback}
              disabled={status === 'loading-sample'}
              onCommit={handleCommit}
              onLive={handleLive}
              onPlaybackEnd={handlePlaybackEnd}
              describedBy="spiral-instructions"
            />

            {points.length === 0 && live.count === 0 && status !== 'loading-sample' ? (
              <div className="pointer-events-none absolute inset-x-5 top-5 text-center">
                <p className="text-[12.5px] text-fog">
                  Start at the center dot. Trace outward.
                </p>
                <p className="label-mono mt-1.5 text-[9px] text-dim">
                  One stroke / 15-25 seconds
                </p>
              </div>
            ) : null}

            {status === 'loading-sample' ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-carbon/85">
                <p className="label-mono animate-pulse text-[10px] text-fog motion-reduce:animate-none">
                  Loading recorded subject
                </p>
                <div className="h-[2px] w-32 overflow-hidden bg-line">
                  <div className="h-full w-1/2 animate-pulse bg-signal motion-reduce:animate-none" />
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
            <div className="flex flex-wrap items-center gap-4 text-[10px] text-dim">
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="w-4 border-t border-dashed border-fog/60" />
                Reference path
              </span>
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="h-[2px] w-4 bg-signal" />
                Trace
              </span>
            </div>
            <p className="text-[10px] text-dim">Pressure needs a pen</p>
          </div>
        </section>

        <aside className="flex flex-col gap-4 lg:col-span-5">
          <section className="rounded-[5px] border border-line bg-panel p-5">
            <h2 className="text-[13.5px] font-medium text-mist">Capture</h2>
            <p id="spiral-instructions" className="mt-1 text-[11px] leading-relaxed text-dim">
              Press inside the pad and trace over the dashed spiral without lifting.
            </p>

            <div className="mt-4 flex items-start gap-3 border-t border-line-soft pt-4">
              <PenLine className="mt-0.5 size-4 shrink-0 text-signal" strokeWidth={1.5} />
              <p className="text-[11.5px] leading-relaxed text-fog">
                One continuous stroke, center outward. Aim for 15 to 25 seconds.
              </p>
            </div>
            <div className="mt-2.5 flex items-start gap-3">
              <Gauge className="mt-0.5 size-4 shrink-0 text-steel" strokeWidth={1.5} />
              <p className="text-[11.5px] leading-relaxed text-fog">
                A mouse cannot measure pressure, so that group is left neutral.
              </p>
            </div>

            <button
              type="button"
              onClick={analyze}
              disabled={!canAnalyze || busy}
              className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[3px] bg-signal text-[14px] font-medium text-ink transition-colors hover:bg-signal-strong active:translate-y-px disabled:cursor-not-allowed disabled:bg-line disabled:text-dim"
            >
              {status === 'analyzing' ? 'Reading trace' : 'Analyze trace'}
              {status === 'analyzing' ? null : <ArrowRight className="size-4" strokeWidth={1.75} />}
            </button>
            <button
              type="button"
              onClick={clear}
              disabled={busy || (points.length === 0 && live.count === 0)}
              className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-[3px] border border-line text-[12.5px] text-fog transition-colors hover:border-fog/40 hover:text-mist disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Eraser className="size-3.5" strokeWidth={1.6} />
              Clear trace
            </button>

            <div className="mt-5 border-t border-line pt-4">
              <p className="text-[11.5px] font-medium text-mist">
                No tablet? Load a recording.
              </p>
              <p className="mt-1 text-[10px] leading-relaxed text-dim">
                Real UCI subjects, not synthetic data.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void loadSample('pd')}
                  disabled={busy}
                  className="h-9 rounded-[3px] border border-line px-2 font-mono text-[9px] uppercase tracking-[0.08em] text-fog transition-colors hover:border-signal/40 hover:text-signal-strong disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Load PD sample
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
                {analysis ? 'Logistic regression' : 'Awaiting trace'}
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
                    Reading 32 features
                  </p>
                </div>
              ) : error ? (
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-signal" strokeWidth={1.6} />
                  <div>
                    <p className="text-[12.5px] font-medium text-mist">Analysis unavailable</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-fog">{error}</p>
                    {canAnalyze ? (
                      <button
                        type="button"
                        onClick={analyze}
                        className="mt-3 h-8 rounded-[3px] border border-line px-3 text-[11px] text-mist hover:border-fog/40"
                      >
                        Retry
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : analysis ? (
                <div>
                  <p className="label-mono text-[9px] text-dim">Risk score</p>
                  <div className="mt-2 flex flex-wrap items-end gap-3">
                    <p
                      className={`font-mono text-[56px] leading-[0.9] tracking-[-0.05em] ${
                        parkinsonian ? 'text-signal' : 'text-steel'
                      }`}
                    >
                      {pct(analysis.probability)}
                    </p>
                    <span
                      className={`mb-1 inline-flex rounded-full border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] ${
                        parkinsonian
                          ? 'border-signal/40 bg-signal/10 text-signal-strong'
                          : 'border-steel/30 bg-steel/10 text-steel'
                      }`}
                    >
                      {parkinsonian ? 'Parkinsonian pattern' : 'Typical pattern'}
                    </span>
                  </div>
                  <p className="mt-2 text-[10px] text-dim">
                    Decision threshold {pct(analysis.threshold, 0)}. A research output, not
                    clinical risk.
                  </p>

                  <div className="mt-4 border-t border-line-soft pt-3">
                    <p className="label-mono text-[9px] text-dim">Largest push</p>
                    {topDriver ? (
                      <p className="mt-1.5 text-[13px] text-mist">
                        {GROUP_META[topDriver.group].label}{' '}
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
                      {sampleMeta
                        ? `Subject ${sampleMeta.subject} / ${
                            sampleMeta.label === 'pd' ? 'Parkinsonian' : 'Control'
                          }`
                        : 'Live drawing'}
                    </span>
                    <span className="font-mono">
                      {analysis.pressure_measured ? 'pressure measured' : 'pressure neutral'}
                    </span>
                  </div>
                </div>
              ) : (
                <div>
                  <p className="text-[12.5px] leading-relaxed text-fog">
                    Draw a spiral or load a sample to generate a result.
                  </p>
                  <ul className="mt-4">
                    {['Risk score', 'Group attribution', 'Speed and spectrum'].map((item) => (
                      <li
                        key={item}
                        className="flex items-center justify-between border-b border-line-soft py-2 text-[11px] text-dim last:border-0"
                      >
                        {item}
                        <span className="font-mono">--</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        </aside>
      </div>

      {analysis ? (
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
                Each row removes one group from this trace and re-scores it. The delta is
                the effect in probability points.
              </p>

              <div className="mt-6">
                <AttributionBars items={analysis.attribution} />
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
                      <span className="text-dim">{GROUP_META[item.group].label}</span>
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
                  Welch PSD / 50 Hz
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-dim">
                The two views the model reads most directly: stroke speed and its
                oscillatory content.
              </p>
              <div className="mt-5">
                <SignalCharts signals={analysis.signals} features={analysis.features} />
              </div>
            </section>
          </div>

          <div className="mt-4">
            <FeatureReadout
              features={analysis.features}
              context={analysis.reference_context}
              measuredGroups={analysis.measured_groups}
            />
          </div>

          <p className="mt-6 max-w-[90ch] text-[10.5px] leading-relaxed text-dim">
            Attribution replaces one group at a time with the model's average profile and
            re-scores the trace. Values are probability points, not clinical risk. When the
            capture device has no pressure sensor, the pressure group is neutralised and
            reported as not measured. Demo samples are real recordings from the UCI
            Parkinson's spiral dataset.
          </p>
        </div>
      ) : null}
    </main>
  )
}
