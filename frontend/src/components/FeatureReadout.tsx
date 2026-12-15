import type { FeatureGroup, RefContext } from '../lib/api'
import {
  GROUP_META,
  GROUP_ORDER,
  READOUT_FEATURES,
  featureLabel,
  featureValue,
} from '../lib/features'

type Props = {
  features: Record<string, number | null>
  context: Record<string, RefContext>
  measuredGroups: FeatureGroup[]
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function RangeRail({ ctx, value }: { ctx: RefContext; value: number }) {
  const values = [ctx.control_p10, ctx.control_p90, ctx.pd_p10, ctx.pd_p90, value].filter(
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
      title={`This trace ${value.toFixed(3)}. Control 10-90th percentile ${ctx.control_p10.toFixed(
        3,
      )} to ${ctx.control_p90.toFixed(3)}. Parkinsonian 10-90th percentile ${ctx.pd_p10.toFixed(
        3,
      )} to ${ctx.pd_p90.toFixed(3)}.`}
    >
      <span className="absolute inset-x-0 top-1/2 h-px bg-line" aria-hidden="true" />
      <span
        className="absolute top-[3px] h-[4px] rounded-full bg-steel/35"
        style={band(ctx.control_p10, ctx.control_p90)}
        aria-hidden="true"
      />
      <span
        className="absolute top-[9px] h-[4px] rounded-full bg-signal/35"
        style={band(ctx.pd_p10, ctx.pd_p90)}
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

export function FeatureReadout({ features, context, measuredGroups }: Props) {
  return (
    <section className="rounded-[5px] border border-line bg-panel">
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-line px-5 py-4 md:px-6">
        <div>
          <h2 className="text-[13.5px] font-medium text-mist">Feature readout</h2>
          <p className="mt-0.5 text-[11px] text-dim">
            This trace against the UCI reference cohort.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[9px] uppercase tracking-[0.1em] text-dim">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-[4px] w-4 rounded-full bg-steel/50" />
            Control p10-90
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-[4px] w-4 rounded-full bg-signal/50" />
            Parkinsonian p10-90
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3 w-px bg-mist" />
            This trace
          </span>
        </div>
      </div>

      <div className="grid gap-x-8 gap-y-8 px-5 py-6 sm:grid-cols-2 md:px-6 xl:grid-cols-5">
        {GROUP_ORDER.map((group) => {
          const measured = measuredGroups.includes(group)
          return (
            <div key={group}>
              <div className="flex items-baseline justify-between gap-2 border-b border-line pb-2">
                <h3 className="label-mono text-[9px] text-fog">
                  {GROUP_META[group].label}
                </h3>
                {!measured ? (
                  <span className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-dim">
                    not measured
                  </span>
                ) : null}
              </div>

              <div className="mt-1 divide-y divide-line-soft">
                {READOUT_FEATURES[group].map((name) => {
                  const value = features[name]
                  const ctx = context[name]
                  const finite = typeof value === 'number' && Number.isFinite(value)
                  return (
                    <div key={name} className="py-3">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-[11px] leading-snug text-fog">
                          {featureLabel(name)}
                        </span>
                        <span className="shrink-0 font-mono text-[10.5px] text-mist">
                          {measured && finite ? featureValue(name, value) : 'n/a'}
                        </span>
                      </div>
                      {measured && finite && ctx ? (
                        <>
                          <RangeRail ctx={ctx} value={value} />
                          <p className="mt-1 font-mono text-[9px] text-dim">
                            PD {featureValue(name, ctx.pd_median)} / CTL{' '}
                            {featureValue(name, ctx.control_median)}
                          </p>
                        </>
                      ) : (
                        <p className="mt-2 text-[9.5px] text-dim">
                          {measured
                            ? 'No reference context for this value.'
                            : 'Needs a pressure-sensitive pen.'}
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
