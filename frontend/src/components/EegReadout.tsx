import type { EegRefContext } from '../lib/api'
import {
  EEG_GROUP_META,
  EEG_GROUP_ORDER,
  EEG_GROUP_TOTAL,
  EEG_READOUT,
  eegFeatureLabel,
  eegFeatureValue,
} from '../lib/eeg'

type Props = {
  features: Record<string, number | null>
  context: Record<string, EegRefContext>
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function RangeRail({ ctx, value, name }: { ctx: EegRefContext; value: number; name: string }) {
  const values = [ctx.control_p10, ctx.control_p90, ctx.adhd_p10, ctx.adhd_p90, value].filter(
    (item) => Number.isFinite(item),
  )
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const span = hi - lo || 1
  const position = (item: number) => clamp(((item - lo) / span) * 100, 0, 100)
  const band = (p10: number, p90: number) => ({
    left: `${position(p10)}%`,
    width: `${Math.max(2, position(p90) - position(p10))}%`,
  })

  return (
    <div
      className="relative mt-1.5 h-4"
      title={`This recording ${eegFeatureValue(name, value)}. Control 10-90th percentile ${eegFeatureValue(
        name,
        ctx.control_p10,
      )} to ${eegFeatureValue(name, ctx.control_p90)}. ADHD 10-90th percentile ${eegFeatureValue(
        name,
        ctx.adhd_p10,
      )} to ${eegFeatureValue(name, ctx.adhd_p90)}.`}
    >
      <span className="absolute inset-x-0 top-1/2 h-px bg-line" aria-hidden="true" />
      <span
        className="absolute top-[3px] h-[4px] rounded-full bg-steel/35"
        style={band(ctx.control_p10, ctx.control_p90)}
        aria-hidden="true"
      />
      <span
        className="absolute top-[9px] h-[4px] rounded-full bg-signal/35"
        style={band(ctx.adhd_p10, ctx.adhd_p90)}
        aria-hidden="true"
      />
      <span
        className="absolute inset-y-0 w-px bg-mist/90"
        style={{ left: `${position(value)}%` }}
        aria-hidden="true"
      />
    </div>
  )
}

export function EegReadout({ features, context }: Props) {
  return (
    <section className="rounded-[5px] border border-line bg-panel">
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-line px-5 py-4 md:px-6">
        <div>
          <h2 className="text-[13.5px] font-medium text-mist">Feature readout</h2>
          <p className="mt-0.5 text-[11px] text-dim">
            This recording against the 121-child reference cohort. 15 of 45 features shown,
            three per family; all 45 enter the score.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[9px] uppercase tracking-[0.1em] text-dim">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-[4px] w-4 rounded-full bg-steel/50" />
            Control p10-90
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-[4px] w-4 rounded-full bg-signal/50" />
            ADHD p10-90
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3 w-px bg-mist" />
            This recording
          </span>
        </div>
      </div>

      <div className="grid gap-x-8 gap-y-8 px-5 py-6 sm:grid-cols-2 md:px-6 xl:grid-cols-5">
        {EEG_GROUP_ORDER.map((group) => {
          const shown = EEG_READOUT[group]
          return (
            <div key={group}>
              <div className="flex items-baseline justify-between gap-2 border-b border-line pb-2">
                <h3 className="label-mono text-[9px] text-fog">{EEG_GROUP_META[group].label}</h3>
                <span className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-dim">
                  {shown.length} of {EEG_GROUP_TOTAL[group]}
                </span>
              </div>
              <p className="mt-2 text-[10.5px] leading-relaxed text-dim">
                {EEG_GROUP_META[group].blurb}
              </p>

              <div className="mt-1 divide-y divide-line-soft">
                {shown.map((name) => {
                  const value = features[name]
                  const ctx = context[name]
                  const finite = typeof value === 'number' && Number.isFinite(value)
                  return (
                    <div key={name} className="py-3">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-[11px] leading-snug text-fog">
                          {eegFeatureLabel(name)}
                        </span>
                        <span className="shrink-0 font-mono text-[10.5px] text-mist">
                          {finite ? eegFeatureValue(name, value) : 'n/a'}
                        </span>
                      </div>
                      {finite && ctx ? (
                        <>
                          <RangeRail ctx={ctx} value={value} name={name} />
                          <p className="mt-1 font-mono text-[9px] text-dim">
                            ADHD {eegFeatureValue(name, ctx.adhd_median)} / CTL{' '}
                            {eegFeatureValue(name, ctx.control_median)}
                          </p>
                        </>
                      ) : (
                        <p className="mt-2 text-[9.5px] text-dim">
                          No reference context for this value.
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
