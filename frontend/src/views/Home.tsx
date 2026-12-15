import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowDown, ArrowRight, ArrowUpRight } from 'lucide-react'
import type { EegModelCard, FeatureGroup, ModelCard } from '../lib/api'
import {
  GROUP_META,
  GROUP_ORDER,
  featureLabel,
  formatCoefficient,
  pct,
} from '../lib/features'
import { HeroInstrument } from '../components/HeroInstrument'
import { TracePreview } from '../components/TracePreview'
import type { View } from '../components/Nav'

type Props = {
  card: ModelCard | null
  eegCard: EegModelCard | null
  online: boolean | null
  onNavigate: (view: View) => void
  onMethod: () => void
}

function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode
  delay?: number
  className?: string
}) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.65, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

function HeadMap() {
  const electrodes = [
    { x: 58, y: 48 },
    { x: 102, y: 48 },
    { x: 48, y: 66 },
    { x: 112, y: 66 },
    { x: 80, y: 64 },
    { x: 52, y: 96 },
    { x: 108, y: 96 },
    { x: 80, y: 124 },
  ]
  return (
    <svg viewBox="0 0 160 160" className="h-full w-full" aria-hidden="true">
      <circle
        cx="80"
        cy="84"
        r="52"
        fill="none"
        stroke="rgba(233,238,240,0.18)"
        strokeWidth="1"
      />
      <path
        d="M80 32 L74 22 L86 22 Z"
        fill="none"
        stroke="rgba(233,238,240,0.18)"
        strokeWidth="1"
      />
      <line
        x1="58"
        y1="48"
        x2="102"
        y2="48"
        stroke="rgba(225,124,75,0.55)"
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
            r={index < 2 ? 2.4 : 1.8}
            fill={index < 2 ? '#e17c4b' : '#7f9ba6'}
            opacity={index < 2 ? 1 : 0.75}
          />
        </g>
      ))}
    </svg>
  )
}

export function Home({ card, eegCard, online, onNavigate, onMethod }: Props) {
  const reduce = useReducedMotion()
  const metrics = card ? card.metrics[card.model_name] : null
  const eegMetrics = eegCard ? eegCard.metrics[eegCard.model_name] : null
  const coefficients = card?.importance?.logistic_coefficients ?? {}
  const eegDataset = eegCard?.dataset
  const eegFeatureCount = eegCard?.n_features ?? 45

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

  const heroText = [
    { element: 'eyebrow', delay: 0 },
    { element: 'headline', delay: 0.08 },
    { element: 'body', delay: 0.16 },
    { element: 'actions', delay: 0.24 },
  ]

  return (
    <main>
      <section className="relative overflow-hidden border-b border-line">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(80%_60%_at_20%_0%,rgba(225,124,75,0.06),transparent_70%)]"
        />
        <div className="relative mx-auto max-w-[1320px] px-5 pb-14 pt-14 md:px-8 md:pb-20 md:pt-20">
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-6">
              {heroText.map(({ element, delay }) => {
                if (element === 'eyebrow') {
                  return (
                    <motion.p
                      key={element}
                      initial={reduce ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.5, delay, ease: [0.16, 1, 0.3, 1] }}
                      className="label-mono text-signal"
                    >
                      NeuroAI Hackathon 2026
                    </motion.p>
                  )
                }
                if (element === 'headline') {
                  return (
                    <motion.h1
                      key={element}
                      initial={reduce ? false : { opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.65, delay, ease: [0.16, 1, 0.3, 1] }}
                      className="mt-5 text-balance text-[46px] leading-[0.98] tracking-[-0.045em] text-mist md:text-[64px] xl:text-[70px]"
                    >
                      Screening you can <span className="text-signal">see through</span>.
                    </motion.h1>
                  )
                }
                if (element === 'body') {
                  return (
                    <motion.p
                      key={element}
                      initial={reduce ? false : { opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.65, delay, ease: [0.16, 1, 0.3, 1] }}
                      className="mt-6 max-w-[46ch] text-[16px] leading-relaxed text-fog md:text-[17px]"
                    >
                      NeuroLens reads motor and neural biosignals, then shows the features
                      behind every score. A screening aid, not a diagnosis.
                    </motion.p>
                  )
                }
                return (
                  <motion.div
                    key={element}
                    initial={reduce ? false : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] }}
                    className="mt-8 flex flex-wrap items-center gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onNavigate('spiral')}
                      className="inline-flex h-12 items-center gap-2 rounded-[3px] bg-signal px-5 text-[14.5px] font-medium text-ink transition-colors hover:bg-signal-strong active:translate-y-px"
                    >
                      Open the Spiral Lab
                      <ArrowRight className="size-4" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={onMethod}
                      className="inline-flex h-12 items-center gap-2 rounded-[3px] border border-line px-5 text-[14.5px] font-medium text-mist transition-colors hover:border-fog/45 hover:bg-white/[0.03] active:translate-y-px"
                    >
                      Read the method
                      <ArrowDown className="size-4 text-fog" strokeWidth={1.75} />
                    </button>
                  </motion.div>
                )
              })}
            </div>

            <div className="lg:col-span-6">
              <HeroInstrument />
              <p className="mt-3 flex items-center justify-between gap-4 text-[10px] text-dim">
                <span>Live UCI recording, scored by the local model.</span>
                <span className="label-mono text-[9px]">
                  {online === false ? 'API offline' : 'Not synthetic data'}
                </span>
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-line">
        <div className="mx-auto max-w-[1320px] px-5 md:px-8">
          <dl className="grid divide-y divide-line border-b border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="px-1 py-7 sm:px-6">
              <dt className="label-mono text-[9.5px] text-dim">Spiral subjects</dt>
              <dd className="mt-2 font-mono text-[30px] leading-none tracking-[-0.03em] text-mist">
                {metrics ? metrics.n_subjects : '--'}
              </dd>
              <dd className="mt-2 text-xs text-fog">Leave-one-subject-out folds</dd>
            </div>
            <div className="px-1 py-7 sm:px-6">
              <dt className="label-mono text-[9.5px] text-dim">Spiral ROC AUC</dt>
              <dd className="mt-2 font-mono text-[30px] leading-none tracking-[-0.03em] text-mist">
                {metrics ? metrics.roc_auc.toFixed(3) : '--'}
              </dd>
              <dd className="mt-2 text-xs text-fog">Held-out subject predictions</dd>
            </div>
            <div className="px-1 py-7 sm:px-6">
              <dt className="label-mono text-[9.5px] text-dim">Live labs</dt>
              <dd className="mt-2 font-mono text-[30px] leading-none tracking-[-0.03em] text-mist">
                02
              </dd>
              <dd className="mt-2 text-xs text-fog">
                {card ? card.n_features : '--'} motor &middot; {eegFeatureCount} EEG features
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="border-b border-line">
        <div className="mx-auto max-w-[1320px] px-5 py-20 md:px-8 md:py-28">
          <Reveal>
            <h2 className="max-w-[20ch] text-[34px] leading-[1.02] tracking-[-0.035em] text-mist md:text-[46px]">
              Two labs. One standard of evidence.
            </h2>
            <p className="mt-4 max-w-[56ch] text-[15px] leading-relaxed text-fog">
              Both modules follow the same contract: publish the validation, expose the
              inputs, and never hide the uncertainty.
            </p>
          </Reveal>

          <div className="mt-12 grid gap-4 lg:grid-cols-12">
            <Reveal className="lg:col-span-7" delay={0.05}>
              <button
                type="button"
                onClick={() => onNavigate('spiral')}
                className="group relative flex h-full min-h-[380px] w-full flex-col justify-between overflow-hidden rounded-[5px] border border-line bg-panel p-6 text-left transition-colors hover:border-fog/40 md:p-8"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[radial-gradient(110%_90%_at_100%_100%,rgba(225,124,75,0.10),transparent_58%)]"
                />
                <div className="relative flex items-center justify-between gap-4">
                  <span className="label-mono text-[10px] text-dim">Spiral Motor Lab</span>
                  <span className="inline-flex items-center gap-2 font-mono text-[9.5px] uppercase tracking-[0.14em] text-positive">
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-positive" />
                    Model live
                  </span>
                </div>

                <div className="relative z-10 mt-16 max-w-[29rem]">
                  <h3 className="text-[30px] leading-[1.02] tracking-[-0.035em] text-mist md:text-[38px]">
                    Tremor lives in the line.
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-fog">
                    Trace one Archimedean spiral. Kinematics, tremor power, geometry, and
                    pauses are scored together, then explained group by group.
                  </p>
                </div>

                <div className="relative z-10 mt-8 flex items-end justify-between gap-6">
                  <p className="max-w-[30ch] font-mono text-[10px] leading-relaxed tracking-[0.12em] text-dim">
                    Tremor / kinematics / geometry / pressure / pauses
                  </p>
                  <ArrowUpRight
                    className="size-5 shrink-0 text-fog transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                    strokeWidth={1.5}
                  />
                </div>

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-16 bottom-6 hidden h-[310px] w-[310px] opacity-40 md:block"
                >
                  <TracePreview points={[]} showReference className="h-full w-full" />
                </div>
              </button>
            </Reveal>

            <Reveal className="lg:col-span-5" delay={0.12}>
              <button
                type="button"
                onClick={() => onNavigate('eeg')}
                className="group relative flex h-full min-h-[380px] w-full flex-col justify-between overflow-hidden rounded-[5px] border border-line bg-carbon p-6 text-left transition-colors hover:border-fog/40 md:p-8"
              >
                <div className="relative flex items-center justify-between gap-4">
                  <span className="label-mono text-[10px] text-dim">EEG Biomarker Lab</span>
                  <span className="inline-flex items-center gap-2 font-mono text-[9.5px] uppercase tracking-[0.14em] text-positive">
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-positive" />
                    Model live
                  </span>
                </div>

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-4 top-14 h-[190px] w-[190px] opacity-80"
                >
                  <HeadMap />
                </div>

                <div className="relative z-10 mt-20 max-w-[21rem]">
                  <h3 className="text-[30px] leading-[1.02] tracking-[-0.035em] text-mist md:text-[36px]">
                    Brainwaves, made measurable.
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-fog">
                    Load a real subject's 19-channel recording. Band power, theta/beta
                    ratio, and alpha asymmetry are scored together, with recording length
                    audited and excluded.
                  </p>
                </div>

                <div className="relative z-10 mt-8 flex items-end justify-between gap-6">
                  <p className="max-w-[26ch] font-mono text-[10px] leading-relaxed tracking-[0.12em] text-dim">
                    Band power / theta-beta / asymmetry / entropy
                  </p>
                  <ArrowUpRight
                    className="size-5 shrink-0 text-fog transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                    strokeWidth={1.5}
                  />
                </div>
              </button>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="border-b border-line">
        <div className="mx-auto max-w-[1320px] px-5 py-20 md:px-8 md:py-28">
          <Reveal>
            <p className="label-mono text-signal">Model inputs</p>
            <h2 className="mt-4 max-w-[24ch] text-[34px] leading-[1.02] tracking-[-0.035em] text-mist md:text-[46px]">
              The score has to show its work.
            </h2>
            <p className="mt-4 max-w-[62ch] text-[15px] leading-relaxed text-fog">
              The Spiral Lab reads thirty-two features in five groups; the EEG Lab reads
              forty-five in five biomarker families. Every result can be ablated by group,
              so the interface reports which physiology moved the probability and by how
              much.
            </p>
          </Reveal>

          <div className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-5">
            {GROUP_ORDER.map((group, index) => {
              const best = topFeature(group)
              const weight = best ? coefficients[best] : undefined
              return (
                <Reveal key={group} delay={index * 0.04}>
                  <div className="border-t border-line pt-5">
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
                    <div className="mt-6 border-t border-line-soft pt-3">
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
            <Reveal className="lg:col-span-5">
              <h2 className="max-w-[18ch] text-[34px] leading-[1.04] tracking-[-0.035em] text-mist md:text-[44px]">
                Built for scrutiny, not for certainty.
              </h2>
              <p className="mt-5 max-w-[46ch] text-[15px] leading-relaxed text-fog">
                Validation uses leave-one-subject-out cross-validation. Every prediction
                comes from a model that never saw that person's recording.
              </p>

              <p className="mt-8 label-mono text-[9px] text-dim">
                Spiral Lab / leave-one-subject-out
              </p>
              <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-[4px] border border-line bg-line">
                <div className="bg-panel p-4 md:p-5">
                  <p className="font-mono text-[22px] leading-none tracking-[-0.03em] text-mist">
                    {metrics ? metrics.roc_auc.toFixed(3) : '--'}
                  </p>
                  <p className="label-mono mt-2 text-[9px] text-dim">ROC AUC</p>
                </div>
                <div className="bg-panel p-4 md:p-5">
                  <p className="font-mono text-[22px] leading-none tracking-[-0.03em] text-mist">
                    {metrics ? pct(metrics.sensitivity) : '--'}
                  </p>
                  <p className="label-mono mt-2 text-[9px] text-dim">Sensitivity</p>
                </div>
                <div className="bg-panel p-4 md:p-5">
                  <p className="font-mono text-[22px] leading-none tracking-[-0.03em] text-mist">
                    {metrics ? pct(metrics.specificity) : '--'}
                  </p>
                  <p className="label-mono mt-2 text-[9px] text-dim">Specificity</p>
                </div>
                <div className="bg-panel p-4 md:p-5">
                  <p className="font-mono text-[22px] leading-none tracking-[-0.03em] text-mist">
                    {metrics ? pct(metrics.balanced_accuracy) : '--'}
                  </p>
                  <p className="label-mono mt-2 text-[9px] text-dim">Balanced accuracy</p>
                </div>
              </div>
            </Reveal>

            <Reveal className="lg:col-span-7" delay={0.08}>
              <dl className="border-t border-line">
                {[
                  {
                    term: 'Cohort',
                    detail:
                      `${metrics ? metrics.n_pd : '61'} Parkinsonian and ${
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
                ].map((row) => (
                  <div key={row.term} className="grid gap-2 border-b border-line py-5 sm:grid-cols-12 sm:gap-6">
                    <dt className="label-mono text-[9.5px] text-dim sm:col-span-3">{row.term}</dt>
                    <dd className="text-sm leading-relaxed text-fog sm:col-span-9">{row.detail}</dd>
                  </div>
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
    </main>
  )
}
