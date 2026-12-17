import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { api, type AnalyzeResult, type SpiralSample } from '../lib/api'
import { GROUP_META, pct, signedPts } from '../lib/features'
import { CountUp } from './CountUp'
import { TracePreview } from './TracePreview'

type State =
  | { phase: 'loading' }
  | { phase: 'ready'; sample: SpiralSample; result: AnalyzeResult }
  | { phase: 'error'; message: string }

function Equalizer() {
  return (
    <span aria-hidden="true" className="flex h-3 items-end gap-[3px]">
      {[0, 1, 2, 3].map((index) => (
        <span
          key={index}
          className="w-[2px] origin-bottom rounded-full bg-signal/70"
          style={{
            height: '100%',
            animation: `eq ${1.1 + index * 0.22}s ease-in-out ${index * 0.12}s infinite`,
          }}
        />
      ))}
    </span>
  )
}

export function HeroInstrument() {
  const [state, setState] = useState<State>({ phase: 'loading' })
  const reduce = useReducedMotion()

  useEffect(() => {
    const controller = new AbortController()

    const load = async () => {
      try {
        const sample = await api.sample('pd')
        if (controller.signal.aborted) return
        const result = await api.analyze(sample.points, true)
        if (controller.signal.aborted) return
        setState({ phase: 'ready', sample, result })
      } catch (error) {
        if (controller.signal.aborted) return
        setState({
          phase: 'error',
          message: error instanceof Error ? error.message : 'Unable to load a sample.',
        })
      }
    }

    void load()
    return () => controller.abort()
  }, [])

  const ready = state.phase === 'ready' ? state : null
  const drivers = ready
    ? ready.result.attribution.filter((item) => item.measured).slice(0, 2)
    : []
  const parkinsonian = ready ? ready.result.probability >= ready.result.threshold : false

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.15 }}
      className="relative overflow-hidden rounded-[12px] border border-line bg-panel"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px bg-gradient-to-r from-transparent via-signal/40 to-transparent"
      />

      <div className="flex h-11 items-center justify-between border-b border-line px-4">
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="relative flex size-1.5 rounded-full text-signal">
            <span className="relative size-1.5 rounded-full bg-signal" />
          </span>
          <span className="label-mono text-[10px] text-fog">Live sample</span>
        </span>
        <span className="flex items-center gap-3">
          <Equalizer />
          <span className="label-mono text-[10px] text-dim">Static spiral / UCI</span>
        </span>
      </div>

      <div className="relative h-[clamp(300px,42vh,420px)] w-full overflow-hidden bg-carbon">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_70%_at_50%_45%,rgba(225,124,75,0.055),transparent_70%)]"
        />
        {ready ? (
          <TracePreview
            points={ready.sample.points}
            animateKey={1}
            className="absolute inset-0 h-full w-full"
            label={`Recorded spiral trajectory for subject ${ready.sample.subject_id}`}
          />
        ) : null}

        {state.phase === 'loading' ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
            <div className="size-28 animate-[spin_9s_linear_infinite] rounded-full border border-dashed border-line motion-reduce:animate-none" />
            <p className="label-mono animate-pulse text-[10px] text-dim motion-reduce:animate-none">
              Reading sample
            </p>
          </div>
        ) : null}

        {state.phase === 'error' ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-8 text-center">
            <p className="text-sm font-medium text-mist">Backend unreachable</p>
            <p className="max-w-[34ch] text-xs leading-relaxed text-fog">
              Start the analysis API on port 8000 and reload this page.
            </p>
            <code className="rounded-[4px] border border-line bg-ink px-2 py-1 font-mono text-[10px] text-signal">
              uvicorn backend.app.main:app
            </code>
          </div>
        ) : null}

        {ready ? (
          <div
            aria-hidden="true"
            className="animate-sweep pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-transparent via-signal/[0.07] to-transparent"
          />
        ) : null}

        <span aria-hidden="true" className="corner-bracket left-3 top-3 border-l border-t" />
        <span aria-hidden="true" className="corner-bracket right-3 top-3 border-r border-t" />
        <span aria-hidden="true" className="corner-bracket bottom-3 left-3 border-b border-l" />
        <span aria-hidden="true" className="corner-bracket bottom-3 right-3 border-b border-r" />
      </div>

      <div className="border-t border-line p-4 md:p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="label-mono text-[9.5px] text-dim">Risk score</p>
            <p
              className={`mt-1 font-mono text-[44px] leading-none tracking-[-0.04em] ${
                ready ? (parkinsonian ? 'text-signal' : 'text-steel') : 'text-dim'
              }`}
            >
              {ready ? (
                <CountUp
                  value={ready.result.probability * 100}
                  decimals={1}
                  suffix="%"
                />
              ) : (
                '--'
              )}
            </p>
          </div>
          <div className="pt-1 text-right">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.14em] ${
                ready
                  ? parkinsonian
                    ? 'border-signal/40 bg-signal/10 text-signal-strong'
                    : 'border-steel/30 bg-steel/10 text-steel'
                  : 'border-line text-dim'
              }`}
            >
              {ready ? (parkinsonian ? 'Parkinsonian pattern' : 'Typical pattern') : 'Awaiting'}
            </span>
            <p className="mt-2 text-[10.5px] text-dim">
              threshold {ready ? pct(ready.result.threshold, 0) : '50%'}
            </p>
          </div>
        </div>

        <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-line/70">
          <motion.div
            aria-hidden="true"
            className={`h-full origin-left rounded-full ${
              parkinsonian ? 'bg-signal' : 'bg-steel'
            }`}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: ready ? ready.result.probability : 0 }}
            transition={{ duration: reduce ? 0 : 1.1, ease: [0.16, 1, 0.3, 1] }}
          />
        </div>

        <div className="mt-4 border-t border-line-soft pt-3">
          {ready ? (
            <div className="grid gap-1.5">
              {drivers.map((driver) => (
                <div key={driver.group} className="flex items-baseline justify-between gap-3">
                  <span className="text-xs text-fog">{GROUP_META[driver.group].label}</span>
                  <span
                    className={`font-mono text-[11px] ${
                      driver.prob_delta >= 0 ? 'text-signal' : 'text-steel'
                    }`}
                  >
                    {signedPts(driver.prob_delta)}
                  </span>
                </div>
              ))}
              <p className="mt-1 text-[10px] leading-relaxed text-dim">
                Subject {ready.sample.subject_id} · probability points vs. the model average
              </p>
            </div>
          ) : (
            <div className="grid gap-2">
              <div className="h-3 w-1/2 animate-pulse rounded-sm bg-line motion-reduce:animate-none" />
              <div className="h-3 w-2/3 animate-pulse rounded-sm bg-line motion-reduce:animate-none" />
              <p className="text-[10px] text-dim">Attribution loads with the sample.</p>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  )
}
