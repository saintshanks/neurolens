import { useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { motion, useReducedMotion, useSpring } from 'motion/react'
import { Activity, ArrowDown, ArrowRight, ArrowUpRight, Waves } from 'lucide-react'
import type { EegModelCard, FeatureGroup, ModelCard } from '../lib/api'
import {
  GROUP_META,
  GROUP_ORDER,
  featureLabel,
  formatCoefficient,
  pct,
} from '../lib/features'
import { referenceSpiral } from '../lib/spiral'
import { CountUp } from '../components/CountUp'
import { HeroInstrument } from '../components/HeroInstrument'
import { MagneticButton } from '../components/MagneticButton'
import { LineMask, Reveal } from '../components/Reveal'
import { SpotlightCard } from '../components/SpotlightCard'
import { TracePreview } from '../components/TracePreview'
import type { View } from '../components/Nav'

type Props = {
  card: ModelCard | null
  eegCard: EegModelCard | null
  online: boolean | null
  onNavigate: (view: View) => void
  onMethod: () => void
}

const DEMO_TRACE = referenceSpiral(260).map((point, index) => ({
  x: point.x,
  y: point.y,
  t: index * 40,
}))

function HeadMap() {
  const electrodes = [
    { x: 58, y: 48, hot: true },
    { x: 102, y: 48, hot: true },
    { x: 48, y: 66, hot: false },
    { x: 112, y: 66, hot: false },
    { x: 80, y: 64, hot: false },
    { x: 52, y: 96, hot: false },
    { x: 108, y: 96, hot: false },
    { x: 80, y: 124, hot: false },
  ]

  return (
    <svg viewBox="0 0 160 160" className="h-full w-full" aria-hidden="true">
      <defs>
        <radialGradient id="eeg-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#e17c4b" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#e17c4b" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="80" cy="52" r="34" fill="url(#eeg-glow)" />
      <circle
        cx="80"
        cy="84"
        r="52"
        fill="none"
        stroke="rgba(233,238,240,0.16)"
        strokeWidth="1"
      />
      <circle
        cx="80"
        cy="84"
        r="40"
        fill="none"
        stroke="rgba(233,238,240,0.06)"
        strokeWidth="1"
        strokeDasharray="2 6"
      />
      <path
        d="M80 32 L74 22 L86 22 Z"
        fill="none"
        stroke="rgba(233,238,240,0.16)"
        strokeWidth="1"
      />
      <line
        x1="58"
        y1="48"
        x2="102"
        y2="48"
        stroke="rgba(225,124,75,0.5)"
        strokeWidth="1"
        strokeDasharray="3 4"
      />
      {electrodes.map((point, index) => (
        <g key={index}>
          <circle
            cx={point.x}
            cy={point.y}
            r="8"
            fill="rgba(127,155,166,0.04)"
            stroke="rgba(127,155,166,0.22)"
            strokeWidth="1"
          />
          <circle
            cx={point.x}
            cy={point.y}
            r={point.hot ? 2.6 : 1.8}
            fill={point.hot ? '#e17c4b' : '#7f9ba6'}
            opacity={point.hot ? 1 : 0.75}
            className="origin-center [transform-box:fill-box]"
            style={
              point.hot
                ? {
                    animation: `headmap-pulse 3.4s ease-in-out ${index * 0.5}s infinite`,
                  }
                : undefined
            }
          />
        </g>
      ))}
    </svg>
  )
}

function Metric({
  label,
  value,
  decimals = 0,
  suffix = '',
  hint,
}: {
  label: string
  value: number | null
  decimals?: number
  suffix?: string
  hint: string
}) {
  return (
    <div className="group px-1 py-7 transition-colors duration-500 hover:bg-white/[0.015] sm:px-6">
      <dt className="label-mono text-[9.5px] text-dim">{label}</dt>
      <dd className="mt-2 font-mono text-[30px] leading-none tracking-[-0.03em] text-mist">
        {value === null ? (
          '--'
        ) : (
          <CountUp value={value} decimals={decimals} suffix={suffix} />
        )}
      </dd>
      <dd className="mt-2 text-xs text-fog">{hint}</dd>
    </div>
  )
}

export function Home({ card, eegCard, online, onNavigate, onMethod }: Props) {
  const reduce = useReducedMotion()
  const [traceKey, setTraceKey] = useState(0)

  const metrics = card ? card.metrics[card.model_name] : null
  const eegMetrics = eegCard ? eegCard.metrics[eegCard.model_name] : null
  const coefficients = card?.importance?.logistic_coefficients ?? {}
  const eegDataset = eegCard?.dataset
  const eegFeatureCount = eegCard?.n_features ?? 45

  const tiltX = useSpring(0, { stiffness: 130, damping: 20 })
  const tiltY = useSpring(0, { stiffness: 130, damping: 20 })

  const handleTilt = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (reduce) return
    const rect = event.currentTarget.getBoundingClientRect()
    const px = (event.clientX - rect.left) / rect.width - 0.5
    const py = (event.clientY - rect.top) / rect.height - 0.5
    tiltY.set(px * 3.4)
    tiltX.set(py * -2.6)
  }

  const resetTilt = () => {
    tiltX.set(0)
    tiltY.set(0)
  }

  const topFeature = (group: FeatureGroup): string | null => {
    const names = card?.feature_groups?.[group] ?? []
    let best: string | null = null
    let magnitude = -1
    for (const name of names) {
      const weight = coefficients[name]
      if (typeof weight !== 'number') continue
      if (Math.abs(weight) > magnitude) {
        best = name
        magnitude = Math.abs(weight)
      }
    }
    return best
  }

  const maxGroupWeight = Math.max(
    ...GROUP_ORDER.map((group) => {
      const best = topFeature(group)
      return best ? Math.abs(coefficients[best] ?? 0) : 0
    }),
    0.001,
  )

  return (
    <main>
      <section className="relative overflow-hidden border-b border-line">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="animate-drift-a absolute -left-40 -top-56 size-[620px] rounded-full bg-[radial-gradient(circle,rgba(225,124,75,0.15),transparent_64%)] blur-3xl" />
          <div className="animate-drift-b absolute -right-32 top-8 size-[460px] rounded-full bg-[radial-gradient(circle,rgba(127,155,166,0.12),transparent_66%)] blur-3xl" />
          <div className="grid-field absolute inset-0 opacity-40 [mask-image:radial-gradient(78%_62%_at_50%_18%,black,transparent)]" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-signal/50 to-transparent" />
        </div>

        <div className="relative mx-auto max-w-[1320px] px-5 pb-14 pt-12 md:px-8 md:pb-20 md:pt-16">
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-6">
              <motion.div
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                className="inline-flex items-center gap-2.5 rounded-full border border-signal/25 bg-signal/[0.06] px-3 py-1.5"
              >
                <span aria-hidden="true" className="relative flex size-1.5 rounded-full text-signal">
                  <span className="relative size-1.5 rounded-full bg-signal" />
                </span>
                <span className="label-mono text-[9.5px] text-signal-strong">
                  NeuroAI Hackathon 2026
                </span>
                <span aria-hidden="true" className="h-3 w-px bg-line" />
                <span className="label-mono text-[9.5px] text-fog">Screening aid</span>
              </motion.div>

              <h1 className="mt-6 text-[46px] leading-[0.95] tracking-[-0.05em] text-mist md:text-[66px] xl:text-[74px]">
                <LineMask delay={0.05}>Screening you can</LineMask>
                <LineMask delay={0.16}>
                  <span className="text-signal">see through</span>
                  <span className="text-mist">.</span>
                </LineMask>
              </h1>

              <motion.span
                aria-hidden="true"
                className="mt-3 block h-px w-44 origin-left bg-gradient-to-r from-signal via-signal/50 to-transparent"
                initial={reduce ? false : { scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.9, delay: 0.85, ease: [0.16, 1, 0.3, 1] }}
              />

              <motion.p
                initial={reduce ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
                className="mt-6 max-w-[46ch] text-[16px] leading-relaxed text-fog md:text-[17px]"
              >
                NeuroLens reads motor and neural signals, then shows the features behind every
                score. A screening aid, not a diagnosis.
              </motion.p>

              <motion.div
                initial={reduce ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className="mt-8 flex flex-wrap items-center gap-3"
              >
                <MagneticButton
                  onClick={() => onNavigate('spiral')}
                  icon={<ArrowRight className="size-4" strokeWidth={1.75} />}
                >
                  Open the Spiral Lab
                </MagneticButton>
                <MagneticButton
                  variant="ghost"
                  onClick={onMethod}
                  icon={<ArrowDown className="size-4" strokeWidth={1.75} />}
                >
                  Read the method
                </MagneticButton>
              </motion.div>
            </div>

            <div className="lg:col-span-6">
              <motion.div
                onPointerMove={handleTilt}
                onPointerLeave={resetTilt}
                style={{ rotateX: tiltX, rotateY: tiltY, transformPerspective: 1400 }}
                className="relative will-change-transform"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-8 rounded-[32px] bg-[radial-gradient(circle_at_50%_40%,rgba(225,124,75,0.16),transparent_62%)] blur-2xl"
                />
                <div className="bezel relative">
                  <div className="bezel-core">
                    <HeroInstrument />
                  </div>
                </div>
              </motion.div>
              <p className="mt-3 flex items-center justify-between gap-4 text-[10px] text-dim">
                <span>Live UCI recording, scored by the local model.</span>
                <span className="label-mono text-[9px]">
                  {online === false ? 'API offline' : 'Not synthetic data'}
                </span>
              </p>
            </div>
          </div>
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-5 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 md:flex"
        >
          <span className="label-mono text-[8.5px] text-dim">Scroll</span>
          <span className="h-8 w-px bg-gradient-to-b from-signal/60 to-transparent" />
        </div>
      </section>

      <section className="border-b border-line">
        <div className="mx-auto max-w-[1320px] px-5 md:px-8">
          <dl className="grid divide-y divide-line border-b border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <Metric
              label="Spiral subjects"
              value={metrics ? metrics.n_subjects : null}
              hint="Leave-one-subject-out folds"
            />
            <Metric
              label="Spiral ROC AUC"
              value={metrics ? metrics.roc_auc : null}
              decimals={3}
              hint="Held-out subject predictions"
            />
            <Metric
              label="EEG ROC AUC"
              value={eegMetrics ? eegMetrics.roc_auc : null}
              decimals={3}
              hint={`${eegDataset ? eegDataset.subjects : 121} children, one open cohort`}
            />
          </dl>
        </div>
      </section>

      <section className="border-b border-line">
        <div className="mx-auto max-w-[1320px] px-5 py-20 md:px-8 md:py-28">
          <Reveal>
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <h2 className="max-w-[20ch] text-[34px] leading-[1.02] tracking-[-0.035em] text-mist md:text-[48px]">
                  Two labs. One standard of evidence.
                </h2>
                <p className="mt-4 max-w-[56ch] text-[15px] leading-relaxed text-fog">
                  Both modules follow the same contract: publish the validation, expose the
                  inputs, and never hide the uncertainty.
                </p>
              </div>
              <span className="label-mono hidden text-[9px] text-dim md:block">01 / 02</span>
            </div>
          </Reveal>

          <div className="mt-12 grid gap-4 lg:grid-cols-12">
            <Reveal className="lg:col-span-7" delay={0.05} blur>
              <SpotlightCard
                onClick={() => onNavigate('spiral')}
                onEnter={() => setTraceKey((key) => key + 1)}
                ariaLabel="Open the Spiral Motor Lab"
                className="min-h-[420px]"
              >
                <div className="relative flex min-h-[406px] flex-col justify-between p-6 md:p-8">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[radial-gradient(110%_90%_at_100%_100%,rgba(225,124,75,0.10),transparent_58%)]"
                  />

                  <div className="relative flex items-center justify-between gap-4">
                    <span className="label-mono text-[10px] text-dim">Spiral Motor Lab</span>
                    <span className="inline-flex items-center gap-2 font-mono text-[9.5px] uppercase tracking-[0.14em] text-positive">
                      <span aria-hidden="true" className="relative flex size-1.5 rounded-full text-positive">
                        <span className="relative size-1.5 rounded-full bg-positive" />
                      </span>
                      Model live
                    </span>
                  </div>

                  <div className="relative z-10 mt-14 max-w-[26rem]">
                    <h3 className="text-[32px] leading-[1.02] tracking-[-0.035em] text-mist md:text-[42px]">
                      Tremor lives in the line.
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-fog">
                      Trace one Archimedean spiral. Kinematics, tremor power, geometry, and
                      pauses are scored together, then explained group by group.
                    </p>
                    <div className="mt-5 flex flex-wrap gap-2">
                      {[
                        metrics ? `AUC ${metrics.roc_auc.toFixed(3)}` : 'AUC --',
                        metrics ? `n ${metrics.n_subjects}` : 'n --',
                        card ? `${card.n_features} features` : '32 features',
                      ].map((chip) => (
                        <span
                          key={chip}
                          className="rounded-full border border-line bg-ink/40 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-fog"
                        >
                          {chip}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="relative z-10 mt-8 flex items-end justify-between gap-6">
                    <p className="max-w-[30ch] font-mono text-[10px] leading-relaxed tracking-[0.12em] text-dim">
                      Tremor / kinematics / geometry / pressure / pauses
                    </p>
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-white/[0.03] text-fog transition-all duration-500 ease-out-expo group-hover:border-signal/40 group-hover:bg-signal group-hover:text-ink">
                      <ArrowUpRight className="size-4" strokeWidth={1.6} />
                    </span>
                  </div>

                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-24 bottom-0 hidden h-[320px] w-[320px] opacity-45 transition-opacity duration-700 group-hover:opacity-75 md:block"
                  >
                    <TracePreview
                      points={DEMO_TRACE}
                      animateKey={traceKey}
                      showReference
                      className="h-full w-full"
                    />
                  </div>
                </div>
              </SpotlightCard>
            </Reveal>

            <Reveal className="lg:col-span-5" delay={0.12} blur>
              <SpotlightCard
                onClick={() => onNavigate('eeg')}
                ariaLabel="Open the EEG Biomarker Lab"
                className="min-h-[420px]"
              >
                <div className="relative flex min-h-[406px] flex-col justify-between p-6 md:p-8">
                  <div className="relative flex items-center justify-between gap-4">
                    <span className="label-mono text-[10px] text-dim">EEG Biomarker Lab</span>
                    <span className="inline-flex items-center gap-2 font-mono text-[9.5px] uppercase tracking-[0.14em] text-positive">
                      <span aria-hidden="true" className="relative flex size-1.5 rounded-full text-positive">
                        <span className="relative size-1.5 rounded-full bg-positive" />
                      </span>
                      Model live
                    </span>
                  </div>

                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-6 top-12 h-[210px] w-[210px] opacity-80 transition-transform duration-700 ease-out-expo group-hover:scale-105"
                  >
                    <HeadMap />
                  </div>

                  <div className="relative z-10 mt-20 max-w-[21rem]">
                    <h3 className="text-[32px] leading-[1.02] tracking-[-0.035em] text-mist md:text-[38px]">
                      Brainwaves, made measurable.
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-fog">
                      Load a real subject's 19-channel recording. Band power, theta/beta
                      ratio, and alpha asymmetry are scored together, with recording length
                      audited and excluded.
                    </p>
                    <div className="mt-5 flex flex-wrap gap-2">
                      {[
                        eegMetrics ? `AUC ${eegMetrics.roc_auc.toFixed(3)}` : 'AUC --',
                        eegDataset ? `n ${eegDataset.subjects}` : 'n 121',
                        `${eegFeatureCount} features`,
                      ].map((chip) => (
                        <span
                          key={chip}
                          className="rounded-full border border-line bg-ink/40 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-fog"
                        >
                          {chip}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="relative z-10 mt-8 flex items-end justify-between gap-6">
                    <p className="max-w-[26ch] font-mono text-[10px] leading-relaxed tracking-[0.12em] text-dim">
                      Band power / theta-beta / asymmetry / entropy
                    </p>
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-white/[0.03] text-fog transition-all duration-500 ease-out-expo group-hover:border-signal/40 group-hover:bg-signal group-hover:text-ink">
                      <ArrowUpRight className="size-4" strokeWidth={1.6} />
                    </span>
                  </div>
                </div>
              </SpotlightCard>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="border-b border-line">
        <div className="mx-auto max-w-[1320px] px-5 py-20 md:px-8 md:py-28">
          <Reveal>
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <h2 className="max-w-[24ch] text-[34px] leading-[1.02] tracking-[-0.035em] text-mist md:text-[48px]">
                  The score has to show its work.
                </h2>
                <p className="mt-4 max-w-[62ch] text-[15px] leading-relaxed text-fog">
                  The Spiral Lab reads thirty-two features in five groups; the EEG Lab reads
                  forty-five in five biomarker families. Every result can be ablated by group,
                  so the interface reports which physiology moved the probability and by how
                  much.
                </p>
              </div>
              <span className="hidden items-center gap-2 font-mono text-[9px] uppercase tracking-[0.14em] text-dim md:inline-flex">
                <Activity className="size-3.5 text-signal" strokeWidth={1.5} />
                Ablation on every score
              </span>
            </div>
          </Reveal>

          <div className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-5">
            {GROUP_ORDER.map((group, index) => {
              const best = topFeature(group)
              const weight = best ? coefficients[best] : undefined
              const magnitude = Math.abs(weight ?? 0)
              return (
                <Reveal key={group} delay={index * 0.05}>
                  <div className="group relative border-t border-line pt-5 transition-colors duration-500 hover:border-signal/35">
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-mist">
                        {GROUP_META[group].label}
                      </h3>
                      <span className="font-mono text-[10px] text-dim">
                        {typeof weight === 'number' ? `w ${formatCoefficient(weight)}` : 'w --'}
                      </span>
                    </div>
                    <p className="mt-3 min-h-[4.25rem] text-sm leading-relaxed text-fog">
                      {GROUP_META[group].blurb}
                    </p>

                    <div className="mt-5 h-[2px] w-full overflow-hidden bg-line/70">
                      <div
                        aria-hidden="true"
                        className="bar-fill h-full bg-signal/80"
                        style={
                          {
                            '--bar': magnitude / maxGroupWeight,
                            animationDelay: `${0.15 + index * 0.06}s`,
                          } as CSSProperties
                        }
                      />
                    </div>

                    <div className="mt-4 border-t border-line-soft pt-3">
                      <p className="text-[11.5px] text-mist">
                        {best ? featureLabel(best) : 'Feature weights unavailable'}
                      </p>
                      <p className="mt-1 font-mono text-[9.5px] uppercase tracking-[0.12em] text-dim">
                        Largest weight in group
                      </p>
                    </div>
                  </div>
                </Reveal>
              )
            })}
          </div>
          <p className="mt-10 max-w-[70ch] text-[11px] leading-relaxed text-dim">
            Weights are descriptive, not causal. Each value is multiplied by that person's
            standardised feature, so the same weight can move two people differently.
          </p>
        </div>
      </section>

      <section id="method" className="scroll-mt-24 border-b border-line bg-carbon">
        <div className="mx-auto max-w-[1320px] px-5 py-20 md:px-8 md:py-28">
          <div className="grid gap-14 lg:grid-cols-12">
            <div className="self-start lg:col-span-5 lg:sticky lg:top-28">
              <Reveal>
                <h2 className="max-w-[18ch] text-[34px] leading-[1.04] tracking-[-0.035em] text-mist md:text-[46px]">
                  Built for scrutiny, not for certainty.
                </h2>
                <p className="mt-5 max-w-[46ch] text-[15px] leading-relaxed text-fog">
                  Validation uses leave-one-subject-out cross-validation. Every prediction
                  comes from a model that never saw that person's recording.
                </p>
              </Reveal>

              <Reveal delay={0.08}>
                <p className="mt-8 label-mono text-[9px] text-dim">
                  Spiral Lab / leave-one-subject-out
                </p>
                <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-line bg-line">
                  <div className="bg-panel p-4 md:p-5">
                    <p className="font-mono text-[22px] leading-none tracking-[-0.03em] text-mist">
                      {metrics ? (
                        <CountUp value={metrics.roc_auc} decimals={3} />
                      ) : (
                        '--'
                      )}
                    </p>
                    <p className="label-mono mt-2 text-[9px] text-dim">ROC AUC</p>
                  </div>
                  <div className="bg-panel p-4 md:p-5">
                    <p className="font-mono text-[22px] leading-none tracking-[-0.03em] text-mist">
                      {metrics ? (
                        <CountUp
                          value={metrics.sensitivity * 100}
                          decimals={1}
                          suffix="%"
                        />
                      ) : (
                        '--'
                      )}
                    </p>
                    <p className="label-mono mt-2 text-[9px] text-dim">Sensitivity</p>
                  </div>
                  <div className="bg-panel p-4 md:p-5">
                    <p className="font-mono text-[22px] leading-none tracking-[-0.03em] text-mist">
                      {metrics ? (
                        <CountUp
                          value={metrics.specificity * 100}
                          decimals={1}
                          suffix="%"
                        />
                      ) : (
                        '--'
                      )}
                    </p>
                    <p className="label-mono mt-2 text-[9px] text-dim">Specificity</p>
                  </div>
                  <div className="bg-panel p-4 md:p-5">
                    <p className="font-mono text-[22px] leading-none tracking-[-0.03em] text-mist">
                      {metrics ? (
                        <CountUp
                          value={metrics.balanced_accuracy * 100}
                          decimals={1}
                          suffix="%"
                        />
                      ) : (
                        '--'
                      )}
                    </p>
                    <p className="label-mono mt-2 text-[9px] text-dim">Balanced accuracy</p>
                  </div>
                </div>
              </Reveal>
            </div>

            <Reveal className="lg:col-span-7" delay={0.08}>
              <dl className="border-t border-line">
                {[
                  {
                    term: 'Cohort',
                    detail: `${
                      metrics ? metrics.n_pd : '61'
                    } Parkinsonian and ${
                      metrics ? metrics.n_control : '15'
                    } control recordings. Small, imbalanced, and not a clinical population.`,
                  },
                  {
                    term: 'EEG cohort',
                    detail: `${eegDataset ? eegDataset.subjects : 121} children (${
                      eegDataset ? eegDataset.adhd : 61
                    } ADHD, ${eegDataset ? eegDataset.control : 60} control), 19 channels at 128 Hz, ages 7-12, from one open dataset (Nasrabadi et al., 2020).`,
                  },
                  {
                    term: 'Protocol',
                    detail:
                      'A graphics-tablet spiral protocol for the motor cohort and a visual-attention task for the EEG cohort. Cross-device drift is unmeasured.',
                  },
                  {
                    term: 'EEG module',
                    detail: `Live. Logistic regression on ${eegFeatureCount} physiological features, validated leave-one-subject-out: AUC ${
                      eegMetrics ? eegMetrics.roc_auc.toFixed(3) : '0.681'
                    }, balanced accuracy ${
                      eegMetrics ? pct(eegMetrics.balanced_accuracy) : '67.8%'
                    }. Recording-length features are excluded because they lifted AUC to 0.772.`,
                  },
                  {
                    term: 'Use',
                    detail:
                      'A screening signal for research. No output should guide care or replace a clinician.',
                  },
                ].map((row, index) => (
                  <motion.div
                    key={row.term}
                    initial={reduce ? false : { opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={{
                      duration: 0.65,
                      delay: index * 0.05,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="group grid gap-2 border-b border-line py-5 transition-colors duration-500 hover:border-signal/25 sm:grid-cols-12 sm:gap-6"
                  >
                    <dt className="label-mono text-[9.5px] text-dim sm:col-span-3">
                      <span className="mr-2 text-dim/70">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      {row.term}
                    </dt>
                    <dd className="text-sm leading-relaxed text-fog sm:col-span-9">
                      {row.detail}
                    </dd>
                  </motion.div>
                ))}
              </dl>
              <p className="mt-6 max-w-[64ch] text-[11px] leading-relaxed text-dim">
                {card?.disclaimer ??
                  'Research screening aid only. Not a medical device and not a diagnosis.'}
              </p>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden border-b border-line">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute left-1/2 top-1/2 h-[420px] w-[820px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(225,124,75,0.12),transparent_65%)] blur-3xl" />
          <div className="grid-field absolute inset-0 opacity-25 [mask-image:radial-gradient(60%_70%_at_50%_50%,black,transparent)]" />
        </div>

        <div className="relative mx-auto max-w-[1320px] px-5 py-20 text-center md:px-8 md:py-28">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1">
              <Waves className="size-3 text-signal" strokeWidth={1.5} />
              <span className="label-mono text-[9px] text-fog">Two signals, one lens</span>
            </span>
            <h2 className="mx-auto mt-6 max-w-[22ch] text-[36px] leading-[1] tracking-[-0.04em] text-mist md:text-[56px]">
              Put a signal under the lens.
            </h2>
            <p className="mx-auto mt-4 max-w-[52ch] text-[15px] leading-relaxed text-fog">
              Load a real recording and inspect the evidence yourself. Every score exposes its
              groups, its reference cohort, and its limits.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <MagneticButton
                onClick={() => onNavigate('eeg')}
                icon={<ArrowRight className="size-4" strokeWidth={1.75} />}
              >
                Open the EEG Lab
              </MagneticButton>
              <MagneticButton
                variant="ghost"
                onClick={onMethod}
                icon={<ArrowDown className="size-4" strokeWidth={1.75} />}
              >
                Review the method
              </MagneticButton>
            </div>
          </Reveal>
        </div>
      </section>
    </main>
  )
}
